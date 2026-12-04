import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot } from 'firebase/firestore'
import { settleCustomerPayment, getBankAccountDetails } from '../lib/api.js'

export default function CustomerSettlementModal({
  customer,
  initialAmount = '',
  orderId = '',
  onClose,
  onSuccess
}) {
  if (!customer) return null

  const [loadingBank, setLoadingBank] = useState(true)
  const [walletBalance, setWalletBalance] = useState(0)
  const [settlementType, setSettlementType] = useState(orderId ? 'ORDER_REFUND' : 'WALLET_CASHOUT')
  const [orderRef, setOrderRef] = useState(orderId || '')
  const [mode, setMode] = useState('UPI') // 'UPI' | 'BANK_TRANSFER'
  const [upiId, setUpiId] = useState('')
  const [bankAccount, setBankAccount] = useState({
    accountHolder: customer.name || '',
    accountNumber: '',
    ifscCode: '',
    bankName: ''
  })
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '')
  const [settleFromWallet, setSettleFromWallet] = useState(true)
  const [utrRef, setUtrRef] = useState('')
  const [notes, setNotes] = useState(orderId ? `Refund for Order #${orderId.slice(0, 8)}` : 'Customer Settlement')
  const [copied, setCopied] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    // 1. Listen to customer's wallet
    const unsubWallet = onSnapshot(doc(db, 'wallets', customer.id), (snap) => {
      if (snap.exists()) {
        const bal = Number(snap.data().balance || 0)
        setWalletBalance(bal)
        if (!initialAmount && !amount) {
          setAmount(bal > 0 ? bal.toFixed(2) : '')
        }
      }
    })

    // 2. Fetch Bank & UPI details
    async function fetchBank() {
      try {
        setLoadingBank(true)
        const bankData = await getBankAccountDetails(customer.id)
        if (bankData) {
          if (bankData.primaryMode === 'bank') {
            setMode('BANK_TRANSFER')
          } else {
            setMode('UPI')
          }
          if (bankData.upi?.upiId) setUpiId(bankData.upi.upiId)
          if (bankData.bank) {
            setBankAccount({
              accountHolder: bankData.bank.accountHolder || customer.name || '',
              accountNumber: bankData.bank.accountNumber || '',
              ifscCode: bankData.bank.ifscCode || '',
              bankName: bankData.bank.bankName || ''
            })
          }
        }
      } catch (err) {
        console.warn('Could not load customer bank data:', err)
      } finally {
        setLoadingBank(false)
      }
    }

    fetchBank()
    return () => unsubWallet()
  }, [customer.id, initialAmount])

  const numAmount = parseFloat(amount) || 0

  function handleCopyBank() {
    const text = `Beneficiary: ${bankAccount.accountHolder}\nBank: ${bankAccount.bankName}\nA/C: ${bankAccount.accountNumber}\nIFSC: ${bankAccount.ifscCode}`
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  async function handleConfirmSubmit(e) {
    e.preventDefault()
    if (numAmount <= 0) {
      setError('Please enter a valid settlement amount')
      return
    }
    if (mode === 'UPI' && !upiId.trim()) {
      setError('Please enter the customer\'s UPI ID')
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
      await settleCustomerPayment({
        customerId: customer.id,
        customerName: customer.name || 'Customer',
        customerPhone: customer.phone || '',
        customerEmail: customer.email || '',
        amount: numAmount,
        mode,
        utrRef: utrRef.trim(),
        upiId: upiId.trim(),
        bankDetails: mode === 'BANK_TRANSFER' ? bankAccount : null,
        settlementType,
        orderId: orderRef.trim() || null,
        settleFromWallet: Boolean(settleFromWallet && walletBalance > 0),
        notes: notes.trim()
      })

      if (onSuccess) {
        onSuccess(`✅ ₹${numAmount.toFixed(2)} successfully settled/refunded to ${customer.name || 'Customer'}! UTR: ${utrRef.trim()}`)
      }
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const encodedCustName = encodeURIComponent(customer.name || 'Customer')
  const upiPayUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodedCustName}&am=${numAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('FreshTokry Customer Settlement')}`
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiPayUrl)}`

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 my-6 border border-ink/10">
        
        {/* Header */}
        <div className="flex justify-between items-start border-b border-ink/10 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">💳</span>
              <h3 className="font-bold text-base text-ink">Customer Payment Settlement & Refund</h3>
            </div>
            <p className="text-xs text-ink/60 mt-0.5">
              {customer.name || 'Customer'} • {customer.phone || customer.email || 'No contact'}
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

        {/* Live Wallet Balance Banner */}
        <div className="bg-slate-50 border border-ink/10 rounded-xl p-3 flex justify-between items-center text-xs">
          <div>
            <span className="text-[10px] text-ink/50 uppercase font-bold block">Customer FTWallet Balance</span>
            <span className="text-lg font-black text-forest">₹{walletBalance.toFixed(2)}</span>
          </div>
          {walletBalance > 0 && (
            <button
              type="button"
              onClick={() => {
                setAmount(walletBalance.toFixed(2))
                setSettlementType('WALLET_CASHOUT')
              }}
              className="text-[10px] font-bold bg-white border border-forest/30 text-forest px-2.5 py-1 rounded-lg hover:bg-forest/5"
            >
              Fill Wallet Balance (₹{walletBalance.toFixed(2)})
            </button>
          )}
        </div>

        {/* Settlement Type & Order Reference */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="text-[11px] font-bold text-ink block">Settlement Reason</label>
            <select
              value={settlementType}
              onChange={(e) => setSettlementType(e.target.value)}
              className="w-full mt-1 border border-ink/20 rounded-xl p-2 bg-slate-50 font-medium outline-none"
            >
              <option value="ORDER_REFUND">Order Cancellation / Refund</option>
              <option value="WALLET_CASHOUT">Wallet Cashout / Payout</option>
              <option value="DISPUTE_COMPENSATION">Product Dispute / Quality Issue</option>
              <option value="EXCESS_CHARGE">Excess Delivery / Item Charge Refund</option>
              <option value="OTHER">Other Settlement</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-ink block">Order ID (Optional)</label>
            <input
              type="text"
              value={orderRef}
              onChange={(e) => setOrderRef(e.target.value)}
              placeholder="e.g. #ORD-12345"
              className="w-full mt-1 border border-ink/20 rounded-xl p-2 bg-slate-50 font-mono text-xs outline-none"
            />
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
                <label className="text-[11px] font-bold text-emerald-950 block">Customer UPI ID / VPA</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. customer@okaxis or 9876543210@paytm"
                  className="w-full mt-1 border border-emerald-300 rounded-xl p-2 text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-forest"
                  required
                />
              </div>

              {upiId && numAmount > 0 && (
                <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-2.5 rounded-xl border border-emerald-200">
                  <img
                    src={qrCodeUrl}
                    alt="Customer UPI QR"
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
                      <span>⚡</span> Open UPI App to Pay ₹{numAmount.toFixed(2)}
                    </a>
                    <p className="text-[9px] text-ink/50">
                      Direct GPay / PhonePe / Paytm / BHIM open hoga.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-blue-50/60 border border-blue-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold text-blue-950">Customer Bank Account Details</span>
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
                    placeholder="e.g. SBI, HDFC"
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
                    placeholder="IFSC Code"
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {/* Amount Input */}
          <div>
            <label className="text-xs font-bold text-ink block">Settlement Amount (₹)</label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 250"
              className="w-full mt-1 border border-ink/20 rounded-xl p-2.5 text-sm font-bold text-forest bg-slate-50 outline-none"
              required
            />
          </div>

          {/* Deduct from customer wallet checkbox */}
          {walletBalance > 0 && (
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-ink bg-slate-50 p-2.5 rounded-xl border border-ink/10">
              <input
                type="checkbox"
                checked={settleFromWallet}
                onChange={(e) => setSettleFromWallet(e.target.checked)}
                className="rounded accent-forest"
              />
              <span>Deduct ₹{numAmount.toFixed(2)} from Customer's FTWallet balance</span>
            </label>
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
              Customer ko payment bhejne ke baad UPI / Net Banking se mila UTR number yahan daalein.
            </p>
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-bold text-ink block">Admin Remarks / Refund Reason</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Order cancellation refund"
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
              {submitting ? 'Recording Settlement...' : `Confirm Settle ₹${numAmount.toFixed(2)} ✓`}
            </button>
          </div>
        </form>

      </div>
    </div>
  )
}
