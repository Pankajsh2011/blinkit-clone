import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot, query, collection, where } from 'firebase/firestore'

export default function CoinsPage({ user, onNavigate }) {
  const [coinsBalance, setCoinsBalance] = useState(0)
  const [successToast, setSuccessToast] = useState(null)
  const [redeemModal, setRedeemModal] = useState(null)
  const [history, setHistory] = useState([])

  useEffect(() => {
    if (!user?.uid) return
    
    // Listen to coin balance
    const unsubCoins = onSnapshot(doc(db, 'coins', user.uid), (snap) => {
      if (snap.exists()) {
        setCoinsBalance(snap.data().balance || 0)
      }
    })

    // Listen to coin transactions
    const q = query(collection(db, 'coinTransactions'), where('partnerId', '==', user.uid))
    const unsubTxns = onSnapshot(q, (snap) => {
      const txns = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      txns.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
      
      const formatted = txns.map(t => {
        const d = t.createdAt?.toDate() || new Date()
        return {
          id: t.id,
          type: t.type === 'credit' ? 'EARNED' : 'REDEEMED',
          title: t.title,
          coins: t.amount,
          date: d.toLocaleDateString(),
          time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          ref: '',
          icon: t.type === 'credit' ? '🌟' : '🎁'
        }
      })
      setHistory(formatted)
    })

    return () => { unsubCoins(); unsubTxns(); }
  }, [user?.uid])

  const redeemOffers = [
    {
      id: 'offer_1',
      coinsRequired: 100,
      walletAmount: 50,
      title: '₹50 Instant Wallet Credit',
      description: 'Transfer directly into your FreshTokry payout wallet balance.',
      badge: 'Popular',
      icon: '💵',
    },
    {
      id: 'offer_2',
      coinsRequired: 180,
      walletAmount: 100,
      title: '₹100 Instant Wallet Credit',
      description: 'Get extra 10% value. Direct instant addition to withdrawal balance.',
      badge: 'Best Value ⭐',
      icon: '💰',
    },
    {
      id: 'offer_3',
      coinsRequired: 350,
      walletAmount: 200,
      title: '₹200 Fuel Voucher / Wallet Credit',
      description: 'Redeemable at partner HPCL / IndianOil pumps or payout wallet.',
      badge: 'Pro Saver ⛽',
      icon: '⛽',
    },
  ]

  function handleRedeemConfirm() {
    if (!redeemModal) return
    if (coinsBalance < redeemModal.coinsRequired) {
      alert('Insufficient Coins balance!')
      setRedeemModal(null)
      return
    }

    const newBalance = coinsBalance - redeemModal.coinsRequired
    setCoinsBalance(newBalance)

    const newHistoryItem = {
      id: `coin_${Date.now()}`,
      type: 'REDEEMED',
      title: `Redeemed ₹${redeemModal.walletAmount} Wallet Credit`,
      coins: -redeemModal.coinsRequired,
      date: 'Today',
      time: 'Just now',
      ref: `Wallet Txn #W-${Math.floor(1000 + Math.random() * 9000)}`,
      icon: '👛',
    }

    setHistory([newHistoryItem, ...history])
    setSuccessToast(`Successfully redeemed ${redeemModal.coinsRequired} coins for ₹${redeemModal.walletAmount} wallet balance!`)
    setRedeemModal(null)

    setTimeout(() => {
      setSuccessToast(null)
    }, 4000)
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
              <h1 className="font-display text-lg font-bold">FreshTokry Coins</h1>
              <p className="text-[11px] text-cream/70">Earn & Redeem Partner Rewards</p>
            </div>
          </div>
          <span className="text-2xl animate-bounce">🪙</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Success Toast */}
        {successToast && (
          <div className="bg-green-600 text-white text-xs font-bold p-3 rounded-xl shadow-lg flex items-center gap-2 animate-in fade-in">
            <span>🎉</span>
            <span>{successToast}</span>
          </div>
        )}

        {/* Coin Balance Big Card */}
        <div className="bg-gradient-to-br from-amber-500 via-amber-600 to-yellow-600 text-white rounded-2xl p-5 shadow-md relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs uppercase tracking-wider font-bold text-amber-100">
                  Total Coin Balance
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-4xl">🪙</span>
                  <span className="text-4xl font-display font-black tracking-tight">{coinsBalance}</span>
                  <span className="text-sm font-bold text-amber-200 self-end mb-1">Coins</span>
                </div>
              </div>
              <div className="bg-white/20 backdrop-blur-md px-3 py-1.5 rounded-xl text-right">
                <p className="text-[10px] text-amber-100 uppercase font-bold">Wallet Value</p>
                <p className="text-lg font-bold text-white">₹{(coinsBalance * 0.5).toFixed(0)}</p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between text-xs">
              <span className="text-amber-100 flex items-center gap-1">
                <span>⚡</span> 1 Coin = ₹0.50 cash value
              </span>
              <button
                onClick={() => {
                  const redeemEl = document.getElementById('redeem-section')
                  redeemEl?.scrollIntoView({ behavior: 'smooth' })
                }}
                className="bg-white text-amber-900 font-bold px-3 py-1 rounded-lg text-xs hover:bg-amber-50 shadow-sm"
              >
                Redeem Now ↓
              </button>
            </div>
          </div>
        </div>

        {/* How to Earn Coins Section */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-ink/10 pb-2">
            <h2 className="font-display font-bold text-ink text-sm flex items-center gap-1.5">
              <span>🚀</span> How to Earn More Coins
            </h2>
            <span className="text-[11px] text-forest font-bold">Auto-Credited</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-slate-50 p-3 rounded-xl border border-ink/5 space-y-1">
              <span className="text-xl">🛵</span>
              <p className="font-bold text-ink text-xs">+1 Coin / Order</p>
              <p className="text-[10px] text-ink/60">Every successfully completed delivery</p>
            </div>

            <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200/60 space-y-1">
              <span className="text-xl">⭐</span>
              <p className="font-bold text-amber-950 text-xs">+5 Bonus Coins</p>
              <p className="text-[10px] text-amber-900/70">For every 5-star customer rating</p>
            </div>

            <div className="bg-blue-50/60 p-3 rounded-xl border border-blue-200/60 space-y-1">
              <span className="text-xl">🌧️</span>
              <p className="font-bold text-blue-950 text-xs">+10 Surge Coins</p>
              <p className="text-[10px] text-blue-900/70">During rain & extreme surge peaks</p>
            </div>

            <div className="bg-purple-50/60 p-3 rounded-xl border border-purple-200/60 space-y-1">
              <span className="text-xl">🎯</span>
              <p className="font-bold text-purple-950 text-xs">+25 Streak Coins</p>
              <p className="text-[10px] text-purple-900/70">Achieve 40+ deliveries in a week</p>
            </div>
          </div>
        </div>

        {/* Redeem Options Section */}
        <div id="redeem-section" className="space-y-3">
          <div className="flex justify-between items-center px-1">
            <h2 className="font-display font-bold text-ink text-sm flex items-center gap-1.5">
              <span>🎁</span> Redeem for Real Cash & Vouchers
            </h2>
            <span className="text-xs text-ink/50">Instant Transfer</span>
          </div>

          {redeemOffers.map((offer) => {
            const canAfford = coinsBalance >= offer.coinsRequired
            return (
              <div
                key={offer.id}
                className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3 relative overflow-hidden"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-forest/10 text-forest flex items-center justify-center text-2xl">
                      {offer.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-ink text-sm">{offer.title}</h3>
                        {offer.badge && (
                          <span className="text-[10px] font-bold text-mango bg-mango/15 px-2 py-0.2 rounded-full">
                            {offer.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink/50 mt-0.5">{offer.description}</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-ink/5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                    <span>🪙</span>
                    <span>{offer.coinsRequired} Coins</span>
                  </div>

                  <button
                    disabled={!canAfford}
                    onClick={() => setRedeemModal(offer)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors ${
                      canAfford
                        ? 'bg-forest text-cream hover:bg-forest-light'
                        : 'bg-slate-100 text-ink/40 cursor-not-allowed'
                    }`}
                  >
                    {canAfford ? 'Redeem ₹' + offer.walletAmount : 'Need ' + (offer.coinsRequired - coinsBalance) + ' More'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Coins Activity History */}
        <div className="space-y-3">
          <div className="flex justify-between items-center px-1">
            <h2 className="font-display font-bold text-ink text-sm">Coins History</h2>
            <span className="text-xs text-ink/50">{history.length} Transactions</span>
          </div>

          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-xl border border-ink/10 shadow-sm p-3 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-sm">
                    {item.icon}
                  </span>
                  <div>
                    <h4 className="font-bold text-ink">{item.title}</h4>
                    <div className="flex items-center gap-2 text-[10px] text-ink/50 mt-0.5">
                      <span>{item.ref}</span>
                      <span>•</span>
                      <span>{item.date}, {item.time}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className={`font-bold text-sm ${
                      item.coins > 0 ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {item.coins > 0 ? `+${item.coins}` : item.coins} 🪙
                  </span>
                  <p className="text-[10px] text-ink/40 font-medium">{item.type}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Redeem Confirmation Modal */}
      {redeemModal && (
        <div className="fixed inset-0 bg-ink/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl text-center">
            <span className="text-4xl block">🎁</span>
            <div>
              <h3 className="font-bold text-ink text-base">Confirm Coin Redemption</h3>
              <p className="text-xs text-ink/60 mt-1">
                Convert <strong className="text-amber-600">{redeemModal.coinsRequired} Coins</strong> into{' '}
                <strong className="text-green-700">₹{redeemModal.walletAmount} Wallet Balance</strong>?
              </p>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl text-xs text-left space-y-1.5 border border-ink/5">
              <div className="flex justify-between">
                <span className="text-ink/60">Current Balance:</span>
                <span className="font-bold text-ink">{coinsBalance} Coins</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink/60">Balance After:</span>
                <span className="font-bold text-forest">{coinsBalance - redeemModal.coinsRequired} Coins</span>
              </div>
              <div className="flex justify-between border-t border-ink/10 pt-1">
                <span className="text-ink/60">Instant Payout Credit:</span>
                <span className="font-bold text-green-700">+₹{redeemModal.walletAmount}.00</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRedeemModal(null)}
                className="flex-1 bg-slate-100 text-ink font-bold py-2.5 rounded-xl text-xs hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRedeemConfirm}
                className="flex-1 bg-forest text-cream font-bold py-2.5 rounded-xl text-xs hover:opacity-90 shadow-sm"
              >
                Confirm & Redeem
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
