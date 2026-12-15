import { initTheme } from './lib/theme.js'
import React, { useState, useEffect } from 'react'
import { Routes, Route, Link, useLocation } from 'react-router-dom'
import { auth } from './lib/firebase.js'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import AdminLogin from './pages/AdminLogin.jsx'
import Orders from './pages/Orders.jsx'
import Products from './pages/Products.jsx'
import Inventory from './pages/Inventory.jsx'
import DarkStores from './pages/DarkStores.jsx'
import Categories from './pages/Categories.jsx'
import Settings from './pages/Settings.jsx'
import DesignTheme from './pages/DesignTheme.jsx'
import Riders from './pages/Riders.jsx'
import Customers from './pages/Customers.jsx'
import SupportChats from './pages/SupportChats.jsx'
import AccountsCRM from './pages/AccountsCRM.jsx'
import VendorSettlements from './pages/VendorSettlements.jsx'
import { onPartnersSnapshot } from './lib/api.js'

const SUPER_ADMIN_NAV = [
  { path: '/', label: 'Orders 📦' },
  { path: '/crm', label: 'Accounts CRM 📊' },
  { path: '/products', label: 'Products 🛒' },
  { path: '/riders', label: 'Riders Fleet 🚴' },
  { path: '/customers', label: 'Customers 👥' },
  { path: '/categories', label: 'Categories 📂' },
  { path: '/inventory', label: 'Inventory 📦' },
  { path: '/stores', label: 'Vendor Stores 🏪' },
  { path: '/settlements', label: 'Settlements & Payouts 💰' },
  { path: '/support', label: 'Live Support 💬' },
  { path: '/design', label: 'Design Theme 🎨' },
  { path: '/settings', label: 'Settings ⚙️' },
]

const VENDOR_NAV = [
  { path: '/', label: 'Store Orders 📦' },
  { path: '/products', label: 'My Products 🛒' },
  { path: '/inventory', label: 'Store Stock 📦' },
  { path: '/settlements', label: 'Wallet & Payouts 💰' },
  { path: '/support', label: 'Support 💬' },
]

export default function App() {
  useEffect(()=>initTheme(),[])
  const { pathname } = useLocation()
  const [adminUser, setAdminUser] = useState(() => {
    try {
      const saved = localStorage.getItem('freshtokry_vendor_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [pendingPartnerCount, setPendingPartnerCount] = useState(0)

  const isVendor = adminUser?.role === 'vendor'
  const navItems = isVendor ? VENDOR_NAV : SUPER_ADMIN_NAV

  // Real-time listener for pending delivery partner ID approvals
  useEffect(() => {
    const unsub = onPartnersSnapshot((partners) => {
      const count = partners.filter(p => p.status === 'PENDING_APPROVAL').length
      setPendingPartnerCount(count)
    })
    return unsub
  }, [])

  useEffect(() => {
    const savedVendor = localStorage.getItem('freshtokry_vendor_user')
    if (savedVendor) {
      try {
        setAdminUser(JSON.parse(savedVendor))
        setLoading(false)
        return
      } catch (e) {}
    }

    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAdminUser(user)
      } else {
        const vendorLocal = localStorage.getItem('freshtokry_vendor_user')
        if (vendorLocal) {
          try {
            setAdminUser(JSON.parse(vendorLocal))
          } catch {
            setAdminUser(null)
          }
        } else {
          setAdminUser(null)
        }
      }
      setLoading(false)
    })
    return unsub
  }, [])

  // Auto close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [pathname])

  if (loading) return <div className="min-h-screen flex items-center justify-center text-ink/50">Loading FreshTokry Admin...</div>
  if (!adminUser) return <AdminLogin onLogin={setAdminUser} />

  const currentNav = navItems.find(n => n.path === pathname) || { label: isVendor ? 'Vendor Portal' : 'Admin Dashboard' }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      
      {/* 📱 MOBILE TOP HEADER BAR */}
      <header className="md:hidden sticky top-0 z-30 bg-forest text-cream px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5">
          <button 
            type="button" 
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg bg-forest-light text-cream hover:bg-white/20 active:scale-95"
            aria-label="Open Navigation Menu"
          >
            <span className="text-xl">☰</span>
          </button>
          <img src="/logo.png" alt="FreshTokry" className="w-7 h-7 object-contain rounded-full bg-white p-0.5 shadow-sm" />
          <div className="truncate">
            <span className="font-bold text-sm leading-tight truncate block">
              {currentNav.label.replace(/[^\w\s]/gi, '')}
            </span>
            {isVendor && (
              <span className="text-[10px] text-mango font-semibold block truncate">
                {adminUser?.storeName || 'Vendor'}
              </span>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {pendingPartnerCount > 0 && !isVendor && (
            <Link
              to="/riders"
              className="bg-amber-400 text-slate-900 text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse flex items-center gap-1 shadow-xs"
            >
              <span>🚨</span> {pendingPartnerCount} Rider KYC
            </Link>
          )}
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${isVendor ? 'bg-amber-400 text-forest' : 'bg-white/10 text-mango'}`}>
            {isVendor ? 'Vendor' : 'Admin'}
          </span>
        </div>
      </header>

      {/* 📱 MOBILE BACKDROP OVERLAY */}
      {mobileMenuOpen && (
        <div 
          className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-xs transition-opacity" 
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* 🖥️ DESKTOP SIDEBAR + 📱 MOBILE SLIDE-OUT DRAWER */}
      <aside 
        className={`
          fixed md:sticky top-0 inset-y-0 left-0 z-50 md:z-20
          w-64 bg-forest text-cream p-5 flex flex-col gap-1 shadow-2xl md:shadow-md
          transform transition-transform duration-300 ease-in-out h-screen overflow-y-auto
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-cream/15">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="FreshTokry" className="w-9 h-9 object-contain rounded-full bg-white p-0.5 shadow-sm flex-shrink-0" />
            <div>
              <h1 className="font-display font-bold text-base leading-tight">FreshTokry</h1>
              <span className={`text-[10px] uppercase font-bold tracking-wider ${isVendor ? 'text-amber-300' : 'text-mango'}`}>
                {isVendor ? '🏪 Vendor Panel' : 'Super Admin'}
              </span>
            </div>
          </div>
          <button 
            type="button"
            onClick={() => setMobileMenuOpen(false)} 
            className="md:hidden text-cream/70 hover:text-cream text-lg font-bold p-1"
          >
            ✕
          </button>
        </div>

        {/* Vendor info badge if vendor is logged in */}
        {isVendor && (
          <div className="mb-4 bg-white/10 border border-white/15 rounded-xl p-2.5 text-cream text-xs">
            <p className="font-bold text-mango truncate">{adminUser?.storeName || 'Vendor Store'}</p>
            <p className="text-[10px] text-cream/70 truncate">{adminUser?.email}</p>
            <div className="mt-1 flex items-center justify-between text-[10px] border-t border-white/10 pt-1">
              <span>Admin Margin:</span>
              <span className="font-bold text-amber-300">{adminUser?.adminMarginPercent ?? 10}%</span>
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-1">
          {navItems.map((n) => (
            <Link
              key={n.path}
              to={n.path}
              className={`text-sm rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-all ${
                pathname === n.path 
                  ? 'bg-mango text-forest font-bold shadow-sm' 
                  : 'text-cream/80 hover:bg-forest-light hover:text-cream'
              }`}
            >
              <span>{n.label}</span>
              {n.path === '/riders' && pendingPartnerCount > 0 && !isVendor && (
                <span className="bg-amber-400 text-slate-900 text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse shadow-xs">
                  {pendingPartnerCount} NEW
                </span>
              )}
            </Link>
          ))}
        </nav>

        {/* Quick App Switchers */}
        <div className="mt-6 border-t border-cream/20 pt-4 mb-4">
          <p className="text-[10px] uppercase font-bold text-cream/40 px-3 mb-2">Switch App (Quick Links)</p>
          <a href="https://freshtokry.com" target="_blank" rel="noreferrer" className="text-xs rounded-lg px-3 py-2 flex items-center gap-2 text-cream/80 hover:bg-cream/10">
            Customer App 🛒 ↗
          </a>
          <a href="https://partner.freshtokry.com/?adminDirect=true" target="_blank" rel="noreferrer" className="text-xs rounded-lg px-3 py-2 flex items-center gap-2 text-cream/80 hover:bg-cream/10">
            Partner App 🚴 ↗
          </a>
        </div>

        <button
          onClick={() => {
            signOut(auth)
            localStorage.removeItem('freshtokry_vendor_user')
            setAdminUser(null)
          }}
          className="mt-auto text-xs text-red-300 font-bold hover:text-red-100 p-2.5 text-center bg-red-900/30 hover:bg-red-900/50 rounded-xl transition-colors"
        >
          Logout {isVendor ? 'Vendor' : 'Admin'} 🚪
        </button>
      </aside>

      {/* 📄 MAIN CONTENT AREA */}
      <main className="flex-1 p-3.5 sm:p-6 md:p-8 max-w-7xl w-full mx-auto pb-20 md:pb-8 overflow-x-hidden">
        <Routes>
          <Route path="/" element={<Orders user={adminUser} />} />
          <Route path="/crm" element={isVendor ? <Orders user={adminUser} /> : <AccountsCRM />} />
          <Route path="/support" element={<SupportChats />} />
          <Route path="/riders" element={isVendor ? <Orders user={adminUser} /> : <Riders />} />
          <Route path="/customers" element={isVendor ? <Orders user={adminUser} /> : <Customers />} />
          <Route path="/products" element={<Products user={adminUser} />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/inventory" element={<Inventory user={adminUser} />} />
          <Route path="/stores" element={isVendor ? <VendorSettlements user={adminUser} /> : <DarkStores />} />
          <Route path="/settlements" element={<VendorSettlements user={adminUser} />} />
          <Route path="/design" element={<DesignTheme />} />
          <Route path="/settings" element={isVendor ? <VendorSettlements user={adminUser} /> : <Settings />} />
        </Routes>
      </main>

      {/* 📱 MOBILE BOTTOM QUICK NAVIGATION BAR */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-ink/10 flex justify-around py-2 shadow-lg">
        <Link 
          to="/" 
          className={`flex flex-col items-center text-[10px] font-bold ${pathname === '/' ? 'text-forest' : 'text-ink/60'}`}
        >
          <span className="text-base">📦</span>
          Orders
        </Link>
        <Link 
          to="/products" 
          className={`flex flex-col items-center text-[10px] font-bold ${pathname === '/products' ? 'text-forest' : 'text-ink/60'}`}
        >
          <span className="text-base">🛒</span>
          Products
        </Link>
        <Link 
          to="/inventory" 
          className={`flex flex-col items-center text-[10px] font-bold ${pathname === '/inventory' ? 'text-forest' : 'text-ink/60'}`}
        >
          <span className="text-base">📦</span>
          Stock
        </Link>
        <Link 
          to="/settlements" 
          className={`flex flex-col items-center text-[10px] font-bold ${pathname === '/settlements' ? 'text-forest' : 'text-ink/60'}`}
        >
          <span className="text-base">💰</span>
          Wallet
        </Link>
        <button 
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center text-[10px] font-bold text-ink/60"
        >
          <span className="text-base">☰</span>
          More
        </button>
      </nav>

    </div>
  )
}
