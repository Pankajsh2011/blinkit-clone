import React, { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { api, BASE_URL } from '../lib/api.js'

const STEPS = ['PLACED', 'CONFIRMED', 'PACKED', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERED']

export default function OrderTracking() {
  const { orderId } = useParams()
  const [order, setOrder] = useState(null)
  const [partnerLocation, setPartnerLocation] = useState(null)
  const [error, setError] = useState(null)
  const wsRef = useRef(null)

  useEffect(() => {
    let interval
    async function poll() {
      try {
        const o = await api.getOrder(orderId)
        setOrder(o)
        if (o.delivery_partner_id && !wsRef.current) {
          const wsUrl = BASE_URL.replace('http', 'ws').replace(':8000', ':8005')
          const ws = new WebSocket(`${wsUrl}/ws/track/${o.delivery_partner_id}`)
          ws.onmessage = (evt) => setPartnerLocation(JSON.parse(evt.data))
          wsRef.current = ws
        }
        if (o.status === 'DELIVERED' || o.status === 'CANCELLED') clearInterval(interval)
      } catch (e) {
        setError(e.message)
      }
    }
    poll()
    interval = setInterval(poll, 4000)
    return () => { clearInterval(interval); wsRef.current?.close() }
  }, [orderId])

  if (error) return <p className="text-red-600 text-sm">{error}</p>
  if (!order) return <p className="text-sm text-ink/50">Loading order...</p>

  const currentStepIdx = STEPS.indexOf(order.status)

  return (
    <div className="max-w-lg mx-auto">
      <h2 className="text-xl font-bold mb-1">Order Tracking</h2>
      <p className="text-xs text-ink/50 mb-6">Order #{order.id.slice(0, 8)}</p>

      <div className="bg-forest text-cream rounded-xl2 p-5 mb-6">
        <p className="text-sm text-cream/70">Status</p>
        <p className="text-2xl font-bold">{order.status.replaceAll('_', ' ')}</p>
        <p className="text-sm text-mango mt-1">ETA: {order.eta_minutes} mins</p>
        {partnerLocation && (
          <p className="text-xs text-cream/60 mt-2">Partner live at {partnerLocation.lat.toFixed(4)}, {partnerLocation.lng.toFixed(4)}</p>
        )}
      </div>

      <div className="flex justify-between mb-6">
        {STEPS.filter(s => s !== 'CANCELLED').map((step, idx) => (
          <div key={step} className="flex-1 flex flex-col items-center">
            <div className={`w-3 h-3 rounded-full ${idx <= currentStepIdx ? 'bg-mango' : 'bg-ink/15'}`} />
            {idx < STEPS.length - 1 && <div className={`h-0.5 w-full ${idx < currentStepIdx ? 'bg-mango' : 'bg-ink/15'}`} />}
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl2 border border-ink/10 p-4">
        <p className="text-sm font-semibold mb-2">Items</p>
        {order.items.map((i) => (
          <div key={i.product_id} className="flex justify-between text-sm py-1">
            <span>{i.product_name} × {i.quantity}</span>
            <span>₹{(i.unit_price * i.quantity).toFixed(0)}</span>
          </div>
        ))}
        <div className="flex justify-between text-sm font-semibold border-t mt-2 pt-2">
          <span>Grand total</span><span>₹{order.grand_total.toFixed(0)}</span>
        </div>
      </div>
    </div>
  )
}
