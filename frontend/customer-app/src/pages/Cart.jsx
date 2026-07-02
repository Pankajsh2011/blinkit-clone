import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'

export default function Cart() {
  const { items, addItem, decrementItem, itemsTotal } = useCart()
  const navigate = useNavigate()

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-lg font-medium mb-2">Your cart is empty</p>
        <Link to="/" className="text-forest underline text-sm">Browse products</Link>
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto">
      <h2 className="text-xl font-bold mb-4">Your Cart</h2>
      <div className="bg-white rounded-xl2 border border-ink/10 divide-y">
        {items.map((i) => (
          <div key={i.product_id} className="flex items-center justify-between p-3">
            <div>
              <p className="text-sm font-medium">{i.product_name}</p>
              <p className="text-xs text-ink/50">₹{i.unit_price} each</p>
            </div>
            <div className="flex items-center gap-2 bg-forest text-cream rounded-lg px-2 py-1">
              <button onClick={() => decrementItem(i.product_id)} className="w-5 font-bold">-</button>
              <span className="text-xs w-4 text-center">{i.quantity}</span>
              <button onClick={() => addItem({ id: i.product_id, name: i.product_name, selling_price: i.unit_price })} className="w-5 font-bold">+</button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-4 text-sm">
        <span className="text-ink/60">Items total</span>
        <span className="font-semibold">₹{itemsTotal.toFixed(0)}</span>
      </div>
      <button
        onClick={() => navigate('/checkout')}
        className="w-full mt-4 bg-mango text-forest font-semibold rounded-xl2 py-3"
      >
        Proceed to Checkout
      </button>
    </div>
  )
}
