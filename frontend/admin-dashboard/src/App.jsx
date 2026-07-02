import React from 'react'
import { Routes, Route, Link, useLocation } from 'react-router-dom'
import Orders from './pages/Orders.jsx'
import Products from './pages/Products.jsx'
import Inventory from './pages/Inventory.jsx'
import DarkStores from './pages/DarkStores.jsx'

const NAV = [
  { path: '/', label: 'Orders' },
  { path: '/products', label: 'Products' },
  { path: '/inventory', label: 'Inventory' },
  { path: '/stores', label: 'Dark Stores' },
]

export default function App() {
  const { pathname } = useLocation()
  return (
    <div className="min-h-screen flex">
      <aside className="w-56 bg-forest text-cream p-5 flex flex-col gap-1">
        <h1 className="font-display font-bold text-lg mb-6">TazaMart <span className="text-mango">Admin</span></h1>
        {NAV.map((n) => (
          <Link
            key={n.path}
            to={n.path}
            className={`text-sm rounded-lg px-3 py-2 ${pathname === n.path ? 'bg-mango text-forest font-semibold' : 'text-cream/80 hover:bg-forest-light'}`}
          >
            {n.label}
          </Link>
        ))}
      </aside>
      <main className="flex-1 p-6 max-w-5xl">
        <Routes>
          <Route path="/" element={<Orders />} />
          <Route path="/products" element={<Products />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/stores" element={<DarkStores />} />
        </Routes>
      </main>
    </div>
  )
}
