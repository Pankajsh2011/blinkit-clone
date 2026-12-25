import React, { useEffect, useState } from 'react'
import { getStoreSettings, updateStoreSettings } from '../lib/api.js'

export default function Settings() {
  const [form, setForm] = useState({
    upiId: 'freshtokry@upi',
    upiIds: '',
    merchantName: 'FreshTokry Supermarket',
    supportPhone: '+91 9876543210',
    deliveryFee: 25,
    freeDeliveryThreshold: 200,
    packagingFee: 15,
    platformFee: 5,
    codFee: 10,
    defaultGstPercent: 5,
    // Rider Earning Controls
    riderBasePayout: 40,
    riderDistancePayPerKm: 5,
    maxCashHoldLimit: 500,
    partnerApprovalMode: 'AUTO',
    // Incentives Controls
    dailyIncentiveTarget: 5,
    dailyIncentiveBonus: 50,
    weeklyIncentiveTarget: 30,
    weeklyIncentiveBonus: 300,
    // Tips Controls
    allowCustomerTips: true,
    tipOptions: '10, 20, 30, 50',
    // SMS Gateway Controls
    smsGatewayUrl: 'https://freshtokry-sms-gateway.onrender.com',
    smsGatewayKey: 'changeme-local-key'
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const [cfStatus, setCfStatus] = useState(null)
  const [checkingCf, setCheckingCf] = useState(false)

  async function checkCashfreeHealth(baseUrl) {
    setCheckingCf(true)
    try {
      const target = String(baseUrl || form.smsGatewayUrl || 'https://freshtokry-sms-gateway.onrender.com').replace(/\/+$/, '')
      const res = await fetch(`${target}/api/cashfree/health`)
      const data = await res.json().catch(() => ({}))
      setCfStatus(data)
    } catch (e) {
      setCfStatus({ success: false, configured: false, error: e.message })
    } finally {
      setCheckingCf(false)
    }
  }

  useEffect(() => {
    getStoreSettings()
      .then((data) => {
        setForm((prev) => ({ ...prev, ...data }))
        checkCashfreeHealth(data?.smsGatewayUrl)
      })
      .catch((e) => setMsg({ error: true, text: e.message }))
      .finally(() => setLoading(false))
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setMsg(null)
    try {
      await updateStoreSettings(form)
      setMsg({ error: false, text: '🎉 Settings live save ho gayi hain! Partner App aur Customer App foran update ho gaye.' })
    } catch (e2) {
      setMsg({ error: true, text: e2.message })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="text-center py-10 text-ink/50">Loading settings...</div>

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-2xl font-bold mb-1">System & Partner Fleet Settings</h2>
        <p className="text-xs text-ink/50">Control Delivery Partner earnings, incentive bonuses, customer tips, and official store UPI</p>
      </div>

      {msg && (
        <div className={`p-4 rounded-xl text-xs font-bold ${msg.error ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. DELIVERY PARTNER EARNING CONTROLS */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b">
            <span className="text-xl">💰</span>
            <div>
              <h3 className="font-bold text-sm text-ink">Delivery Partner Earnings Control</h3>
              <p className="text-[11px] text-ink/50">Har delivery par partner ko kitna payout milega</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-bold text-ink">Per Delivery Base Payout (₹)</label>
              <input
                type="number"
                required
                min="0"
                value={form.riderBasePayout}
                onChange={(e) => setForm({ ...form, riderBasePayout: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-bold text-forest"
              />
              <p className="text-[10px] text-ink/50 mt-1">Har order complete hone par rider ke wallet me add hoga (Default: ₹40)</p>
            </div>

            <div>
              <label className="text-xs font-bold text-ink">Distance Pay per Km (₹/km)</label>
              <input
                type="number"
                required
                min="0"
                value={form.riderDistancePayPerKm}
                onChange={(e) => setForm({ ...form, riderDistancePayPerKm: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-bold text-forest"
              />
              <p className="text-[10px] text-ink/50 mt-1">Lambi doorie ke orders ke liye extra pay (Default: ₹5/km)</p>
            </div>

            <div>
              <label className="text-xs font-bold text-ink">Max Partner Cash Hold Limit (₹)</label>
              <input
                type="number"
                required
                min="1"
                value={form.maxCashHoldLimit !== undefined ? form.maxCashHoldLimit : 500}
                onChange={(e) => setForm({ ...form, maxCashHoldLimit: e.target.value })}
                className="w-full border border-red-200 rounded-lg p-2.5 text-sm mt-1 font-bold text-red-700 bg-red-50/40"
              />
              <p className="text-[10px] text-ink/50 mt-1">Is amount (Default: ₹500) par pahuchte hi Partner ID LOCK ho jayegi jab tak Admin cash clear na kare</p>
            </div>
          </div>

          {/* Rider ID Approval Mode Selector */}
          <div className="pt-3 border-t border-ink/10">
            <label className="text-xs font-bold text-ink block mb-2">⚡ New Delivery Partner ID Approval Mode</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`cursor-pointer p-3 rounded-xl border-2 flex items-start gap-3 transition-all ${
                (form.partnerApprovalMode || 'AUTO') === 'AUTO'
                  ? 'border-green-600 bg-green-50/50 shadow-xs'
                  : 'border-ink/15 bg-white hover:bg-slate-50'
              }`}>
                <input
                  type="radio"
                  name="partnerApprovalMode"
                  value="AUTO"
                  checked={(form.partnerApprovalMode || 'AUTO') === 'AUTO'}
                  onChange={() => setForm({ ...form, partnerApprovalMode: 'AUTO' })}
                  className="mt-0.5 accent-green-600"
                />
                <div>
                  <span className="text-xs font-bold text-green-900 block">🟢 Auto-Approve (Instant Activation)</span>
                  <span className="text-[10px] text-green-800/80 leading-relaxed block mt-0.5">
                    New partner ₹500 KYC deposit pay karte hi turant approve ho jayenge aur bina kisi delay ke online deliver kar sakenge.
                  </span>
                </div>
              </label>

              <label className={`cursor-pointer p-3 rounded-xl border-2 flex items-start gap-3 transition-all ${
                form.partnerApprovalMode === 'MANUAL'
                  ? 'border-amber-500 bg-amber-50/50 shadow-xs'
                  : 'border-ink/15 bg-white hover:bg-slate-50'
              }`}>
                <input
                  type="radio"
                  name="partnerApprovalMode"
                  value="MANUAL"
                  checked={form.partnerApprovalMode === 'MANUAL'}
                  onChange={() => setForm({ ...form, partnerApprovalMode: 'MANUAL' })}
                  className="mt-0.5 accent-amber-600"
                />
                <div>
                  <span className="text-xs font-bold text-amber-900 block">🟠 Manual Approval (Admin Verify)</span>
                  <span className="text-[10px] text-amber-800/80 leading-relaxed block mt-0.5">
                    Rider &apos;Under Review&apos; me rahega jab tak Admin unke documents (Aadhaar, PAN, RC) check karke Riders page se approve na kare.
                  </span>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* 2. INCENTIVE BONUS RULES */}
        <div className="bg-white rounded-2xl border border-purple-200 p-5 shadow-sm space-y-4 bg-purple-50/20">
          <div className="flex items-center gap-2 pb-2 border-b border-purple-100">
            <span className="text-xl">🎁</span>
            <div>
              <h3 className="font-bold text-sm text-purple-950">Partner Incentive Rules</h3>
              <p className="text-[11px] text-purple-700">Daily aur weekly targets complete karne par extra bonus</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded-xl border border-purple-100">
              <label className="text-xs font-bold text-ink">Daily Incentive Target (Orders)</label>
              <input
                type="number"
                required
                min="1"
                value={form.dailyIncentiveTarget}
                onChange={(e) => setForm({ ...form, dailyIncentiveTarget: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1"
              />
              <label className="text-xs font-bold text-ink block mt-2.5">Daily Bonus Amount (₹)</label>
              <input
                type="number"
                required
                min="0"
                value={form.dailyIncentiveBonus}
                onChange={(e) => setForm({ ...form, dailyIncentiveBonus: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1 font-bold text-purple-700"
              />
            </div>

            <div className="bg-white p-3 rounded-xl border border-purple-100">
              <label className="text-xs font-bold text-ink">Weekly Target (Orders)</label>
              <input
                type="number"
                required
                min="1"
                value={form.weeklyIncentiveTarget}
                onChange={(e) => setForm({ ...form, weeklyIncentiveTarget: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1"
              />
              <label className="text-xs font-bold text-ink block mt-2.5">Weekly Bonus Amount (₹)</label>
              <input
                type="number"
                required
                min="0"
                value={form.weeklyIncentiveBonus}
                onChange={(e) => setForm({ ...form, weeklyIncentiveBonus: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1 font-bold text-purple-700"
              />
            </div>
          </div>
        </div>

        {/* 3. TIPS CONFIGURATION */}
        <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-sm space-y-4 bg-emerald-50/20">
          <div className="flex items-center gap-2 pb-2 border-b border-emerald-100">
            <span className="text-xl">🤝</span>
            <div>
              <h3 className="font-bold text-sm text-emerald-950">Customer Tips to Delivery Partner</h3>
              <p className="text-[11px] text-emerald-700">Customer checkout par rider ko tip dene ka option</p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer bg-white p-3 rounded-xl border border-emerald-100">
              <input
                type="checkbox"
                checked={form.allowCustomerTips}
                onChange={(e) => setForm({ ...form, allowCustomerTips: e.target.checked })}
                className="rounded accent-emerald-600 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-bold text-ink">
                Enable Customer Tips during Checkout (Customer rider ko tip de sake)
              </span>
            </label>

            <div>
              <label className="text-xs font-bold text-ink">Tip Presets (₹, comma-separated)</label>
              <input
                value={form.tipOptions}
                onChange={(e) => setForm({ ...form, tipOptions: e.target.value })}
                placeholder="10, 20, 30, 50"
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 bg-white"
              />
              <p className="text-[10px] text-ink/50 mt-1">Customer ke checkout screen par ye tip buttons dikhenge</p>
            </div>
          </div>
        </div>

        {/* 4. STORE & UPI PAYMENT SETTINGS */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b">
            <span className="text-xl">🏪</span>
            <div>
              <h3 className="font-bold text-sm text-ink">Store & Customer Delivery Fee Settings</h3>
              <p className="text-[11px] text-ink/50">Official payment UPI ID and delivery fees</p>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-ink">Official Store UPI ID (VPA)</label>
            <input
              required
              placeholder="e.g. 9876543210@paytm or freshtokry@upi"
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono font-bold text-forest bg-slate-50"
            />
            <label className="text-xs font-bold text-ink block mt-3">Extra UPI IDs (Bank Limit Backup)</label>
            <p className="text-[11px] text-ink/50">Comma se alag karke dusre bank ki UPI IDs dalo — customer ke bank ki limit fail ho to app dusri ID par retry kara degi.</p>
            <textarea
              placeholder="e.g. shop2@okhdfcbank, shop3@paytm"
              value={form.upiIds || ''}
              onChange={(e) => setForm({ ...form, upiIds: e.target.value })}
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono"
              rows={2}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink">UPI Merchant Name</label>
              <input
                required
                value={form.merchantName}
                onChange={(e) => setForm({ ...form, merchantName: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink">Support Phone</label>
              <input
                value={form.supportPhone}
                onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink">Customer Delivery Fee (₹)</label>
              <input
                type="number"
                required
                min="0"
                value={form.deliveryFee}
                onChange={(e) => setForm({ ...form, deliveryFee: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink">Free Delivery Threshold (₹)</label>
              <input
                type="number"
                required
                min="0"
                value={form.freeDeliveryThreshold}
                onChange={(e) => setForm({ ...form, freeDeliveryThreshold: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1"
              />
              <p className="text-[10px] text-ink/50 mt-1">Is amount se zyada ke orders par customer ko FREE Delivery milegi (Default: ₹200)</p>
            </div>
          </div>

          {/* 🧾 NEW: BILL BREAKDOWN & TAXES (AS REQUESTED) */}
          <div className="pt-3 border-t border-ink/10 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-base">🧾</span>
              <div>
                <p className="text-xs font-bold text-ink">Customer Bill Breakdown & Govt. Taxes</p>
                <p className="text-[10px] text-ink/50">Packaging charges, platform fee, pay on delivery fee aur automatic GST slabs</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold text-ink">Store Packaging Charges (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.5"
                  value={form.packagingFee !== undefined ? form.packagingFee : 15}
                  onChange={(e) => setForm({ ...form, packagingFee: e.target.value })}
                  className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1 font-bold text-forest bg-slate-50"
                />
                <p className="text-[9px] text-ink/50 mt-0.5">Bill me "Store packaging charges" show hoga</p>
              </div>

              <div>
                <label className="text-[11px] font-bold text-ink">Platform Fee (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={form.platformFee !== undefined ? form.platformFee : 5}
                  onChange={(e) => setForm({ ...form, platformFee: e.target.value })}
                  className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1 font-bold text-forest bg-slate-50"
                />
                <p className="text-[9px] text-ink/50 mt-0.5">App platform convenience fee</p>
              </div>

              <div>
                <label className="text-[11px] font-bold text-ink">Pay on Delivery Fee (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={form.codFee !== undefined ? form.codFee : 10}
                  onChange={(e) => setForm({ ...form, codFee: e.target.value })}
                  className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1 font-bold text-amber-700 bg-slate-50"
                />
                <p className="text-[9px] text-ink/50 mt-0.5">Cash/COD select karne par extra charge</p>
              </div>

              <div>
                <label className="text-[11px] font-bold text-ink">Default GST Rate (%)</label>
                <input
                  type="number"
                  required
                  min="0"
                  max="28"
                  step="0.5"
                  value={form.defaultGstPercent !== undefined ? form.defaultGstPercent : 5}
                  onChange={(e) => setForm({ ...form, defaultGstPercent: e.target.value })}
                  className="w-full border border-ink/20 rounded-lg p-2 text-sm mt-1 font-bold text-forest bg-slate-50"
                />
                <p className="text-[9px] text-ink/50 mt-0.5">Category GST na hone par fallback GST %</p>
              </div>
            </div>
          </div>
        </div>

        {/* 5. ON-DEMAND VEGETABLE CUTTING CONTROLS */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b">
            <span className="text-xl">🔪</span>
            <div>
              <h3 className="font-bold text-sm text-ink">Vegetable Custom Cutting & ₹10 Popup Controls</h3>
              <p className="text-[11px] text-ink/50">Control cutting service charges, popup modal, and hygiene packaging</p>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-ink/10">
            <div>
              <p className="text-xs font-bold text-ink">Enable Vegetable Cutting Service</p>
              <p className="text-[11px] text-ink/50">Customer app me vegetables par Chopped, Sliced, Diced options dikhenge</p>
            </div>
            <input
              type="checkbox"
              checked={form.enableCuttingService !== false}
              onChange={(e) => setForm({ ...form, enableCuttingService: e.target.checked })}
              className="w-5 h-5 accent-forest rounded cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink">Cutting Service Charge (₹)</label>
              <input
                type="number"
                min="0"
                value={form.cuttingCharge !== undefined ? form.cuttingCharge : 10}
                onChange={(e) => setForm({ ...form, cuttingCharge: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-bold text-forest"
              />
              <p className="text-[10px] text-ink/50 mt-1">Cutting select karne par per item kitna extra charge lagega (Default: ₹10)</p>
            </div>

            <div className="flex flex-col justify-center">
              <label className="text-xs font-bold text-ink mb-1">Customer ₹10 Popup</label>
              <label className="flex items-center gap-2 text-xs font-semibold text-ink/80 cursor-pointer p-2 bg-slate-50 border rounded-lg">
                <input
                  type="checkbox"
                  checked={form.cuttingChargePopup !== false}
                  onChange={(e) => setForm({ ...form, cuttingChargePopup: e.target.checked })}
                  className="accent-forest w-4 h-4"
                />
                <span>Customer Add karne par ₹10 Popup show karein</span>
              </label>
            </div>
          </div>
        </div>

        {/* 6. VENDOR STORES & COMMISSION MARGIN */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b">
            <span className="text-xl">🏪</span>
            <div>
              <h3 className="font-bold text-sm text-ink">Multi-Vendor Store & Super Admin Margin</h3>
              <p className="text-[11px] text-ink/50">Super admin commission percentage for vendor weekly payouts</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink">Default Super Admin Margin (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.defaultVendorMarginPercent !== undefined ? form.defaultVendorMarginPercent : 10}
                onChange={(e) => setForm({ ...form, defaultVendorMarginPercent: e.target.value })}
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-bold text-forest"
              />
              <p className="text-[10px] text-ink/50 mt-1">Vendor ke sales par Super Admin ka default commission (e.g. 10%)</p>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-900 flex flex-col justify-center">
              <p className="font-bold">⚡ Centralized UPI Payout Rule:</p>
              <p className="mt-0.5">Puri app ki payments single Store UPI par aati hain. Har week Super Admin Vendor Settlements panel se vendor ko UPI payout release karega.</p>
            </div>
          </div>
        </div>

        {/* 5. ADMIN MASTER RECOVERY PIN */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b">
            <span className="text-xl">🔐</span>
            <div>
              <h3 className="font-bold text-sm text-ink">Admin Security & Password Recovery PIN</h3>
              <p className="text-[11px] text-ink/50">Emergency PIN to directly login & reset password if forgotten</p>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-ink">Admin Master Recovery PIN</label>
            <input
              type="text"
              value={form.adminRecoveryPin || '7860'}
              onChange={(e) => setForm({ ...form, adminRecoveryPin: e.target.value })}
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono font-bold text-forest bg-slate-50"
              placeholder="e.g. 7860"
            />
            <p className="text-[11px] text-ink/60 mt-1.5">
              💡 Agar aap Admin password bhool jate hain, to login screen par <strong>"Forgot Password"</strong> &rarr; <strong>"Master Recovery PIN"</strong> select karke is PIN se bina kisi email ke turant login kar sakte hain. (Default PIN: <code>7860</code>)
            </p>
          </div>
        </div>

        {/* 6. FREE SMS GATEWAY (OTP) SETTINGS */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b">
            <span className="text-xl">📱</span>
            <div>
              <h3 className="font-bold text-sm text-ink">Free SMS Gateway (Customer &amp; Partner OTP)</h3>
              <p className="text-[11px] text-ink/50">Connect your free-sms-gateway server for Mobile OTP login</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink">SMS Gateway URL</label>
              <input
                type="url"
                value={form.smsGatewayUrl || 'https://freshtokry-sms-gateway.onrender.com'}
                onChange={(e) => setForm({ ...form, smsGatewayUrl: e.target.value })}
                placeholder="https://your-sms-gateway.onrender.com"
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono text-forest bg-slate-50"
              />
              <p className="text-[10px] text-ink/50 mt-1">Local test: <code>https://freshtokry-sms-gateway.onrender.com</code> | Live ke liye apna HTTPS URL dalein</p>
            </div>

            <div>
              <label className="text-xs font-bold text-ink">SMS Gateway API Key (x-api-key)</label>
              <input
                type="text"
                value={form.smsGatewayKey !== undefined ? form.smsGatewayKey : 'changeme-local-key'}
                onChange={(e) => setForm({ ...form, smsGatewayKey: e.target.value })}
                placeholder="changeme-local-key"
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono bg-slate-50"
              />
              <p className="text-[10px] text-ink/50 mt-1">Wahi <code>API_KEY</code> jo <code>free-sms-gateway/.env</code> mein hai</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-ink/10">
            <div>
              <label className="text-xs font-bold text-ink">💳 YouPI-PG Gateway URL (Customer &amp; Partner Apps)</label>
              <input
                type="url"
                value={form.youpiGatewayUrl || 'http://localhost:7000'}
                onChange={(e) => setForm({ ...form, youpiGatewayUrl: e.target.value })}
                placeholder="https://your-youpi-tunnel.trycloudflare.com"
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono text-forest bg-slate-50"
              />
              <p className="text-[10px] text-ink/50 mt-1">Local: <code>http://localhost:7000</code> | Live apps ke liye Cloudflare Tunnel / HTTPS URL dalein</p>
            </div>

            <div>
              <label className="text-xs font-bold text-ink">YouPI Merchant ID (Optional)</label>
              <input
                type="text"
                value={form.youpiMerchantId || ''}
                onChange={(e) => setForm({ ...form, youpiMerchantId: e.target.value })}
                placeholder="Default merchant (leave blank)"
                className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mt-1 font-mono bg-slate-50"
              />
              <p className="text-[10px] text-ink/50 mt-1">Agar multi-merchant setup ho to X-Merchant-Id dalein</p>
            </div>
          </div>

          <div className="pt-3 border-t border-ink/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-ink flex items-center gap-1.5">
                <span>💳</span> Cashfree Payment Gateway (Production / Sandbox)
              </p>
              <p className="text-[11px] text-ink/60 mt-0.5">
                {checkingCf
                  ? 'Checking Cashfree status on Render backend...'
                  : cfStatus?.configured
                    ? `✅ Connected (${String(cfStatus.mode || 'production').toUpperCase()} mode active)`
                    : '⚠️ Render par CASHFREE_APP_ID & CASHFREE_SECRET_KEY set karein'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => checkCashfreeHealth(form.smsGatewayUrl)}
              disabled={checkingCf}
              className="text-xs font-bold bg-forest/10 hover:bg-forest/20 text-forest px-3.5 py-2 rounded-lg transition-colors shrink-0"
            >
              {checkingCf ? 'Checking...' : '🔄 Check Cashfree Status'}
            </button>
          </div>
        </div>

        {/* 7. Official FreshTokry Support & Admin Emails */}
        <div className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-2">
          <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
            <span>📧</span> Official FreshTokry Email Channels
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs pt-1">
            <div className="bg-slate-50 border border-ink/10 rounded-xl p-2.5">
              <p className="text-[10px] uppercase font-bold text-ink/50">Info / OTP Desk</p>
              <a href="mailto:info@freshtokry.com" className="font-mono font-bold text-forest hover:underline">info@freshtokry.com</a>
            </div>
            <div className="bg-slate-50 border border-ink/10 rounded-xl p-2.5">
              <p className="text-[10px] uppercase font-bold text-ink/50">Customer Support (Customer App)</p>
              <a href="mailto:support@freshtokry.com" className="font-mono font-bold text-forest hover:underline">support@freshtokry.com</a>
            </div>
            <div className="bg-slate-50 border border-ink/10 rounded-xl p-2.5">
              <p className="text-[10px] uppercase font-bold text-ink/50">Partner Support (Partner App)</p>
              <a href="mailto:partnersupport@freshtokry.com" className="font-mono font-bold text-forest hover:underline">partnersupport@freshtokry.com</a>
            </div>
          </div>
        </div>

        {/* SAVE BUTTON */}
        <button
          disabled={saving}
          className="w-full bg-forest text-cream font-bold rounded-xl py-3.5 text-sm hover:opacity-95 shadow-md disabled:opacity-50 transition-opacity"
        >
          {saving ? 'Settings Save Ho Rahi Hain...' : 'Save All Settings & Update Fleet Live ✓'}
        </button>
      </form>
    </div>
  )
}
