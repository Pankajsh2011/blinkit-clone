import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot, getDoc } from 'firebase/firestore'
import { settlePartnerPayment, getBankAccountDetails } from '../lib/api.js'

export default function PartnerSettlementModal({
  partner,
  payoutRequest = null,
  onClose,
  onSuccess
}) {
  if (!partner) return null

  const [loadingBank, setLoadingBank] = useState(true)
  const [walletBalance, setWalletBalance] = useState(0)
  const [mode, setMode] = useState('UPI') // 'UPI' | 'BANK_TRANSFER'
  const [upiId, setUpiId] = useState('')
  const [bankAccount, setBankAccount] = useState({
    accountHolder: partner.name || '',
    accountNumber: '',
    ifscCode: '',
    bankName: ''
  })
  const [amount, setAmount] = useState('')
  const [deductSecurity, setDeductSecurity] = useState(false)
  const [utrRef, setUtrRef] = useState('')
  const [notes, setNotes] = useState('Weekly Cycle Payout')
  const [copied, setCopied] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  // Security deposit check
  const kyc = partner.kyc || {}
  const secDeductions = kyc.securityDeductions || {}
  const currentDeducted = Number(secDeductions.deductedAmount || 0)
  const secRemaining = Math.max(0, Number(secDeductions.remainingAmount ?? (1000 - currentDeducted)))
  const completedInstallments = Number(secDeductions.completedInstallments || (currentDeducted >= 1000 ? 2 : currentDeducted >= 500 ? 1 : 0))
  const canDeductSec = kyc.feePaid && secRemaining > 0

  useEffect(() => {
    // 1. Listen to partner's wallet
    const unsubWallet = onSnapshot(doc(db, 'wallets', partner.id), (snap) => {
      if (snap.exists()) {
        const bal = Number(snap.data().balance || 0)
        setWalletBalance(bal)
        if (!payoutRequest && !amount) {
          setAmount(bal > 0 ? bal.toFixed(2) : '500')
        }
      }
    })

    // 2. Fetch Bank & UPI details
    async function fetchBank() {
      try {
        setLoadingBank(true)
        const bankData = await getBankAccountDetails(partner.id)
        if (payoutRequest) {
          if (payoutRequest.mode === 'bank' || payoutRequest.mode === 'BANK_TRANSFER') {
            setMode('BANK_TRANSFER')
          } else {
            setMode('UPI')
          }
          if (payoutRequest.upiId) setUpiId(payoutRequest.upiId)
          if (payoutRequest.bankDetails) {
            setBankAccount(prev => ({ ...prev, ...payoutRequest.bankDetails }))
          }
          setAmount(String(payoutRequest.amount || ''))
        } else if (bankData) {
          if (bankData.primaryMode === 'bank') {
            setMode('BANK_TRANSFER')
          } else {
            setMode('UPI')
          }
          if (bankData.upi?.upiId) setUpiId(bankData.upi.upiId)
          if (bankData.bank) {
            setBankAccount({
              accountHolder: bankData.bank.accountHolder || partner.name || '',
              accountNumber: bankData.bank.accountNumber || '',
              ifscCode: bankData.bank.ifscCode || '',
              bankName: bankData.bank.bankName || ''
            })
          }
        }
      } catch (err) {
        console.warn('Could not load bank data:', err)
      } finally {
        setLoadingBank(false)
      }
    }

    fetchBank()
    return () => unsubWallet()
  }, [partner.id, payoutRequest])

  // Calculation
  const grossAmount = parseFloat(amount) || 0
  const securityDeductionAmt = (deductSecurity && canDeductSec) ? Math.min(500, secRemaining) : 0
  const netPayable = Math.max(0, grossAmount - securityDeductionAmt)

  function handleCopyBank() {
    const text = `Beneficiary: ${bankAccount.accountHolder}\nBank: ${bankAccount.bankName}\nA/C: ${bankAccount.accountNumber}\nIFSC: ${bankAccount.ifscCode}`
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  async function handleConfirmSubmit(e) {
    e.preventDefault()
    if (grossAmount <= 0) {
      setError('Please enter a valid settlement amount')
      return
    }
    if (mode === 'UPI' && !upiId.trim()) {
      setError('Please enter the partner\'s UPI ID')
      return
    }
    if (mode === 'BANK_TRANSFER' && (!bankAccount.accountNumber || !bankAccount.ifscCode)) {
      setError('Please provide Account Number and IFSC Code for Bank Transfer')
      return
    }
    if (!utrRef.trim()) {
      setError('Please enter the Bank / UPI UTR reference number')
      return
    }

    try {
      setSubmitting(true)
      setError(null)
      await settlePartnerPayment({
        partnerId: partner.id,
        partnerName: partner.name || 'Partner',
        partnerPhone: partner.phone || '',
        amount: grossAmount,
        mode,
        utrRef: utrRef.trim(),
        upiId: upiId.trim(),
        bankDetails: mode === 'BANK_TRANSFER' ? bankAccount : null,
        deductSecurity: Boolean(deductSecurity && canDeductSec),
        notes: notes.trim(),
        payoutRequestId: payoutRequest?.id || null
      })

      if (onSuccess) {
        onSuccess(`✅ ₹${netPayable.toFixed(2)} successfully settled with ${partner.name}! UTR: ${utrRef.trim()}`)
      }
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const encodedPartnerName = encodeURIComponent(partner.name || 'Partner')
  const upiPayUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodedPartnerName}&am=${netPayable.toFixed(2)}&cu=INR&tn=${encodeURIComponent('FreshTokry Partner Settlement')}`
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiPayUrl)}`

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 my-6 border border-ink/10">
        
        {/* Header */}
        <div className="flex justify-between items-start border-b border-ink/10 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">🚴</span>
              <h3 className="font-bold text-base text-ink">Partner Payment Settlement</h3>
            </div>
            <p className="text-xs text-ink/60 mt-0.5">
              {partner.name || 'Delivery Partner'} • {partner.phone || 'No phone'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink/40 hover:text-ink text-xl font-bold px-2 py-0.5 rounded-lg"
          >
            ✕
          </button>
        </div>

        {/* Live Wallet & Kit Info Banner */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-50 border border-ink/10 rounded-xl p-2.5">
            <span className="text-[10px] text-ink/50 uppercase font-bold block">Current Wallet Balance</span>
            <span className="text-lg font-black text-forest">₹{walletBalance.toFixed(2)}</span>
          </div>
          <div className="bg-slate-50 border border-ink/10 rounded-xl p-2.5">
            <span className="text-[10px] text-ink/50 uppercase font-bold block">Kit Security Installments</span>
            <span className={`text-xs font-bold block ${canDeductSec ? 'text-amber-800' : 'text-emerald-700'}`}>
              {canDeductSec
                ? `⚠️ ₹${secRemaining} pending (${completedInstallments}/2 wks)`
                : '✓ Fully Settled (₹1,500)'}
            </span>
          </div>
        </div>

        {/* Payment Mode Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-ink block">Select Settlement Mode:</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('UPI')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                mode === 'UPI'
                  ? 'bg-forest text-cream border-forest shadow-sm'
                  : 'bg-white text-ink/70 border-ink/20 hover:bg-slate-50'
              }`}
            >
              <span>⚡</span> UPI Transfer
            </button>
            <button
              type="button"
              onClick={() => setMode('BANK_TRANSFER')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                mode === 'BANK_TRANSFER'
                  ? 'bg-forest text-cream border-forest shadow-sm'
                  : 'bg-white text-ink/70 border-ink/20 hover:bg-slate-50'
              }`}
            >
              <span>🏦</span> Bank Transfer (NEFT/IMPS)
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleConfirmSubmit} className="space-y-3.5">
          {mode === 'UPI' ? (
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3.5 space-y-3">
              <div>
                <label className="text-[11px] font-bold text-emerald-950 block">Partner UPI ID / VPA</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. partner@okaxis or 9876543210@paytm"
                  className="w-full mt-1 border border-emerald-300 rounded-xl p-2 text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-forest"
                  required
                />
              </div>

              {upiId && netPayable > 0 && (
                <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-2.5 rounded-xl border border-emerald-200">
                  <img
                    src={qrCodeUrl}
                    alt="UPI Settlement QR"
                    className="w-24 h-24 rounded-lg border border-ink/10 shrink-0"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[11px] font-bold text-emerald-950">
                      Scan or 1-Click Pay:
                    </p>
                    <a
                      href={upiPayUrl}
                      className="inline-flex items-center gap-1.5 bg-forest text-cream text-[11px] font-bold px-3 py-1.5 rounded-lg shadow-sm hover:opacity-95"
                    >
                      <span>⚡</span> Open UPI App to Pay ₹{netPayable.toFixed(2)}
                    </a>
                    <p className="text-[9px] text-ink/50">
                      Direct GPay / PhonePe / Paytm / BHIM khul jayega.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-blue-50/60 border border-blue-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold text-blue-950">Bank Account Details</span>
                <button
                  type="button"
                  onClick={handleCopyBank}
                  className="text-[10px] font-bold bg-white border border-blue-200 text-blue-700 px-2 py-0.5 rounded shadow-2xs hover:bg-blue-50"
                >
                  {copied ? '✓ Copied!' : '📋 Copy All Details'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-semibold text-blue-900 block">Account Holder</label>
                  <input
                    type="text"
                    value={bankAccount.accountHolder}
                    onChange={(e) => setBankAccount({ ...bankAccount, accountHolder: e.target.value })}
                    className="w-full mt-0.5 border border-blue-200 rounded-lg p-1.5 text-xs bg-white font-medium outline-none"
                    placeholder="Beneficiary Name"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-blue-900 block">Bank Name</label>
                  <input
                    type="text"
                    value={bankAccount.bankName}
                    onChange={(e) => setBankAccount({ ...bankAccount, bankName: e.target.value })}
                    className="w-full mt-0.5 border border-blue-200 rounded-lg p-1.5 text-xs bg-white font-medium outline-none"
                    placeholder="e.g. HDFC Bank"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-blue-900 block">Account Number</label>
                  <input
                    type="text"
                    value={bankAccount.accountNumber}
                    onChange={(e) => setBankAccount({ ...bankAccount, accountNumber: e.target.value })}
                    className="w-full mt-0.5 border border-blue-200 rounded-lg p-1.5 text-xs bg-white font-mono font-bold outline-none"
                    placeholder="Account Number"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-blue-900 block">IFSC Code</label>
                  <input
                    type="text"
                    value={bankAccount.ifscCode}
                    onChange={(e) => setBankAccount({ ...bankAccount, ifscCode: e.target.value.toUpperCase() })}
                    className="w-full mt-0.5 border border-blue-200 rounded-lg p-1.5 text-xs bg-white font-mono font-bold uppercase outline-none"
                    placeholder="IFSC Code (11 digits)"
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {/* Settlement Amount & Preset Buttons */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-ink">Gross Settlement Amount (₹)</label>
              {walletBalance > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(walletBalance.toFixed(2))}
                  className="text-[10px] font-bold text-forest underline"
                >
                  Settle Full Wallet (₹{walletBalance.toFixed(2)})
                </button>
              )}
            </div>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 1500"
              className="w-full border border-ink/20 rounded-xl p-2.5 text-sm font-bold text-forest bg-slate-50 outline-none"
              required
            />
          </div>

          {/* Security Deposit Deduction Checkbox (if applicable) */}
          {canDeductSec && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-1.5 text-xs">
              <label className="flex items-start gap-2 cursor-pointer font-bold text-amber-950">
                <input
                  type="checkbox"
                  checked={deductSecurity}
                  onChange={(e) => setDeductSecurity(e.target.checked)}
                  className="mt-0.5 rounded accent-amber-700"
                />
                <div>
                  <span>Deduct ₹500 Weekly Kit Security Deposit Installment</span>
                  <p className="text-[10px] font-normal text-amber-900/80">
                    Week {completedInstallments + 1} of 2. Deducting this will adjust partner's remaining kit security balance.
                  </p>
                </div>
              </label>

              {deductSecurity && (
                <div className="pt-1.5 border-t border-amber-200 flex justify-between font-bold text-xs text-amber-950">
                  <span>Net Amount to Transfer:</span>
                  <span className="text-forest text-sm">₹{netPayable.toFixed(2)}</span>
                </div>
              )}
            </div>
          )}

          {/* UTR / Transaction Reference (MANDATORY) */}
          <div>
            <label className="text-xs font-bold text-ink block">
              UTR / Bank Transaction Reference ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={utrRef}
              onChange={(e) => setUtrRef(e.target.value)}
              placeholder="e.g. 432109876543 (Bank / UPI 12-digit UTR)"
              className="w-full mt-1 border border-ink/20 rounded-xl p-2.5 text-xs font-mono font-bold bg-slate-50 outline-none focus:ring-2 focus:ring-forest"
              required
            />
            <p className="text-[10px] text-ink/50 mt-1">
              Payment complete karne ke baad bank app / UPI app se mila 12-digit UTR number yahan enter karein.
            </p>
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-bold text-ink block">Admin Remarks / Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Weekly Payout Settlement"
              className="w-full mt-1 border border-ink/20 rounded-xl p-2 text-xs bg-slate-50 outline-none"
            />
          </div>

          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
              ⚠️ {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-ink/70 font-bold rounded-xl text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 bg-forest hover:opacity-95 text-cream font-bold rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
            >
              {submitting ? 'Recording Settlement...' : `Confirm Settle ₹${netPayable.toFixed(2)} ✓`}
            </button>
          </div>
        </form>

      </div>
    </div>
  )
}
