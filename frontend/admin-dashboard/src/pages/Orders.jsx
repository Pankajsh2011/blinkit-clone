import React, { useEffect, useState } from 'react'
import { api } from '../lib/api.js'

const NEXT_STATUS = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PACKED',
  PACKED: 'ASSIGNED',
  ASSIGNED: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
}

const STATUS_COLOR = {
  PLACED: 'bg-ink/10 text-ink',
  CONFIRMED: 'bg-blue-100 text-blue-700',
  PACKED: 'bg-yellow-100 text-yellow-700',
  ASSIGNED: 'bg-purple-100 text-purple-700',
  OUT_FOR_DELIVERY: 'bg-orange-100 text-orange-700',
  DELIVERED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
}

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [error, setError] = useState(null)

  async function load() {
    try { setOrders(await api.orders()) } catch (e) { setError(e.message) }
  }

  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t) }, [])

  async function advance(order) {
    const next = NEXT_STATUS[order.status]
    if (!next) return
    try {
      await api.updateOrderStatus(order.id, { status: next })
      load()
    } catch (e) { setError(e.message) }
  }

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Orders</h2>
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Status</th>
              <th className="p-3">Total</th>
              <th className="p-3">Address</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="p-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
                <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLOR[o.status]}`}>{o.status}</span></td>
                <td className="p-3">₹{o.grand_total.toFixed(0)}</td>
                <td className="p-3 text-ink/60 max-w-xs truncate">{o.delivery_address}</td>
                <td className="p-3">
                  {NEXT_STATUS[o.status] && (
                    <button onClick={() => advance(o)} className="text-xs font-semibold text-forest underline">
                      Mark {NEXT_STATUS[o.status]}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-ink/40">No orders yet</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
