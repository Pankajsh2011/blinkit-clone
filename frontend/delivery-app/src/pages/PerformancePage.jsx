import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot, collection, query, where } from 'firebase/firestore'

export default function PerformancePage({ user, onNavigate, storeSettings = null }) {
  const [period, setPeriod] = useState('weekly') // 'daily' | 'weekly' | 'lifetime'
  const [partnerData, setPartnerData] = useState(null)
  const [deliveredOrders, setDeliveredOrders] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false)
      return
    }

    const unsubDoc = onSnapshot(
      doc(db, 'deliveryPartners', user.uid),
      (snap) => {
        if (snap.exists()) setPartnerData(snap.data())
        setLoading(false)
      },
      () => setLoading(false)
    )

    const qOrders = query(
      collection(db, 'orders'),
      where('deliveryPartnerId', '==', user.uid),
      where('status', '==', 'DELIVERED')
    )
    const unsubOrders = onSnapshot(qOrders, (snap) => {
      setDeliveredOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    })

    return () => {
      unsubDoc()
      unsubOrders()
    }
  }, [user?.uid])

  const now = new Date()
  const todayStr = now.toDateString()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - 7)

  const periodOrders = deliveredOrders.filter((o) => {
    if (period === 'lifetime') return true
    const ts = o.deliveredAt || o.updatedAt || o.createdAt
    const dt = ts?.toDate ? ts.toDate() : ts?.seconds ? new Date(ts.seconds * 1000) : null
    if (!dt) return false
    if (period === 'daily') return dt.toDateString() === todayStr
    return dt >= weekStart
  })

  // Compute average delivery duration from partnerAcceptedAt -> deliveredAt where available
  const durations = periodOrders
    .map((o) => {
      const start = o.partnerAcceptedAt?.seconds || o.createdAt?.seconds
      const end = o.deliveredAt?.seconds || o.updatedAt?.seconds
      if (!start || !end || end <= start) return null
      const mins = (end - start) / 60
      return mins > 0 && mins < 180 ? mins : null
    })
    .filter(Boolean)

  const avgDeliveryMinutes = durations.length > 0
    ? (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)
    : '—'

  const ratedOrders = deliveredOrders.filter((o) => Number(o.customerRating) > 0)
  const avgRating = ratedOrders.length > 0
    ? (ratedOrders.reduce((s, o) => s + Number(o.customerRating), 0) / ratedOrders.length).toFixed(2)
    : partnerData?.rating
      ? Number(partnerData.rating).toFixed(2)
      : 'New'

  const accepted = Number(partnerData?.acceptedOrders || 0)
  const rejected = Number(partnerData?.rejectedOrders || 0)
  const acceptanceRate = accepted + rejected > 0 ? Math.round((accepted / (accepted + rejected)) * 100) : 100
  const cancellationRate = accepted + rejected > 0 ? Math.round((rejected / (accepted + rejected)) * 100) : 0

  const lifetimeDelivered = deliveredOrders.length
  const levels = [
    { name: 'Bronze', min: 0, max: 50, badge: '🥉', color: 'from-amber-700 to-amber-900', perk: `Standard pay ₹${storeSettings?.riderBasePayout || 40}/order` },
    { name: 'Silver', min: 51, max: 150, badge: '🥈', color: 'from-slate-500 to-slate-700', perk: 'Priority hub pickup alerts' },
    { name: 'Gold', min: 151, max: 350, badge: '🥇', color: 'from-yellow-500 to-amber-600', perk: 'High-value order priority & Pro badge' },
    { name: 'Platinum', min: 351, max: 1000, badge: '💎', color: 'from-purple-600 to-indigo-700', perk: 'VIP Partner benefits & priority support' },
  ]

  const currentLevelIndex = lifetimeDelivered >= 351 ? 3 : lifetimeDelivered >= 151 ? 2 : lifetimeDelivered >= 51 ? 1 : 0
  const currentLevel = levels[currentLevelIndex]
  const nextLevel = levels[currentLevelIndex + 1]
  const progressToNext = nextLevel
    ? Math.min(100, Math.round(((lifetimeDelivered - currentLevel.min) / Math.max(1, nextLevel.min - currentLevel.min)) * 100))
    : 100

  const dailyTarget = Number(storeSettings?.dailyIncentiveTarget || 5)
  const dailyBonus = Number(storeSettings?.dailyIncentiveBonus || 50)
  const todayDelivered = deliveredOrders.filter((o) => {
    const ts = o.deliveredAt || o.updatedAt
    const dt = ts?.toDate ? ts.toDate() : null
    return dt && dt.toDateString() === todayStr
  }).length

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-xs text-ink/50">Loading Performance...</div>
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24 text-ink">
      <header className="bg-forest text-cream sticky top-0 z-40 shadow-md">
        <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate && onNavigate('menu')}
              className="w-9 h-9 rounded-xl bg-cream/10 hover:bg-cream/20 flex items-center justify-center text-lg"
            >
              ←
            </button>
            <div>
              <h1 className="font-display text-lg font-bold">My Performance</h1>
              <p className="text-[11px] text-cream/70">Live Firestore Score & Partner Tier</p>
            </div>
          </div>
          <span className="bg-mango text-forest font-extrabold text-[10px] px-2.5 py-1 rounded-full">
            {currentLevel.badge} {currentLevel.name}
          </span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Partner Tier Banner */}
        <div className={`bg-gradient-to-br ${currentLevel.color} text-white rounded-2xl p-4 shadow-md space-y-3`}>
          <div className="flex justify-between items-center">
            <div>
              <p className="text-[10px] uppercase font-bold text-white/80">Current Partner Tier</p>
              <h2 className="font-display text-xl font-black mt-0.5">
                {currentLevel.badge} {currentLevel.name} Captain
              </h2>
              <p className="text-xs text-white/85 mt-0.5">{currentLevel.perk}</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-black">{lifetimeDelivered}</p>
              <p className="text-[10px] text-white/80">Total Deliveries</p>
            </div>
          </div>

          {nextLevel && (
            <div className="space-y-1 pt-2 border-t border-white/20">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Next Tier: {nextLevel.badge} {nextLevel.name}</span>
                <span>{Math.max(0, nextLevel.min - lifetimeDelivered)} orders left</span>
              </div>
              <div className="w-full h-2 bg-black/25 rounded-full overflow-hidden">
                <div style={{ width: `${progressToNext}%` }} className="h-full bg-mango rounded-full transition-all" />
              </div>
            </div>
          )}
        </div>

        {/* Period Filter */}
        <div className="flex bg-slate-200/80 p-1 rounded-xl">
          {[
            { id: 'daily', label: 'Today' },
            { id: 'weekly', label: 'Last 7 Days' },
            { id: 'lifetime', label: 'All Time' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setPeriod(tab.id)}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                period === tab.id ? 'bg-white text-forest shadow-sm' : 'text-ink/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Real Live KPI Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm">
            <p className="text-[10px] text-ink/50 font-bold uppercase">Completed Deliveries</p>
            <p className="text-2xl font-black text-forest mt-1">{periodOrders.length}</p>
            <p className="text-[10px] text-ink/50 mt-0.5">Verified Firestore orders</p>
          </div>
          <div className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm">
            <p className="text-[10px] text-ink/50 font-bold uppercase">Customer Rating</p>
            <p className="text-2xl font-black text-mango mt-1">
              ⭐ {avgRating}
            </p>
            <p className="text-[10px] text-ink/50 mt-0.5">{ratedOrders.length} rated deliveries</p>
          </div>
          <div className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm">
            <p className="text-[10px] text-ink/50 font-bold uppercase">Acceptance Rate</p>
            <p className="text-2xl font-black text-emerald-700 mt-1">{acceptanceRate}%</p>
            <p className="text-[10px] text-ink/50 mt-0.5">
              {accepted} accepted / {rejected} declined
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm">
            <p className="text-[10px] text-ink/50 font-bold uppercase">Avg Delivery Time</p>
            <p className="text-2xl font-black text-ink mt-1">
              {avgDeliveryMinutes === '—' ? '—' : `${avgDeliveryMinutes}m`}
            </p>
            <p className="text-[10px] text-ink/50 mt-0.5">Pass rate: {100 - cancellationRate}%</p>
          </div>
        </div>

        {/* Today's Incentive Progress */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-xs text-ink">🎯 Today&apos;s Bonus Target ({todayDelivered}/{dailyTarget})</h3>
            <span className="text-xs font-extrabold text-forest">+₹{dailyBonus}</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              style={{ width: `${Math.min(100, Math.round((todayDelivered / Math.max(1, dailyTarget)) * 100))}%` }}
              className="h-full bg-emerald-500 rounded-full transition-all"
            />
          </div>
          <button
            onClick={() => onNavigate && onNavigate('incentives')}
            className="text-[11px] font-bold text-forest underline"
          >
            View All Daily & Weekly Milestones →
          </button>
        </div>
      </main>
    </div>
  )
}
