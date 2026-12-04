import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { collection, query, where, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore'

const RENTAL_PLANS = [
  {
    id: 'ecycle-basic',
    title: 'e-Cycle Cargo City',
    subtitle: 'Zero License • 55km Range • Swappable Battery',
    weeklyRent: 699,
    deposit: 500,
    badge: 'No DL Needed',
    icon: '🚲',
  },
  {
    id: 'ev-scooter-std',
    title: 'Low-Speed EV Scooter',
    subtitle: '75km Range • 25 km/h • Dual Battery Support',
    weeklyRent: 1199,
    deposit: 1000,
    badge: 'Most Popular',
    icon: '🛵',
  },
  {
    id: 'ev-pro-swap',
    title: 'High-Speed EV + Unlimited Swap',
    subtitle: '120km/day • 65 km/h • Free Battery Swaps at Hub',
    weeklyRent: 1599,
    deposit: 1500,
    badge: 'Pro Earner',
    icon: '⚡',
  },
  {
    id: 'petrol-commuter',
    title: '110cc Petrol Delivery Bike',
    subtitle: 'Unlimited Range • Ideal for Long Distance Orders',
    weeklyRent: 1499,
    deposit: 1500,
    badge: 'Heavy Duty',
    icon: '🏍️',
  },
]

export default function VehicleRentalPage({ user, partnerData = null, onNavigate }) {
  const [selectedPlan, setSelectedPlan] = useState(RENTAL_PLANS[1].id)
  const [hubCity, setHubCity] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [requests, setRequests] = useState([])
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!user?.uid) return
    const q = query(collection(db, 'vehicleRentalRequests'), where('partnerId', '==', user.uid))
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
      setRequests(list)
    })
    return unsub
  }, [user?.uid])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  async function handleSubmitRental(e) {
    e.preventDefault()
    if (!user?.uid) return
    const plan = RENTAL_PLANS.find((p) => p.id === selectedPlan) || RENTAL_PLANS[1]
    setSubmitting(true)
    try {
      await addDoc(collection(db, 'vehicleRentalRequests'), {
        partnerId: user.uid,
        partnerName: user.displayName?.split('|')[0] || user.email?.split('@')[0] || 'Partner',
        partnerPhone: partnerData?.phone || user.phoneNumber || user.email?.split('@')[0] || '',
        planId: plan.id,
        planTitle: plan.title,
        weeklyRent: plan.weeklyRent,
        securityDeposit: plan.deposit,
        preferredHub: hubCity.trim() || 'Nearest Dark Store Hub',
        notes: notes.trim(),
        status: 'PENDING_ADMIN',
        createdAt: serverTimestamp(),
      })
      setNotes('')
      showToast('⚡ Vehicle rental request Admin ko bhej di gayi hai! Approval milte hi hub se vehicle pickup kar sakte hain.')
    } catch (err) {
      showToast('Error: ' + err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const kitItems = partnerData?.kyc?.kitItems || '2 T-Shirts, 1 Thermal Delivery Bag'
  const kitDispatched = Boolean(partnerData?.kitDispatched)

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24 text-ink">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-forest text-cream text-xs font-bold px-4 py-3 rounded-xl shadow-xl border border-mango/40 max-w-xs text-center">
          {toast}
        </div>
      )}

      {/* Header */}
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
              <h1 className="font-display text-lg font-bold">EV Rental & Delivery Kit</h1>
              <p className="text-[11px] text-cream/70">Bike/EV rent karein & kit status track karein</p>
            </div>
          </div>
          <span className="text-2xl">⚡</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* 1. Delivery Partner Onboarding Kit Tracker */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3">
          <div className="flex justify-between items-start gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-xl bg-mango/20 text-forest flex items-center justify-center text-2xl">
                🎒
              </div>
              <div>
                <h2 className="font-bold text-sm text-ink">FreshTokry Official Delivery Kit</h2>
                <p className="text-[11px] text-ink/60">{kitItems}</p>
              </div>
            </div>
            <span
              className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                kitDispatched
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-100 text-amber-800 border border-amber-200'
              }`}
            >
              {kitDispatched ? '✓ Kit Handed Over' : '⏳ Hub Pickup Ready'}
            </span>
          </div>

          <div className="bg-slate-50 rounded-xl p-3 border border-ink/5 text-xs space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-ink/60">Total Kit Security:</span>
              <span className="font-bold text-ink">₹1,500</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink/60">KYC Initial Deposit:</span>
              <span className="font-bold text-forest">
                ₹{partnerData?.kyc?.securityDepositPaid || (partnerData?.kyc?.feePaid ? 500 : 0)} {partnerData?.kyc?.feePaid ? '(Paid ✓)' : ''}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink/60">Weekly Deductions (2 Wks):</span>
              <span className="font-bold text-amber-800">
                ₹{partnerData?.kyc?.securityDeductions?.deductedAmount || 0} / ₹{partnerData?.kyc?.securityDeductions?.remainingAmount !== undefined ? ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) + (partnerData?.kyc?.securityDeductions?.remainingAmount || 0)) : 1000} ({(partnerData?.kyc?.securityDeductions?.completedInstallments || 0)}/2 wks)
              </span>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-ink/10">
              <span className="text-ink/60">Reflective Safety Gear:</span>
              <span className="font-bold text-ink">Night-Reflector Jacket & Thermal Bag</span>
            </div>
          </div>
          <p className="text-[10px] text-ink/50">
            Apne nearest Dark Store hub par Partner ID dikhakar apni delivery kit aur thermal bag collect karein.
          </p>
        </div>

        {/* 2. Rent EV / Bike Section */}
        <form onSubmit={handleSubmitRental} className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3.5">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
              No Bike? No Problem!
            </span>
            <h2 className="font-display font-bold text-base text-ink mt-1.5">
              Rent an EV Scooter or Bike
            </h2>
            <p className="text-xs text-ink/50">
              Weekly rent seedha aapki earnings se adjust hoga — zero fuel tension on EVs.
            </p>
          </div>

          <div className="space-y-2">
            {RENTAL_PLANS.map((plan) => {
              const active = selectedPlan === plan.id
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`w-full text-left p-3 rounded-xl border-2 transition-all flex items-center justify-between gap-2 ${
                    active ? 'border-forest bg-forest/5 shadow-xs' : 'border-ink/10 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl">{plan.icon}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-ink">{plan.title}</span>
                        <span className="text-[9px] font-bold bg-mango/30 text-forest px-1.5 py-0.5 rounded">
                          {plan.badge}
                        </span>
                      </div>
                      <p className="text-[10px] text-ink/55 mt-0.5">{plan.subtitle}</p>
                      <p className="text-[10px] text-ink/50 mt-0.5">Refundable Deposit: ₹{plan.deposit}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display font-black text-sm text-forest">₹{plan.weeklyRent}</p>
                    <p className="text-[9px] text-ink/50">/week</p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <label className="text-xs font-bold text-ink">Preferred Hub / Area</label>
              <input
                type="text"
                value={hubCity}
                onChange={(e) => setHubCity(e.target.value)}
                placeholder="e.g. Main Store / Sector 14 Hub"
                className="w-full border border-ink/20 rounded-xl px-3 py-2 text-xs mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink">Additional Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Driving License ready / Need from Monday"
                className="w-full border border-ink/20 rounded-xl px-3 py-2 text-xs mt-1"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-xs shadow-md hover:opacity-95 disabled:opacity-50"
          >
            {submitting ? 'Submitting Request...' : '⚡ Request Selected EV / Bike Rental'}
          </button>
        </form>

        {/* 3. Live Rental Requests History */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
          <h3 className="font-display font-bold text-sm text-ink">📋 My Vehicle Rental Requests</h3>
          {requests.length === 0 ? (
            <p className="text-xs text-ink/40 text-center py-4">
              Abhi koi vehicle rental request submit nahi ki gayi hai.
            </p>
          ) : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-ink/10 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-ink">{r.planTitle}</p>
                    <p className="text-[10px] text-ink/55">
                      Hub: {r.preferredHub} • ₹{r.weeklyRent}/week
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      r.status === 'APPROVED' || r.status === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : r.status === 'REJECTED'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
