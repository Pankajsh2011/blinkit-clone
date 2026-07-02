import React from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'

export default function NavBar() {
  const { itemCount, itemsTotal } = useCart()
  return (
    <header className="sticky top-0 z-20 bg-forest text-cream">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        <Link to="/" className="font-display text-xl font-700 tracking-tight">
          Taza<span className="text-mango">Mart</span>
        </Link>
        <div className="text-xs text-cream/70 hidden sm:block">Delivery in <span className="text-mango font-semibold">12 mins</span></div>
        <Link to="/cart" className="relative bg-mango text-forest font-semibold rounded-full px-4 py-2 text-sm">
          Cart {itemCount > 0 && <span>· ₹{itemsTotal.toFixed(0)}</span>}
          {itemCount > 0 && (
            <span className="absolute -top-2 -right-2 bg-forest text-mango text-[10px] w-5 h-5 rounded-full flex items-center justify-center border border-mango">
              {itemCount}
            </span>
          )}
        </Link>
      </div>
    </header>
  )
}
