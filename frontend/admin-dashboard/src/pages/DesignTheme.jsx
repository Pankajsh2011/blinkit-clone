import React, { useState } from 'react'
import { THEMES, saveTheme } from '../lib/theme.js'

export default function DesignTheme() {
  const [cur, setCur] = useState(localStorage.getItem('freshtokry_theme') || 'fresh-green')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function pick(t) {
    setCur(t.id); setBusy(true); setMsg('')
    try { await saveTheme(t.id); setMsg('Applied: ' + t.name + ' - teeno apps me live change ho gaya!') }
    catch (e) { setMsg('Is device par lag gaya, Firestore error: ' + e.message) }
    setBusy(false)
  }
  return (
        <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-3xl font-display font-bold text-forest">Design Choose Karo</h1>
      <p className="mt-2 opacity-70">Ek design select karo — Customer, Admin aur Delivery teeno apps me turant apply ho jayega. Backend aur data same rahenge, sirf look badlega.</p>
      {msg && <div className="mt-4 p-3 rounded-xl bg-mango text-white font-semibold">{msg}</div>}
      <div className="grid md:grid-cols-2 gap-5 mt-6">
        {THEMES.map(t => (
          <button key={t.id} disabled={busy} onClick={() => pick(t)} className={"text-left rounded-3xl overflow-hidden shadow-xl border-4 " + (cur === t.id ? 'border-mango' : 'border-transparent')}>
            <div style={{ background: t.swatch }} className="p-5 text-white">
              <div className="font-display font-bold text-xl">FreshTokry</div>
              <div className="mt-3 rounded-full px-4 py-2 text-black bg-white text-sm opacity-90">Search atta, milk, biryani...</div>
              <div className="flex gap-2 mt-3">{['Grocery','Food','Offers'].map(c => <span key={c} className="bg-white text-black px-3 py-1 rounded-full text-xs font-bold">{c}</span>)}</div>
              <div className="grid grid-cols-3 gap-2 mt-4">{['Atta','Milk','Biryani'].map(c => <div key={c} className="bg-white/20 rounded-xl p-3 text-center text-sm font-bold">{c}</div>)}</div>
            </div>
            <div className="p-5 bg-white text-black">
              <div className="flex justify-between items-center"><b>{t.name}</b>{cur === t.id && <span className="px-2 py-1 rounded-full text-white text-xs font-bold" style={{ background: t.accent }}>ACTIVE</span>}</div>
              <p className="text-sm opacity-70 mt-1">{t.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
