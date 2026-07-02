import React, { useState } from 'react'
import { api } from '../lib/api.js'

export default function DarkStores() {
  const [form, setForm] = useState({ name: '', lat: '', lng: '', address: '', service_radius_km: '3' })
  const [created, setCreated] = useState(null)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    try {
      const store = await api.createDarkStore({ ...form, lat: parseFloat(form.lat), lng: parseFloat(form.lng), service_radius_km: parseFloat(form.service_radius_km) })
      setCreated(store)
    } catch (e2) { setError(e2.message) }
  }

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Dark Stores</h2>
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
      <form onSubmit={submit} className="bg-white rounded-xl border border-ink/10 p-4 grid grid-cols-2 gap-3 max-w-lg">
        <input required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm col-span-2" />
        <input required placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm col-span-2" />
        <input required type="number" step="0.0001" placeholder="Latitude" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <input required type="number" step="0.0001" placeholder="Longitude" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm" />
        <input type="number" step="0.1" placeholder="Service radius (km)" value={form.service_radius_km} onChange={(e) => setForm({ ...form, service_radius_km: e.target.value })} className="border border-ink/20 rounded-lg p-2 text-sm col-span-2" />
        <button className="col-span-2 bg-mango text-forest font-semibold rounded-lg px-4 py-2 text-sm">Create dark store</button>
      </form>
      {created && <p className="text-xs text-forest mt-3">Created store ID: <span className="font-mono">{created.id}</span> — use this in Inventory.</p>}
    </div>
  )
}
