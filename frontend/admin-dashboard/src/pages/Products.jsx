import React, { useEffect, useState } from 'react'
import { api } from '../lib/api.js'

export default function Products() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState({ name: '', category_id: '', unit: '1 pc', mrp: '', selling_price: '', description: '' })
  const [error, setError] = useState(null)

  async function load() {
    try {
      setProducts(await api.products())
      setCategories(await api.categories())
    } catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [])

  async function submit(e) {
    e.preventDefault()
    try {
      await api.createProduct({ ...form, mrp: parseFloat(form.mrp), selling_price: parseFloat(form.selling_price) })
      setForm({ name: '', category_id: '', unit: '1 pc', mrp: '', selling_price: '', description: '' })
      load()
    } catch (e2) { setError(e2.message) }
  }

  async function remove(id) {
    try { await api.deleteProduct(id); load() } catch (e) { setError(e.message) }
  }

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Products</h2>
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      <form onSubmit={submit} className="bg-white rounded-xl border border-ink/10 p-4 mb-6 grid grid-cols-2 md:grid-cols-3 gap-3">
        <input required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm">
          <option value="">Category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input placeholder="Unit (e.g. 500 g)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <input required type="number" step="0.01" placeholder="MRP" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <input required type="number" step="0.01" placeholder="Selling price" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <button className="bg-mango text-forest font-semibold rounded-lg px-4 py-2 text-sm">Add Product</button>
      </form>

      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left"><tr><th className="p-3">Name</th><th className="p-3">Unit</th><th className="p-3">MRP</th><th className="p-3">Price</th><th className="p-3"></th></tr></thead>
          <tbody className="divide-y">
            {products.map((p) => (
              <tr key={p.id}>
                <td className="p-3">{p.name}</td>
                <td className="p-3 text-ink/60">{p.unit}</td>
                <td className="p-3 text-ink/40 line-through">₹{p.mrp}</td>
                <td className="p-3 font-semibold">₹{p.selling_price}</td>
                <td className="p-3"><button onClick={() => remove(p.id)} className="text-xs text-danger underline">Remove</button></td>
              </tr>
            ))}
            {products.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-ink/40">No products yet — add categories first, then products.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
