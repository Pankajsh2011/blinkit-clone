import { initTheme } from './lib/theme.js'
import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { CartProvider } from './context/CartContext.jsx'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import NavBar from './components/NavBar.jsx'
import BottomNav from './components/BottomNav.jsx'
import Home from './pages/Home.jsx'
import Cart from './pages/Cart.jsx'
import Checkout from './pages/Checkout.jsx'
import OrderTracking from './pages/OrderTracking.jsx'
import OrdersHistory from './pages/OrdersHistory.jsx'
import Login from './pages/Login.jsx'
import Wallet from './pages/Wallet.jsx'
import SavedAddresses from './pages/SavedAddresses.jsx'
import PrivacyPolicy from './pages/PrivacyPolicy.jsx'
import TermsOfService from './pages/TermsOfService.jsx'
import ChatWidget from './components/ChatWidget.jsx'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="text-center py-10 text-ink/50">Loading...</div>
  if (!user) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  React.useEffect(() => initTheme(), [])
  React.useEffect(() => {
    // Intercept back button to prevent app from closing unexpectedly
    function handleBackButton(e) {
      const modalClose = document.querySelector('[data-modal-close]')
      if (modalClose) {
        e.preventDefault?.()
        modalClose.click()
      }
    }
    window.addEventListener('popstate', handleBackButton)
    return () => window.removeEventListener('popstate', handleBackButton)
  }, [])
  return (
    <AuthProvider>
      <CartProvider>
        <div className="min-h-screen flex flex-col bg-[#f8fafc] relative">
          <NavBar />
          <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-28 md:pb-6">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
              <Route path="/orders" element={<ProtectedRoute><OrdersHistory /></ProtectedRoute>} />
              <Route path="/orders/:orderId" element={<ProtectedRoute><OrderTracking /></ProtectedRoute>} />
              <Route path="/wallet" element={<ProtectedRoute><Wallet /></ProtectedRoute>} />
              <Route path="/addresses" element={<ProtectedRoute><SavedAddresses /></ProtectedRoute>} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/terms-of-service" element={<TermsOfService />} />
              <Route path="/login" element={<Login />} />
            </Routes>
          </main>
          <ChatWidget />
          <BottomNav />
          <footer className="text-center text-xs text-ink/50 py-6 pb-24 md:pb-6 border-t border-ink/5 mt-auto flex flex-col items-center gap-2">
            <img src="/logo.png" alt="FreshTokry" className="w-8 h-8 object-contain rounded-full opacity-80" />
            <span>FreshTokry &mdash; Fresh Vegis &amp; Groceries delivered to your door</span>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-forest">
              <a href="/privacy-policy" className="hover:underline">Privacy Policy</a>
              <span className="text-ink/30">•</span>
              <a href="/terms-of-service" className="hover:underline">Terms of Service</a>
              <span className="text-ink/30">•</span>
              <a href="mailto:support@freshtokry.com" className="hover:underline">support@freshtokry.com</a>
            </div>
          </footer>
        </div>
      </CartProvider>
    </AuthProvider>
  )
}
