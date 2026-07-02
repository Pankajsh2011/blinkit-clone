import React from 'react'
import { Routes, Route } from 'react-router-dom'
import { CartProvider } from './context/CartContext.jsx'
import NavBar from './components/NavBar.jsx'
import Home from './pages/Home.jsx'
import Cart from './pages/Cart.jsx'
import Checkout from './pages/Checkout.jsx'
import OrderTracking from './pages/OrderTracking.jsx'
import Login from './pages/Login.jsx'

export default function App() {
  return (
    <CartProvider>
      <div className="min-h-screen flex flex-col">
        <NavBar />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/orders/:orderId" element={<OrderTracking />} />
            <Route path="/login" element={<Login />} />
          </Routes>
        </main>
        <footer className="text-center text-xs text-ink/50 py-6">TazaMart — groceries delivered in minutes</footer>
      </div>
    </CartProvider>
  )
}
