import React, { useState } from 'react'
import { api } from '../lib/api.js'

export default function Inventory() {
  const [storeId, setStoreId] = useState('')
  const [stock, setStock] = useState([])
  const [form, setForm] = useState({ product_id: '', quantity: '', reorder_threshold: '10' })
  const [error, setError] = useState(null)

  async function load() {
    if (!storeId) return
    try { setStock(await api.stock(storeId)) } catch (e) { setError(e.message) }
  }

  async function submit(e) {
    e.preventDefault()
    try {
      await api.upsertStock({
        dark_store_id: storeId,
        product_id: form.product_id,
        quantity: parseInt(form.quantity, 10),
        reorder_threshold: parseInt(form.reorder_threshold, 10),
      })
      setForm({ product_id: '', quantity: '', reorder_threshold: '10' })
      load()
    } catch (e2) { setError(e2.message) }
  }

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Inventory</h2>
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      <div className="flex gap-2 mb-4">
        <input placeholder="Dark store ID" value={storeId} onChange={(e) => setStoreId(e.target.value)} className="border border-ink/20 rounded-lg p-2 text-sm flex-1" />
        <button onClick={load} className="bg-forest text-cream rounded-lg px-4 py-2 text-sm">Load stock</button>
      </div>

      <form onSubmit={submit} className="bg-white rounded-xl border border-ink/10 p-4 mb-6 grid grid-cols-3 gap-3">
        <input required placeholder="Product ID" value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <input required type="number" placeholder="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <input type="number" placeholder="Reorder threshold" value={form.reorder_threshold} onChange={(e) => setForm({ ...form, reorder_threshold: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <button className="col-span-3 bg-mango text-forest font-semibold rounded-lg px-4 py-2 text-sm">Set stock level</button>
      </form>

      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left"><tr><th className="p-3">Product ID</th><th className="p-3">Quantity</th><th className="p-3">Reorder at</th></tr></thead>
          <tbody className="divide-y">
            {stock.map((s) => (
              <tr key={s.id}>
                <td className="p-3 font-mono text-xs">{s.product_id}</td>
                <td className={`p-3 font-semibold ${s.quantity <= s.reorder_threshold ? 'text-danger' : ''}`}>{s.quantity}</td>
                <td className="p-3 text-ink/60">{s.reorder_threshold}</td>
              </tr>
            ))}
            {stock.length === 0 && <tr><td colSpan={3} className="p-6 text-center text-ink/40">Enter a dark store ID and load stock</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
