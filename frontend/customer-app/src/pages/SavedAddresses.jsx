import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { doc, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase.js'

export default function SavedAddresses() {
  const { user, userProfile } = useAuth()
  const [addresses, setAddresses] = useState(userProfile?.savedAddresses || [])
  const [newAddress, setNewAddress] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleAdd(e) {
    e.preventDefault()
    if (!newAddress.trim()) return
    setSaving(true)
    const updated = [...addresses, { id: Date.now().toString(), text: newAddress.trim() }]
    await saveToDB(updated)
    setAddresses(updated)
    setNewAddress('')
    setSaving(false)
  }

  async function handleDelete(id) {
    const updated = addresses.filter(a => a.id !== id)
    await saveToDB(updated)
    setAddresses(updated)
  }

  async function saveToDB(updatedArray) {
    if (!user) return
    await setDoc(doc(db, 'users', user.uid), {
      savedAddresses: updatedArray
    }, { merge: true })
  }

  return (
    <div className="max-w-xl mx-auto mt-6">
      <h2 className="text-2xl font-bold mb-6">Saved Addresses</h2>

      <form onSubmit={handleAdd} className="bg-white p-4 rounded-xl border border-ink/10 mb-6 shadow-sm">
        <h3 className="font-bold text-sm mb-3">Add New Address</h3>
        <textarea
          value={newAddress}
          onChange={(e) => setNewAddress(e.target.value)}
          placeholder="Flat no, building, street, landmark, city"
          rows={3}
          className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest"
          required
        />
        <button disabled={saving} className="bg-forest text-cream font-bold text-sm px-6 py-2 rounded-lg hover:opacity-90 disabled:opacity-50">
          {saving ? 'Saving...' : 'Save Address'}
        </button>
      </form>

      <div className="bg-white rounded-xl border border-ink/10 divide-y overflow-hidden shadow-sm">
        {addresses.length === 0 && (
          <p className="p-6 text-center text-ink/50 text-sm">No addresses saved yet.</p>
        )}
        {addresses.map(a => (
          <div key={a.id} className="p-4 flex justify-between items-start gap-4">
            <p className="text-sm text-ink/80 leading-relaxed">{a.text}</p>
            <button onClick={() => handleDelete(a.id)} className="text-red-500 hover:bg-red-50 p-2 rounded-lg text-xs font-bold transition-colors">
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
