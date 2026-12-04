import React, { useState } from 'react'

export default function SubscriptionPage({ user, onNavigate, storeSettings }) {
  const [currentPlan, setCurrentPlan] = useState('free') // 'free' | 'premium' | 'diamond'
  const [selectedModalPlan, setSelectedModalPlan] = useState(null)
  const [txnRef, setTxnRef] = useState('')
  const [isSubscribing, setIsSubscribing] = useState(false)
  const [subscribedToast, setSubscribedToast] = useState(null)

  const storeUpi = storeSettings?.upiId || 'freshtokry@upi'
  const storeMerchant = encodeURIComponent(storeSettings?.merchantName || 'FreshTokry')

  const plans = [
    {
      id: 'free',
      name: 'FreshTokry Starter',
      price: 0,
      period: 'Forever Free',
      badge: 'Current Plan',
      theme: 'border-ink/15 bg-white',
      accentColor: 'text-ink',
      features: [
        'Standard Dark Store Order Dispatch',
        'Base Payout: ₹40 per delivery',
        'Standard In-App Chat Support',
        'Twice a Week Payout Cycle',
        'Standard Rain Surge Bonus',
      ],
      ctaText: 'Active Plan',
      isCurrent: currentPlan === 'free',
    },
    {
      id: 'premium',
      name: 'Rider Pro Gold',
      price: 299,
      period: '/ month',
      badge: 'Most Popular ⭐',
      theme: 'border-amber-400 bg-gradient-to-b from-amber-50/70 to-white ring-1 ring-amber-300',
      accentColor: 'text-amber-700',
      features: [
        '⚡ 2x Priority Order Dispatch during peak lunch & dinner',
        '💰 +10% Bonus Payout on every delivery (+₹4 per order)',
        '🎧 Dedicated VIP Partner Helpline Support (0 min wait)',
        '⚡ Zero-Fee Instant Daily Earnings Payouts',
        '🎁 2x FreshTokry Coins multiplier on 5-star ratings',
      ],
      ctaText: 'Upgrade to Pro (₹299/mo)',
      isCurrent: currentPlan === 'premium',
    },
    {
      id: 'diamond',
      name: 'Rider Diamond Elite',
      price: 599,
      period: '/ month',
      badge: 'Ultimate Elite 👑',
      theme: 'border-purple-400 bg-gradient-to-b from-purple-50/70 to-white ring-1 ring-purple-300',
      accentColor: 'text-purple-700',
      features: [
        '🚀 Highest Priority Smart Dispatch in any dark store cluster',
        '💰 +15% Bonus Payout on every delivery (+₹6 per order)',
        '🛡️ Additional ₹5 Lakh Family Health & Accidental Top-up',
        '⛽ 5% Cashback on Partner HPCL/IndianOil Petrol Pumps',
        '🎓 Free Pro Rider Safety Gear (Branded Raincoat, Helmet & Bag)',
        '⚡ Unlimited Instant Instant Payout Settlements',
      ],
      ctaText: 'Upgrade to Diamond (₹599/mo)',
      isCurrent: currentPlan === 'diamond',
    },
  ]

  const comparisonRows = [
    { feature: 'Order Allocation Priority', free: 'Standard', premium: '⚡ High', diamond: '🚀 Highest' },
    { feature: 'Payout Boost / Order', free: 'Standard (₹40)', premium: '+10% (₹44)', diamond: '+15% (₹46)' },
    { feature: 'Instant Daily Payouts', free: '₹5/transfer', premium: 'Free (Daily)', diamond: 'Unlimited Free' },
    { feature: 'Coins Multiplier', free: '1x', premium: '2x', diamond: '3x' },
    { feature: 'Insurance Cover Top-Up', free: 'Base Cover', premium: 'Base Cover', diamond: '+₹5 Lakh Extra' },
    { feature: 'Partner VIP Support', free: 'Chat only', premium: 'VIP Helpline', diamond: 'Dedicated Manager' },
    { feature: 'Fuel Cashback Discount', free: 'None', premium: '2%', diamond: '5% at HPCL/IOCL' },
  ]

  function handleSubscribeSubmit(e) {
    e.preventDefault()
    setIsSubscribing(true)
    setTimeout(() => {
      setIsSubscribing(false)
      setCurrentPlan(selectedModalPlan.id)
      setSubscribedToast(`Congratulations! Upgraded to ${selectedModalPlan.name} plan successfully!`)
      setSelectedModalPlan(null)
      setTxnRef('')
      setTimeout(() => setSubscribedToast(null), 4000)
    }, 1500)
  }

  const qrAmount = selectedModalPlan ? selectedModalPlan.price : 299
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=upi://pay?pa=${encodeURIComponent(storeUpi)}%26pn=${storeMerchant}%26am=${qrAmount}`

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
              <h1 className="font-display text-lg font-bold">Partner Pro Subscriptions</h1>
              <p className="text-[11px] text-cream/70">Maximize Your Daily Delivery Earnings</p>
            </div>
          </div>
          <span className="text-2xl">👑</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Toast Alert */}
        {subscribedToast && (
          <div className="bg-green-700 text-white text-xs font-bold p-3.5 rounded-xl shadow-lg flex items-center gap-2 animate-in fade-in">
            <span>🎉</span>
            <span>{subscribedToast}</span>
          </div>
        )}

        {/* Hero ROI Banner */}
        <div className="bg-gradient-to-br from-forest to-forest-light text-cream rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <span className="text-[11px] font-bold bg-mango/20 text-mango px-2.5 py-0.5 rounded-full inline-block mb-1.5">
            📈 Earnings Calculator
          </span>
          <h2 className="text-lg font-display font-bold">Earn ₹3,500+ Extra Every Month</h2>
          <p className="text-xs text-cream/80 mt-1">
            With 10% to 15% payout booster and priority dispatch during peak orders, the plan pays for itself in just 3 days of deliveries!
          </p>
        </div>

        {/* Subscription Plan Cards */}
        <div className="space-y-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl border p-4 shadow-sm transition-all relative ${plan.theme}`}
            >
              {plan.badge && (
                <span className="absolute top-3 right-3 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-forest text-cream shadow-sm">
                  {plan.badge}
                </span>
              )}

              <div>
                <h3 className="font-display font-bold text-ink text-base">{plan.name}</h3>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-black font-display text-ink">
                    ₹{plan.price}
                  </span>
                  <span className="text-xs text-ink/60">{plan.period}</span>
                </div>
              </div>

              {/* Feature Checklist */}
              <div className="mt-3.5 pt-3 border-t border-ink/10 space-y-2 text-xs">
                {plan.features.map((feat, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-ink/80">
                    <span className="text-green-600 font-bold">✓</span>
                    <span className="leading-snug">{feat}</span>
                  </div>
                ))}
              </div>

              {/* Action CTA Button */}
              <div className="mt-4 pt-1">
                {plan.isCurrent ? (
                  <div className="w-full bg-slate-100 text-forest text-center font-bold py-2.5 rounded-xl text-xs border border-forest/20 flex items-center justify-center gap-1.5">
                    <span>✓</span> Current Active Plan
                  </div>
                ) : (
                  <button
                    onClick={() => setSelectedModalPlan(plan)}
                    className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-xs hover:opacity-90 shadow-sm transition-all"
                  >
                    {plan.ctaText}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Benefits Comparison Table */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-ink/10 pb-2">
            <h3 className="font-display font-bold text-ink text-sm flex items-center gap-1.5">
              <span>📊</span> Plan Benefits Comparison
            </h3>
          </div>

          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-ink/10 text-ink/60">
                  <th className="py-2 px-1 font-bold">Benefit</th>
                  <th className="py-2 px-1 font-bold text-center">Free</th>
                  <th className="py-2 px-1 font-bold text-center text-amber-700">Pro (₹299)</th>
                  <th className="py-2 px-1 font-bold text-center text-purple-700">Diamond (₹599)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5 text-ink/80">
                {comparisonRows.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-slate-50/50' : 'bg-white'}>
                    <td className="py-2 px-1 font-medium">{row.feature}</td>
                    <td className="py-2 px-1 text-center font-mono text-[10px] text-ink/60">{row.free}</td>
                    <td className="py-2 px-1 text-center font-bold text-[10px] text-amber-800">{row.premium}</td>
                    <td className="py-2 px-1 text-center font-bold text-[10px] text-purple-800">{row.diamond}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Money Back Guarantee Note */}
        <div className="bg-slate-100 rounded-xl p-3 text-center text-xs text-ink/60">
          <p>
            🛡️ 7-Day Money Back Guarantee: If you do not earn more with Pro within 7 days, get a 100% refund.
          </p>
        </div>
      </main>

      {/* Subscribe UPI Payment Modal */}
      {selectedModalPlan && (
        <div className="fixed inset-0 bg-ink/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-2">
              <div>
                <h3 className="font-bold text-ink text-base">Subscribe: {selectedModalPlan.name}</h3>
                <p className="text-xs text-forest font-bold">Amount to Pay: ₹{selectedModalPlan.price}</p>
              </div>
              <button
                onClick={() => setSelectedModalPlan(null)}
                className="text-ink/40 hover:text-ink text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="text-center space-y-3">
              <p className="text-xs text-ink/70">
                Scan the QR code with any UPI app (GPay, PhonePe, Paytm, BHIM):
              </p>

              <div className="bg-white border-2 border-forest/20 rounded-2xl p-2 inline-block shadow-inner">
                <img
                  src={qrCodeUrl}
                  alt="Subscription UPI QR Code"
                  className="w-48 h-48 mx-auto rounded-xl"
                />
              </div>

              <div className="bg-slate-50 p-2 rounded-xl text-xs font-mono flex justify-between items-center border border-ink/10">
                <span className="text-ink/60">UPI ID:</span>
                <span className="font-bold text-forest select-all">{storeUpi}</span>
              </div>

              <a
                href={`upi://pay?pa=${encodeURIComponent(storeUpi)}&pn=${storeMerchant}&am=${qrAmount}&cu=INR&tn=${encodeURIComponent(`FreshTokry ${selectedModalPlan?.name || 'Subscription'}`)}`}
                className="w-full bg-gradient-to-r from-amber-500 to-mango text-ink font-bold py-2.5 rounded-xl text-xs shadow flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-98 transition-all"
              >
                <span>⚡</span>
                <span>Open UPI App to Pay ₹{qrAmount}</span>
              </a>
            </div>

            <form onSubmit={handleSubscribeSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-ink block mb-1">
                  Enter 12-Digit UPI Transaction Ref / UTR *
                </label>
                <input
                  type="text"
                  value={txnRef}
                  onChange={(e) => setTxnRef(e.target.value)}
                  placeholder="e.g. 423589123456"
                  maxLength={12}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest font-mono"
                  required
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedModalPlan(null)}
                  className="flex-1 bg-slate-100 text-ink font-bold py-2.5 rounded-xl text-xs hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubscribing}
                  className="flex-1 bg-forest text-cream font-bold py-2.5 rounded-xl text-xs hover:opacity-90 shadow-sm disabled:opacity-50"
                >
                  {isSubscribing ? 'Activating Plan...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
