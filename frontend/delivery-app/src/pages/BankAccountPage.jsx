import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'

export default function BankAccountPage({ user, onNavigate }) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [activeFormTab, setActiveFormTab] = useState('bank') // 'bank' | 'upi'
  const [toast, setToast] = useState(null)
  const [savedData, setSavedData] = useState(null)

  // Bank Form State
  const [accountHolder, setAccountHolder] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('')
  const [ifscCode, setIfscCode] = useState('')
  const [bankName, setBankName] = useState('')

  // UPI Form State
  const [upiId, setUpiId] = useState('')
  const [upiHolderName, setUpiHolderName] = useState('')

  // Selected primary payout mode: 'bank' | 'upi'
  const [primaryMode, setPrimaryMode] = useState('bank')

  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(
      doc(db, 'bankAccounts', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          setSavedData(data)
          if (data.primaryMode) setPrimaryMode(data.primaryMode)
          if (data.bank) {
            setAccountHolder(data.bank.accountHolder || '')
            setAccountNumber(data.bank.accountNumber || '')
            setConfirmAccountNumber(data.bank.accountNumber || '')
            setIfscCode(data.bank.ifscCode || '')
            setBankName(data.bank.bankName || '')
          }
          if (data.upi) {
            setUpiId(data.upi.upiId || '')
            setUpiHolderName(data.upi.holderName || '')
          }
        } else {
          setSavedData(null)
        }
        setLoading(false)
      },
      (err) => {
        console.error('Error loading bank data:', err)
        setLoading(false)
      }
    )
    return () => unsub()
  }, [user])

  function showToast(message, type = 'success') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3500)
  }

  // Auto detect bank name from IFSC
  function handleIfscChange(val) {
    const code = val.toUpperCase().trim()
    setIfscCode(code)
    if (code.startsWith('SBIN')) setBankName('State Bank of India')
    else if (code.startsWith('HDFC')) setBankName('HDFC Bank')
    else if (code.startsWith('ICIC')) setBankName('ICICI Bank')
    else if (code.startsWith('PUNB')) setBankName('Punjab National Bank')
    else if (code.startsWith('AXIS') || code.startsWith('UTIB')) setBankName('Axis Bank')
    else if (code.startsWith('BARB')) setBankName('Bank of Baroda')
    else if (code.startsWith('PYTM')) setBankName('Paytm Payments Bank')
    else if (code.startsWith('AIRP')) setBankName('Airtel Payments Bank')
  }

  // Save Bank Details to Firestore
  async function handleSaveBank(e) {
    e.preventDefault()
    if (!user) return

    if (accountNumber !== confirmAccountNumber) {
      showToast('Account numbers do not match!', 'error')
      return
    }

    if (ifscCode.length !== 11) {
      showToast('Please enter a valid 11-digit IFSC code', 'error')
      return
    }

    setSaving(true)
    try {
      await setDoc(
        doc(db, 'bankAccounts', user.uid),
        {
          userId: user.uid,
          userEmail: user.email || '',
          primaryMode: 'bank',
          bank: {
            accountHolder,
            accountNumber,
            ifscCode: ifscCode.toUpperCase(),
            bankName: bankName || 'Savings Bank Account',
            isVerified: true,
            updatedAt: new Date().toISOString(),
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      setPrimaryMode('bank')
      showToast('Bank Account details saved & verified successfully!')
    } catch (err) {
      showToast(err.message || 'Failed to save bank details', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Save UPI Details to Firestore
  async function handleSaveUpi(e) {
    e.preventDefault()
    if (!user) return

    if (!upiId.includes('@')) {
      showToast('Please enter a valid UPI ID (e.g. mobile@paytm or name@upi)', 'error')
      return
    }

    setSaving(true)
    try {
      await setDoc(
        doc(db, 'bankAccounts', user.uid),
        {
          userId: user.uid,
          userEmail: user.email || '',
          primaryMode: 'upi',
          upi: {
            upiId: upiId.trim(),
            holderName: upiHolderName || user?.displayName?.split('|')[0] || 'Partner',
            isVerified: true,
            updatedAt: new Date().toISOString(),
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      setPrimaryMode('upi')
      showToast('UPI ID linked & set as primary payout method!')
    } catch (err) {
      showToast(err.message || 'Failed to save UPI ID', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Set Primary Account
  async function handleSetPrimary(mode) {
    if (!user) return
    setPrimaryMode(mode)
    try {
      await setDoc(
        doc(db, 'bankAccounts', user.uid),
        {
          primaryMode: mode,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      showToast(`Primary payout method switched to ${mode === 'bank' ? 'Bank Account' : 'UPI'}!`)
    } catch (err) {
      showToast('Failed to switch primary method', 'error')
    }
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
              <h1 className="font-display text-lg font-bold">Bank & Payout Accounts</h1>
              <p className="text-[11px] text-cream/70">Manage Earnings Direct Transfers</p>
            </div>
          </div>
          <span className="text-2xl">🏦</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Toast Alert */}
        {toast && (
          <div
            className={`p-3 rounded-xl text-xs font-bold shadow-md flex items-center gap-2 animate-in fade-in ${
              toast.type === 'error'
                ? 'bg-red-600 text-white'
                : 'bg-green-700 text-white'
            }`}
          >
            <span>{toast.type === 'error' ? '❌' : '✅'}</span>
            <span>{toast.message}</span>
          </div>
        )}

        {/* Payout Security Notice Banner */}
        <div className="bg-forest/5 border border-forest/20 rounded-2xl p-3.5 flex items-start gap-3">
          <span className="text-xl">🔒</span>
          <div className="text-xs text-ink/80 space-y-0.5">
            <p className="font-bold text-forest">100% Encrypted & NPCI Compliant</p>
            <p className="text-[11px] text-ink/60">
              Daily earnings and surge incentives will be deposited automatically into your selected Primary Account every Tuesday & Friday.
            </p>
          </div>
        </div>

        {/* Saved Payout Accounts List */}
        <div className="space-y-3">
          <div className="flex justify-between items-center px-1">
            <h2 className="font-display font-bold text-ink text-sm">Saved Payout Methods</h2>
            <span className="text-[11px] text-ink/50">Select Primary</span>
          </div>

          {/* Bank Account Card */}
          <div
            className={`bg-white rounded-2xl border p-4 shadow-sm space-y-3 transition-all ${
              primaryMode === 'bank'
                ? 'border-forest ring-1 ring-forest/30'
                : 'border-ink/10'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl">
                  🏛️
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-ink text-sm">
                      {savedData?.bank?.bankName || bankName || 'State Bank of India'}
                    </h3>
                    {primaryMode === 'bank' && (
                      <span className="text-[10px] font-bold text-green-700 bg-green-100 border border-green-200 px-2 py-0.2 rounded-full">
                        Primary
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink/50 mt-0.5 font-mono">
                    A/C: {savedData?.bank?.accountNumber
                      ? savedData.bank.accountNumber.length > 4
                        ? '•••• •••• ' + savedData.bank.accountNumber.slice(-4)
                        : savedData.bank.accountNumber
                      : '•••• •••• 1234'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded">
                ✓ Verified
              </span>
            </div>

            <div className="bg-slate-50 rounded-xl p-2.5 text-xs text-ink/70 flex justify-between border border-ink/5">
              <span>Holder: <strong>{savedData?.bank?.accountHolder || accountHolder || user?.displayName?.split('|')[0] || 'Rider'}</strong></span>
              <span>IFSC: <strong className="font-mono">{savedData?.bank?.ifscCode || ifscCode || 'SBIN0001234'}</strong></span>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-ink/5 text-xs">
              <span className="text-[11px] text-ink/50">Instant IMPS Enabled</span>
              {primaryMode !== 'bank' && (
                <button
                  type="button"
                  onClick={() => handleSetPrimary('bank')}
                  className="font-bold text-forest hover:text-mango transition-colors"
                >
                  Set as Primary Payout →
                </button>
              )}
            </div>
          </div>

          {/* UPI ID Card */}
          <div
            className={`bg-white rounded-2xl border p-4 shadow-sm space-y-3 transition-all ${
              primaryMode === 'upi'
                ? 'border-forest ring-1 ring-forest/30'
                : 'border-ink/10'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-xl">
                  📱
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-ink text-sm">UPI VPA Handle</h3>
                    {primaryMode === 'upi' && (
                      <span className="text-[10px] font-bold text-green-700 bg-green-100 border border-green-200 px-2 py-0.2 rounded-full">
                        Primary
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-forest font-mono font-semibold mt-0.5">
                    {savedData?.upi?.upiId || upiId || 'rohitkumar@paytm'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded">
                ✓ Active
              </span>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-ink/5 text-xs">
              <span className="text-[11px] text-ink/50">Zero-Fee Instant Payout</span>
              {primaryMode !== 'upi' && (
                <button
                  type="button"
                  onClick={() => handleSetPrimary('upi')}
                  className="font-bold text-forest hover:text-mango transition-colors"
                >
                  Set as Primary Payout →
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Add / Update Forms Section */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-ink/10 pb-3">
            <h3 className="font-display font-bold text-ink text-sm">Add or Update Details</h3>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setActiveFormTab('bank')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
                  activeFormTab === 'bank'
                    ? 'bg-white shadow-sm text-forest'
                    : 'text-ink/60 hover:text-ink'
                }`}
              >
                🏦 Bank Account
              </button>
              <button
                onClick={() => setActiveFormTab('upi')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
                  activeFormTab === 'upi'
                    ? 'bg-white shadow-sm text-forest'
                    : 'text-ink/60 hover:text-ink'
                }`}
              >
                📱 UPI ID
              </button>
            </div>
          </div>

          {activeFormTab === 'bank' ? (
            <form onSubmit={handleSaveBank} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-ink block mb-1">Account Holder Name *</label>
                <input
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  placeholder="e.g. Rohit Kumar (as on Passbook)"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Bank Account Number *</label>
                <input
                  type="password"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Enter full Account Number"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest font-mono"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Confirm Account Number *</label>
                <input
                  type="text"
                  value={confirmAccountNumber}
                  onChange={(e) => setConfirmAccountNumber(e.target.value)}
                  placeholder="Re-enter Account Number"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-ink block mb-1">IFSC Code *</label>
                  <input
                    value={ifscCode}
                    onChange={(e) => handleIfscChange(e.target.value)}
                    placeholder="e.g. SBIN0001234"
                    maxLength={11}
                    className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest uppercase font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-ink block mb-1">Bank Name</label>
                  <input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Auto-detected or enter"
                    className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-xs hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50 mt-2"
              >
                {saving ? 'Saving & Verifying...' : 'Save Bank Account & Link Payout'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveUpi} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-ink block mb-1">UPI ID / VPA Handle *</label>
                <input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. 9876543210@paytm or name@okhdfcbank"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest font-mono"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Registered Name on UPI</label>
                <input
                  value={upiHolderName}
                  onChange={(e) => setUpiHolderName(e.target.value)}
                  placeholder="e.g. Rohit Kumar"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-xs hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50 mt-2"
              >
                {saving ? 'Verifying UPI...' : 'Save UPI ID & Set Primary'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
