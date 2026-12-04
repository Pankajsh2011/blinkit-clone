import React, { useEffect, useState } from 'react'
import { getCategories, getProducts, createCategory, updateCategory, deleteCategory } from '../lib/api.js'

export default function Categories() {
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [form, setForm] = useState({ name: '', display_order: 1, gstPercent: 0 })
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState(null)

  async function load() {
    try {
      const cats = await getCategories()
      const prods = await getProducts()
      setCategories(cats)
      setProducts(prods)
    } catch (e) { setError(e.message) }
  }

  useEffect(() => { load() }, [])

  function startEdit(c) {
    setEditingId(c.id)
    setForm({ 
      name: c.name, 
      display_order: c.displayOrder || c.display_order || 1,
      gstPercent: c.gstPercent !== undefined ? c.gstPercent : 0
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm({ name: '', display_order: 1, gstPercent: 0 })
  }

  async function submit(e) {
    e.preventDefault()
    setError(null)
    try {
      const payload = {
        name: form.name.trim(),
        display_order: parseInt(form.display_order, 10),
        gstPercent: parseFloat(form.gstPercent ?? 0)
      }
      if (editingId) {
        await updateCategory(editingId, payload)
        cancelEdit()
      } else {
        await createCategory(payload)
        setForm({ name: '', display_order: 1, gstPercent: 0 })
      }
      load()
    } catch (e2) { setError(e2.message) }
  }

  async function handleToggleActive(c) {
    try {
      await updateCategory(c.id, {
        name: c.name,
        display_order: c.displayOrder || c.display_order || 1,
        gstPercent: c.gstPercent !== undefined ? c.gstPercent : 0,
        isActive: c.isActive === false ? true : false
      })
      load()
    } catch (e) { setError(e.message) }
  }

  async function handleOrderChange(c, delta) {
    const currentOrder = parseInt(c.displayOrder || c.display_order || 1, 10)
    const newOrder = Math.max(1, currentOrder + delta)
    try {
      await updateCategory(c.id, {
        name: c.name,
        display_order: newOrder,
        gstPercent: c.gstPercent !== undefined ? c.gstPercent : 0,
        isActive: c.isActive !== false
      })
      load()
    } catch (e) { setError(e.message) }
  }

  async function handleRemove(id) {
    if (!window.confirm('Delete this category? Products in this category will remain available.')) return
    try {
      await deleteCategory(id)
      load()
    } catch (e) { setError(e.message) }
  }

  // Calculate Product Count per category
  function getCategoryProductCount(catId) {
    return products.filter(p => (p.categoryId || p.category_id) === catId).length
  }

  const activeCategoriesCount = categories.filter(c => c.isActive !== false).length

  return (
    <div className="space-y-4">
      {/* Category Stats Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-ink/50 font-bold uppercase">Total Categories</p>
          <p className="text-xl font-bold text-ink mt-0.5">{categories.length}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-green-700 font-bold uppercase">Active Categories</p>
          <p className="text-xl font-bold text-green-700 mt-0.5">{activeCategoriesCount}</p>
        </div>
      </div>

      <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold">{editingId ? 'Edit Category' : 'Categories Management'}</h2>
        <div className="flex gap-2">
          <button 
            onClick={async () => {
              const defaultCategories = [
                { name: 'Vegetables & Fruits', gst: 0 },
                { name: 'Dairy & Breakfast', gst: 5 },
                { name: 'Atta, Rice & Dal', gst: 0 },
                { name: 'Dry Fruits, Masala & Oil', gst: 5 },
                { name: 'Munchies & Snacks', gst: 12 },
                { name: 'Cold Drinks & Juices', gst: 18 },
                { name: 'Instant & Frozen Food', gst: 12 },
                { name: 'Tea, Coffee & Health Drinks', gst: 5 },
                { name: 'Bakery & Biscuits', gst: 12 },
                { name: 'Sweet Tooth', gst: 12 },
                { name: 'Chicken, Meat & Fish', gst: 0 },
                { name: 'Sauces & Spreads', gst: 12 },
                { name: 'Cleaning Essentials', gst: 18 },
                { name: 'Home & Office', gst: 18 },
                { name: 'Personal Care', gst: 18 },
                { name: 'Ice Creams & Much More', gst: 18 },
                { name: 'Baby Care', gst: 12 },
                { name: 'Pharma & Wellness', gst: 12 },
                { name: 'Organic & Healthy Living', gst: 5 },
                { name: 'Pet Care', gst: 18 }
              ];
              if(!confirm('Seed Quick Commerce categories with automatic GST tax rates?')) return;
              try {
                for(let i=0; i<defaultCategories.length; i++) {
                  await createCategory({ 
                    name: defaultCategories[i].name, 
                    display_order: i+1,
                    gstPercent: defaultCategories[i].gst
                  });
                }
                load();
                alert('Categories with GST slabs created successfully!');
              } catch(e) { alert(e.message); }
            }} 
            className="text-xs bg-purple-100 text-purple-700 font-bold px-3 py-1 rounded border border-purple-300"
          >
            ⚡ Auto-Seed Categories with GST Slabs
          </button>
          {editingId && (
            <button onClick={cancelEdit} className="text-xs text-forest font-semibold underline">
              + Add New Category
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {/* Add / Edit Form */}
      <form onSubmit={submit} className="bg-white rounded-xl border border-ink/10 p-4 flex flex-wrap gap-3 items-center shadow-sm">
        <input required placeholder="Category Name (e.g. Dairy & Eggs)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm flex-1 min-w-[200px]" />
        
        {/* GST Rate Selection */}
        <div className="flex items-center gap-1.5 border border-ink/20 rounded-lg p-1.5 bg-slate-50">
          <label className="text-[11px] font-bold text-ink/70 whitespace-nowrap">GST Tax:</label>
          <select
            value={form.gstPercent}
            onChange={(e) => setForm({ ...form, gstPercent: e.target.value })}
            className="text-xs font-bold text-forest bg-transparent outline-none cursor-pointer"
          >
            <option value="0">0% (Exempt: Veg/Milk/Dal)</option>
            <option value="5">5% (Basic: Oil/Atta/Dairy)</option>
            <option value="12">12% (Packaged Food/Snacks)</option>
            <option value="18">18% (Standard: Beverages)</option>
            <option value="28">28% (Luxury)</option>
          </select>
        </div>

        <input required type="number" placeholder="Order" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm w-20" title="Display Order" />
        
        <button className="bg-mango text-forest font-bold rounded-lg px-4 py-2 text-sm hover:opacity-90">
          {editingId ? 'Save Changes' : '+ Add Category'}
        </button>
        {editingId && (
          <button type="button" onClick={cancelEdit} className="border border-ink/20 rounded-lg px-3 py-2 text-sm">
            Cancel
          </button>
        )}
      </form>

      {/* Categories Table */}
      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left">
            <tr>
              <th className="p-3">Category Name</th>
              <th className="p-3">GST Slab Rate</th>
              <th className="p-3">Assigned Products</th>
              <th className="p-3">Display Order</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {categories.map((c) => {
              const count = getCategoryProductCount(c.id)
              const isActive = c.isActive !== false
              const orderVal = c.displayOrder || c.display_order || 1
              const gst = c.gstPercent !== undefined ? Number(c.gstPercent) : 0

              return (
                <tr key={c.id} className={!isActive ? 'bg-slate-50 opacity-60' : ''}>
                  <td className="p-3 font-semibold text-ink">{c.name}</td>
                  <td className="p-3 text-xs">
                    <span className={`font-bold px-2 py-0.5 rounded-full border text-[11px] ${
                      gst === 0 
                        ? 'bg-slate-100 text-ink/70 border-ink/15'
                        : gst === 5 
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : gst === 12
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-purple-50 text-purple-700 border-purple-200'
                    }`}>
                      {gst}% GST
                    </span>
                  </td>
                  <td className="p-3 text-xs">
                    <span className="bg-forest/10 text-forest font-bold px-2.5 py-0.5 rounded-full">
                      📦 {count} Products
                    </span>
                  </td>
                  <td className="p-3 text-xs">
                    <div className="flex items-center gap-1 font-mono font-bold">
                      <button onClick={() => handleOrderChange(c, -1)} className="px-1.5 py-0.5 border rounded bg-slate-100 hover:bg-slate-200">▲</button>
                      <span className="w-6 text-center">{orderVal}</span>
                      <button onClick={() => handleOrderChange(c, 1)} className="px-1.5 py-0.5 border rounded bg-slate-100 hover:bg-slate-200">▼</button>
                    </div>
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => handleToggleActive(c)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${isActive ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}
                    >
                      {isActive ? '🟢 Active' : '⚪ Disabled'}
                    </button>
                  </td>
                  <td className="p-3 text-right space-x-2">
                    <button onClick={() => startEdit(c)} className="bg-forest text-cream font-medium px-3 py-1 rounded-md text-xs hover:bg-forest-light">
                      ✏️ Edit
                    </button>
                    <button onClick={() => handleRemove(c.id)} className="bg-red-100 text-red-700 font-medium px-3 py-1 rounded-md text-xs hover:bg-red-200">
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              )
            })}
            {categories.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-ink/40">
                  No categories added yet. Create your first category above!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

