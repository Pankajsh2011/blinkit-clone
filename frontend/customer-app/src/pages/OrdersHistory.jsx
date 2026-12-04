import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { getUserOrders, submitOrderReview } from '../lib/api.js'

const STATUS_COLOR = {
  PLACED: 'bg-blue-100 text-blue-700',
  CONFIRMED: 'bg-blue-100 text-blue-700',
  PACKED: 'bg-yellow-100 text-yellow-700',
  ASSIGNED: 'bg-purple-100 text-purple-700',
  OUT_FOR_DELIVERY: 'bg-orange-100 text-orange-700',
  DELIVERED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
}

export default function OrdersHistory() {
  const { user } = useAuth()
  const { addItem } = useCart()
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reviewOrder, setReviewOrder] = useState(null)
  const [reviewForm, setReviewForm] = useState({ productRating: 5, deliveryRating: 5, comment: '' })
  const [reviewLoading, setReviewLoading] = useState(false)

  useEffect(() => {
    if (!user) return
    getUserOrders(user.uid)
      .then(setOrders)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [user])

  function handleReorder(orderItems) {
    if (!orderItems) return
    for (const item of orderItems) {
      addItem({
        id: item.productId,
        name: item.productName,
        sellingPrice: item.unitPrice
      })
    }
    navigate('/cart')
  }

  async function handleReviewSubmit(e) {
    e.preventDefault()
    if (!reviewOrder) return
    setReviewLoading(true)
    try {
      await submitOrderReview(reviewOrder.id, reviewForm)
      alert('Thank you for your advanced review! Your feedback helps us improve.')
      setReviewOrder(null)
      setReviewForm({ productRating: 5, deliveryRating: 5, comment: '' })
    } catch (err) {
      alert(err.message)
    } finally {
      setReviewLoading(false)
    }
  }

  if (loading) return <div className="text-center py-12 text-ink/50 text-sm">Loading your orders...</div>

  return (
    <div className="max-w-xl mx-auto">
      <h2 className="text-xl font-bold mb-4">My Orders History</h2>
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {orders.length === 0 ? (
        <div className="bg-white rounded-xl2 border border-ink/10 p-8 text-center">
          <span className="text-4xl block mb-2">📦</span>
          <p className="font-bold text-ink mb-1">No Orders Placed Yet</p>
          <p className="text-xs text-ink/50 mb-4">Start shopping fresh produce & essentials on FreshTokry!</p>
          <Link to="/" className="bg-forest text-cream font-bold text-xs px-5 py-2.5 rounded-xl inline-block">
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div key={o.id} className="bg-white rounded-xl2 border border-ink/10 p-4 shadow-sm space-y-3">
              <div className="flex justify-between items-start border-b pb-2">
                <div>
                  <p className="font-mono text-xs font-bold text-ink">#{o.id.slice(0, 8)}</p>
                  <p className="text-[11px] text-ink/40 mt-0.5">
                    {o.createdAt?.toMillis ? new Date(o.createdAt.toMillis()).toLocaleString() : 'Recent Order'}
                  </p>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${STATUS_COLOR[o.status] || 'bg-slate-100 text-slate-700'}`}>
                  {o.status.replaceAll('_', ' ')}
                </span>
              </div>

              {/* Order Items Summary */}
              <div className="text-xs text-ink/70 space-y-1">
                {(o.items || []).map((item, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{item.productName} × {item.quantity}</span>
                    <span className="font-semibold">₹{(item.unitPrice * item.quantity).toFixed(0)}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center border-t pt-2 text-xs">
                <div>
                  <span className="text-ink/50">Total Paid: </span>
                  <span className="font-bold text-forest text-sm">₹{(o.grandTotal || 0).toFixed(0)}</span>
                  <span className="text-[10px] text-ink/40 ml-1">({o.paymentMethod || 'UPI'})</span>
                </div>
                <div className="flex gap-2">
                  {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' ? (
                    <button
                      onClick={() => navigate(`/orders/${o.id}`)}
                      className="bg-forest text-cream font-bold text-xs px-3 py-1.5 rounded-lg"
                    >
                      Track Live 🔴
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      {o.status === 'DELIVERED' && (
                        <button
                          onClick={() => setReviewOrder(o)}
                          className="bg-mango text-forest font-bold text-xs px-3 py-1.5 rounded-lg hover:opacity-90"
                        >
                          ⭐ Rate & Review
                        </button>
                      )}
                      <button
                        onClick={() => handleReorder(o.items)}
                        className="border border-forest text-forest font-bold text-xs px-3 py-1.5 rounded-lg hover:bg-forest hover:text-cream"
                      >
                        Re-Order 🛍️
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Advanced Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 bg-ink/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-xl">
            <h3 className="font-display font-bold text-lg text-ink">Rate Your Experience</h3>
            <p className="text-xs text-ink/60">Order #{reviewOrder.id.slice(0, 8)}</p>
            
            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-ink block mb-1">🛒 Product Quality (1-5)</label>
                <input 
                  type="range" min="1" max="5" 
                  value={reviewForm.productRating} 
                  onChange={(e) => setReviewForm({...reviewForm, productRating: parseInt(e.target.value)})}
                  className="w-full accent-mango"
                />
                <div className="flex justify-between text-[10px] font-bold text-ink/50">
                  <span>Poor</span><span>{reviewForm.productRating} Stars</span><span>Excellent</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">🛵 Delivery Partner Experience (1-5)</label>
                <input 
                  type="range" min="1" max="5" 
                  value={reviewForm.deliveryRating} 
                  onChange={(e) => setReviewForm({...reviewForm, deliveryRating: parseInt(e.target.value)})}
                  className="w-full accent-forest"
                />
                <div className="flex justify-between text-[10px] font-bold text-ink/50">
                  <span>Poor</span><span>{reviewForm.deliveryRating} Stars</span><span>Excellent</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">💬 Detailed Feedback (Optional)</label>
                <textarea 
                  rows="3"
                  placeholder="Tell us what you liked or what we can improve..."
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({...reviewForm, comment: e.target.value})}
                  className="w-full border border-ink/20 rounded-lg p-2.5 text-xs outline-none focus:border-forest"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => setReviewOrder(null)}
                  className="flex-1 py-2.5 rounded-xl border border-ink/20 text-ink text-xs font-bold"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={reviewLoading}
                  className="flex-1 py-2.5 rounded-xl bg-forest text-cream text-xs font-bold disabled:opacity-50"
                >
                  {reviewLoading ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
