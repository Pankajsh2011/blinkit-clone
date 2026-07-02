import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'
import { api } from '../lib/api.js'

export default function Checkout() {
  const { items, itemsTotal, clearCart } = useCart()
  const navigate = useNavigate()
  const [address, setAddress] = useState('')
  const [lat, setLat] = useState('19.076')
  const [lng, setLng] = useState('72.877')
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState(null)

  const deliveryFee = 25
  const grandTotal = itemsTotal + deliveryFee

  async function handlePlaceOrder() {
    setPlacing(true)
    setError(null)
    try {
      const customerId = localStorage.getItem('customer_id') || crypto.randomUUID()
      localStorage.setItem('customer_id', customerId)

      const store = await api.nearestStore(parseFloat(lat), parseFloat(lng))

      const order = await api.placeOrder({
        customer_id: customerId,
        dark_store_id: store.id,
        delivery_lat: parseFloat(lat),
        delivery_lng: parseFloat(lng),
        delivery_address: address || 'Home',
        items: items.map((i) => ({ product_id: i.product_id, product_name: i.product_name, unit_price: i.unit_price, quantity: i.quantity })),
        delivery_fee: deliveryFee,
      })
      clearCart()
      navigate(`/orders/${order.id}`)
    } catch (e) {
      setError(e.message)
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className="max-w-lg mx-auto">
      <h2 className="text-xl font-bold mb-4">Checkout</h2>

      <label className="text-xs font-medium text-ink/60">Delivery address</label>
      <textarea
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="Flat no, building, street, landmark"
        className="w-full border border-ink/20 rounded-lg p-3 text-sm mt-1 mb-3"
        rows={2}
      />

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label className="text-xs font-medium text-ink/60">Latitude</label>
          <input value={lat} onChange={(e) => setLat(e.target.value)} className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1" />
        </div>
        <div>
          <label className="text-xs font-medium text-ink/60">Longitude</label>
          <input value={lng} onChange={(e) => setLng(e.target.value)} className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1" />
        </div>
      </div>
      <p className="text-[11px] text-ink/40 mb-4">(In production this comes from GPS / map picker — kept editable here for local testing.)</p>

      <div className="bg-white rounded-xl2 border border-ink/10 p-4 text-sm space-y-1 mb-4">
        <div className="flex justify-between"><span className="text-ink/60">Items total</span><span>₹{itemsTotal.toFixed(0)}</span></div>
        <div className="flex justify-between"><span className="text-ink/60">Delivery fee</span><span>₹{deliveryFee}</span></div>
        <div className="flex justify-between font-semibold border-t pt-1 mt-1"><span>Grand total</span><span>₹{grandTotal.toFixed(0)}</span></div>
      </div>

      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      <button
        onClick={handlePlaceOrder}
        disabled={placing || items.length === 0}
        className="w-full bg-mango text-forest font-semibold rounded-xl2 py-3 disabled:opacity-50"
      >
        {placing ? 'Placing order...' : `Place order · ₹${grandTotal.toFixed(0)}`}
      </button>
    </div>
  )
}
