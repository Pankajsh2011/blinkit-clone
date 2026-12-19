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

function pickCleanEmail(userProfile, user) {
  const candidates = [userProfile?.email, user?.email]
  for (const c of candidates) {
    const val = String(c || '').trim()
    if (val && !val.endsWith('@otp.freshtokry.com')) return val
  }
  return ''
}

export default function SavedAddresses() {
  const { user, userProfile } = useAuth()
  const [addresses, setAddresses] = useState(() => {
    const dbList = userProfile?.savedAddresses || []
    return dbList.length > 0 ? dbList : readLocalAddresses()
  })
  const [newAddress, setNewAddress] = useState('')
  const [city, setCity] = useState(userProfile?.city || '')
  const [pincode, setPincode] = useState(userProfile?.pincode || '')
  const [mobile, setMobile] = useState(userProfile?.phone || '')
  const [email, setEmail] = useState(() => pickCleanEmail(userProfile, user))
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
    if (userProfile?.phone && !mobile) setMobile(userProfile.phone)
    if (userProfile?.city && !city) setCity(userProfile.city)
    if (userProfile?.pincode && !pincode) setPincode(userProfile.pincode)
    const clean = pickCleanEmail(userProfile, user)
    if (clean && !email) setEmail(clean)
  }, [userProfile, user])

  async function saveToDB(updatedArray, profileExtras = {}) {
    localStorage.setItem(LOCAL_ADDR_KEY, JSON.stringify(updatedArray))
    if (!user?.uid) return
    await setDoc(doc(db, 'users', user.uid), {
      savedAddresses: updatedArray,
      ...profileExtras
    }, { merge: true })
  }

  async function handleAdd(e) {
    e.preventDefault()
    const cleanAddr = newAddress.trim()
    const cleanCity = city.trim()
    const cleanPin = pincode.trim()
    const cleanMobile = mobile.replace(/[^0-9]/g, '').slice(-10)
    const cleanEmail = email.trim()

    if (!cleanAddr) return
    if (cleanMobile && cleanMobile.length < 10) {
      setStatusMsg({ type: 'err', text: 'Kripya sahi 10-digit mobile number dalein.' })
      return
    }
    if (cleanPin && cleanPin.length !== 6) {
      setStatusMsg({ type: 'err', text: 'Kripya sahi 6-digit Pin Code dalein.' })
      return
    }

    const parts = [cleanAddr]
    if (cleanCity && !cleanAddr.toLowerCase().includes(cleanCity.toLowerCase())) parts.push(cleanCity)
    if (cleanPin && !cleanAddr.includes(cleanPin)) parts.push(cleanPin)
    const fullText = parts.join(', ')

    setSaving(true)
    setStatusMsg(null)
    try {
      const entry = {
        id: Date.now().toString(),
        text: fullText,
        addressLine: cleanAddr,
        city: cleanCity,
        pincode: cleanPin,
        mobile: cleanMobile,
        email: cleanEmail
      }
      const updated = addresses.some((a) => a.text === fullText)
        ? addresses.map((a) => (a.text === fullText ? { ...a, ...entry, id: a.id } : a))
        : [...addresses, entry]
      const profileExtras = {
        ...(cleanMobile ? { phone: cleanMobile } : {}),
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(cleanCity ? { city: cleanCity } : {}),
        ...(cleanPin ? { pincode: cleanPin } : {})
      }
      await saveToDB(updated, profileExtras)
      localStorage.setItem('freshtokri_active_location', fullText)
      setAddresses(updated)
      setNewAddress('')
      setStatusMsg({ type: 'ok', text: 'Address aur details save ho gayi hain ✓' })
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
            const detectedCity = addr.city || addr.town || addr.state_district || ''
            const detectedPin = addr.postcode || ''
            if (detectedCity) setCity(detectedCity)
            if (detectedPin) setPincode(detectedPin)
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-xs font-bold text-ink/70 block mb-1">Email ID *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
              required
            />
          </div>
          <div>
            <label className="text-xs font-bold text-ink/70 block mb-1">Mobile Number *</label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="10-digit mobile number"
              maxLength={10}
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
              required
            />
          </div>
        </div>

        <label className="text-xs font-bold text-ink/70 block mb-1">Complete Address *</label>
        <textarea
          value={newAddress}
          onChange={(e) => setNewAddress(e.target.value)}
          placeholder="Flat no, building, street, landmark"
          rows={2}
          className="w-full border border-ink/20 rounded-lg p-3 text-sm mb-3 outline-none focus:border-forest"
          required
        />

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-xs font-bold text-ink/70 block mb-1">City *</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Hisar"
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
              required
            />
          </div>
          <div>
            <label className="text-xs font-bold text-ink/70 block mb-1">Pin Code *</label>
            <input
              type="text"
              inputMode="numeric"
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="6-digit PIN"
              maxLength={6}
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
              required
            />
          </div>
        </div>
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
            <div className="space-y-1">
              <p className="text-sm text-ink/85 font-medium leading-relaxed">📍 {a.text}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink/60">
                {a.city && <span>🏙 {a.city}</span>}
                {a.pincode && <span>📮 {a.pincode}</span>}
                {a.mobile && <span>📞 {a.mobile}</span>}
                {a.email && <span>📧 {a.email}</span>}
              </div>
            </div>
            <button onClick={() => handleDelete(a.id)} className="text-red-500 hover:bg-red-50 p-2 rounded-lg text-xs font-bold transition-colors shrink-0">
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
