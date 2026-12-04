import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { collection, query, where, onSnapshot, doc, writeBatch, increment, serverTimestamp, arrayUnion } from 'firebase/firestore'

function toDateObj(ord) {
  const ts = ord.deliveredAt || ord.updatedAt || ord.createdAt
  if (ts?.toDate) return ts.toDate()
  if (ts?.seconds) return new Date(ts.seconds * 1000)
  return null
}

export default function IncentivesPage({ user, onNavigate, storeSettings = null }) {
  const [activeTab, setActiveTab] = useState('daily') // 'daily' | 'weekly' | 'ratecard'
  const [deliveredOrders, setDeliveredOrders] = useState([])
  const [claimedBonusIds, setClaimedBonusIds] = useState([])
  const [bonusHistory, setBonusHistory] = useState([])
  const [claimingId, setClaimingId] = useState(null)
  const [copiedReferral, setCopiedReferral] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const todayKey = new Date().toISOString().slice(0, 10)
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(now.getDate() - now.getDay())
  const weekKey = weekStart.toISOString().slice(0, 10)

  useEffect(() => {
    if (!user?.uid) return

    const q = query(
      collection(db, 'orders'),
      where('deliveryPartnerId', '==', user.uid),
      where('status', '==', 'DELIVERED')
    )
    const unsubOrders = onSnapshot(q, (snapshot) => {
      setDeliveredOrders(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })))
    })

    const unsubPartner = onSnapshot(doc(db, 'deliveryPartners', user.uid), (snap) => {
      if (snap.exists()) {
        setClaimedBonusIds(Array.isArray(snap.data().claimedMilestones) ? snap.data().claimedMilestones : [])
      }
    })

    const qTxns = query(
      collection(db, 'walletTransactions'),
      where('partnerId', '==', user.uid),
      where('category', '==', 'Bonus')
    )
    const unsubBonus = onSnapshot(qTxns, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
      setBonusHistory(list)
    })

    return () => {
      unsubOrders()
      unsubPartner()
      unsubBonus()
    }
  }, [user?.uid])

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const dailyTarget = Number(storeSettings?.dailyIncentiveTarget || 5)
  const dailyBonus = Number(storeSettings?.dailyIncentiveBonus || 50)
  const weeklyTarget = Number(storeSettings?.weeklyIncentiveTarget || 30)
  const weeklyBonus = Number(storeSettings?.weeklyIncentiveBonus || 300)
  const basePay = Number(storeSettings?.riderBasePayout || 40)
  const distPay = Number(storeSettings?.riderDistancePayPerKm || 5)

  const todayStr = now.toDateString()
  const todayOrders = deliveredOrders.filter((o) => {
    const dt = toDateObj(o)
    return dt && dt.toDateString() === todayStr
  }).length

  const weeklyOrders = deliveredOrders.filter((o) => {
    const dt = toDateObj(o)
    return dt && dt >= weekStart
  }).length

  // Real 7-day Streak Tracker (Mon-Sun or last 7 days)
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const streakDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(now.getDate() - (6 - i))
    const dStr = d.toDateString()
    const count = deliveredOrders.filter((o) => {
      const od = toDateObj(o)
      return od && od.toDateString() === dStr
    }).length
    return {
      day: dayLabels[d.getDay()],
      orders: count,
      completed: count > 0,
      isToday: dStr === todayStr,
    }
  })

  const activeStreakCount = streakDays.filter((s) => s.completed).length
  const totalBonusEarned = bonusHistory.reduce((sum, b) => sum + Number(b.amount || 0), 0)

  const handleClaimBonus = async (milestoneKey, title, bonusAmount) => {
    if (!user?.uid || claimingId || claimedBonusIds.includes(milestoneKey)) return
    setClaimingId(milestoneKey)
    try {
      const batch = writeBatch(db)
      batch.set(
        doc(db, 'wallets', user.uid),
        { balance: increment(bonusAmount), updatedAt: serverTimestamp() },
        { merge: true }
      )
      batch.set(
        doc(db, 'deliveryPartners', user.uid),
        { claimedMilestones: arrayUnion(milestoneKey), updatedAt: serverTimestamp() },
        { merge: true }
      )
      batch.set(doc(collection(db, 'walletTransactions')), {
        partnerId: user.uid,
        amount: bonusAmount,
        type: 'credit',
        title,
        category: 'Bonus',
        milestoneKey,
        createdAt: serverTimestamp(),
      })
      await batch.commit()
      showToast(`🎉 ₹${bonusAmount} Bonus aapke Wallet me credit ho gaya hai!`)
    } catch (e) {
      showToast('Error: ' + e.message)
    } finally {
      setClaimingId(null)
    }
  }

  const dailyKey1 = `DAILY_${todayKey}_${dailyTarget}`
  const dailyKey2 = `DAILY_${todayKey}_${dailyTarget * 2}`
  const weeklyKey1 = `WEEKLY_${weekKey}_${weeklyTarget}`
  const weeklyKey2 = `WEEKLY_${weekKey}_${weeklyTarget + 20}`
  const referralCode = user?.uid ? user.uid.slice(0, 8).toUpperCase() : 'PARTNER'

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(referralCode)
    setCopiedReferral(true)
    showToast(`📋 Referral code ${referralCode} copied!`)
    setTimeout(() => setCopiedReferral(false), 2500)
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24 text-ink">
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-forest text-cream font-bold text-xs px-4 py-3 rounded-xl shadow-xl border border-mango/40 max-w-xs text-center">
          {toastMessage}
        </div>
      )}

      {/* Header */}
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
              <h1 className="font-display text-lg font-bold tracking-tight">Incentives & Rate Card</h1>
              <p className="text-[11px] text-cream/70">Live targets controlled by Store Admin</p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-cream/70 font-semibold uppercase block">Bonus Credited</span>
            <span className="text-sm font-display font-bold text-mango">₹{totalBonusEarned}</span>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Live 7-Day Streak Card */}
        <div className="bg-gradient-to-r from-forest to-forest-light text-cream rounded-2xl p-4 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-3xl">🔥</span>
              <div>
                <h2 className="font-display font-bold text-base text-cream">{activeStreakCount}-Day Active This Week</h2>
                <p className="text-xs text-cream/75">
                  Aaj ke orders: <strong>{todayOrders} / {dailyTarget}</strong> • Is hafte: <strong>{weeklyOrders}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 pt-3 border-t border-white/10 text-center">
            {streakDays.map((s, idx) => (
              <div key={idx} className="flex flex-col items-center">
                <span className="text-[9px] text-cream/60 font-semibold">{s.day}</span>
                <div
                  className={`w-7 h-7 mt-1 rounded-full flex items-center justify-center text-xs font-bold ${
                    s.completed
                      ? 'bg-mango text-forest shadow-sm'
                      : s.isToday
                      ? 'bg-white/20 text-cream border-2 border-mango'
                      : 'bg-white/10 text-cream/40'
                  }`}
                >
                  {s.completed ? s.orders : s.isToday ? '0' : '○'}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex bg-slate-200/80 p-1 rounded-xl shadow-inner">
          <button
            onClick={() => setActiveTab('daily')}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
              activeTab === 'daily' ? 'bg-white text-forest shadow-sm' : 'text-ink/60'
            }`}
          >
            ⚡ Daily
          </button>
          <button
            onClick={() => setActiveTab('weekly')}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
              activeTab === 'weekly' ? 'bg-white text-forest shadow-sm' : 'text-ink/60'
            }`}
          >
            🏆 Weekly
          </button>
          <button
            onClick={() => setActiveTab('ratecard')}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
              activeTab === 'ratecard' ? 'bg-white text-forest shadow-sm' : 'text-ink/60'
            }`}
          >
            📋 Rate Card
          </button>
        </div>

        {/* DAILY TARGETS */}
        {activeTab === 'daily' && (
          <div className="space-y-3">
            {[
              {
                key: dailyKey1,
                icon: '🎯',
                target: dailyTarget,
                bonus: dailyBonus,
                title: `Complete ${dailyTarget} orders today`,
                desc: `Admin daily incentive slab (+₹${dailyBonus})`,
              },
              {
                key: dailyKey2,
                icon: '🚀',
                target: dailyTarget * 2,
                bonus: dailyBonus * 2,
                title: `Super Shift: ${dailyTarget * 2} orders today`,
                desc: `Double target milestone (+₹${dailyBonus * 2})`,
              },
            ].map((m) => {
              const claimed = claimedBonusIds.includes(m.key)
              const pct = Math.min(100, Math.round((todayOrders / Math.max(1, m.target)) * 100))
              return (
                <div key={m.key} className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-forest/10 text-forest flex items-center justify-center text-xl">
                        {m.icon}
                      </div>
                      <div>
                        <h3 className="font-bold text-xs text-ink">{m.title}</h3>
                        <p className="text-[11px] text-ink/50">{m.desc}</p>
                      </div>
                    </div>
                    <span className="font-display font-bold text-base text-forest">+₹{m.bonus}</span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-ink/70">
                      <span>Progress: {Math.min(todayOrders, m.target)} / {m.target} orders</span>
                      <span className="text-forest font-bold">{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div style={{ width: `${pct}%` }} className="h-full bg-forest rounded-full transition-all" />
                    </div>
                  </div>

                  {todayOrders >= m.target ? (
                    <button
                      onClick={() => handleClaimBonus(m.key, m.title, m.bonus)}
                      disabled={claimed || claimingId === m.key}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all ${
                        claimed
                          ? 'bg-emerald-100 text-emerald-800 cursor-default'
                          : 'bg-mango text-forest hover:opacity-90 shadow'
                      }`}
                    >
                      {claimed ? `✓ Claimed to Wallet (₹${m.bonus})` : claimingId === m.key ? 'Crediting...' : `🎁 Claim ₹${m.bonus} Bonus to Wallet`}
                    </button>
                  ) : (
                    <p className="text-[10px] text-ink/50 text-center">
                      Unlock karne ke liye {m.target - todayOrders} aur deliveries complete karein.
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* WEEKLY TARGETS */}
        {activeTab === 'weekly' && (
          <div className="space-y-3">
            {[
              {
                key: weeklyKey1,
                icon: '📦',
                target: weeklyTarget,
                bonus: weeklyBonus,
                title: `Complete ${weeklyTarget} orders this week`,
                desc: 'Weekly standard target bonus',
              },
              {
                key: weeklyKey2,
                icon: '🏆',
                target: weeklyTarget + 20,
                bonus: weeklyBonus * 2,
                title: `Champion Target: ${weeklyTarget + 20} orders`,
                desc: 'High-volume weekly champion bonus',
              },
            ].map((m) => {
              const claimed = claimedBonusIds.includes(m.key)
              const pct = Math.min(100, Math.round((weeklyOrders / Math.max(1, m.target)) * 100))
              return (
                <div key={m.key} className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-forest/10 text-forest flex items-center justify-center text-xl">
                        {m.icon}
                      </div>
                      <div>
                        <h3 className="font-bold text-xs text-ink">{m.title}</h3>
                        <p className="text-[11px] text-ink/50">{m.desc}</p>
                      </div>
                    </div>
                    <span className="font-display font-bold text-base text-forest">+₹{m.bonus}</span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-ink/70">
                      <span>Progress: {Math.min(weeklyOrders, m.target)} / {m.target} orders</span>
                      <span className="text-forest font-bold">{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div style={{ width: `${pct}%` }} className="h-full bg-forest rounded-full transition-all" />
                    </div>
                  </div>

                  {weeklyOrders >= m.target ? (
                    <button
                      onClick={() => handleClaimBonus(m.key, m.title, m.bonus)}
                      disabled={claimed || claimingId === m.key}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all ${
                        claimed ? 'bg-emerald-100 text-emerald-800' : 'bg-mango text-forest shadow'
                      }`}
                    >
                      {claimed ? `✓ Claimed (₹${m.bonus})` : `🎁 Claim ₹${m.bonus} Bonus Now`}
                    </button>
                  ) : (
                    <p className="text-[10px] text-ink/50 text-center">
                      {m.target - weeklyOrders} more orders needed this week.
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* TRANSPARENT RATE CARD & REFERRAL */}
        {activeTab === 'ratecard' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3">
              <h3 className="font-display font-bold text-sm text-ink">📋 Official Rider Rate Card</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-ink/70 font-medium">Base Order Pay (Per Delivery)</span>
                  <strong className="text-forest">₹{basePay}</strong>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-ink/70 font-medium">Distance Allowance</span>
                  <strong className="text-forest">₹{distPay} / km</strong>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-ink/70 font-medium">Customer Tips</span>
                  <strong className="text-emerald-700">100% Partner Share</strong>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-ink/70 font-medium">Daily Target ({dailyTarget} Orders)</span>
                  <strong className="text-forest">+₹{dailyBonus}</strong>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                  <span className="text-ink/70 font-medium">Weekly Target ({weeklyTarget} Orders)</span>
                  <strong className="text-forest">+₹{weeklyBonus}</strong>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-xs text-ink">🤝 Refer & Earn ₹200/Friend</h3>
                  <p className="text-[11px] text-ink/60">Code: <span className="font-mono font-bold text-forest">{referralCode}</span></p>
                </div>
                <button
                  onClick={handleCopyCode}
                  className="bg-forest text-cream font-bold text-xs px-3 py-1.5 rounded-lg"
                >
                  {copiedReferral ? 'Copied ✓' : 'Copy Code'}
                </button>
              </div>
              <button
                onClick={() => onNavigate && onNavigate('referral')}
                className="w-full bg-mango text-forest font-bold text-xs py-2 rounded-xl"
              >
                Open Full Referral Tracker →
              </button>
            </div>
          </div>
        )}

        {/* Real Bonus History from Firestore */}
        <div className="space-y-3 pt-2">
          <div className="flex justify-between items-center">
            <h2 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
              <span>🎁</span> Claimed Bonus Ledger ({bonusHistory.length})
            </h2>
            <span className="text-[11px] text-forest font-semibold">Total: ₹{totalBonusEarned}</span>
          </div>

          {bonusHistory.length === 0 ? (
            <div className="bg-white rounded-2xl border border-ink/10 p-5 text-center text-xs text-ink/40">
              Abhi tak koi milestone bonus credit nahi hua hai. Daily/Weekly targets poora karte hi bonus yahan credit hoga.
            </div>
          ) : (
            <div className="space-y-2">
              {bonusHistory.map((item) => {
                const dt = item.createdAt?.toDate ? item.createdAt.toDate().toLocaleDateString('en-IN') : 'Recent'
                return (
                  <div key={item.id} className="bg-white rounded-2xl border border-ink/10 p-3 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="font-bold text-xs text-ink">{item.title || 'Incentive Bonus'}</p>
                      <p className="text-[10px] text-ink/50 mt-0.5">{dt}</p>
                    </div>
                    <span className="font-display font-bold text-sm text-forest">+₹{item.amount}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
