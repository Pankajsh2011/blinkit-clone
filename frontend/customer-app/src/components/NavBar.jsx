import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'

export default function NavBar() {
  const { itemCount, itemsTotal } = useCart()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [address, setAddress] = useState(() => {
    return localStorage.getItem('freshtokri_short_location') || 'Detecting location...'
  })
  const [showAccount, setShowAccount] = useState(false)

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setAddress('Select Location')
      return
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords
        try {
          // 1. Try BigDataCloud free client reverse geocoding (fast, no CORS restriction)
          const bdcRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`)
          if (bdcRes.ok) {
            const data = await bdcRes.json()
            const area = data.locality || data.principalSubdivisionDistrict || data.city || ''
            const city = data.city || data.principalSubdivision || ''
            const shortStr = [area, city].filter(Boolean).slice(0, 2).join(', ') || 'Current Location'
            const fullStr = [data.locality, data.city, data.principalSubdivision, data.postcode].filter(Boolean).join(', ')
            
            setAddress(shortStr)
            localStorage.setItem('freshtokri_short_location', shortStr)
            localStorage.setItem('freshtokri_active_location', fullStr || shortStr)
            return
          }
        } catch (err) {}

        // 2. Fallback to OpenStreetMap
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`)
          if (res.ok) {
            const data = await res.json()
            const addr = data.address || {}
            const shortStr = addr.suburb || addr.neighbourhood || addr.city_district || addr.city || addr.town || 'Current Location'
            const fullStr = data.display_name || shortStr
            setAddress(shortStr)
            localStorage.setItem('freshtokri_short_location', shortStr)
            localStorage.setItem('freshtokri_active_location', fullStr)
            return
          }
        } catch (e) {}

        setAddress('Location Found ✓')
      },
      (error) => {
        const cached = localStorage.getItem('freshtokri_short_location')
        setAddress(cached || 'Select Location')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    )
  }

  useEffect(() => {
    detectLocation()
  }, [])

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <header className="sticky top-0 z-20 bg-forest text-cream shadow-md">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/" className="font-display text-xl font-bold tracking-tight flex items-center gap-2">
            <img src="/logo.png" alt="FreshTokry" className="h-9 w-9 object-contain rounded-full shadow-sm bg-white p-0.5" />
            <span className="hidden sm:inline">Fresh<span className="text-mango">Tokry</span></span>
          </Link>
          
          <div onClick={detectLocation} className="flex flex-col cursor-pointer hover:bg-white/10 p-1.5 rounded-lg transition-colors" title="Click to refresh current GPS location">
            <span className="text-[10px] font-bold text-cream/80 uppercase tracking-wider">Fast Delivery</span>
            <span className="text-xs font-semibold text-mango flex items-center gap-1 truncate max-w-[120px] sm:max-w-[200px]">
              📍 {address} <span className="text-[10px] text-cream">▼</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href="/#download-apps"
            onClick={(e) => {
              const el = document.getElementById('download-apps')
              if (el) {
                e.preventDefault()
                el.scrollIntoView({ behavior: 'smooth' })
              }
            }}
            className="text-xs font-bold bg-white/15 hover:bg-white/25 text-cream px-2.5 sm:px-3 py-1.5 rounded-full flex items-center gap-1 transition-colors"
            title="Download Mobile App or Join as Partner"
          >
            <span>📱</span>
            <span className="hidden sm:inline">Get App</span>
          </a>
          {user ? (
            <div className="relative">
              <button onClick={() => setShowAccount(!showAccount)} className="text-sm text-cream/90 hover:text-cream font-bold px-3 py-1.5 flex items-center gap-1 transition-colors">
                Account <span className="text-[10px]">▼</span>
              </button>
              
              {showAccount && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowAccount(false)}></div>
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-xl shadow-xl border border-ink/10 py-3 z-20 text-ink animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="px-4 pb-3 border-b border-ink/5">
                      <p className="font-bold text-sm">My Account</p>
                      <p className="text-xs text-ink/60 truncate">{user.email || user.phoneNumber}</p>
                    </div>
                    
                                          <div className="flex flex-col py-2">
                        <Link to="/orders" onClick={() => setShowAccount(false)} className="px-4 py-2.5 text-sm text-ink/80 hover:bg-slate-50 font-medium transition-colors">📦 My Orders</Link>
                        <Link to="/wallet" onClick={() => setShowAccount(false)} className="px-4 py-2.5 text-sm text-ink/80 hover:bg-slate-50 font-medium transition-colors">👛 My Wallet</Link>
                        <Link to="/addresses" onClick={() => setShowAccount(false)} className="px-4 py-2.5 text-sm text-ink/80 hover:bg-slate-50 font-medium transition-colors">📍 Saved Addresses</Link>
                        <button onClick={() => setShowAccount(false)} className="px-4 py-2.5 text-sm text-ink/80 hover:bg-slate-50 font-medium text-left transition-colors">❓ FAQ's</button>
                      </div>
                    
                    <div className="px-4 pt-2 border-t border-ink/5">
                      <button onClick={() => { setShowAccount(false); handleLogout(); }} className="text-sm text-red-600 font-bold hover:bg-red-50 w-full text-left py-2 px-2 rounded-lg transition-colors">Log Out</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Link to="/login" className="text-xs text-forest hover:text-forest-dark font-bold bg-mango px-4 py-2 rounded-full shadow-sm hover:opacity-90 transition-opacity">Login</Link>
          )}

          <Link to="/cart" className="relative bg-mango text-forest font-bold rounded-full px-4 py-2 text-sm shadow-sm hover:opacity-90 transition-opacity">
            Cart {itemCount > 0 && <span>· ₹{itemsTotal.toFixed(0)}</span>}
            {itemCount > 0 && (
              <span className="absolute -top-2 -right-2 bg-forest text-mango text-[10px] w-5 h-5 rounded-full flex items-center justify-center border border-mango font-bold shadow-sm">
                {itemCount}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  )
}

