import React, { useState } from 'react'

export default function PenaltyPage({ user, onNavigate }) {
  const [selectedPeriod, setSelectedPeriod] = useState('month') // 'month' | 'all'
  const [disputeModal, setDisputeModal] = useState(null) // penalty object to dispute
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeSuccess, setDisputeSuccess] = useState(false)

  const penalties = [
    {
      id: 'pen_101',
      orderId: 'FT-9821',
      type: 'LATE_DELIVERY',
      title: 'Late Delivery Beyond SLA',
      amount: 20,
      date: '24 Aug 2026',
      time: '04:30 PM',
      reason: 'Delivery delayed by 18 minutes past estimated customer window without traffic intimation.',
      status: 'DEDUCTED',
      disputed: false,
    },
    {
      id: 'pen_102',
      orderId: 'FT-8762',
      type: 'CUSTOMER_COMPLAINT',
      title: 'Customer Complaint - Item Spill',
      amount: 50,
      date: '21 Aug 2026',
      time: '08:15 PM',
      reason: 'Dairy packet leaked inside customer grocery bag due to improper bag packing.',
      status: 'DEDUCTED',
      disputed: false,
    },
    {
      id: 'pen_103',
      orderId: 'FT-7512',
      type: 'ORDER_CANCEL',
      title: 'Order Unassigned After Pickup',
      amount: 30,
      date: '18 Aug 2026',
      time: '12:45 PM',
      reason: 'Order was canceled by partner after marking "Picked Up" without contacting fleet manager.',
      status: 'DEDUCTED',
      disputed: true,
    },
    {
      id: 'pen_104',
      orderId: 'FT-6420',
      type: 'LATE_DELIVERY',
      title: 'Dark Store Dispatch Delay',
      amount: 20,
      date: '12 Aug 2026',
      time: '09:10 AM',
      reason: 'Rider took 14 minutes to reach dark store after accepting assignment.',
      status: 'DEDUCTED',
      disputed: false,
    },
  ]

  const totalDeducted = penalties.reduce((acc, p) => acc + p.amount, 0)
  const currentMonthDeducted = 100 // August

  const displayedTotal = selectedPeriod === 'month' ? currentMonthDeducted : totalDeducted

  function handleDisputeSubmit(e) {
    e.preventDefault()
    setDisputeSuccess(true)
    setTimeout(() => {
      setDisputeSuccess(false)
      setDisputeModal(null)
      setDisputeReason('')
    }, 1800)
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24">
      {/* Top Header */}
      <header className="bg-forest text-cream sticky top-0 z-40 px-4 py-4 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate && onNavigate('menu')}
              className="w-9 h-9 rounded-full bg-cream/10 hover:bg-cream/20 flex items-center justify-center text-lg transition-colors"
              aria-label="Back to Menu"
            >
              ←
            </button>
            <div>
              <h1 className="font-display text-lg font-bold">Penalties & Fines</h1>
              <p className="text-[11px] text-cream/70">Audit, Deductions & SLA Rules</p>
            </div>
          </div>
          <span className="text-2xl">⚠️</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Total Penalties Summary Card (Red Themed) */}
        <div className="bg-gradient-to-br from-red-600 to-rose-700 text-white rounded-2xl p-5 shadow-sm border border-red-500/30">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-red-100">Total Deductions</p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-3xl font-display font-black">-₹{displayedTotal}</span>
                <span className="text-xs text-red-200">
                  ({selectedPeriod === 'month' ? 'August 2026' : 'Lifetime'})
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-xl">
              📉
            </div>
          </div>

          {/* Period Selector Tabs */}
          <div className="flex gap-2 mt-4 pt-3 border-t border-white/20">
            <button
              onClick={() => setSelectedPeriod('month')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                selectedPeriod === 'month'
                  ? 'bg-white text-red-700 shadow-sm'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              This Month (₹{currentMonthDeducted})
            </button>
            <button
              onClick={() => setSelectedPeriod('all')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                selectedPeriod === 'all'
                  ? 'bg-white text-red-700 shadow-sm'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              All Time (₹{totalDeducted})
            </button>
          </div>
        </div>

        {/* Over-Speeding & Road Safety Warning */}
        <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200 flex items-start gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-lg shrink-0">
            🚨
          </div>
          <div className="text-xs space-y-1">
            <h3 className="font-bold text-amber-950">Over-Speeding Warning & Telematics</h3>
            <p className="text-amber-900/80 leading-relaxed">
              Speed above <strong>45 km/h</strong> in residential delivery zones triggers automatic telemetry alerts. 3 violations in a single week lead to a temporary 24-hour account cooldown.
            </p>
          </div>
        </div>

        {/* Penalty History List */}
        <div className="space-y-3">
          <div className="flex justify-between items-center px-1">
            <h2 className="font-display font-bold text-ink text-sm">Penalty History</h2>
            <span className="text-xs text-ink/50">{penalties.length} Incidents</span>
          </div>

          {penalties.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-2.5 transition-all hover:border-ink/20"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center text-sm font-bold">
                    {item.type === 'LATE_DELIVERY' ? '⏱️' : item.type === 'CUSTOMER_COMPLAINT' ? '📦' : '❌'}
                  </span>
                  <div>
                    <h3 className="font-bold text-ink text-xs">{item.title}</h3>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-ink/50">
                      <span className="font-mono font-semibold text-ink/70">#{item.orderId}</span>
                      <span>•</span>
                      <span>{item.date}, {item.time}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-bold text-red-600 text-sm">-₹{item.amount}</span>
                  <p className="text-[10px] text-red-500 font-medium">Deducted</p>
                </div>
              </div>

              {/* Reason Snippet */}
              <div className="bg-slate-50 rounded-xl p-2.5 text-xs text-ink/70 border border-ink/5">
                <p className="text-[10px] uppercase font-bold text-ink/40 mb-0.5">Audit Reason</p>
                <p className="leading-snug">{item.reason}</p>
              </div>

              {/* Dispute CTA */}
              <div className="flex justify-between items-center pt-1 border-t border-ink/5 text-xs">
                {item.disputed ? (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                    ⏳ Dispute In Review
                  </span>
                ) : (
                  <button
                    onClick={() => setDisputeModal(item)}
                    className="text-[11px] font-bold text-forest hover:text-mango transition-colors"
                  >
                    Raise Dispute / Appeal →
                  </button>
                )}
                <span className="text-[10px] text-ink/40">ID: {item.id}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Tips to Avoid Penalties */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-ink/10 pb-2.5">
            <span className="text-lg">💡</span>
            <h3 className="font-display font-bold text-ink text-sm">Tips to Avoid Penalties & Fines</h3>
          </div>

          <div className="space-y-2.5 text-xs text-ink/80">
            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-green-100 text-green-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <div>
                <strong className="text-ink">Swipe 'Reached Store' Promptly:</strong>
                <p className="text-ink/60 mt-0.5">Always reach the dark store within 5 minutes of order assignment to keep SLA intact.</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-green-100 text-green-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <div>
                <strong className="text-ink">Careful Item Handling:</strong>
                <p className="text-ink/60 mt-0.5">Always carry eggs, bakery items, and milk in upright partitions in your delivery bag.</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-green-100 text-green-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <div>
                <strong className="text-ink">Report Traffic or Bike Breakdown:</strong>
                <p className="text-ink/60 mt-0.5">If delayed by traffic or tyre puncture, call partner helpline immediately to pause the timer penalty.</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-green-100 text-green-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                4
              </span>
              <div>
                <strong className="text-ink">Polite Customer Interaction:</strong>
                <p className="text-ink/60 mt-0.5">A 5-star rating cancels out minor delays and grants bonus FreshTokry Coins!</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Dispute Modal */}
      {disputeModal && (
        <div className="fixed inset-0 bg-ink/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b pb-2">
              <div>
                <h3 className="font-bold text-ink text-sm">Dispute Penalty</h3>
                <p className="text-[11px] text-ink/50">Order #{disputeModal.orderId} (-₹{disputeModal.amount})</p>
              </div>
              <button
                onClick={() => setDisputeModal(null)}
                className="text-ink/40 hover:text-ink text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {disputeSuccess ? (
              <div className="text-center py-6 space-y-2">
                <span className="text-4xl block">✅</span>
                <p className="font-bold text-ink text-sm">Dispute Ticket Submitted!</p>
                <p className="text-xs text-ink/60">
                  Our Fleet Audit Team will review telematics and GPS logs within 24 hours.
                </p>
              </div>
            ) : (
              <form onSubmit={handleDisputeSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-ink block mb-1">Select Dispute Reason *</label>
                  <select
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50"
                    required
                  >
                    <option value="">-- Choose Reason --</option>
                    <option value="store_delay">Dark Store Packing Was Delayed</option>
                    <option value="wrong_address">Customer Address/Pin Was Incorrect</option>
                    <option value="rain_traffic">Heavy Rain / Waterlogging</option>
                    <option value="app_glitch">App GPS / Sync Issue</option>
                    <option value="customer_unavailable">Customer Not Answering Doorbell/Call</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-ink block mb-1">Additional Explanation</label>
                  <textarea
                    rows={3}
                    placeholder="Provide details about what happened..."
                    className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 resize-none"
                    required
                  />
                </div>

                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDisputeModal(null)}
                    className="flex-1 bg-slate-100 text-ink font-bold py-2.5 rounded-xl text-xs hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-forest text-cream font-bold py-2.5 rounded-xl text-xs hover:opacity-90 shadow-sm"
                  >
                    Submit Appeal
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
