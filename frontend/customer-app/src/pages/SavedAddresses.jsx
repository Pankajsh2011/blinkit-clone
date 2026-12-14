import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { doc, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase.js'

const LOCAL_ADDR_KEY = 'freshtokri_saved_addresses'

function readLocalAddresses() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_ADDR_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

export default function SavedAddresses() {
  const { user, userProfile } = useAuth()
  const [addresses, setAddresses] = useState(() => {
    const dbList = userProfile?.savedAddresses || []
    return dbList.length > 0 ? dbList : readLocalAddresses()
  })
  const [newAddress, setNewAddress] = useState('')
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState(null)
  const [detecting, setDetecting] = useState(false)

  useEffect(() => {
    const dbList = userProfile?.savedAddresses || []
    const localList = readLocalAddresses()
    if (dbList.length > 0 || localList.length > 0) {
      const merged = [...dbList]
      localList.forEach((la) => {
        if (la?.text && !merged.some((m) => m.text === la.text)) {
          merged.push(la)
        }
      })
      setAddresses(merged)
    }
  }, [userProfile])

  async function saveToDB(updatedArray) {
    localStorage.setItem(LOCAL_ADDR_KEY, JSON.stringify(updatedArray))
    if (!user?.uid) return
    await setDoc(doc(db, 'users', user.uid), {
      savedAddresses: updatedArray
    }, { merge: true })
  }

  async function handleAdd(e) {
    e.preventDefault()
    const clean = newAddress.trim()
    if (!clean) return
    setSaving(true)
    setStatusMsg(null)
    try {
      const updated = addresses.some((a) => a.text === clean)
        ? addresses
        : [...addresses, { id: Date.now().toString(), text: clean }]
      await saveToDB(updated)
      setAddresses(updated)
      setNewAddress('')
      setStatusMsg({ type: 'ok', text: 'Address saved successfully ✓' })
    } catch (err) {
      setStatusMsg({ type: 'err', text: 'Failed to save address: ' + err.message })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    setStatusMsg(null)
    try {
      const updated = addresses.filter(a => a.id !== id)
      await saveToDB(updated)
      setAddresses(updated)
    } catch (err) {
      setStatusMsg({ type: 'err', text: 'Failed to delete address: ' + err.message })
    }
  }

  function detectExactGPS() {
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'err', text: 'GPS not supported on this device.' })
      return
    }
    setDetecting(true)
    setStatusMsg(null)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        localStorage.setItem('freshtokry_location', JSON.stringify({ lat: latitude, lng: longitude }))
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`)
          if (res.ok) {
            const data = await res.json()
            const addr = data.address || {}
            const exact = [
              addr.house_number,
              addr.road,
              addr.neighbourhood || addr.suburb || addr.residential || addr.city_district,
              addr.city || addr.town || addr.state_district,
              addr.state,
              addr.postcode
            ].filter(Boolean).join(', ') || data.display_name
            if (exact) {
              setNewAddress(exact)
              localStorage.setItem('freshtokri_active_location', exact)
              setDetecting(false)
              return
            }
          }
        } catch (_) {}
        setNewAddress(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`)
        setDetecting(false)
      },
      () => {
        setStatusMsg({ type: 'err', text: 'Please allow Location permission in browser/app settings.' })
        setDetecting(false)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  return (
    <div className="max-w-xl mx-auto mt-6">
      <h2 className="text-2xl font-bold mb-6">Saved Addresses</h2>

      <form onSubmit={handleAdd} className="bg-white p-4 rounded-xl border border-ink/10 mb-6 shadow-sm">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-bold text-sm">Add New Address</h3>
          <button
            type="button"
            onClick={detectExactGPS}
            disabled={detecting}
            className="text-xs bg-forest/10 hover:bg-forest/20 text-forest font-bold px-3 py-1.5 rounded-lg transition-colors"
          >
            {detecting ? 'Detecting...' : '📍 Use Exact GPS'}
          </button>
        </div>
        <textarea
          value={newAddress}
          onChange={(e) => setNewAddress(e.target.value)}
          placeholder="Flat no, building, street, landmark, city"
          rows={3}
          className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest"
          required
        />
        {statusMsg && (
          <p className={`text-xs font-semibold mb-2 ${statusMsg.type === 'ok' ? 'text-green-700' : 'text-red-600'}`}>
            {statusMsg.text}
          </p>
        )}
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
