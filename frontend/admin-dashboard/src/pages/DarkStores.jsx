import React, { useEffect, useState } from 'react'
import { getVendorStores, createVendorStore, updateVendorStore, deleteVendorStore, getCategories, getProducts, getStock, onOrdersSnapshot } from '../lib/api.js'
import { Link } from 'react-router-dom'

export default function DarkStores() {
  const [stores, setStores] = useState([])
  const [categoriesList, setCategoriesList] = useState([])
  const [products, setProducts] = useState([])
  const [stockList, setStockList] = useState([])
  const [orders, setOrders] = useState([])
  const [detailStore, setDetailStore] = useState(null)
  const [form, setForm] = useState({
    name: '',
    vendorName: '',
    vendorEmail: '',
    vendorPassword: '',
    vendorPhone: '',
    vendorUpiId: '',
    adminMarginPercent: '10',
    address: '',
    lat: '',
    lng: '',
    service_radius_km: '5',
    categories: []
  })
  const [editingId, setEditingId] = useState(null)
  const [created, setCreated] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    try {
      setLoading(true)
      const [data, cats, prods, stocks] = await Promise.all([
        getVendorStores(),
        getCategories(),
        getProducts(),
        getStock(null)
      ])
      setStores(data)
      setCategoriesList(cats)
      setProducts(prods)
      setStockList(stocks)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const unsub = onOrdersSnapshot(setOrders)
    return () => unsub()
  }, [])

  function detectGPS() {
    if (!navigator.geolocation) {
      alert('GPS not supported')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm(prev => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(4),
          lng: pos.coords.longitude.toFixed(4)
        }))
      },
      (err) => alert('Location error: ' + err.message)
    )
  }

  function startEdit(s) {
    setEditingId(s.id)
    setForm({
      name: s.name || '',
      vendorName: s.vendorName || s.name || '',
      vendorEmail: s.vendorEmail || '',
      vendorPassword: s.vendorPassword || '',
      vendorPhone: s.vendorPhone || s.phone || '',
      vendorUpiId: s.vendorUpiId || '',
      adminMarginPercent: String(s.adminMarginPercent ?? 10),
      address: s.address || '',
      lat: String(s.lat || ''),
      lng: String(s.lng || ''),
      service_radius_km: String(s.serviceRadiusKm || s.service_radius_km || 5),
      categories: Array.isArray(s.categories) ? s.categories : []
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm({
      name: '',
      vendorName: '',
      vendorEmail: '',
      vendorPassword: '',
      vendorPhone: '',
      vendorUpiId: '',
      adminMarginPercent: '10',
      address: '',
      lat: '',
      lng: '',
      service_radius_km: '5',
      categories: []
    })
  }

  function toggleCategory(catId) {
    setForm(prev => {
      const exists = prev.categories.includes(catId)
      return {
        ...prev,
        categories: exists ? prev.categories.filter(id => id !== catId) : [...prev.categories, catId]
      }
    })
  }

  function getStoreMetrics(storeId) {
    const prodMap = {}
    products.forEach(p => { prodMap[p.id] = p })
    const storeProds = products.filter(p => p.storeId === storeId)
    const storeStocks = stockList.filter(st => (st.darkStoreId || st.dark_store_id) === storeId)
    let totalUnits = 0
    let inventoryValue = 0
    const rows = []
    const seenProdIds = new Set()

    storeStocks.forEach(st => {
      const pid = st.productId || st.product_id
      const prod = prodMap[pid]
      if (!prod) return
      seenProdIds.add(pid)
      const qty = Number(st.quantity || 0)
      const price = Number(prod.sellingPrice ?? prod.selling_price ?? prod.mrp ?? 0)
      totalUnits += qty
      inventoryValue += qty * price
      rows.push({ id: pid, name: prod.name, unit: prod.unit || '1 pc', price, qty, value: qty * price })
    })

    storeProds.forEach(prod => {
      if (seenProdIds.has(prod.id)) return
      const qty = Number(prod.stock ?? 0)
      const price = Number(prod.sellingPrice ?? prod.selling_price ?? prod.mrp ?? 0)
      totalUnits += qty
      inventoryValue += qty * price
      rows.push({ id: prod.id, name: prod.name, unit: prod.unit || '1 pc', price, qty, value: qty * price })
    })

    const storeOrders = orders.filter(o =>
      (o.acceptedVendorId === storeId || o.darkStoreId === storeId || o.storeId === storeId) && o.status !== 'CANCELLED'
    )
    const totalSales = storeOrders.reduce((sum, o) => sum + Number(o.grandTotal || o.total || 0), 0)

    return { productCount: Math.max(storeProds.length, rows.length), totalUnits, inventoryValue, orderCount: storeOrders.length, totalSales, rows }
  }

  async function submit(e) {
    e.preventDefault()
    setError(null)
    try {
      const payload = {
        name: form.name.trim(),
        vendorName: form.vendorName.trim() || form.name.trim(),
        vendorEmail: form.vendorEmail.trim().toLowerCase(),
        vendorPassword: form.vendorPassword.trim(),
        vendorPhone: form.vendorPhone.trim(),
        vendorUpiId: form.vendorUpiId.trim(),
        adminMarginPercent: parseFloat(form.adminMarginPercent || 10),
        address: form.address.trim(),
        lat: parseFloat(form.lat || 19.076),
        lng: parseFloat(form.lng || 72.877),
        service_radius_km: parseFloat(form.service_radius_km || 5)
      }

      if (editingId) {
        await updateVendorStore(editingId, payload)
        setCreated({ id: editingId, ...payload })
        cancelEdit()
      } else {
        const res = await createVendorStore(payload)
        setCreated(res)
        cancelEdit()
      }
      load()
    } catch (e2) {
      setError(e2.message)
    }
  }

  async function handleDelete(id, name) {
    if (!window.confirm(`Kya aap sure hain ki "${name}" store delete karna chahte hain?`)) return
    try {
      await deleteVendorStore(id)
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  // Summary Metrics
  const totalPendingPayout = stores.reduce((sum, s) => sum + (Number(s.walletBalance) || 0), 0)
  const totalSettled = stores.reduce((sum, s) => sum + (Number(s.totalSettled) || 0), 0)

  return (
    <div className="space-y-5 font-sans pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
        <div>
          <h2 className="text-xl font-bold font-display text-ink flex items-center gap-2">
            <span>🏪</span> Vendor Stores Hub (वेंडर स्टोर मैनेजमेंट)
          </h2>
          <p className="text-xs text-ink/60 mt-0.5">
            Create vendor dark stores with individual login credentials, margin percentage & weekly UPI settlements.
          </p>
        </div>

        <Link
          to="/vendor-settlements"
          className="bg-forest text-cream font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm hover:opacity-90 flex items-center gap-1.5 transition-all"
        >
          <span>💳</span> Weekly Vendor Settlements Hub →
        </Link>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-[10px] text-ink/50 uppercase font-bold">Total Vendor Stores</p>
          <p className="text-2xl font-black text-ink mt-0.5">{stores.length}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-emerald-200 shadow-sm">
          <p className="text-[10px] text-emerald-800 uppercase font-bold">Active Stores</p>
          <p className="text-2xl font-black text-emerald-700 mt-0.5">
            {stores.filter(s => s.isActive !== false).length} Online
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-amber-200 shadow-sm">
          <p className="text-[10px] text-amber-800 uppercase font-bold">Pending Vendor Payouts</p>
          <p className="text-2xl font-black text-amber-700 mt-0.5">
            ₹{totalPendingPayout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-blue-200 shadow-sm">
          <p className="text-[10px] text-blue-800 uppercase font-bold">Total Settled to Date</p>
          <p className="text-2xl font-black text-blue-700 mt-0.5">
            ₹{totalSettled.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-bold">
          ⚠️ {error}
        </div>
      )}

      {created && (
        <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs flex items-center justify-between">
          <span>
            🎉 Vendor Store <strong>{created.name}</strong> successfully saved! Vendor Login: <code>{created.vendorEmail}</code>
          </span>
          <button onClick={() => setCreated(null)} className="text-emerald-900 font-bold hover:underline">✕</button>
        </div>
      )}

      {/* FORM: Create or Edit Vendor Store */}
      <form onSubmit={submit} className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
        <div className="flex justify-between items-center border-b border-ink/10 pb-2">
          <h3 className="font-bold text-sm text-ink flex items-center gap-2">
            <span>{editingId ? '✏️' : '➕'}</span>
            <span>{editingId ? 'Edit Vendor Store' : 'Create New Vendor Store (नया वेंडर स्टोर जोड़ें)'}</span>
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="text-xs text-red-600 font-bold hover:underline"
            >
              Cancel Edit ✕
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Store Basic Info */}
          <div>
            <label className="font-bold text-ink block mb-1">Store Name *</label>
            <input
              required
              placeholder="e.g. FreshTokry South Hub - Sharma Mart"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs bg-slate-50 focus:bg-white focus:border-forest"
            />
          </div>

          <div>
            <label className="font-bold text-ink block mb-1">Vendor Owner / Contact Person</label>
            <input
              placeholder="e.g. Ramesh Sharma"
              value={form.vendorName}
              onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs bg-slate-50 focus:bg-white focus:border-forest"
            />
          </div>

          {/* Login Credentials */}
          <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 space-y-2 md:col-span-2">
            <p className="font-bold text-amber-900 text-xs flex items-center gap-1.5">
              <span>🔐</span> Vendor Login Credentials (वेंडर पोर्टल एक्सेस)
            </p>
            <p className="text-[11px] text-amber-800">
              Is email aur password se vendor apne store panel me login karke products add karega aur delivery orders handle karega.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="font-bold text-ink block mb-1">Vendor Login Email *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. vendor1@freshtokry.com"
                  value={form.vendorEmail}
                  onChange={(e) => setForm({ ...form, vendorEmail: e.target.value })}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs bg-white font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Vendor Login Password *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vendor@123"
                  value={form.vendorPassword}
                  onChange={(e) => setForm({ ...form, vendorPassword: e.target.value })}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs bg-white font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Vendor Contact Mobile</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={form.vendorPhone}
                  onChange={(e) => setForm({ ...form, vendorPhone: e.target.value })}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs bg-white"
                />
              </div>
            </div>
          </div>

          {/* Financials: Margin & Payout UPI */}
          <div>
            <label className="font-bold text-ink block mb-1">Super Admin Margin / Commission (%) *</label>
            <div className="relative">
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                placeholder="10"
                value={form.adminMarginPercent}
                onChange={(e) => setForm({ ...form, adminMarginPercent: e.target.value })}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-bold text-forest bg-slate-50"
              />
              <span className="absolute right-3 top-2.5 font-bold text-ink/40">%</span>
            </div>
            <p className="text-[10px] text-ink/50 mt-1">Order value par company ka commission cut hoga (e.g. 10%)</p>
          </div>

          <div>
            <label className="font-bold text-ink block mb-1">Vendor Payout UPI ID (वीकली पेमेंट के लिए)</label>
            <input
              placeholder="e.g. sharma.mart@okaxis or 9876543210@paytm"
              value={form.vendorUpiId}
              onChange={(e) => setForm({ ...form, vendorUpiId: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-mono font-bold text-forest bg-slate-50"
            />
            <p className="text-[10px] text-ink/50 mt-1">Super Admin weekly settlement payment is UPI ID par send karega</p>
          </div>

          {/* Location & GPS */}
          <div className="md:col-span-2">
            <label className="font-bold text-ink block mb-1">Store Physical Address *</label>
            <input
              required
              placeholder="Full shop / warehouse address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs bg-slate-50 focus:bg-white"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="font-bold text-ink">Latitude *</label>
              <button
                type="button"
                onClick={detectGPS}
                className="text-[10px] text-forest font-bold hover:underline"
              >
                📍 Auto-detect GPS
              </button>
            </div>
            <input
              required
              type="number"
              step="0.0001"
              placeholder="19.0760"
              value={form.lat}
              onChange={(e) => setForm({ ...form, lat: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-mono"
            />
          </div>

          <div>
            <label className="font-bold text-ink block mb-1">Longitude *</label>
            <input
              required
              type="number"
              step="0.0001"
              placeholder="72.8770"
              value={form.lng}
              onChange={(e) => setForm({ ...form, lng: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-mono"
            />
          </div>

          <div>
            <label className="font-bold text-ink block mb-1">Service Radius (km)</label>
            <input
              type="number"
              step="0.5"
              min="1"
              placeholder="5"
              value={form.service_radius_km}
              onChange={(e) => setForm({ ...form, service_radius_km: e.target.value })}
              className="w-full border border-ink/20 rounded-xl p-2.5 text-xs"
            />
          </div>

          <div className="md:col-span-2 p-3 bg-emerald-50/50 rounded-xl border border-emerald-200">
            <label className="font-bold text-forest block mb-1.5">
              📂 Assigned Categories (ऑर्डर इन कैटेगरी के हिसाब से वेंडर को दिखेंगे)
            </label>
            <p className="text-[11px] text-ink/60 mb-2">
              Select categories this vendor fulfills. When a customer places an order in these categories, this vendor will see and can accept the order.
            </p>
            <div className="flex flex-wrap gap-2">
              {categoriesList.map((cat) => {
                const selected = form.categories.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      selected
                        ? 'bg-forest text-white border-forest shadow-sm'
                        : 'bg-white text-ink/70 border-ink/20 hover:border-forest'
                    }`}
                  >
                    {selected ? '✓ ' : '+ '}{cat.name}
                  </button>
                )
              })}
              {categoriesList.length === 0 && (
                <span className="text-xs text-ink/40">No categories found. Add categories first.</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-sm hover:opacity-90 shadow-sm transition-all"
        >
          {editingId ? 'Update Vendor Store ✓' : 'Create & Activate Vendor Store ✓'}
        </button>
      </form>

      {/* TABLE: All Vendor Stores */}
      <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-sm">
        <div className="p-3.5 bg-slate-50 border-b border-ink/10 flex justify-between items-center">
          <h4 className="text-xs font-bold text-ink uppercase tracking-wide">
            Registered Vendor Stores ({stores.length})
          </h4>
          <span className="text-[11px] text-ink/50">Real-time status & wallet settlement balances</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-ink/5 text-ink/70 uppercase text-[10px] font-bold">
              <tr>
                <th className="p-3">Store Name & Categories</th>
                <th className="p-3">Vendor Login (Email / Pass)</th>
                <th className="p-3 text-right">Inventory Value</th>
                <th className="p-3 text-right">Total Sales</th>
                <th className="p-3 text-right">Pending Payout</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {stores.map((s) => {
                const m = getStoreMetrics(s.id)
                const catNames = (s.categories || [])
                  .map(cid => categoriesList.find(c => c.id === cid)?.name)
                  .filter(Boolean)
                return (
                <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-3">
                    <p className="font-bold text-ink">{s.name}</p>
                    <p className="text-[10px] text-ink/50 font-mono">ID: {s.id.slice(0, 10)} • {s.adminMarginPercent ?? 10}% Admin</p>
                    <p className="text-[10px] text-ink/60 truncate max-w-xs mt-0.5">📍 {s.address}</p>
                    {catNames.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {catNames.map((cn, idx) => (
                          <span key={idx} className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">{cn}</span>
                        ))}
                      </div>
                    )}
                  </td>

                  <td className="p-3 font-mono">
                    <p className="font-bold text-ink">{s.vendorEmail || '—'}</p>
                    {s.vendorPassword && (
                      <p className="text-[10px] text-ink/60">Pass: <span className="bg-slate-100 px-1 rounded">{s.vendorPassword}</span></p>
                    )}
                    {s.vendorPhone && <p className="text-[10px] text-ink/50 font-sans">📞 {s.vendorPhone}</p>}
                  </td>

                  <td className="p-3 text-right">
                    <p className="font-black text-blue-700 text-sm">₹{m.inventoryValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
                    <p className="text-[10px] text-ink/50">{m.productCount} items • {m.totalUnits} units</p>
                  </td>

                  <td className="p-3 text-right">
                    <p className="font-black text-forest text-sm">₹{m.totalSales.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
                    <p className="text-[10px] text-ink/50">{m.orderCount} orders</p>
                  </td>

                  <td className="p-3 text-right font-black text-amber-700 text-sm">
                    ₹{(Number(s.walletBalance) || 0).toFixed(2)}
                    <p className="text-[10px] text-ink/40 font-normal">Settled: ₹{(Number(s.totalSettled) || 0).toFixed(0)}</p>
                  </td>

                  <td className="p-3 text-right space-x-1 whitespace-nowrap">
                    <button
                      onClick={async () => {
                        await updateVendorStore(s.id, { isActive: s.isActive === false })
                        load()
                      }}
                      className={`px-2 py-1 font-bold rounded-lg text-[11px] border ${s.isActive === false ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}
                      title="Toggle Store Open/Closed"
                    >
                      {s.isActive === false ? '🔴 Closed' : '🟢 Open'}
                    </button>
                    <button
                      onClick={() => setDetailStore({ store: s, metrics: m, catNames })}
                      className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-[11px] border border-blue-200"
                    >
                      📊 Details
                    </button>
                    <button
                      onClick={() => startEdit(s)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-ink font-semibold rounded-lg text-[11px]"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      onClick={() => handleDelete(s.id, s.name)}
                      className="px-2 py-1 bg-red-50 hover:bg-red-600 hover:text-white text-red-600 font-semibold rounded-lg text-[11px] transition-colors"
                    >
                      🗑️
                    </button>
                  </td>
                </tr>
              )})}

              {stores.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-ink/40">
                    No vendor stores created yet. Fill the form above to add your first vendor store!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Vendor Details, Inventory Value & Sales Breakdown */}
      {detailStore && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setDetailStore(null)}>
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-4 bg-forest text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-base">🏪 {detailStore.store.name}</h3>
                <p className="text-xs text-white/80">
                  Owner: {detailStore.store.vendorName || 'N/A'} • 📞 {detailStore.store.vendorPhone || 'N/A'} • ✉️ {detailStore.store.vendorEmail || 'N/A'}
                </p>
              </div>
              <button onClick={() => setDetailStore(null)} className="text-white/80 hover:text-white font-bold text-lg px-2">✕</button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-50 p-3 rounded-xl border border-ink/10">
                  <p className="text-[10px] font-bold uppercase text-ink/50">Total Products</p>
                  <p className="text-lg font-black text-ink">{detailStore.metrics.productCount}</p>
                </div>
                <div className="bg-blue-50 p-3 rounded-xl border border-blue-200">
                  <p className="text-[10px] font-bold uppercase text-blue-800">Inventory Value</p>
                  <p className="text-lg font-black text-blue-700">₹{detailStore.metrics.inventoryValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
                  <p className="text-[10px] text-blue-600">{detailStore.metrics.totalUnits} units</p>
                </div>
                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                  <p className="text-[10px] font-bold uppercase text-emerald-800">Total Sales</p>
                  <p className="text-lg font-black text-emerald-700">₹{detailStore.metrics.totalSales.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
                  <p className="text-[10px] text-emerald-600">{detailStore.metrics.orderCount} orders</p>
                </div>
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                  <p className="text-[10px] font-bold uppercase text-amber-800">Pending Payout</p>
                  <p className="text-lg font-black text-amber-700">₹{(Number(detailStore.store.walletBalance) || 0).toFixed(0)}</p>
                  <p className="text-[10px] text-amber-600">UPI: {detailStore.store.vendorUpiId || 'Not set'}</p>
                </div>
              </div>

              {detailStore.catNames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 items-center text-xs">
                  <span className="font-bold text-ink/70">Categories:</span>
                  {detailStore.catNames.map((cn, idx) => (
                    <span key={idx} className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[11px] font-bold">{cn}</span>
                  ))}
                </div>
              )}

              <div className="border border-ink/10 rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-ink/5 font-bold text-ink/70 uppercase text-[10px]">
                    <tr>
                      <th className="p-2.5">Product</th>
                      <th className="p-2.5 text-right">Price</th>
                      <th className="p-2.5 text-right">Stock Qty</th>
                      <th className="p-2.5 text-right">Inventory Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {detailStore.metrics.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2.5 font-semibold text-ink">{r.name} <span className="text-ink/40 font-normal">({r.unit})</span></td>
                        <td className="p-2.5 text-right">₹{r.price.toFixed(0)}</td>
                        <td className="p-2.5 text-right font-bold">{r.qty}</td>
                        <td className="p-2.5 text-right font-bold text-blue-700">₹{r.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</td>
                      </tr>
                    ))}
                    {detailStore.metrics.rows.length === 0 && (
                      <tr><td colSpan={4} className="p-6 text-center text-ink/40">No inventory items added by this vendor yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
