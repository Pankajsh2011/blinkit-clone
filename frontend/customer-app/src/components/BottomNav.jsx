import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'

export default function BottomNav() {
  const { pathname } = useLocation()
  const { itemCount, itemsTotal } = useCart()
  const { user } = useAuth()

  const tabs = [
    { to: '/', label: 'Home', icon: '🏠', match: (p) => p === '/' },
    { to: '/orders', label: 'Orders', icon: '📦', match: (p) => p.startsWith('/orders') },
    { to: '/addresses', label: 'Address', icon: '📍', match: (p) => p.startsWith('/addresses') },
    { to: '/cart', label: 'Cart', icon: '🛒', badge: itemCount, match: (p) => p.startsWith('/cart') || p.startsWith('/checkout') },
    { to: user ? '/wallet' : '/login', label: user ? 'Wallet' : 'Login', icon: user ? '💳' : '👤', match: (p) => p.startsWith('/wallet') || p.startsWith('/login') }
  ]

  return (
    <>
      {/* Floating Cart Strip on mobile when cart has items (hidden on /cart and /checkout) */}
      {itemCount > 0 && !pathname.startsWith('/cart') && !pathname.startsWith('/checkout') && (
        <div className="md:hidden fixed bottom-16 inset-x-3 z-30">
          <Link
            to="/cart"
            className="flex items-center justify-between bg-forest text-cream px-4 py-2.5 rounded-2xl shadow-xl border border-white/15"
          >
            <div className="flex items-center gap-2.5">
              <span className="bg-mango text-forest text-xs font-extrabold px-2 py-0.5 rounded-lg">
                {itemCount} {itemCount === 1 ? 'item' : 'items'}
              </span>
              <span className="text-sm font-extrabold">₹{Math.round(itemsTotal)}</span>
            </div>
            <span className="text-xs font-bold flex items-center gap-1">
              View Cart <span>→</span>
            </span>
          </Link>
        </div>
      )}

      {/* Sleek App-Style Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-5 h-14">
          {tabs.map((t) => {
            const active = t.match(pathname)
            return (
              <Link
                key={t.to}
                to={t.to}
                className={`flex flex-col items-center justify-center gap-0.5 relative transition-colors ${
                  active ? 'text-forest font-bold' : 'text-slate-500 hover:text-ink'
                }`}
              >
                {active && <span className="absolute top-0 w-8 h-0.5 bg-forest rounded-full" />}
                <span className="text-lg leading-none relative">
                  {t.icon}
                  {t.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 bg-mango text-forest text-[9px] font-extrabold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center shadow-xs">
                      {t.badge}
                    </span>
                  )}
                </span>
                <span className="text-[10px] leading-none">{t.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
