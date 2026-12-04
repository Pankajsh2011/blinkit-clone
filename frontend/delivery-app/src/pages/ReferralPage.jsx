import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { collection, query, where, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore'

export default function ReferralPage({ user, onNavigate }) {
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const [referrals, setReferrals] = useState([])
  const [loading, setLoading] = useState(true)
  const [friendName, setFriendName] = useState('')
  const [friendPhone, setFriendPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState(null)

  const referralCode = user?.uid ? user.uid.slice(0, 8).toUpperCase() : 'PARTNER'
  const shareUrl = `https://partner.freshtokry.com/?ref=${referralCode}`
  const shareMessage = `🚴 Join FreshTokry as a Delivery Partner & earn weekly/instant payouts! Use my referral code *${referralCode}* to get ₹200 bonus after 10 orders: ${shareUrl}`

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false)
      return
    }

    const q = query(collection(db, 'referrals'), where('referrerId', '==', user.uid))
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
        setReferrals(list)
        setLoading(false)
      },
      () => {
        setReferrals([])
        setLoading(false)
      }
    )

    return () => unsub()
  }, [user?.uid])

  async function handleSubmitReferralLead(e) {
    e.preventDefault()
    if (!user?.uid || !friendName.trim() || friendPhone.trim().length < 10) return
    setSubmitting(true)
    try {
      await addDoc(collection(db, 'referrals'), {
        referrerId: user.uid,
        referrerName: user.displayName?.split('|')[0] || 'Partner',
        referralCode,
        friendName: friendName.trim(),
        phone: friendPhone.trim(),
        date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        ordersCompleted: 0,
        targetOrders: 10,
        status: 'Invited',
        bonusEarned: 0,
        createdAt: serverTimestamp(),
      })
      setFriendName('')
      setFriendPhone('')
      setToast('✅ Friend referral registered! WhatsApp par invite link bhej sakte hain.')
      setTimeout(() => setToast(null), 3500)
    } catch (err) {
      setToast('Error: ' + err.message)
      setTimeout(() => setToast(null), 3500)
    } finally {
      setSubmitting(false)
    }
  }

  // Calculated Stats
  const totalEarned = referrals.reduce((sum, r) => sum + (r.bonusEarned || 0), 0)
  const completedCount = referrals.filter((r) => r.status === 'Completed').length
  const inProgressCount = referrals.filter((r) => r.status !== 'Completed').length

  function handleCopyCode() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(referralCode)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2000)
    }
  }

  function handleCopyLink() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2000)
    }
  }

  function handleWhatsAppShare() {
    const encoded = encodeURIComponent(shareMessage)
    window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank')
  }

  async function handleNativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join FreshTokry Delivery Team',
          text: shareMessage,
          url: shareUrl,
        })
      } catch (e) {
        // User cancelled or not supported
      }
    } else {
      handleCopyLink()
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20">
      {/* Header */}
      <header className="bg-forest text-cream px-4 pt-4 pb-6 shadow-md sticky top-0 z-20">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between">
            <button
              onClick={() => onNavigate ? onNavigate('menu') : window.history.back()}
              className="flex items-center gap-1.5 text-cream/90 hover:text-cream bg-cream/10 hover:bg-cream/20 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
            >
              <span>←</span> Back
            </button>
            <div className="text-center">
              <h1 className="font-display font-bold text-lg text-cream">Refer & Earn</h1>
              <p className="text-[10px] text-cream/70">Captain Rewards Program</p>
            </div>
            <div className="w-16 flex justify-end">
              <span className="text-[10px] bg-mango text-forest font-bold px-2 py-0.5 rounded-full">
                ₹200 / Friend
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Big Referral Banner */}
        <div className="bg-gradient-to-br from-forest via-forest to-forest-light text-cream rounded-2xl p-5 shadow-sm border border-forest-light relative overflow-hidden text-center space-y-3">
          <div className="absolute -top-10 -right-10 w-36 h-36 bg-mango/20 rounded-full blur-3xl pointer-events-none" />

          <span className="text-4xl block animate-bounce">🎁</span>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-mango bg-mango/15 px-2.5 py-0.5 rounded-full border border-mango/20">
              Unlimited Referral Bonus
            </span>
            <h2 className="font-display text-2xl font-black text-cream mt-1.5 leading-tight">
              Refer & Earn <span className="text-mango">₹200</span> per friend!
            </h2>
            <p className="text-xs text-cream/70 mt-1 max-w-xs mx-auto">
              Invite other delivery riders. When they complete their first 10 orders, ₹200 is credited to both of your wallets!
            </p>
          </div>

          {/* Referral Code Box */}
          <div className="bg-cream/10 border-2 border-dashed border-mango/40 rounded-2xl p-3 max-w-xs mx-auto backdrop-blur-sm">
            <p className="text-[10px] uppercase font-bold text-cream/70">Your Referral Code</p>
            <div className="flex items-center justify-center gap-2 mt-1">
              <span className="font-mono text-2xl font-extrabold tracking-widest text-mango">
                {referralCode}
              </span>
              <button
                onClick={handleCopyCode}
                className="bg-mango hover:bg-yellow-400 text-forest text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm transition active:scale-95 flex items-center gap-1"
              >
                <span>{copiedCode ? '✓ Copied!' : '📋 Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Share Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleWhatsAppShare}
            className="bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
          >
            <span className="text-base">💬</span> Share on WhatsApp
          </button>
          <button
            onClick={handleCopyLink}
            className="bg-forest hover:bg-forest-light text-cream font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
          >
            <span>{copiedLink ? '✓ Link Copied' : '🔗 Copy Invite Link'}</span>
          </button>
        </div>

        {navigator.share && (
          <button
            onClick={handleNativeShare}
            className="w-full bg-slate-100 hover:bg-slate-200 text-ink font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 transition"
          >
            <span>📤</span> More Share Options (SMS, Telegram, Instagram)
          </button>
        )}

        {/* Lifetime Earnings Summary Card */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
              <span>💰</span> Referral Earnings Summary
            </h3>
            <span className="text-[10px] text-green-700 bg-green-50 px-2 py-0.5 rounded-full font-bold border border-green-200">
              Direct Bank Payout
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/5">
              <p className="text-[10px] text-ink/50 font-bold uppercase">Total Earned</p>
              <p className="font-display text-lg font-extrabold text-forest mt-0.5">
                ₹{totalEarned}
              </p>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/5">
              <p className="text-[10px] text-ink/50 font-bold uppercase">Successful</p>
              <p className="font-display text-lg font-extrabold text-green-600 mt-0.5">
                {completedCount}
              </p>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/5">
              <p className="text-[10px] text-ink/50 font-bold uppercase">In Progress</p>
              <p className="font-display text-lg font-extrabold text-yellow-600 mt-0.5">
                {inProgressCount}
              </p>
            </div>
          </div>
        </div>

        {/* How It Works - 3 Step Process */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3">
          <div className="border-b border-ink/10 pb-2">
            <h3 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
              <span>⚡</span> How Referral Bonus Works
            </h3>
            <p className="text-[10px] text-ink/50">Simple 3-step qualification process</p>
          </div>

          <div className="space-y-3 pt-1">
            {[
              {
                step: '1',
                icon: '🔗',
                title: 'Share Code or Link',
                desc: 'Send your code via WhatsApp to friends or delivery partners looking for high earnings.',
              },
              {
                step: '2',
                icon: '📝',
                title: 'Friend Registers & Verifies KYC',
                desc: 'Your friend signs up using your referral code and uploads DL, RC & Aadhar docs.',
              },
              {
                step: '3',
                icon: '🎉',
                title: 'Complete 10 Orders & Get ₹200',
                desc: 'Once your friend completes their first 10 successful deliveries, ₹200 is credited directly to your bank!',
              },
            ].map((st) => (
              <div key={st.step} className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-forest text-cream font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {st.step}
                </div>
                <div className="flex-1">
                  <h4 className="font-bold text-xs text-ink flex items-center gap-1">
                    <span>{st.icon}</span> {st.title}
                  </h4>
                  <p className="text-[11px] text-ink/60 mt-0.5 leading-relaxed">{st.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Referral History List & Quick Friend Registration */}
        <form onSubmit={handleSubmitReferralLead} className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
          {toast && (
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl p-2.5 text-xs font-bold">
              {toast}
            </div>
          )}
          <h3 className="font-display font-bold text-sm text-ink">➕ Register a Friend Referral</h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder="Friend Full Name"
              className="border border-ink/20 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="tel"
              required
              value={friendPhone}
              onChange={(e) => setFriendPhone(e.target.value)}
              placeholder="10-digit Mobile"
              className="border border-ink/20 rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-forest text-cream font-bold py-2.5 rounded-xl text-xs shadow-sm disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Submit Referral Lead ✓'}
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3">
          <div className="flex justify-between items-center border-b border-ink/10 pb-2">
            <h3 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
              <span>👥</span> Referred Friends ({referrals.length})
            </h3>
            <span className="text-[10px] text-ink/50">Live Status</span>
          </div>

          {loading ? (
            <div className="text-center py-4 text-xs text-ink/40">Loading history...</div>
          ) : referrals.length === 0 ? (
            <div className="text-center py-6 text-xs text-ink/50 space-y-1">
              <span className="text-2xl block">🛵</span>
              <p className="font-bold text-ink">No referrals yet</p>
              <p className="text-[11px]">Share your link above to start earning bonus!</p>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              {referrals.map((item) => {
                const isDone = item.status === 'Completed'
                const isInProgress = item.status === 'In Progress'

                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-slate-50 border border-ink/5 flex items-center justify-between text-xs gap-2"
                  >
                    <div>
                      <h4 className="font-bold text-ink text-xs">{item.friendName}</h4>
                      <p className="text-[10px] text-ink/50">
                        Joined on {item.date} • {item.ordersCompleted}/{item.targetOrders} orders
                      </p>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isDone
                            ? 'bg-green-100 text-green-800'
                            : isInProgress
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-slate-200 text-ink/60'
                        }`}
                      >
                        {isDone ? '✓ Completed' : isInProgress ? `⏳ ${item.ordersCompleted}/10` : '📋 Pending KYC'}
                      </span>
                      <p className="font-bold text-forest text-xs mt-1">
                        {isDone ? `+₹${item.bonusEarned}` : '₹0 pending'}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Terms and Conditions Note */}
        <div className="bg-slate-100 rounded-xl p-3 text-[10px] text-ink/50 leading-relaxed border border-ink/5">
          <p className="font-bold text-ink/70 mb-0.5">📌 Terms & Conditions:</p>
          <p>
            1. Referral bonus is credited within 24 hours of referred partner completing 10 delivered orders within 30 days of registration.
            2. Both partners must maintain an active duty status with rating ≥ 4.2.
          </p>
        </div>
      </main>
    </div>
  )
}
