import React, { useEffect, useState, useRef } from 'react'
import { getProducts, getCategories, createProduct, updateProduct, deleteProduct, toggleProductActive, uploadProductImage } from '../lib/api.js'
import Papa from 'papaparse'

export default function Products({ user }) {
  const isVendor = user?.role === 'vendor'
  const vendorStoreId = user?.vendorStoreId || user?.storeId

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [selectedCat, setSelectedCat] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  
  const [form, setForm] = useState({
    name: '',
    category_id: '',
    unit: '1 pc',
    mrp: '',
    selling_price: '',
    description: '',
    image_url: '',
    allowCutting: false,
    cuttingPrice: '10',
    variants: [],
    isFoodItem: false,
    prepTimeMins: '15',
    addonsText: ''
  })
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState(null)
  const [uploading, setUploading] = useState(false)
  
  const fileInputRef = useRef(null)
  const [bulkLoading, setBulkLoading] = useState(false)

  async function load() {
    try {
      setProducts(await getProducts())
      setCategories(await getCategories())
    } catch (e) { setError(e.message) }
  }

  useEffect(() => { load() }, [])

  async function handleImageUpload(e) {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const cloudUrl = await Promise.race([
        uploadProductImage(file),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Image upload timed out. Check your internet connection and retry.')), 15000))
      ])
      if (cloudUrl) {
        setForm((prev) => ({ ...prev, image_url: cloudUrl }))
      }
    } catch (err) {
      setError(err.message || 'Failed to upload product image.')
    } finally {
      setUploading(false)
    }
  }

  function startEdit(p) {
    setEditingId(p.id)
    setForm({
      name: p.name || '',
      category_id: p.categoryId || p.category_id || '',
      unit: p.unit || '1 pc',
      mrp: p.mrp || '',
      selling_price: p.sellingPrice || p.selling_price || '',
      description: p.description || '',
      image_url: p.imageUrl || p.image_url || '',
      allowCutting: p.allowCutting || false,
      cuttingPrice: p.cuttingPrice !== undefined && p.cuttingPrice !== null ? String(p.cuttingPrice) : '10',
      variants: p.variants || []
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm({
      name: '',
      category_id: '',
      unit: '1 pc',
      mrp: '',
      selling_price: '',
      description: '',
      image_url: '',
      allowCutting: false,
      cuttingPrice: '10',
      variants: [],
      isFoodItem: false,
      prepTimeMins: '15',
      addonsText: ''
    })
  }

  async function handleToggleStatus(p) {
    try {
      await toggleProductActive(p.id, p.isActive !== false)
      load()
    } catch (e) { setError(e.message) }
  }

  async function submit(e) {
    e.preventDefault()
    setError(null)
    try {
      const cleanVariants = (form.variants || [])
        .filter(v => v.unit && v.price)
        .map(v => ({
          unit: v.unit.trim(),
          mrp: parseFloat(v.mrp) || parseFloat(v.price),
          price: parseFloat(v.price)
        }))

      const parsedCutPrice = form.allowCutting
        ? (form.cuttingPrice !== '' && form.cuttingPrice !== undefined && !isNaN(Number(form.cuttingPrice))
            ? Math.max(0, parseFloat(form.cuttingPrice))
            : 10)
        : null

      const parsedAddons = String(form.addonsText || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .map(entry => {
          const [aName, aPrice] = entry.split(':')
          return { name: (aName || '').trim(), price: Math.max(0, parseFloat(aPrice || 0) || 0) }
        })
        .filter(a => a.name)

      const payload = {
        ...form,
        mrp: parseFloat(form.mrp),
        selling_price: parseFloat(form.selling_price),
        allowCutting: !!form.allowCutting,
        cuttingPrice: parsedCutPrice,
        variants: cleanVariants,
        isFoodItem: !!form.isFoodItem,
        prepTimeMins: form.isFoodItem ? (parseInt(form.prepTimeMins || '15', 10) || 15) : null,
        addons: form.isFoodItem ? parsedAddons : [],
        ...(isVendor && vendorStoreId ? { storeId: vendorStoreId, storeName: user?.storeName || 'Vendor' } : {})
      }

      if (editingId) {
        await updateProduct(editingId, payload)
        cancelEdit()
      } else {
        await createProduct(payload)
        cancelEdit()
      }
      load()
    } catch (e2) { setError(e2.message) }
  }

  async function remove(id) {
    if (!window.confirm('Delete this product permanently?')) return
    try { await deleteProduct(id); load() } catch (e) { setError(e.message) }
  }

  function downloadCSVTemplate() {
    const csv = Papa.unparse([{
      name: "Example Apple",
      category_name: categories[0]?.name || "Fruits",
      unit: "1 kg",
      mrp: 150,
      selling_price: 120,
      description: "Fresh red apples",
      image_url: "https://example.com/apple.jpg"
    }])
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'freshtokry_bulk_template.csv'
    a.click()
  }

  async function handleBulkUpload(e) {
    const file = e.target.files[0]
    if (!file) return
    setBulkLoading(true)
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const validRows = results.data.filter((row) => row.name && row.selling_price)
        let count = 0
        const BATCH_SIZE = 10
        for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
          const chunk = validRows.slice(i, i + BATCH_SIZE)
          const settled = await Promise.allSettled(
            chunk.map((row) => {
              let catId = ''
              if (row.category_name) {
                const c = categories.find((cat) => cat.name.toLowerCase() === row.category_name.toLowerCase())
                if (c) catId = c.id
              }
              return createProduct({
                name: row.name,
                category_id: catId,
                unit: row.unit || '1 pc',
                mrp: parseFloat(row.mrp) || parseFloat(row.selling_price),
                selling_price: parseFloat(row.selling_price),
                description: row.description || '',
                image_url: row.image_url || '',
                ...(isVendor && vendorStoreId ? { storeId: vendorStoreId } : {})
              })
            })
          )
          count += settled.filter((r) => r.status === 'fulfilled').length
        }
        alert(`Successfully uploaded ${count} products!`)
        load()
        setBulkLoading(false)
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    })
  }

  async function handleBulkDelete() {
    if (!window.confirm("WARNING: Are you sure you want to delete ALL products? This cannot be undone!")) return
    const pwd = window.prompt("Type 'DELETE ALL' to confirm:")
    if (pwd !== 'DELETE ALL') return
    
    setBulkLoading(true)
    try {
       for (const p of products) {
         await deleteProduct(p.id)
       }
       alert("All products deleted!")
       load()
    } catch (err) {
       alert(err.message)
    }
    setBulkLoading(false)
  }

  // Scope products strictly for vendor (never leak other vendors' or unowned products)
  const scopedProducts = isVendor
    ? products.filter((p) => p.storeId === vendorStoreId)
    : products

  // Filtered Products
  const filteredProducts = scopedProducts.filter((p) => {
    const matchesSearch = !search || p.name.toLowerCase().includes(search.toLowerCase())
    const matchesCat = !selectedCat || (p.categoryId || p.category_id) === selectedCat
    const matchesStatus = statusFilter === 'ALL' || (statusFilter === 'ACTIVE' ? p.isActive !== false : p.isActive === false)
    return matchesSearch && matchesCat && matchesStatus
  })

  // Stats
  const activeCount = scopedProducts.filter(p => p.isActive !== false).length
  const inactiveCount = scopedProducts.filter(p => p.isActive === false).length

  return (
    <div className="space-y-4 relative">
      {bulkLoading && (
        <div className="absolute inset-0 bg-white/70 z-50 flex items-center justify-center rounded-xl">
          <p className="font-bold text-lg animate-pulse">Processing Bulk Action...</p>
        </div>
      )}
      
      {/* Stats Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-ink/50 font-bold uppercase">Total Products</p>
          <p className="text-xl font-bold text-ink mt-0.5">{scopedProducts.length}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-green-700 font-bold uppercase">Active Catalog</p>
          <p className="text-xl font-bold text-green-700 mt-0.5">{activeCount}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-slate-500 font-bold uppercase">Disabled Items</p>
          <p className="text-xl font-bold text-slate-600 mt-0.5">{inactiveCount}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <h2 className="text-xl font-bold">{editingId ? 'Edit Product Details' : 'Products Catalog Management'}</h2>
        
        {!editingId && (
          <div className="flex flex-wrap gap-2">
            <button onClick={downloadCSVTemplate} className="text-xs border border-ink/20 px-3 py-1.5 rounded bg-white hover:bg-slate-50">
              ⬇️ CSV Template
            </button>
            <label className="text-xs bg-forest text-cream font-bold px-3 py-1.5 rounded cursor-pointer hover:bg-forest-light">
              ⬆️ Bulk Upload CSV
              <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleBulkUpload} />
            </label>
            <button onClick={handleBulkDelete} className="text-xs bg-red-100 text-red-700 font-bold px-3 py-1.5 rounded hover:bg-red-200">
              🗑️ Delete ALL
            </button>
          </div>
        )}

        {editingId && (
          <button onClick={cancelEdit} className="text-xs text-forest font-bold underline">
            + Add New Product Instead
          </button>
        )}
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {/* Product Form */}
      <form onSubmit={submit} className="bg-white rounded-xl border border-ink/10 p-4 grid grid-cols-2 md:grid-cols-3 gap-3 shadow-sm">
        <input required placeholder="Product Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm bg-white">
          <option value="">Select Category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="flex flex-col gap-1.5 md:col-span-1">
          <label className="text-[11px] font-bold text-ink/70">Unit & Weight Selection *</label>
          <div className="flex gap-1.5">
            <input 
              placeholder="Qty (e.g. 500, 1)" 
              value={form.unitQty !== undefined ? form.unitQty : (form.unit.match(/^[\d\.]+/)?.[0] || '1')} 
              onChange={(e) => {
                const qty = e.target.value;
                const unitType = form.unitType || (form.unit.replace(/^[\d\.\s]+/, '') || 'pc');
                setForm({ ...form, unitQty: qty, unitType: unitType, unit: `${qty} ${unitType}`.trim() });
              }} 
              className="border border-ink/20 rounded-lg p-2 text-sm w-24 bg-white" 
            />
            <select 
              value={form.unitType || (form.unit.replace(/^[\d\.\s]+/, '') || 'pc')} 
              onChange={(e) => {
                const unitType = e.target.value;
                const qty = form.unitQty !== undefined ? form.unitQty : (form.unit.match(/^[\d\.]+/)?.[0] || '1');
                setForm({ ...form, unitType: unitType, unitQty: qty, unit: `${qty} ${unitType}`.trim() });
              }} 
              className="border border-ink/20 rounded-lg p-2 text-sm bg-white flex-1 font-semibold"
            >
              <optgroup label="Weight (Vegi & Fruits)">
                <option value="g">Gram (g)</option>
                <option value="kg">Kilogram (kg)</option>
              </optgroup>
              <optgroup label="Count & Packs">
                <option value="pc">Piece (pc)</option>
                <option value="pack">Pack (pkt)</option>
                <option value="bunch">Bunch (guccha)</option>
                <option value="dozen">Dozen (12 pcs)</option>
              </optgroup>
              <optgroup label="Liquids / Dairy">
                <option value="L">Litre (L)</option>
                <option value="ml">Millilitre (ml)</option>
              </optgroup>
            </select>
          </div>
          
          {/* Quick preset chips */}
          <div className="flex flex-wrap gap-1 mt-0.5">
            {[
              { label: '250 g', q: '250', u: 'g' },
              { label: '500 g', q: '500', u: 'g' },
              { label: '1 kg', q: '1', u: 'kg' },
              { label: '2 kg', q: '2', u: 'kg' },
              { label: '1 pc', q: '1', u: 'pc' },
              { label: '1 pack', q: '1', u: 'pack' },
              { label: '1 L', q: '1', u: 'L' },
            ].map(preset => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setForm({ ...form, unitQty: preset.q, unitType: preset.u, unit: `${preset.q} ${preset.u}` })}
                className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                  form.unit === `${preset.q} ${preset.u}` 
                    ? 'bg-forest text-cream font-bold border-forest' 
                    : 'bg-slate-50 hover:bg-slate-100 text-ink/70 border-ink/15'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-ink/70">MRP (Original Price ₹) *</label>
          <input required type="number" step="0.01" placeholder="MRP (₹)" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between items-center">
            <label className="text-[11px] font-bold text-forest">Selling Price (Offer Price ₹) *</label>
            {form.selling_price && form.unit && (
              <span className="text-[10px] text-green-700 font-bold bg-green-50 px-1.5 py-0.5 rounded">
                ₹{form.selling_price} / {form.unit}
              </span>
            )}
          </div>
          <input required type="number" step="0.01" placeholder="Selling Price (₹)" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm font-bold text-forest" />
          
          {/* Helpful equivalent rate calculation */}
          {form.selling_price && (
            <p className="text-[10px] text-ink/60">
              {form.unit?.endsWith('g') && !form.unit?.endsWith('kg') && Number(form.unit.replace(/[^0-9]/g, '')) > 0 ? (
                <>Rate: ₹{((Number(form.selling_price) / Number(form.unit.replace(/[^0-9]/g, ''))) * 1000).toFixed(0)} / 1 kg</>
              ) : form.unit?.endsWith('kg') && Number(form.unit.replace(/[^0-9]/g, '')) > 0 ? (
                <>Rate: ₹{(Number(form.selling_price) / (Number(form.unit.replace(/[^0-9]/g, '')) * 4)).toFixed(0)} / 250 g</>
              ) : (
                <>Unit: {form.unit || '1 pc'}</>
              )}
            </p>
          )}
        </div>
        
        <div className="flex flex-col gap-1 md:col-span-1">
          <label className="text-[11px] font-bold text-ink/70">Product Photo</label>
          <div className="flex gap-2 items-center border border-ink/20 rounded-lg p-1.5 text-sm bg-white">
            <input type="file" onChange={handleImageUpload} className="w-full text-xs" accept="image/*" />
            {uploading && <span className="text-xs text-mango font-bold animate-pulse">Uploading...</span>}
          </div>
        </div>

        {form.image_url && (
          <div className="flex items-center gap-2 md:col-span-1 pt-4">
            <img src={form.image_url} alt="Preview" className="w-10 h-10 object-cover rounded-lg border border-ink/20" />
            <span className="text-xs text-green-600 font-bold">Image Ready ✓</span>
          </div>
        )}

        <textarea placeholder="Description (Optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm md:col-span-2" rows="1" />

        {/* 🌟 Multi-Unit Pack Variants (g / kg / pc Selection for Customers) */}
        <div className="col-span-full border-t border-ink/10 pt-3 space-y-2 bg-slate-50/70 p-3 rounded-xl border border-ink/5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-ink flex items-center gap-1.5">
                <span>⚖️</span> Multi-Unit Pack Sizes (g / kg / pc Options for Customers)
              </h4>
              <p className="text-[11px] text-ink/60">
                Customer app me product card par multiple sizes dikhane ke liye yahan options add karein (jaise: 250 g, 500 g, 1 kg, ya 1 pc).
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const baseP = parseFloat(form.selling_price) || 40;
                  const baseM = parseFloat(form.mrp) || baseP * 1.2;
                  setForm({
                    ...form,
                    variants: [
                      { unit: '250 g', mrp: Math.round(baseM * 0.55), price: Math.round(baseP * 0.5) },
                      { unit: '500 g', mrp: Math.round(baseM * 1.0), price: Math.round(baseP * 0.95) },
                      { unit: '1 kg', mrp: Math.round(baseM * 2.0), price: Math.round(baseP * 1.8) }
                    ]
                  });
                }}
                className="text-[10px] bg-white border border-ink/20 hover:bg-slate-100 text-ink/80 px-2.5 py-1 rounded font-bold transition-colors"
              >
                ⚡ Auto 250g / 500g / 1kg
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm({
                    ...form,
                    variants: [...(form.variants || []), { unit: '1 pc', mrp: form.mrp || '', price: form.selling_price || '' }]
                  });
                }}
                className="text-[10px] bg-forest text-cream px-2.5 py-1 rounded font-bold hover:bg-forest-light transition-colors"
              >
                + Add Variant Option
              </button>
            </div>
          </div>

          {form.variants && form.variants.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
              {form.variants.map((v, idx) => (
                <div key={idx} className="bg-white p-2 rounded-lg border border-ink/15 flex items-center gap-1.5 text-xs shadow-2xs">
                  <div className="flex-1">
                    <label className="text-[9px] font-bold text-ink/50 uppercase block">Unit/Weight</label>
                    <input
                      placeholder="e.g. 250 g, 1 kg"
                      value={v.unit}
                      onChange={(e) => {
                        const updated = [...form.variants];
                        updated[idx].unit = e.target.value;
                        setForm({ ...form, variants: updated });
                      }}
                      className="w-full border border-ink/20 rounded p-1 text-xs font-semibold"
                    />
                  </div>
                  <div className="w-16">
                    <label className="text-[9px] font-bold text-ink/50 uppercase block">MRP (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="₹"
                      value={v.mrp}
                      onChange={(e) => {
                        const updated = [...form.variants];
                        updated[idx].mrp = e.target.value;
                        setForm({ ...form, variants: updated });
                      }}
                      className="w-full border border-ink/20 rounded p-1 text-xs"
                    />
                  </div>
                  <div className="w-16">
                    <label className="text-[9px] font-bold text-forest uppercase block">Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="₹"
                      value={v.price}
                      onChange={(e) => {
                        const updated = [...form.variants];
                        updated[idx].price = e.target.value;
                        setForm({ ...form, variants: updated });
                      }}
                      className="w-full border border-ink/20 rounded p-1 text-xs font-bold text-forest"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({ ...form, variants: form.variants.filter((_, i) => i !== idx) });
                    }}
                    className="text-red-500 hover:text-red-700 font-bold px-1 mt-3"
                    title="Remove variant"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-ink/40 italic">
              Koi additional variant nahi joda gaya hai. Product basic unit ({form.unit || '1 pc'} @ ₹{form.selling_price || 0}) par bikega.
            </p>
          )}

          {/* 🍽️ Food / Restaurant Item Option */}
          <div className="pt-2 border-t border-ink/10 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="isFoodItem"
                checked={!!form.isFoodItem}
                onChange={(e) => setForm({ ...form, isFoodItem: e.target.checked })}
                className="w-4 h-4 rounded text-orange-600 accent-orange-600 cursor-pointer"
              />
              <label htmlFor="isFoodItem" className="text-xs font-bold text-ink cursor-pointer flex items-center gap-1.5">
                <span>🍽️ Food / Restaurant Menu Item</span>
                <span className="text-[10px] text-orange-800 bg-orange-100 font-semibold px-2 py-0.5 rounded-full">
                  Half/Full Portions + Add-ons + Prep Time
                </span>
              </label>
            </div>
            {form.isFoodItem && (
              <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="font-bold text-orange-950 block mb-1">Prep Time (mins)</label>
                  <input
                    type="number"
                    min="5"
                    value={form.prepTimeMins}
                    onChange={(e) => setForm({ ...form, prepTimeMins: e.target.value })}
                    className="w-full border border-orange-300 rounded-lg p-1.5 bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-orange-950 block mb-1">Add-ons (Name:Price, comma separated)</label>
                  <input
                    placeholder="e.g. Extra Cheese:30, Extra Butter:20, Spicy Dip:15"
                    value={form.addonsText}
                    onChange={(e) => setForm({ ...form, addonsText: e.target.value })}
                    className="w-full border border-orange-300 rounded-lg p-1.5 bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={() => {
                      const base = parseFloat(form.selling_price) || 100
                      setForm({
                        ...form,
                        variants: [
                          { unit: 'Half', mrp: String(Math.round(base * 1.15)), price: String(base) },
                          { unit: 'Full', mrp: String(Math.round(base * 2)), price: String(Math.round(base * 1.8)) }
                        ]
                      })
                    }}
                    className="text-[11px] bg-orange-600 text-white font-bold px-3 py-1 rounded-lg hover:bg-orange-700"
                  >
                    + Auto-Add Half / Full Portions
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ✂️ On-Demand Custom Vegetable Cutting Checkbox */}
          <div className="flex items-center gap-2 pt-2 border-t border-ink/10">
            <input
              type="checkbox"
              id="allowCutting"
              checked={!!form.allowCutting}
              onChange={(e) => setForm({ ...form, allowCutting: e.target.checked })}
              className="w-4 h-4 rounded text-forest accent-forest cursor-pointer"
            />
            <label htmlFor="allowCutting" className="text-xs font-bold text-ink cursor-pointer flex items-center gap-1.5">
              <span>🔪 Allow On-Demand Custom Vegetable Cutting</span>
              <span className="text-[10px] text-emerald-800 bg-emerald-100 font-semibold px-2 py-0.5 rounded-full">
                Customer app me Chopped / Sliced / Diced / Peeled option show hoga
              </span>
            </label>
          </div>

          {/* 🔪 Manual Chopped / Cutting Payment Control */}
          {form.allowCutting && (
            <div className="mt-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <span>💵 Chopped / Cutting Extra Charge (₹)</span>
                    <span className="text-[10px] text-emerald-800 bg-white border border-emerald-300 font-bold px-2 py-0.5 rounded-full">
                      Admin Custom Price
                    </span>
                  </label>
                  <p className="text-[11px] text-emerald-800/80 mt-0.5">
                    Admin apni marzi se Chopped/Cutting ka rate set karein. Customer ke bill me ye amount add hogi.
                  </p>
                </div>
                
                {/* Manual Price Input */}
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-emerald-800">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="10"
                    value={form.cuttingPrice !== undefined ? form.cuttingPrice : '10'}
                    onChange={(e) => setForm({ ...form, cuttingPrice: e.target.value })}
                    className="w-24 px-2.5 py-1.5 border-2 border-emerald-500 rounded-lg text-sm font-extrabold text-forest bg-white focus:outline-emerald-600 shadow-2xs"
                  />
                </div>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-emerald-200/60">
                <span className="text-[10px] font-bold text-emerald-900/70 mr-1">Quick Select:</span>
                {[
                  { label: 'Free (₹0)', val: '0' },
                  { label: '₹5', val: '5' },
                  { label: '₹10 (Default)', val: '10' },
                  { label: '₹15', val: '15' },
                  { label: '₹20', val: '20' },
                  { label: '₹25', val: '25' }
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setForm({ ...form, cuttingPrice: preset.val })}
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-md border transition-all ${
                      String(form.cuttingPrice) === preset.val
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                        : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-100/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-3 flex gap-2">
          <button disabled={uploading} className="bg-mango text-forest font-bold rounded-lg px-4 py-2.5 text-sm flex-1 disabled:opacity-50 hover:opacity-90 shadow-sm">
            {editingId ? 'Save Changes' : '+ Add Product to Catalog'}
          </button>
          {editingId && (
            <button type="button" onClick={cancelEdit} className="border border-ink/20 rounded-lg px-4 py-2 text-sm">
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Advanced Filters Bar */}
      <div className="bg-white p-3 rounded-xl border border-ink/10 flex flex-col md:flex-row gap-3 justify-between items-center shadow-sm">
        <input
          placeholder="🔍 Search product name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-ink/20 rounded-lg px-3 py-1.5 text-xs w-full md:w-64"
        />
        <div className="flex gap-2 w-full md:w-auto">
          <select
            value={selectedCat}
            onChange={(e) => setSelectedCat(e.target.value)}
            className="border border-ink/20 rounded-lg px-2.5 py-1.5 text-xs bg-white flex-1 md:flex-initial"
          >
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-ink/20 rounded-lg px-2.5 py-1.5 text-xs bg-white flex-1 md:flex-initial"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">🟢 Active Only</option>
            <option value="INACTIVE">⚪ Disabled Only</option>
          </select>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left">
            <tr>
              <th className="p-3 w-12">Image</th>
              <th className="p-3">Product Name</th>
              <th className="p-3">Category</th>
              <th className="p-3">MRP & Price</th>
              <th className="p-3">Discount</th>
              <th className="p-3">Active Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filteredProducts.map((p) => {
              const price = p.sellingPrice || p.selling_price || 0
              const mrp = p.mrp || 0
              const discount = mrp > price && mrp > 0 ? Math.round(100 * (mrp - price) / mrp) : 0
              const catName = categories.find(c => c.id === (p.categoryId || p.category_id))?.name || 'Uncategorized'
              const isActive = p.isActive !== false

              return (
                <tr key={p.id} className={!isActive ? 'bg-slate-50 opacity-60' : ''}>
                  <td className="p-3">
                    {p.imageUrl || p.image_url ? (
                      <img src={p.imageUrl || p.image_url} alt="" className="w-9 h-9 object-cover rounded-md border" />
                    ) : (
                      <div className="w-9 h-9 bg-slate-100 rounded-md flex items-center justify-center text-lg">🛒</div>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-ink">{p.name}</div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span className="text-xs text-ink/60 bg-slate-100 px-1.5 py-0.2 rounded font-medium">
                        {p.variants && p.variants.length > 0 ? `${p.variants.length} sizes (${p.variants.map(v => v.unit).join(', ')})` : (p.unit || '1 pc')}
                      </span>
                      {p.allowCutting && (
                        <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.2 rounded font-semibold">
                          🔪 Chopped: {Number(p.cuttingPrice) === 0 ? 'Free (₹0)' : `+₹${p.cuttingPrice !== undefined && p.cuttingPrice !== null ? p.cuttingPrice : 10}`}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3 text-xs">
                    <span className="bg-forest/10 text-forest px-2 py-0.5 rounded-full font-semibold">{catName}</span>
                  </td>
                  <td className="p-3 text-xs">
                    <span className="font-bold text-ink">₹{price}</span>
                    {mrp > price && <span className="text-ink/40 line-through ml-1.5">₹{mrp}</span>}
                  </td>
                  <td className="p-3 text-xs">
                    {discount > 0 ? (
                      <span className="bg-mango/20 text-forest font-bold px-2 py-0.5 rounded-full">{discount}% OFF</span>
                    ) : (
                      <span className="text-ink/30">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => handleToggleStatus(p)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${isActive ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}
                    >
                      {isActive ? '🟢 Active' : '⚪ Disabled'}
                    </button>
                  </td>
                  <td className="p-3 text-right space-x-2">
                    <button onClick={() => startEdit(p)} className="bg-forest text-cream font-medium px-3 py-1 rounded-md text-xs hover:bg-forest-light">
                      ✏️ Edit
                    </button>
                    <button onClick={() => remove(p.id)} className="bg-red-100 text-red-700 font-medium px-3 py-1 rounded-md text-xs hover:bg-red-200">
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              )
            })}
            {filteredProducts.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-ink/40">
                  No products found matching your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
