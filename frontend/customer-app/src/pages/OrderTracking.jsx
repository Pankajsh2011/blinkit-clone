import React, { useEffect, useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { onOrderUpdate, onPartnerLocationUpdate } from '../lib/api.js'
import { auth, db } from '../lib/firebase.js'
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore'

const STEPS = ['PLACED', 'CONFIRMED', 'PACKED', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERED']
const STEP_LABELS = ['Placed', 'Confirmed', 'Packed', 'Rider Assigned', 'On the Way', 'Delivered']
const STEP_ICONS = ['📝', '✅', '📦', '🚴', '🛵', '🎉']

export default function OrderTracking() {
  const { orderId } = useParams()
  const [order, setOrder] = useState(null)
  const [partnerInfo, setPartnerInfo] = useState(null)
  const [error, setError] = useState(null)
  const [eta, setEta] = useState(null)
  const partnerUnsubRef = useRef(null)

  useEffect(() => {
    const unsubOrder = onOrderUpdate(orderId, (orderData) => {
      // Check 6 (IDOR guard): prevent viewing another customer's order PII
      const currentUid = auth.currentUser?.uid
      if (orderData.customerId && orderData.customerId !== 'guest-customer' && currentUid && orderData.customerId !== currentUid) {
        setError('Unauthorized: Aap kisi aur customer ka order nahi dekh sakte.')
        return
      }
      setOrder(orderData)

      // Calculate ETA based on status
      const placedAt = orderData.createdAt?.toDate?.() || new Date()
      const now = new Date()
      const elapsedMin = Math.floor((now - placedAt) / 60000)
      const totalEta = orderData.etaMinutes || 30
      const remaining = Math.max(0, totalEta - elapsedMin)
      setEta(remaining)

      if (orderData.deliveryPartnerId && !partnerUnsubRef.current) {
        partnerUnsubRef.current = onPartnerLocationUpdate(
          orderData.deliveryPartnerId,
          (partnerData) => setPartnerInfo(partnerData)
        )
      }
    })

    return () => {
      unsubOrder()
      partnerUnsubRef.current?.()
    }
  }, [orderId])

  if (error) return <p className="text-red-600 text-sm text-center py-10">{error}</p>
  if (!order) return (
    <div className="text-center py-20">
      <div className="animate-spin w-10 h-10 border-4 border-forest border-t-transparent rounded-full mx-auto mb-4" />
      <p className="text-sm text-ink/50">Loading order tracking...</p>
    </div>
  )

  const currentStepIdx = STEPS.indexOf(order.status)
  const isDelivered = order.status === 'DELIVERED'
  const deliveryLat = order.deliveryLat || 19.076
  const deliveryLng = order.deliveryLng || 72.877
  const riderLat = partnerInfo?.lat
  const riderLng = partnerInfo?.lng

  // Map shows rider if available, otherwise delivery location
  const mapLat = riderLat || deliveryLat
  const mapLng = riderLng || deliveryLng

  const distanceKm = (riderLat && riderLng && deliveryLat && deliveryLng)
    ? (Math.sqrt(
        Math.pow((riderLat - deliveryLat) * 111, 2) +
        Math.pow((riderLng - deliveryLng) * 111 * Math.cos(deliveryLat * Math.PI / 180), 2)
      )).toFixed(1)
    : null

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold">{isDelivered ? 'Order Delivered!' : 'Live Order Tracking'}</h2>
          <p className="text-xs text-ink/50">Order #{order.id.slice(0, 8)}</p>
        </div>
        <Link to="/orders" className="text-xs text-forest font-semibold underline">All Orders</Link>
      </div>

      {/* ETA Hero Banner */}
      <div className={`${isDelivered ? 'bg-green-600' : 'bg-forest'} text-cream rounded-2xl p-5 shadow-md`}>
        <div className="flex justify-between items-start">
          <div>
            <p className="text-xs text-cream/70 uppercase font-semibold">
              {isDelivered ? 'Delivered Successfully' : 'Estimated Delivery'}
            </p>
            {isDelivered ? (
              <p className="text-2xl font-bold mt-0.5">Thank you! 🎉</p>
            ) : (
              <>
                <p className="text-3xl font-bold mt-0.5">
                  {eta !== null ? (eta === 0 ? 'Any moment!' : `${eta} min`) : 'Calculating...'}
                </p>
                <p className="text-xs text-cream/60 mt-1">Your order is being prepared & will reach you soon</p>
              </>
            )}
          </div>
          <span className="text-3xl">{isDelivered ? '✅' : '⚡'}</span>
        </div>

        {!isDelivered && (
          <div className="mt-4 flex items-center justify-between border-t border-cream/15 pt-3">
            <p className="text-sm text-mango font-bold">{order.status.replaceAll('_', ' ')}</p>
            <span className="text-[11px] bg-mango/20 text-mango px-2.5 py-0.5 rounded-full font-semibold animate-pulse">
              🔴 Live Tracking
            </span>
          </div>
        )}
      </div>

      {/* Delivery OTP & Cancel Order Controls */}
      {!isDelivered && order.status !== 'CANCELLED' && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-ink/10 p-3.5 shadow-sm">
          {order.deliveryOtp ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink/70">🔐 Delivery OTP:</span>
              <span className="font-mono text-base font-black tracking-widest bg-emerald-50 text-forest border border-emerald-200 px-3 py-1 rounded-lg">
                {order.deliveryOtp}
              </span>
            </div>
          ) : (
            <span className="text-xs text-ink/50">Order is active</span>
          )}
          {(order.status === 'PLACED' || order.status === 'CONFIRMED') && (
            <button
              onClick={async () => {
                if (!window.confirm('Kya aap ye order cancel karna chahte hain?')) return
                await updateDoc(doc(db, 'orders', order.id), {
                  status: 'CANCELLED',
                  cancelledBy: 'CUSTOMER',
                  updatedAt: serverTimestamp()
                })
              }}
              className="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg"
            >
              ✕ Cancel Order
            </button>
          )}
        </div>
      )}

      {/* 6-Step Visual Timeline */}
      <div className="bg-white rounded-xl border border-ink/10 p-4 shadow-sm">
        <div className="space-y-0">
          {STEPS.map((step, idx) => {
            const isDone = idx <= currentStepIdx
            const isCurrent = idx === currentStepIdx
            return (
              <div key={step} className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm ${isDone ? (isCurrent ? 'bg-mango text-forest ring-2 ring-mango/30' : 'bg-green-100 text-green-700') : 'bg-ink/5 text-ink/30'}`}>
                    {isDone ? STEP_ICONS[idx] : idx + 1}
                  </div>
                  {idx < STEPS.length - 1 && (
                    <div className={`w-0.5 h-6 ${isDone ? 'bg-green-300' : 'bg-ink/10'}`} />
                  )}
                </div>
                <div className={`pt-1.5 ${isCurrent ? 'font-bold text-forest' : isDone ? 'text-ink/70' : 'text-ink/30'}`}>
                  <p className="text-sm">{STEP_LABELS[idx]}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Delivery Address */}
      {order.deliveryAddress && (
        <div className="bg-white rounded-xl border border-ink/10 p-4 shadow-sm">
          <p className="text-xs font-bold text-ink/50 uppercase mb-1">Delivering to</p>
          <p className="text-sm text-ink/80">📍 {order.deliveryAddress}</p>
          {order.deliveryMobile && <p className="text-sm text-ink/80 mt-0.5">📞 {order.deliveryMobile}</p>}
        </div>
      )}

      {/* Live Map & Real-time Delivery Tracker */}
      {!isDelivered && (
        <div className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm space-y-3">
          <div className="flex justify-between items-center px-1">
            <div className="flex items-center gap-1.5">
              <span className="text-base">🗺️</span>
              <div>
                <p className="text-xs font-bold text-ink">
                  {riderLat ? 'Live Rider GPS Tracking' : 'Delivery Destination Map'}
                </p>
                {distanceKm !== null && (
                  <p className="text-[11px] text-forest font-bold">
                    🛵 Rider is ~{distanceKm} km away from your doorstep
                  </p>
                )}
              </div>
            </div>
            <span className="text-[10px] bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-green-600"></span>
              Live GPS
            </span>
          </div>

          {/* Embedded Google Map with dynamic key for continuous location refresh */}
          <div className="w-full h-60 rounded-xl overflow-hidden border border-ink/10 bg-slate-100 relative shadow-inner">
            <iframe
              key={`${mapLat}_${mapLng}`}
              title="Customer Live Tracking Map"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              loading="lazy"
              allowFullScreen
              src={`https://maps.google.com/maps?q=${mapLat},${mapLng}&z=15&output=embed`}
            />
          </div>

          {/* Route Info & Navigation Links */}
          <div className="space-y-2">
            {riderLat && deliveryLat && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&origin=${riderLat},${riderLng}&destination=${deliveryLat},${deliveryLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all"
              >
                <span>🗺️</span>
                <span>Open Full Route in Google Maps App ↗</span>
              </a>
            )}

            {riderLat && (
              <div className="bg-green-50 p-2.5 rounded-xl border border-green-200 text-[11px] flex justify-between items-center">
                <span className="font-semibold text-green-800 flex items-center gap-1">
                  <span>📡</span> Rider Moving Live Coordinates:
                </span>
                <span className="font-mono text-green-950 font-bold">{riderLat.toFixed(4)}, {riderLng.toFixed(4)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delivery Partner */}
      {partnerInfo && (
        <div className="bg-white rounded-xl border border-forest/20 p-4 shadow-sm">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <span className="text-3xl bg-forest/10 p-2 rounded-full">🚴</span>
              <div>
                <p className="text-xs text-ink/50 font-bold uppercase">Delivery Partner</p>
                <p className="text-sm font-bold text-ink">{partnerInfo.name || 'Assigned Rider'}</p>
                {partnerInfo.phone && <p className="text-xs text-ink/60">📞 {partnerInfo.phone}</p>}
              </div>
            </div>
            {partnerInfo.phone && (
              <a href={`tel:${partnerInfo.phone}`} className="bg-forest text-cream font-bold text-xs px-3.5 py-2 rounded-xl shadow-sm hover:opacity-90">
                📞 Call
              </a>
            )}
          </div>
        </div>
      )}

      {/* Bill Summary */}
      <div className="bg-white rounded-xl border border-ink/10 p-4 shadow-sm text-xs space-y-2">
        <p className="text-sm font-bold text-ink mb-1">Order Summary</p>
        {(order.items || []).map((i, idx) => (
          <div key={idx} className="flex justify-between text-ink/80 py-0.5">
            <span>{i.productName} × {i.quantity}</span>
            <span className="font-semibold">₹{(i.unitPrice * i.quantity).toFixed(0)}</span>
          </div>
        ))}
        <div className="border-t pt-2 space-y-1.5">
          <div className="flex justify-between text-ink/70">
            <span>Items total</span>
            <span>₹{Number(order.itemsTotal ?? 0).toFixed(2)}</span>
          </div>
          {Number(order.packagingFee ?? 0) > 0 && (
            <div className="flex justify-between text-ink/70">
              <span>Store packaging charges</span>
              <span>₹{Number(order.packagingFee).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-ink/70">
            <span>Delivery partner fee</span>
            <span>
              {Number(order.deliveryFee ?? 0) === 0 ? (
                <strong className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">FREE</strong>
              ) : (
                `₹${Number(order.deliveryFee).toFixed(2)}`
              )}
            </span>
          </div>
          {Number(order.platformFee ?? 0) > 0 && (
            <div className="flex justify-between text-ink/70">
              <span>Platform fee</span>
              <span>₹{Number(order.platformFee).toFixed(2)}</span>
            </div>
          )}
          {Number(order.codFee ?? 0) > 0 && (
            <div className="flex justify-between text-amber-800">
              <span>Pay on delivery fee</span>
              <span>+₹{Number(order.codFee).toFixed(2)}</span>
            </div>
          )}
          {Number(order.gstAmount ?? 0) > 0 && (
            <div className="flex justify-between text-ink/70">
              <span>Govt. Taxes (GST)</span>
              <span>₹{Number(order.gstAmount).toFixed(2)}</span>
            </div>
          )}
          {Number(order.discountAmount ?? 0) > 0 && (
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Discount</span>
              <span>-₹{Number(order.discountAmount).toFixed(2)}</span>
            </div>
          )}
          {Number(order.tipAmount ?? 0) > 0 && (
            <div className="flex justify-between text-amber-800 font-semibold">
              <span>Rider Tip</span>
              <span>+₹{Number(order.tipAmount).toFixed(2)}</span>
            </div>
          )}
          {Number(order.roundOff ?? 0) !== 0 && (
            <div className="flex justify-between text-ink/50 text-[11px]">
              <span>Cash round off</span>
              <span>{Number(order.roundOff) > 0 ? `+₹${Number(order.roundOff).toFixed(2)}` : `-₹${Math.abs(Number(order.roundOff)).toFixed(2)}`}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-sm text-ink pt-1.5 border-t">
            <span>Grand Total ({order.paymentMethod || 'UPI'})</span>
            <span className="text-forest">₹{Number(order.grandTotal ?? 0).toFixed(0)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
