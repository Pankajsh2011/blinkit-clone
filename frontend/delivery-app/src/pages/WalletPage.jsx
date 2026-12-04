import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { collection, query, where, onSnapshot, doc, addDoc, setDoc, writeBatch, increment, serverTimestamp } from 'firebase/firestore'

export default function WalletPage({
  user,
  onNavigate,
  storeSettings,
  partnerData = null,
  codCollected: propCodCollected,
  cashHoldLimit: propCashHoldLimit,
  isCashHoldLocked: propIsCashHoldLocked,
}) {
  const [walletBalance, setWalletBalance] = useState(0.00)
  const [codCollected, setCodCollected] = useState(0.00)
  const [pendingClearanceReq, setPendingClearanceReq] = useState(null)
  const [bankData, setBankData] = useState(null)
  const [payoutRequests, setPayoutRequests] = useState([])
  const [utrInput, setUtrInput] = useState('')
  const [submittingClear, setSubmittingClear] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [activeFilter, setActiveFilter] = useState('all') // 'all' | 'credit' | 'debit'
  const [transactions, setTransactions] = useState([])
  
  // Modal states
  const [showAddMoneyModal, setShowAddMoneyModal] = useState(false)
  const [showWithdrawModal, setShowWithdrawModal] = useState(false)
  const [showDepositCodModal, setShowDepositCodModal] = useState(false)
  const [amountToAdd, setAmountToAdd] = useState(200)
  const [amountToWithdraw, setAmountToWithdraw] = useState('')
  const [notification, setNotification] = useState(null)

  const storeUpi = storeSettings?.upiId || 'freshtokry@upi'
  const storeMerchant = encodeURIComponent(storeSettings?.merchantName || 'FreshTokry')
  // Real-time listener for Wallet and Transactions
  useEffect(() => {
    if (!user?.uid) return

    // 1. Listen to Wallet Balance
    const unsubWallet = onSnapshot(doc(db, 'wallets', user.uid), (docSnap) => {
      if (docSnap.exists()) {
        setWalletBalance(docSnap.data().balance || 0)
        setCodCollected(docSnap.data().codCollected || 0)
      }
    })

    // 2. Listen to Transactions
    const q = query(collection(db, 'walletTransactions'), where('partnerId', '==', user.uid))
    const unsubTxns = onSnapshot(q, (snap) => {
      const txns = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      txns.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
      
      const formattedTxns = txns.map(t => {
        const d = t.createdAt?.toDate() || new Date()
        return {
          id: t.id,
          title: t.title,
          type: t.type,
          amount: t.amount,
          date: d.toLocaleDateString(),
          time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          category: t.category || 'Trip Earnings',
          icon: t.type === 'credit' ? '🟢' : '🔴'
        }
      })
      setTransactions(formattedTxns)
    })

    // 3. Listen to pending COD cash clearance requests
    const qClear = query(collection(db, 'cashClearances'), where('partnerId', '==', user.uid))
    const unsubClear = onSnapshot(qClear, (snap) => {
      const pending = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((d) => d.status === 'PENDING_ADMIN')
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
      setPendingClearanceReq(pending[0] || null)
    })

    // 4. Listen to Linked Bank / UPI Account
    const unsubBank = onSnapshot(doc(db, 'bankAccounts', user.uid), (snap) => {
      setBankData(snap.exists() ? snap.data() : null)
    })

    // 5. Listen to Withdrawal Payout Requests
    const qPayouts = query(collection(db, 'payoutRequests'), where('partnerId', '==', user.uid))
    const unsubPayouts = onSnapshot(qPayouts, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
      setPayoutRequests(list)
    })

    return () => {
      unsubWallet()
      unsubTxns()
      unsubClear()
      unsubBank()
      unsubPayouts()
    }
  }, [user?.uid])

  // Toast / notification helper
  const showToast = (msg) => {
    setNotification(msg)
    setTimeout(() => {
      setNotification(null)
    }, 3500)
  }

  const handleTogglePayoutSchedule = async (mode) => {
    if (!user?.uid) return
    try {
      await setDoc(doc(db, 'deliveryPartners', user.uid), {
        payoutSchedule: mode,
        updatedAt: serverTimestamp()
      }, { merge: true })
      showToast(`Payout mode switched to ${mode === 'WEEKLY' ? 'Weekly Auto-Payout (Every Monday)' : 'Instant On-Demand Cashout'}`)
    } catch (e) {
      showToast('Error: ' + e.message)
    }
  }

  // Handle Add Money confirmation (writes to Firestore wallet + ledger)
  const handleConfirmAddMoney = async () => {
    const num = Number(amountToAdd)
    if (isNaN(num) || num <= 0 || !user?.uid) return
    try {
      const batch = writeBatch(db)
      batch.set(doc(db, 'wallets', user.uid), {
        balance: increment(num),
        updatedAt: serverTimestamp()
      }, { merge: true })
      const txnRef = doc(collection(db, 'walletTransactions'))
      batch.set(txnRef, {
        partnerId: user.uid,
        title: 'Wallet Top-up via UPI QR',
        type: 'credit',
        amount: num,
        category: 'Recharge',
        createdAt: serverTimestamp()
      })
      await batch.commit()
      setShowAddMoneyModal(false)
      showToast(`✅ Successfully added ₹${num} to your wallet!`)
    } catch (e) {
      showToast('Error: ' + e.message)
    }
  }

  const hasLinkedBankOrUpi = Boolean(bankData?.bank?.accountNumber || bankData?.upi?.upiId)
  const primaryMode = bankData?.primaryMode || (bankData?.upi?.upiId ? 'upi' : 'bank')
  const payoutTargetLabel = primaryMode === 'upi' && bankData?.upi?.upiId
    ? `UPI: ${bankData.upi.upiId}`
    : bankData?.bank?.accountNumber
      ? `${bankData.bank.bankName || 'Bank'} •• ${String(bankData.bank.accountNumber).slice(-4)} (${bankData.bank.ifscCode})`
      : 'No Bank / UPI Linked'

  // Handle Real Bank / UPI Withdrawal Request (Firestore writeBatch)
  const handleConfirmWithdraw = async (e) => {
    e.preventDefault()
    if (!user?.uid) return
    const num = Number(amountToWithdraw)
    if (isNaN(num) || num < 50) {
      showToast('❌ Minimum withdrawal ₹50 hai.')
      return
    }
    if (num > walletBalance) {
      showToast('❌ Insufficient wallet balance.')
      return
    }
    if (!hasLinkedBankOrUpi) {
      showToast('❌ Pehle apna Bank Account ya UPI ID link karein!')
      return
    }

    setWithdrawing(true)
    try {
      const batch = writeBatch(db)
      batch.set(doc(db, 'wallets', user.uid), {
        balance: increment(-num),
        updatedAt: serverTimestamp()
      }, { merge: true })

      const payoutRef = doc(collection(db, 'payoutRequests'))
      batch.set(payoutRef, {
        partnerId: user.uid,
        partnerName: partnerData?.name || user.displayName?.split('|')[0] || user.email?.split('@')[0] || 'Partner',
        partnerPhone: partnerData?.phone || user.phoneNumber || '',
        amount: num,
        mode: primaryMode,
        destination: payoutTargetLabel,
        bankDetails: primaryMode === 'bank' ? (bankData?.bank || null) : null,
        upiId: primaryMode === 'upi' ? (bankData?.upi?.upiId || '') : '',
        status: 'REQUESTED',
        createdAt: serverTimestamp()
      })

      const txnRef = doc(collection(db, 'walletTransactions'))
      batch.set(txnRef, {
        partnerId: user.uid,
        title: `Payout Withdrawal (${payoutTargetLabel})`,
        type: 'debit',
        amount: num,
        category: 'Withdrawal',
        createdAt: serverTimestamp()
      })

      await batch.commit()
      setShowWithdrawModal(false)
      setAmountToWithdraw('')
      showToast(`💸 ₹${num} withdrawal request submitted! Admin shortly transfer karega.`)
    } catch (err) {
      showToast('Withdrawal error: ' + err.message)
    } finally {
      setWithdrawing(false)
    }
  }

  const effectiveCod = Math.max(Number(codCollected || 0), Number(propCodCollected || 0))
  const codLimit = Number(propCashHoldLimit || storeSettings?.maxCashHoldLimit || 500)
  const isCashLocked = effectiveCod >= codLimit || Boolean(propIsCashHoldLocked)
  const codPercentage = Math.min(100, (effectiveCod / Math.max(1, codLimit)) * 100)

  // Handle COD cash deposit request (requires Admin verification to unlock Partner ID)
  const handleSettleCod = async () => {
    if (effectiveCod <= 0) {
      showToast('Koi pending COD cash hold nahi hai.')
      return
    }
    if (pendingClearanceReq) {
      showToast('⏳ Aapki clearance request pehle se Admin ke paas pending hai!')
      setShowDepositCodModal(false)
      return
    }
    setSubmittingClear(true)
    try {
      await addDoc(collection(db, 'cashClearances'), {
        partnerId: user.uid,
        partnerName: user.displayName?.split('|')[0] || user.email?.split('@')[0] || 'Partner',
        partnerPhone: user.email?.split('@')[0] || '',
        amount: effectiveCod,
        utr: utrInput.trim(),
        mode: utrInput.trim() ? 'UPI_DEPOSIT' : 'CASH_HANDOVER',
        status: 'PENDING_ADMIN',
        createdAt: serverTimestamp()
      })
      setUtrInput('')
      setShowDepositCodModal(false)
      showToast('📩 Cash clearance request Admin ko bhej di gayi hai! Admin clear karte hi ID unlock ho jayegi.')
    } catch (e) {
      showToast('Error: ' + e.message)
    } finally {
      setSubmittingClear(false)
    }
  }

  const filteredTransactions = transactions.filter((t) => {
    if (activeFilter === 'credit') return t.type === 'credit'
    if (activeFilter === 'debit') return t.type === 'debit'
    return true
  })

  const upiQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=upi://pay?pa=${encodeURIComponent(storeUpi)}%26pn=${storeMerchant}%26am=${amountToAdd}`

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24 text-ink">
      {/* Toast Alert */}
      {notification && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-forest text-cream font-bold text-xs px-4 py-3 rounded-xl shadow-xl border border-mango/40 animate-bounce max-w-xs text-center">
          {notification}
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
              <h1 className="font-display text-lg font-bold tracking-tight">My Wallet</h1>
              <p className="text-[11px] text-cream/70">Partner Balance & Cash Ledger</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate && onNavigate('earnings')}
            className="flex items-center gap-1.5 bg-cream/15 text-cream hover:bg-cream/25 text-xs font-bold px-3 py-1.5 rounded-lg border border-cream/20"
          >
            <span>💰</span>
            <span>Earnings</span>
          </button>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Large Balance Card */}
        <div className="bg-forest text-cream rounded-2xl p-5 shadow-lg relative overflow-hidden">
          <div className="absolute -right-8 -top-8 w-36 h-36 bg-mango/15 rounded-full blur-3xl pointer-events-none" />

          <div className="flex justify-between items-start">
            <div>
              <p className="text-[11px] text-cream/70 font-semibold uppercase tracking-wider">
                Available Wallet Balance
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-3xl font-display font-black text-mango">
                  ₹{walletBalance.toFixed(2)}
                </span>
              </div>
            </div>
            <div className="bg-cream/15 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide border border-cream/20 text-cream">
              UPI Auto-settle ON
            </div>
          </div>

          <p className="text-[11px] text-cream/60 mt-2">
            Includes trip payouts, instant bonuses & tips ready for withdrawal.
          </p>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-2 gap-3 mt-5">
            <button
              onClick={() => setShowAddMoneyModal(true)}
              className="bg-mango text-forest font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow hover:opacity-90 active:scale-95 transition-all"
            >
              <span className="text-base">➕</span>
              <span>Add Money</span>
            </button>
            <button
              onClick={() => setShowWithdrawModal(true)}
              className="bg-white/10 hover:bg-white/20 text-cream border border-white/20 font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <span className="text-base">🏦</span>
              <span>Transfer to Bank</span>
            </button>
          </div>
        </div>

        {/* Payout Schedule Preference (Zomato-style Instant vs Weekly) */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
          <div className="flex justify-between items-center">
            <p className="text-xs font-bold text-ink flex items-center gap-1.5">
              <span>🗓️</span> Payout Settlement Mode
            </p>
            <button
              type="button"
              onClick={() => onNavigate && onNavigate('bank')}
              className="text-[10px] font-bold text-forest underline"
            >
              {hasLinkedBankOrUpi ? 'Change Bank / UPI →' : '+ Link Bank / UPI →'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleTogglePayoutSchedule('INSTANT')}
              className={`py-2 px-3 rounded-xl border text-left transition-all ${
                (partnerData?.payoutSchedule || 'INSTANT') === 'INSTANT'
                  ? 'bg-forest text-cream border-forest shadow-xs'
                  : 'bg-slate-50 text-ink/70 border-ink/10'
              }`}
            >
              <p className="text-xs font-bold">⚡ Instant / Daily</p>
              <p className={`text-[9px] ${(partnerData?.payoutSchedule || 'INSTANT') === 'INSTANT' ? 'text-cream/75' : 'text-ink/50'}`}>
                On-demand bank withdrawal
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleTogglePayoutSchedule('WEEKLY')}
              className={`py-2 px-3 rounded-xl border text-left transition-all ${
                partnerData?.payoutSchedule === 'WEEKLY'
                  ? 'bg-forest text-cream border-forest shadow-xs'
                  : 'bg-slate-50 text-ink/70 border-ink/10'
              }`}
            >
              <p className="text-xs font-bold">📅 Weekly Cycle</p>
              <p className={`text-[9px] ${partnerData?.payoutSchedule === 'WEEKLY' ? 'text-cream/75' : 'text-ink/50'}`}>
                Auto-settlement every Monday
              </p>
            </button>
          </div>
          {payoutRequests.length > 0 && (
            <div className="pt-1 border-t border-ink/10 space-y-1">
              <p className="text-[10px] font-bold text-ink/50 uppercase">Recent Payout Requests</p>
              {payoutRequests.slice(0, 2).map((pr) => (
                <div key={pr.id} className="flex justify-between items-center text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg">
                  <span className="font-semibold text-ink truncate pr-2">₹{pr.amount} → {pr.destination}</span>
                  <span className={`font-bold px-2 py-0.5 rounded-full text-[9px] ${pr.status === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {pr.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Security Deposit & Kit Deduction Tracker */}
        {partnerData?.kyc && (
          <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3">
            <div className="flex justify-between items-start gap-2">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-mango/20 text-forest px-2 py-0.5 rounded-full">
                  🎒 Delivery Kit Security Deposit
                </span>
                <h3 className="font-bold text-sm text-ink mt-1">₹1,500 Security Plan Status</h3>
                <p className="text-[10px] text-ink/60">Includes 2 Official T-Shirts + 1 Insulated Bag (100% Refundable)</p>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                (partnerData?.kyc?.securityDeductions?.remainingAmount ?? (1000 - (partnerData?.kyc?.securityDeductions?.deductedAmount || 0))) <= 0
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-100 text-amber-900 border border-amber-200'
              }`}>
                {(partnerData?.kyc?.securityDeductions?.remainingAmount ?? (1000 - (partnerData?.kyc?.securityDeductions?.deductedAmount || 0))) <= 0
                  ? '✓ Fully Settled'
                  : '⏳ Deduction Active'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-2">
                <span className="text-[10px] text-emerald-800 font-semibold block">KYC Initial</span>
                <span className="font-extrabold text-emerald-700 text-sm">
                  ₹{partnerData?.kyc?.securityDepositPaid || (partnerData?.kyc?.feePaid ? 500 : 0)}
                </span>
                <span className="text-[9px] text-emerald-600 block">✓ Paid</span>
              </div>
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-2">
                <span className="text-[10px] text-blue-800 font-semibold block">Weekly Deductions</span>
                <span className="font-extrabold text-blue-700 text-sm">
                  ₹{partnerData?.kyc?.securityDeductions?.deductedAmount || 0}
                </span>
                <span className="text-[9px] text-blue-600 block">
                  {partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 1000 ? 2 : (partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 500 ? 1 : 0)}/2 Wks
                </span>
              </div>
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-2">
                <span className="text-[10px] text-amber-800 font-semibold block">Remaining Due</span>
                <span className="font-extrabold text-amber-700 text-sm">
                  ₹{Math.max(0, Number(partnerData?.kyc?.securityDeductions?.remainingAmount ?? (1000 - Number(partnerData?.kyc?.securityDeductions?.deductedAmount || 0))))}
                </span>
                <span className="text-[9px] text-amber-600 block">In Payouts</span>
              </div>
            </div>

            {/* Installment Steps */}
            <div className="bg-slate-50 rounded-xl p-2.5 border border-ink/5 space-y-1.5 text-xs">
              <p className="text-[10px] font-bold text-ink/60 uppercase tracking-wide">2 Weekly Payout Deduction Schedule:</p>
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                    (partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 500 ? 1 : 0)) >= 1
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-200 text-amber-900'
                  }`}>
                    {(partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 500 ? 1 : 0)) >= 1 ? '✓' : '1'}
                  </span>
                  <span className="text-ink">Week 1 Payout Deduction:</span>
                </div>
                <span className="font-bold text-ink">
                  ₹500 {(partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 500 ? 1 : 0)) >= 1 ? '(Deducted ✓)' : '(Pending)'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                    (partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 1000 ? 2 : 0)) >= 2
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}>
                    {(partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 1000 ? 2 : 0)) >= 2 ? '✓' : '2'}
                  </span>
                  <span className="text-ink">Week 2 Payout Deduction:</span>
                </div>
                <span className="font-bold text-ink">
                  ₹500 {(partnerData?.kyc?.securityDeductions?.completedInstallments || ((partnerData?.kyc?.securityDeductions?.deductedAmount || 0) >= 1000 ? 2 : 0)) >= 2 ? '(Deducted ✓)' : '(Pending)'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Quick Add Money Presets */}
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-2.5">
          <div className="flex justify-between items-center">
            <p className="text-xs font-bold text-ink flex items-center gap-1.5">
              <span>⚡</span> Quick Add Money
            </p>
            <span className="text-[10px] text-ink/50">Instant UPI Deposit</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[100, 200, 500].map((amt) => (
              <button
                key={amt}
                onClick={() => {
                  setAmountToAdd(amt)
                  setShowAddMoneyModal(true)
                }}
                className="py-2.5 px-2 bg-slate-50 hover:bg-forest/5 border border-ink/10 rounded-xl text-xs font-bold text-forest flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <span className="text-[10px] text-ink/50">+</span>
                <span>₹{amt}</span>
              </button>
            ))}
          </div>
        </div>

        {/* COD Cash Collection Card */}
        <div className={`rounded-2xl border p-4 shadow-sm space-y-3 ${isCashLocked ? 'bg-red-50 border-red-300' : 'bg-white border-ink/10'}`}>
          <div className="flex justify-between items-start gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${isCashLocked ? 'bg-red-600 text-white' : 'text-amber-700 bg-amber-100'}`}>
                  {isCashLocked ? '🔒 Cash Limit Locked' : '💵 Cash Hold Limit'}
                </span>
                {pendingClearanceReq && (
                  <span className="text-[10px] font-bold bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">
                    ⏳ Admin Verification Pending
                  </span>
                )}
              </div>
              <h2 className={`font-display font-bold text-lg mt-1.5 ${isCashLocked ? 'text-red-700' : 'text-ink'}`}>
                ₹{effectiveCod.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </h2>
              <p className="text-[11px] text-ink/60">Total COD cash held in hand (Max Limit: ₹{codLimit})</p>
            </div>
            <button
              onClick={() => setShowDepositCodModal(true)}
              className={`font-bold text-xs px-3 py-2 rounded-xl shadow-sm hover:opacity-90 active:scale-95 transition-all ${
                isCashLocked ? 'bg-red-600 text-white' : 'bg-forest text-cream'
              }`}
            >
              {pendingClearanceReq ? '⏳ Req Sent' : 'Clear / Deposit'}
            </button>
          </div>

          {/* COD Limit Progress Bar */}
          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between text-[11px] font-semibold text-ink/70">
              <span>Cash in hand</span>
              <span>Limit: ₹{codLimit.toLocaleString('en-IN')}</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-ink/5">
              <div
                style={{ width: `${codPercentage}%` }}
                className={`h-full rounded-full transition-all duration-500 ${
                  isCashLocked ? 'bg-red-600' : codPercentage >= 75 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
            </div>
            <p className={`text-[10px] font-semibold ${isCashLocked ? 'text-red-700' : 'text-ink/50'}`}>
              {isCashLocked
                ? `🔒 Aap ₹${codLimit} cash hold limit pahunch chuke hain! Store counter ya UPI par cash jama karein aur Admin clear karne par hi ID unlock hogi.`
                : codPercentage >= 75
                  ? `⚠️ Limit ₹${codLimit} ke kareeb hai. Naye orders chalu rakhne ke liye cash clear karwayein.`
                  : `₹${codLimit} se upar cash hold hone par naye orders lock ho jayenge jab tak Admin clear na kare.`}
            </p>
          </div>
        </div>

        {/* Transaction History Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
              <span>📜</span> Transaction History
            </h2>
            <span className="text-[11px] text-ink/50">
              {filteredTransactions.length} records
            </span>
          </div>

          {/* Filter Chips */}
          <div className="flex gap-2">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                activeFilter === 'all'
                  ? 'bg-forest text-cream'
                  : 'bg-white text-ink/70 border border-ink/10'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setActiveFilter('credit')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                activeFilter === 'credit'
                  ? 'bg-green-600 text-white'
                  : 'bg-white text-ink/70 border border-ink/10'
              }`}
            >
              + Credits
            </button>
            <button
              onClick={() => setActiveFilter('debit')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                activeFilter === 'debit'
                  ? 'bg-red-600 text-white'
                  : 'bg-white text-ink/70 border border-ink/10'
              }`}
            >
              - Debits
            </button>
          </div>

          {/* Transactions List */}
          <div className="space-y-2">
            {filteredTransactions.map((txn) => (
              <div
                key={txn.id}
                className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm flex items-center justify-between gap-3 hover:border-forest/20 transition-all"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${
                      txn.type === 'credit'
                        ? 'bg-green-50 text-green-700 border border-green-200'
                        : 'bg-red-50 text-red-600 border border-red-200'
                    }`}
                  >
                    {txn.icon}
                  </div>
                  <div>
                    <p className="font-bold text-xs text-ink leading-tight">{txn.title}</p>
                    <p className="text-[10px] text-ink/50 mt-0.5">
                      {txn.date} • {txn.time} • <span className="font-mono">{txn.id}</span>
                    </p>
                  </div>
                </div>

                <div className="text-right whitespace-nowrap">
                  <p
                    className={`font-display font-bold text-sm ${
                      txn.type === 'credit' ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {txn.type === 'credit' ? '+' : '-'}₹{txn.amount.toFixed(2)}
                  </p>
                  <span className="text-[9px] uppercase font-semibold text-ink/40">
                    Success ✓
                  </span>
                </div>
              </div>
            ))}

            {filteredTransactions.length === 0 && (
              <div className="bg-white rounded-2xl border border-ink/10 p-6 text-center text-ink/40 text-xs">
                No transactions found for this filter.
              </div>
            )}
          </div>
        </div>
      </main>

      {/* MODAL 1: Add Money UPI Modal */}
      {showAddMoneyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-ink/10 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-ink">Add Money to Wallet</h3>
                <p className="text-[11px] text-ink/50">Scan QR code using GooglePay, PhonePe or Paytm</p>
              </div>
              <button
                onClick={() => setShowAddMoneyModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-ink/60 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {/* Amount input & preset buttons */}
            <div>
              <label className="text-xs font-bold text-ink block mb-1">Deposit Amount (₹)</label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-sm font-bold text-ink/50">₹</span>
                <input
                  type="number"
                  value={amountToAdd}
                  onChange={(e) => setAmountToAdd(Number(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 border border-ink/20 rounded-xl text-base font-bold text-ink outline-none focus:border-forest"
                  placeholder="Enter amount"
                  min="10"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[100, 200, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountToAdd(preset)}
                    className={`py-1 rounded-lg text-xs font-bold border ${
                      amountToAdd === preset
                        ? 'bg-forest text-cream border-forest'
                        : 'bg-slate-50 text-ink/70 border-ink/10 hover:bg-slate-100'
                    }`}
                  >
                    ₹{preset}
                  </button>
                ))}
              </div>
            </div>

            {/* QR Code Container */}
            <div className="bg-slate-50 p-4 rounded-xl border border-ink/10 text-center space-y-2">
              <img
                src={upiQrUrl}
                alt="UPI Payment QR Code"
                className="w-40 h-40 mx-auto border p-1 rounded-xl bg-white shadow-sm"
              />
              <p className="text-xs font-bold text-forest">Payable: ₹{amountToAdd || 0}</p>
              <p className="text-[10px] text-ink/50 font-mono">UPI ID: {storeUpi}</p>
            </div>

            <a
              href={`upi://pay?pa=${encodeURIComponent(storeUpi)}&pn=${storeMerchant}&am=${amountToAdd}&cu=INR&tn=${encodeURIComponent('FreshTokry Partner Wallet Topup')}`}
              className="w-full bg-gradient-to-r from-amber-500 to-mango text-ink font-bold py-2.5 rounded-xl text-xs shadow flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-98 transition-all"
            >
              <span>⚡</span>
              <span>Open UPI App to Pay ₹{amountToAdd}</span>
            </a>

            <button
              onClick={handleConfirmAddMoney}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 rounded-xl text-sm shadow-md active:scale-95 transition-all"
            >
              I have paid ₹{amountToAdd} (Confirm) ✓
            </button>
          </div>
        </div>
      )}

      {/* MODAL 2: Transfer to Bank Modal */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmWithdraw}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-ink/10 space-y-4 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-ink">Transfer to Bank</h3>
                <p className="text-[11px] text-ink/50">Instant IMPS / UPI payout</p>
              </div>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-ink/60 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {/* Linked Bank / UPI Card */}
            {hasLinkedBankOrUpi ? (
              <div className="bg-slate-50 p-3 rounded-xl border border-ink/10 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-2xl">{primaryMode === 'upi' ? '📱' : '🏛️'}</span>
                  <div className="min-w-0">
                    <p className="font-bold text-ink truncate">{payoutTargetLabel}</p>
                    <p className="text-[10px] text-ink/50">Primary Payout Method</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowWithdrawModal(false)
                    onNavigate && onNavigate('bank')
                  }}
                  className="text-[10px] text-forest font-bold underline shrink-0"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="bg-red-50 p-3 rounded-xl border border-red-200 text-xs space-y-2">
                <p className="font-bold text-red-700">⚠️ Koi Bank Account ya UPI linked nahi hai</p>
                <button
                  type="button"
                  onClick={() => {
                    setShowWithdrawModal(false)
                    onNavigate && onNavigate('bank')
                  }}
                  className="w-full bg-forest text-cream font-bold py-2 rounded-lg text-xs"
                >
                  + Link Bank Account / UPI First →
                </button>
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="font-bold text-ink">Amount to Withdraw</label>
                <span className="text-ink/50">
                  Max: <strong className="text-forest">₹{walletBalance.toFixed(2)}</strong>
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-sm font-bold text-ink/50">₹</span>
                <input
                  type="number"
                  value={amountToWithdraw}
                  onChange={(e) => setAmountToWithdraw(e.target.value)}
                  className="w-full pl-8 pr-4 py-2 border border-ink/20 rounded-xl text-base font-bold text-ink outline-none focus:border-forest"
                  placeholder="0.00"
                  max={walletBalance}
                  min="50"
                  required
                />
              </div>

              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setAmountToWithdraw(Math.min(walletBalance, 200).toString())}
                  className="flex-1 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-ink/70 hover:bg-slate-200"
                >
                  ₹200
                </button>
                <button
                  type="button"
                  onClick={() => setAmountToWithdraw(Math.min(walletBalance, 500).toString())}
                  className="flex-1 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-ink/70 hover:bg-slate-200"
                >
                  ₹500
                </button>
                <button
                  type="button"
                  onClick={() => setAmountToWithdraw(walletBalance.toString())}
                  className="flex-1 py-1 rounded-lg text-xs font-bold bg-forest/10 text-forest hover:bg-forest/20"
                >
                  All (₹{walletBalance.toFixed(0)})
                </button>
              </div>
            </div>

            <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-200 text-[11px] text-amber-900">
              ⚡ Request submit hone ke baad Admin verify karke aapke linked Bank/UPI par transfer karega.
            </div>

            <button
              type="submit"
              disabled={withdrawing || !hasLinkedBankOrUpi || walletBalance < 50}
              className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-sm shadow hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
            >
              {withdrawing ? 'Submitting Request...' : 'Request Payout Transfer ✓'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL 3: COD Deposit Confirmation */}
      {showDepositCodModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-ink/10 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-ink">Deposit COD Cash</h3>
                <p className="text-[11px] text-ink/50">Settle physical cash collected from orders</p>
              </div>
              <button
                onClick={() => setShowDepositCodModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-ink/60 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-ink/10 text-center space-y-1">
              <p className="text-xs text-ink/60">Outstanding Cash to Clear</p>
              <p className="text-2xl font-display font-bold text-forest">
                ₹{effectiveCod.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </p>
            </div>

            <div className="space-y-2 text-xs text-ink/70">
              <p className="font-semibold text-ink">How would you like to deposit?</p>
              <div className="p-2.5 rounded-lg border border-ink/10 bg-slate-50">
                <span className="font-bold text-ink">Option 1: At Dark Store Hub</span>
                <p className="text-[11px] text-ink/50 mt-0.5">
                  Hand over physical cash to Admin/Manager and send clearance request below.
                </p>
              </div>
              <div className="p-2.5 rounded-lg border border-ink/10 bg-slate-50">
                <span className="font-bold text-ink">Option 2: Online UPI Deposit ({storeUpi})</span>
                <p className="text-[11px] text-ink/50 mt-0.5">
                  Transfer exact cash amount via UPI and enter UTR below for quick Admin unlock.
                </p>
              </div>
            </div>

            {effectiveCod > 0 && (
              <>
                <a
                  href={`upi://pay?pa=${encodeURIComponent(storeUpi)}&pn=${storeMerchant}&am=${effectiveCod}&cu=INR&tn=${encodeURIComponent('FreshTokry Rider COD Cash Deposit')}`}
                  className="w-full bg-gradient-to-r from-amber-500 to-mango text-ink font-bold py-2.5 rounded-xl text-xs shadow flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-98 transition-all"
                >
                  <span>⚡</span>
                  <span>Pay ₹{effectiveCod.toFixed(0)} via UPI App</span>
                </a>

                <div>
                  <label className="text-[11px] font-bold text-ink">UPI UTR / Cash Receipt Note (Optional)</label>
                  <input
                    type="text"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    placeholder="e.g. UTR 412345678901 or Store Cash"
                    className="w-full border border-ink/20 rounded-xl px-3 py-2 text-xs mt-1"
                  />
                </div>
              </>
            )}

            {pendingClearanceReq ? (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-center text-xs font-bold text-amber-800">
                ⏳ Request (₹{Number(pendingClearanceReq.amount || 0).toFixed(0)}) pehle se Admin verification ke liye pending hai.
              </div>
            ) : (
              <button
                onClick={handleSettleCod}
                disabled={submittingClear || effectiveCod <= 0}
                className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-sm shadow hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
              >
                {submittingClear ? 'Sending to Admin...' : 'Submit Clearance Request to Admin ✓'}
              </button>
            )}
            <p className="text-[10px] text-center text-ink/50">
              Note: Admin payment verify aur clear karne ke baad hi aapki ID unlock hogi.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
