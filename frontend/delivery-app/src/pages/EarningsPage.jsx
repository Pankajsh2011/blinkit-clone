import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { collection, query, where, onSnapshot } from 'firebase/firestore'

function getOrderDate(ord) {
  const ts = ord.deliveredAt || ord.updatedAt || ord.createdAt
  if (ts?.toDate) return ts.toDate()
  if (ts?.seconds) return new Date(ts.seconds * 1000)
  return new Date()
}

export default function EarningsPage({ user, onNavigate, storeSettings = null }) {
  const [selectedTab, setSelectedTab] = useState('today') // 'today' | 'week' | 'month'
  const [realOrders, setRealOrders] = useState([])
  const [bonusTxns, setBonusTxns] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false)
      return
    }

    const q = query(
      collection(db, 'orders'),
      where('deliveryPartnerId', '==', user.uid),
      where('status', '==', 'DELIVERED')
    )
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const orders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
        orders.sort((a, b) => getOrderDate(b).getTime() - getOrderDate(a).getTime())
        setRealOrders(orders)
        setLoading(false)
      },
      () => setLoading(false)
    )

    const qTxns = query(
      collection(db, 'walletTransactions'),
      where('partnerId', '==', user.uid),
      where('category', '==', 'Bonus')
    )
    const unsubBonus = onSnapshot(qTxns, (snap) => {
      setBonusTxns(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    })

    return () => {
      unsubscribe()
      unsubBonus()
    }
  }, [user?.uid])

  const baseRate = Number(storeSettings?.riderBasePayout || 40)
  const distRate = Number(storeSettings?.riderDistancePayPerKm || 5)

  const now = new Date()
  const todayStr = now.toDateString()
  const weekStart = new Date(now)
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(now.getDate() - 6)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const mapOrderToTrip = (ord) => {
    const dt = getOrderDate(ord)
    const distKm = Number(ord.distanceKm || 0)
    const distPay = distKm > 0 ? Math.round(distKm * distRate) : 0
    const tip = Number(ord.tipAmount || 0)
    const total = baseRate + distPay + tip
    return {
      id: ord.id.slice(0, 8).toUpperCase(),
      rawDate: dt,
      time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      date: dt.toDateString() === todayStr ? 'Today' : dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      customerName: ord.customerName || ord.userName || 'Customer',
      address: ord.deliveryAddress || 'Customer Address',
      distanceKm: distKm,
      basePay: baseRate,
      distancePay: distPay,
      tip,
      total,
      paymentMethod: ord.paymentCollectedVia || ord.paymentMethod || 'UPI',
    }
  }

  const allTrips = realOrders.map(mapOrderToTrip)

  const filteredTrips = allTrips.filter((t) => {
    if (selectedTab === 'today') return t.rawDate.toDateString() === todayStr
    if (selectedTab === 'week') return t.rawDate >= weekStart
    return t.rawDate >= monthStart
  })

  const filteredBonus = bonusTxns
    .filter((b) => {
      const dt = b.createdAt?.toDate ? b.createdAt.toDate() : new Date()
      if (selectedTab === 'today') return dt.toDateString() === todayStr
      if (selectedTab === 'week') return dt >= weekStart
      return dt >= monthStart
    })
    .reduce((sum, b) => sum + Number(b.amount || 0), 0)

  const tripsTotal = filteredTrips.reduce((acc, curr) => acc + curr.total, 0)
  const totalBase = filteredTrips.reduce((acc, curr) => acc + curr.basePay, 0)
  const totalDistPay = filteredTrips.reduce((acc, curr) => acc + curr.distancePay, 0)
  const totalTips = filteredTrips.reduce((acc, curr) => acc + curr.tip, 0)
  const grandPeriodEarnings = tripsTotal + filteredBonus

  // Real 7-day bar chart data (last 7 calendar days)
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const weeklyData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(now.getDate() - (6 - i))
    const dStr = d.toDateString()
    const amt = allTrips.filter((t) => t.rawDate.toDateString() === dStr).reduce((s, t) => s + t.total, 0)
    return {
      day: dayNames[d.getDay()],
      amount: amt,
      isToday: dStr === todayStr,
    }
  })

  const maxWeeklyAmount = Math.max(100, ...weeklyData.map((d) => d.amount))
  const weeklyChartTotal = weeklyData.reduce((s, d) => s + d.amount, 0)
  const bestDayObj = weeklyData.reduce((best, cur) => (cur.amount > best.amount ? cur : best), { day: '—', amount: 0 })

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24 text-ink">
      {/* Top Header */}
      <header className="bg-forest text-cream sticky top-0 z-40 shadow-md">
        <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate && onNavigate('home')}
              aria-label="Back to home"
              className="w-9 h-9 rounded-xl bg-cream/10 hover:bg-cream/20 flex items-center justify-center text-lg active:scale-95 transition-transform"
            >
              ←
            </button>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight">My Earnings</h1>
              <p className="text-[11px] text-cream/70">Partner: {user?.displayName?.split('|')[0] || user?.email?.split('@')[0] || 'Captain'}</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate && onNavigate('wallet')}
            className="flex items-center gap-1.5 bg-mango text-forest font-bold text-xs px-3 py-1.5 rounded-lg shadow-sm hover:opacity-90 active:scale-95 transition-all"
          >
            <span>👛</span>
            <span>Wallet</span>
          </button>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Date Filter Tabs */}
        <div className="flex bg-slate-200/80 p-1 rounded-xl shadow-inner">
          <button
            onClick={() => setSelectedTab('today')}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
              selectedTab === 'today' ? 'bg-white text-forest shadow-sm' : 'text-ink/60 hover:text-ink'
            }`}
          >
            📅 Today
          </button>
          <button
            onClick={() => setSelectedTab('week')}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
              selectedTab === 'week' ? 'bg-white text-forest shadow-sm' : 'text-ink/60 hover:text-ink'
            }`}
          >
            📊 Last 7 Days
          </button>
          <button
            onClick={() => setSelectedTab('month')}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
              selectedTab === 'month' ? 'bg-white text-forest shadow-sm' : 'text-ink/60 hover:text-ink'
            }`}
          >
            🗓️ This Month
          </button>
        </div>

        {/* Hero Earnings Summary Card */}
        <div className="bg-forest text-cream rounded-2xl p-5 shadow-md relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-mango/15 rounded-full blur-2xl pointer-events-none" />

          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-[11px] text-cream/70 font-semibold uppercase tracking-wider">
                {selectedTab === 'today' ? "Today's Real Earnings" : selectedTab === 'week' ? 'Last 7 Days Earnings' : "This Month's Earnings"}
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-3xl font-display font-black text-mango">
                  ₹{grandPeriodEarnings.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
            <span className="text-xs font-bold bg-cream/15 text-cream px-2.5 py-1 rounded-full border border-cream/20">
              Live Ledger
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 bg-black/20 p-3 rounded-xl border border-white/10 text-center">
            <div>
              <p className="text-[10px] text-cream/60 uppercase font-bold">Delivered</p>
              <p className="text-base font-bold text-cream mt-0.5">{filteredTrips.length}</p>
            </div>
            <div className="border-x border-white/10">
              <p className="text-[10px] text-cream/60 uppercase font-bold">Bonuses</p>
              <p className="text-base font-bold text-emerald-300 mt-0.5">₹{filteredBonus}</p>
            </div>
            <div>
              <p className="text-[10px] text-cream/60 uppercase font-bold">Avg/Trip</p>
              <p className="text-base font-bold text-mango mt-0.5">
                ₹{filteredTrips.length > 0 ? Math.round(grandPeriodEarnings / filteredTrips.length) : 0}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-cream/15 grid grid-cols-2 gap-2 text-xs">
            <div className="flex justify-between text-cream/80">
              <span>Base Pay (₹{baseRate}/trip):</span>
              <span className="font-semibold text-cream">₹{totalBase}</span>
            </div>
            <div className="flex justify-between text-cream/80">
              <span>Distance Pay (₹{distRate}/km):</span>
              <span className="font-semibold text-cream">₹{totalDistPay}</span>
            </div>
            <div className="flex justify-between text-cream/80">
              <span>Customer Tips:</span>
              <span className="font-semibold text-mango">₹{totalTips}</span>
            </div>
            <div className="flex justify-between text-cream/80">
              <span>Incentive Bonus:</span>
              <span className="font-semibold text-green-300">₹{filteredBonus}</span>
            </div>
          </div>
        </div>

        {/* Weekly Real Bar Chart */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <div>
              <h2 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
                <span>📊</span> 7-Day Real Performance
              </h2>
              <p className="text-[10px] text-ink/50">Actual daily payouts from completed deliveries</p>
            </div>
            <span className="text-[10px] font-bold text-forest bg-forest/10 px-2 py-0.5 rounded-full">
              Total: ₹{weeklyChartTotal}
            </span>
          </div>

          <div className="pt-4 pb-2 px-1">
            <div className="h-32 flex items-end justify-between gap-2 border-b border-ink/10 pb-2">
              {weeklyData.map((item, idx) => {
                const heightPercent = item.amount > 0 ? Math.max(12, Math.round((item.amount / maxWeeklyAmount) * 100)) : 4
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end">
                    <span className="text-[9px] font-bold text-ink/70 mb-1">
                      {item.amount > 0 ? `₹${item.amount}` : '—'}
                    </span>
                    <div className="w-full max-w-[26px] bg-slate-100 rounded-t-lg overflow-hidden flex items-end h-full">
                      <div
                        style={{ height: `${heightPercent}%` }}
                        className={`w-full rounded-t-md transition-all duration-500 ${
                          item.isToday ? 'bg-mango' : item.amount > 0 ? 'bg-forest/80' : 'bg-slate-200'
                        }`}
                      />
                    </div>
                    <span className={`text-[10px] mt-1.5 font-bold ${item.isToday ? 'text-forest underline' : 'text-ink/60'}`}>
                      {item.day}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Summary Stats Grid */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-white rounded-2xl border border-ink/10 p-3 shadow-sm text-center">
            <span className="text-xl block mb-1">⚡</span>
            <p className="text-[10px] text-ink/50 uppercase font-bold">Lifetime Orders</p>
            <p className="text-sm font-bold text-forest mt-0.5">{allTrips.length}</p>
          </div>
          <div className="bg-white rounded-2xl border border-ink/10 p-3 shadow-sm text-center">
            <span className="text-xl block mb-1">🏆</span>
            <p className="text-[10px] text-ink/50 uppercase font-bold">Best Day (7d)</p>
            <p className="text-sm font-bold text-forest mt-0.5">₹{bestDayObj.amount}</p>
            <span className="text-[9px] text-ink/40">{bestDayObj.day}</span>
          </div>
          <div className="bg-white rounded-2xl border border-ink/10 p-3 shadow-sm text-center">
            <span className="text-xl block mb-1">🎁</span>
            <p className="text-[10px] text-ink/50 uppercase font-bold">Period Tips</p>
            <p className="text-sm font-bold text-mango mt-0.5">₹{totalTips}</p>
          </div>
        </div>

        {/* Trip-wise Earnings List */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
              <span>🛵</span> Trip-wise Breakdown ({filteredTrips.length})
            </h2>
            <span className="text-[11px] text-forest font-semibold">
              ₹{baseRate} Base Rate
            </span>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border p-6 text-center text-xs text-ink/40">
              Loading trips...
            </div>
          ) : filteredTrips.length === 0 ? (
            <div className="bg-white rounded-2xl border border-ink/10 p-8 text-center space-y-2.5 shadow-sm">
              <span className="text-3xl block">🛵</span>
              <p className="font-bold text-ink text-sm">Is period me abhi koi completed delivery nahi hai</p>
              <p className="text-xs text-ink/50">Online hokar orders deliver karein — har trip ka exact payout yahan live dikhega.</p>
              <button
                onClick={() => onNavigate && onNavigate('home')}
                className="bg-forest text-cream font-bold text-xs px-4 py-2 rounded-xl"
              >
                Go to Duty Dashboard →
              </button>
            </div>
          ) : (
            filteredTrips.map((trip) => (
              <div
                key={trip.id}
                className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm space-y-2.5"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-ink bg-slate-100 px-2 py-0.5 rounded-md border border-ink/10">
                        #{trip.id}
                      </span>
                      <span className="text-[10px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
                        DELIVERED ✓
                      </span>
                    </div>
                    <p className="text-[11px] text-ink/50 mt-1">
                      {trip.date} • {trip.time} {trip.distanceKm > 0 ? `• ${trip.distanceKm} km` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-ink/50 uppercase font-bold">Total Earned</p>
                    <p className="text-base font-bold text-forest font-display">+₹{trip.total}</p>
                  </div>
                </div>

                <div className="text-xs text-ink/70 bg-slate-50 p-2 rounded-lg border border-ink/5 flex items-start gap-1.5">
                  <span className="text-forest text-xs mt-0.5">📍</span>
                  <p className="truncate text-[11px]">{trip.address}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between pt-1 border-t border-ink/10 text-[11px] text-ink/70">
                  <div className="flex items-center gap-2">
                    <span>Base: <strong className="text-ink font-semibold">₹{trip.basePay}</strong></span>
                    {trip.distancePay > 0 && (
                      <>
                        <span>+</span>
                        <span>Dist: <strong className="text-ink font-semibold">₹{trip.distancePay}</strong></span>
                      </>
                    )}
                    {trip.tip > 0 && (
                      <>
                        <span>+</span>
                        <span className="text-mango font-bold bg-mango/10 px-1.5 py-0.5 rounded">
                          Tip: ₹{trip.tip}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-ink/50 bg-slate-100 px-1.5 py-0.5 rounded">
                    {trip.paymentMethod}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  )
}
