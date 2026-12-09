import React, { useEffect, useState } from 'react'
import { getStock, upsertStock, adjustStockQuantity, deleteStock, getProducts, getDarkStores } from '../lib/api.js'

export default function Inventory({ user }) {
  const isVendor = user?.role === 'vendor'
  const vendorStoreId = user?.storeId || ''
  const [darkStores, setDarkStores] = useState([])
  const [selectedStoreId, setSelectedStoreId] = useState(isVendor ? vendorStoreId : '')
  const [stockList, setStockList] = useState([])
  const [products, setProducts] = useState([])
  const [productsMap, setProductsMap] = useState({})
  const [search, setSearch] = useState('')
  
  const [form, setForm] = useState({ dark_store_id: isVendor ? vendorStoreId : '', product_id: '', quantity: '50', reorder_threshold: '10' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  async function loadData() {
    try {
      const stores = await getDarkStores()
      const allProds = await getProducts()
      const scopedStores = isVendor ? stores.filter(s => s.id === vendorStoreId) : stores
      const scopedProds = isVendor ? allProds.filter(p => p.storeId === vendorStoreId) : allProds
      setDarkStores(scopedStores)
      setProducts(scopedProds)
      
      const map = {}
      scopedProds.forEach(p => { map[p.id] = p.name })
      setProductsMap(map)

      const defaultStore = isVendor ? vendorStoreId : (selectedStoreId || (scopedStores.length > 0 ? scopedStores[0].id : ''))
      if (defaultStore) {
        setSelectedStoreId(defaultStore)
        setForm(prev => ({ ...prev, dark_store_id: defaultStore }))
        const stockData = await getStock(defaultStore)
        setStockList(isVendor ? stockData.filter(s => (s.darkStoreId || s.dark_store_id) === vendorStoreId && map[s.productId || s.product_id]) : stockData)
      } else {
        const stockData = await getStock(null)
        setStockList(isVendor ? [] : stockData)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [isVendor, vendorStoreId])

  async function handleStoreChange(storeId) {
    const targetId = isVendor ? vendorStoreId : storeId
    setSelectedStoreId(targetId)
    setForm(prev => ({ ...prev, dark_store_id: targetId }))
    try {
      const stockData = await getStock(targetId || null)
      setStockList(isVendor ? stockData.filter(s => (s.darkStoreId || s.dark_store_id) === vendorStoreId && productsMap[s.productId || s.product_id]) : stockData)
    } catch (e) { setError(e.message) }
  }

  async function handleAdjust(item, delta) {
    try {
      await adjustStockQuantity(item.id, item.quantity || 0, delta)
      handleStoreChange(selectedStoreId)
    } catch (e) { setError(e.message) }
  }

  async function submit(e) {
    e.preventDefault()
    setError(null)
    try {
      await upsertStock({
        dark_store_id: form.dark_store_id || selectedStoreId,
        product_id: form.product_id,
        quantity: parseInt(form.quantity, 10),
        reorder_threshold: parseInt(form.reorder_threshold, 10),
      })
      setForm(prev => ({ ...prev, product_id: '', quantity: '50' }))
      handleStoreChange(selectedStoreId)
    } catch (e2) { setError(e2.message) }
  }

  // Filtered Stock List
  const filteredStock = stockList.filter((item) => {
    const pName = productsMap[item.productId || item.product_id] || ''
    return !search || pName.toLowerCase().includes(search.toLowerCase())
  })

  // Inventory Summary Stats
  const totalUnits = stockList.reduce((sum, s) => sum + (s.quantity || 0), 0)
  const lowStockCount = stockList.filter(s => (s.quantity || 0) > 0 && (s.quantity || 0) <= (s.reorderThreshold || s.reorder_threshold || 10)).length
  const outOfStockCount = stockList.filter(s => (s.quantity || 0) === 0).length

  if (loading) return <div className="text-center py-10 text-ink/50">Loading stock & inventory...</div>

  return (
    <div className="space-y-4">
      {/* Inventory Stats Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-ink/50 font-bold uppercase">Total Managed Units</p>
          <p className="text-xl font-bold text-forest mt-0.5">{totalUnits} Units</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-orange-200 shadow-sm">
          <p className="text-xs text-orange-700 font-bold uppercase">Low Stock Warning (&lt;10)</p>
          <p className="text-xl font-bold text-orange-700 mt-0.5">{lowStockCount} Items</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-red-200 shadow-sm">
          <p className="text-xs text-red-600 font-bold uppercase">Out of Stock Alert (0)</p>
          <p className="text-xl font-bold text-red-600 mt-0.5">{outOfStockCount} Items</p>
        </div>
      </div>

      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">Inventory & Stock Level Control</h2>
        <span className="text-xs font-bold text-forest bg-forest/10 px-3 py-1 rounded-full">
          📦 Store Level Inventory
        </span>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {/* Dark Store Selector & Stock Form */}
      <form onSubmit={submit} className="bg-white rounded-xl border border-ink/10 p-4 space-y-3 shadow-sm">
        <p className="text-xs font-bold text-ink">Set / Update Product Stock Level</p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {!isVendor ? (
            <select
              required
              value={form.dark_store_id}
              onChange={(e) => {
                setForm({ ...form, dark_store_id: e.target.value })
                handleStoreChange(e.target.value)
              }}
              className="border border-ink/20 rounded-lg p-2 text-sm bg-white"
            >
              <option value="">Select Dark Store</option>
              {darkStores.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name || 'Store ' + ds.id.slice(0, 6)}</option>
              ))}
            </select>
          ) : (
            <div className="border border-ink/10 rounded-lg p-2 text-sm bg-ink/5 text-ink/70 font-semibold flex items-center">
              🏪 {user?.storeName || 'My Vendor Store'}
            </div>
          )}

          <select
            required
            value={form.product_id}
            onChange={(e) => setForm({ ...form, product_id: e.target.value })}
            className="border border-ink/20 rounded-lg p-2 text-sm bg-white"
          >
            <option value="">Select Product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.unit || '1 pc'})</option>
            ))}
          </select>

          <input
            required
            type="number"
            placeholder="Stock Quantity"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            className="border border-ink/20 rounded-lg p-2 text-sm"
          />

          <input
            type="number"
            placeholder="Low Stock Threshold (default 10)"
            value={form.reorder_threshold}
            onChange={(e) => setForm({ ...form, reorder_threshold: e.target.value })}
            className="border border-ink/20 rounded-lg p-2 text-sm"
          />
        </div>
        <button className="w-full bg-mango text-forest font-bold rounded-lg py-2.5 text-sm hover:opacity-90">
          Set Product Stock Level ✓
        </button>
      </form>

      {/* Search & Store Switcher Bar */}
      <div className="bg-white p-3 rounded-xl border border-ink/10 flex justify-between items-center shadow-sm">
        <input
          placeholder="🔍 Search product in inventory..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-ink/20 rounded-lg px-3 py-1.5 text-xs w-64"
        />

        {!isVendor ? (
          <div className="flex gap-2 items-center">
            <span className="text-xs font-semibold text-ink/60">Viewing Store:</span>
            <select
              value={selectedStoreId}
              onChange={(e) => handleStoreChange(e.target.value)}
              className="border border-ink/20 rounded-lg px-2.5 py-1 text-xs bg-white font-semibold text-forest"
            >
              <option value="">All Dark Stores</option>
              {darkStores.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name || 'Store ' + ds.id.slice(0, 6)}</option>
              ))}
            </select>
          </div>
        ) : (
          <span className="text-xs font-bold text-forest bg-forest/10 px-2.5 py-1 rounded-full">
            🔒 Isolated Store Inventory
          </span>
        )}
      </div>

      {/* Stock Table */}
      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left">
            <tr>
              <th className="p-3">Product Name</th>
              <th className="p-3">Stock Quantity</th>
              <th className="p-3">Status Badge</th>
              <th className="p-3">Low Stock Threshold</th>
              <th className="p-3 text-right">Quick Stock Adjuster</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filteredStock.map((s) => {
              const qty = s.quantity || 0
              const threshold = s.reorderThreshold || s.reorder_threshold || 10
              const pName = productsMap[s.productId || s.product_id] || 'Product (' + (s.productId || s.product_id).slice(0, 6) + ')'

              return (
                <tr key={s.id} className={qty === 0 ? 'bg-red-50/50' : qty <= threshold ? 'bg-orange-50/50' : ''}>
                  <td className="p-3 font-semibold text-ink">{pName}</td>
                  <td className="p-3 font-bold text-sm">{qty} Units</td>
                  <td className="p-3">
                    {qty === 0 ? (
                      <span className="bg-red-100 text-red-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                        ❌ OUT OF STOCK
                      </span>
                    ) : qty <= threshold ? (
                      <span className="bg-orange-100 text-orange-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                        ⚠️ LOW STOCK ({qty} left)
                      </span>
                    ) : (
                      <span className="bg-green-100 text-green-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                        🟢 IN STOCK
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-ink/60 text-xs">{threshold} Units</td>
                  <td className="p-3 text-right space-x-1.5">
                    <button
                      onClick={() => handleAdjust(s, 10)}
                      className="bg-green-100 text-green-800 font-bold px-2.5 py-1 rounded text-xs hover:bg-green-200"
                    >
                      +10
                    </button>
                    <button
                      onClick={() => handleAdjust(s, 50)}
                      className="bg-forest text-cream font-bold px-2.5 py-1 rounded text-xs hover:bg-forest-light"
                    >
                      +50
                    </button>
                    <button
                      onClick={() => handleAdjust(s, -10)}
                      className="bg-orange-100 text-orange-800 font-bold px-2.5 py-1 rounded text-xs hover:bg-orange-200"
                    >
                      -10
                    </button>
                    <button
                      onClick={() => handleAdjust(s, -qty)}
                      className="bg-red-100 text-red-800 font-bold px-2 py-1 rounded text-xs hover:bg-red-200"
                    >
                      Set 0
                    </button>
                    <button
                      onClick={async () => { if(window.confirm('Delete this stock record?')) { await deleteStock(s.id); handleStoreChange(selectedStoreId); } }}
                      className="bg-red-600 text-white font-bold px-2 py-1 rounded text-xs hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              )
            })}
            {filteredStock.length === 0 && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-ink/40">
                  No stock records set for this store. Use the form above to add stock!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
