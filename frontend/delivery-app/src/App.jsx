import React, { useEffect, useState, useCallback } from 'react'

const BASE_URL = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8000'

function authHeaders() {
  const token = localStorage.getItem('partner_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || err.detail || `Request failed: ${res.status}`)
  }
  return res.status === 204 ? null : res.json()
}

export default function App() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [mode, setMode] = useState('login')
  const [partnerId, setPartnerId] = useState(localStorage.getItem('partner_id'))
  const [status, setStatus] = useState('OFFLINE')
  const [error, setError] = useState(null)
  const [watching, setWatching] = useState(false)

  async function auth(e) {
    e.preventDefault()
    setError(null)
    try {
      const res = mode === 'login'
        ? await request('/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) })
        : await request('/auth/register', { method: 'POST', body: JSON.stringify({ name, phone, password, role: 'delivery_partner' }) })
      localStorage.setItem('partner_token', res.access_token)
      localStorage.setItem('partner_id', res.user_id)
      setPartnerId(res.user_id)
      // register in delivery-service too
      await request('/delivery/partners/register', {
        method: 'POST',
        body: JSON.stringify({ id: res.user_id, name: name || 'Partner', phone, vehicle_type: 'bike' }),
      })
    } catch (e2) { setError(e2.message) }
  }

  const goOnline = useCallback(() => {
    if (!navigator.geolocation) { setError('Geolocation not supported'); return }
    setWatching(true)
    request(`/delivery/partners/${partnerId}/status`, { method: 'POST', body: JSON.stringify({ status: 'AVAILABLE' }) })
      .then(() => setStatus('AVAILABLE')).catch((e) => setError(e.message))

    navigator.geolocation.watchPosition(
      (pos) => {
        request(`/delivery/partners/${partnerId}/location`, {
          method: 'POST',
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        }).catch(() => {})
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, maximumAge: 5000 }
    )
  }, [partnerId])

  function goOffline() {
    setWatching(false)
    request(`/delivery/partners/${partnerId}/status`, { method: 'POST', body: JSON.stringify({ status: 'OFFLINE' }) })
      .then(() => setStatus('OFFLINE')).catch((e) => setError(e.message))
  }

  if (!partnerId) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <form onSubmit={auth} className="max-w-sm w-full bg-white rounded-xl2 border border-ink/10 p-6">
          <h1 className="font-display text-xl font-bold mb-1">TazaMart <span className="text-mango">Partner</span></h1>
          <p className="text-xs text-ink/50 mb-4">{mode === 'login' ? 'Log in to start delivering' : 'Register as a delivery partner'}</p>
          {mode === 'register' && (
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3" />
          )}
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3" />
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Password" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3" />
          {error && <p className="text-red-600 text-xs mb-3">{error}</p>}
          <button className="w-full bg-mango text-forest font-semibold rounded-xl2 py-2.5 mb-2">{mode === 'login' ? 'Log in' : 'Register'}</button>
          <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="w-full text-xs text-forest underline">
            {mode === 'login' ? 'New partner? Register' : 'Already registered? Log in'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-10">
      <h1 className="font-display text-xl font-bold mb-1">TazaMart <span className="text-mango">Partner</span></h1>
      <p className="text-xs text-ink/50 mb-8">Partner ID: {partnerId.slice(0, 8)}</p>

      <div className={`w-40 h-40 rounded-full flex items-center justify-center text-cream font-semibold text-sm mb-8 ${status === 'AVAILABLE' ? 'bg-forest' : 'bg-ink/30'}`}>
        {status === 'AVAILABLE' ? 'ONLINE\n& sharing location' : 'OFFLINE'}
      </div>

      {error && <p className="text-red-600 text-xs mb-4">{error}</p>}

      {status !== 'AVAILABLE' ? (
        <button onClick={goOnline} className="bg-mango text-forest font-semibold rounded-xl2 px-8 py-3">Go Online</button>
      ) : (
        <button onClick={goOffline} className="border border-ink/20 text-ink font-semibold rounded-xl2 px-8 py-3">Go Offline</button>
      )}

      <p className="text-[11px] text-ink/40 mt-6 text-center max-w-xs">
        While online, your live GPS location streams to the delivery-service every few seconds so customers can track their order.
      </p>
    </div>
  )
}
