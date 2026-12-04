import React, { useEffect, useState } from 'react'
import {
  getVendorStores,
  releaseVendorSettlement,
  onVendorSettlementsSnapshot,
  onOrdersSnapshot,
  onPartnersSnapshot,
  onWalletsSnapshot,
  onPayoutRequestsSnapshot,
  onPartnerSettlementsSnapshot,
  onCustomerSettlementsSnapshot,
  getUsers
} from '../lib/api.js'
import PartnerSettlementModal from '../components/PartnerSettlementModal.jsx'
import CustomerSettlementModal from '../components/CustomerSettlementModal.jsx'

export default function VendorSettlements({ user }) {
  const isVendor = user?.role === 'vendor'
  const vendorStoreId = user?.vendorStoreId || user?.storeId

  // Tab State: 'vendors' | 'partners' | 'customers'
  const [activeTab, setActiveTab] = useState(isVendor ? 'vendors' : 'vendors')

  // Vendor Data State
  const [stores, setStores] = useState([])
  const [settlements, setSettlements] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Partner Data State
  const [partners, setPartners] = useState([])
  const [wallets, setWallets] = useState([])
  const [payoutRequests, setPayoutRequests] = useState([])
  const [partnerSettlements, setPartnerSettlements] = useState([])
  const [selectedPartner, setSelectedPartner] = useState(null)
  const [selectedPayoutReq, setSelectedPayoutReq] = useState(null)

  // Customer Data State
  const [customers, setCustomers] = useState([])
  const [customerSettlements, setCustomerSettlements] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)

  // Vendor Payout Modal State
  const [selectedStore, setSelectedStore] = useState(null)
  const [payoutAmount, setPayoutAmount] = useState('')
  const [utrRef, setUtrRef] = useState('')
  const [notes, setNotes] = useState('Weekly UPI Settlement')
  const [submitting, setSubmitting] = useState(false)

  async function loadData() {
    try {
      setLoading(true)
      const [storesData, usersData] = await Promise.all([
        getVendorStores(),
        getUsers()
      ])
      setStores(storesData)
      setCustomers(usersData)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const unsubSettlements = onVendorSettlementsSnapshot((data) => setSettlements(data))
    const unsubOrders = onOrdersSnapshot((data) => setOrders(data))
    const unsubPartners = onPartnersSnapshot((data) => setPartners(data))
    const unsubWallets = onWalletsSnapshot((data) => setWallets(data))
    const unsubPayouts = onPayoutRequestsSnapshot((data) => setPayoutRequests(data))
    const unsubPartnerSettlements = onPartnerSettlementsSnapshot((data) => setPartnerSettlements(data))
    const unsubCustomerSettlements = onCustomerSettlementsSnapshot((data) => setCustomerSettlements(data))

    return () => {
      unsubSettlements()
      unsubOrders()
      unsubPartners()
      unsubWallets()
      unsubPayouts()
      unsubPartnerSettlements()
      unsubCustomerSettlements()
    }
  }, [])

  // Helper: map wallet balance by user/partner id
  function getWalletBalance(id) {
    const w = wallets.find(item => item.id === id)
    return Number(w?.balance || 0)
  }

  // Calculate store orders and earnings
  function getStoreStats(storeId, marginPercent = 10) {
    const storeOrders = orders.filter(
      (o) => (o.darkStoreId === storeId || o.storeId === storeId) && o.status !== 'CANCELLED'
    )
    const grossSales = storeOrders.reduce((sum, o) => sum + (Number(o.grandTotal || o.itemsTotal) || 0), 0)
    const adminMargin = (grossSales * Number(marginPercent || 10)) / 100
    const netPayable = grossSales - adminMargin
    const storeSettled = settlements
      .filter((s) => s.vendorStoreId === storeId)
      .reduce((sum, s) => sum + (Number(s.amount) || 0), 0)
    
    const calculatedPending = Math.max(0, netPayable - storeSettled)

    return {
      orderCount: storeOrders.length,
      grossSales,
      adminMargin,
      netPayable,
      totalSettled: storeSettled,
      calculatedPending
    }
  }

  function openVendorPayoutModal(store) {
    const stats = getStoreStats(store.id, store.adminMarginPercent)
    const balance = store.walletBalance !== undefined && Number(store.walletBalance) > 0 
      ? Number(store.walletBalance) 
      : stats.calculatedPending
    setSelectedStore(store)
    setPayoutAmount(balance.toFixed(2))
    setUtrRef('')
    setNotes(`Weekly Settlement for ${store.name}`)
    setError(null)
    setSuccess(null)
  }

  async function handleConfirmVendorPayout(e) {
    e.preventDefault()
    if (!selectedStore) return
    const amt = parseFloat(payoutAmount)
    if (isNaN(amt) || amt <= 0) {
      setError('Please enter a valid payout amount')
      return
    }
    if (!utrRef.trim()) {
      setError('Please enter UPI Transaction UTR Reference number to confirm payment')
      return
    }

    try {
      setSubmitting(true)
      setError(null)
      await releaseVendorSettlement({
        vendorStoreId: selectedStore.id,
        vendorName: selectedStore.vendorName || selectedStore.name,
        vendorUpiId: selectedStore.vendorUpiId || '',
        amount: amt,
        utrRef: utrRef.trim(),
        notes: notes.trim()
      })
      setSuccess(`✅ Successfully settled ₹${amt} with ${selectedStore.name}! Wallet balance updated.`)
      setSelectedStore(null)
      loadData()
    } catch (e2) {
      setError(e2.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Filter stores for vendor view
  const displayStores = isVendor 
    ? stores.filter(s => s.id === vendorStoreId) 
    : stores

  const displaySettlements = isVendor
    ? settlements.filter(s => s.vendorStoreId === vendorStoreId)
    : settlements

  const totalGross = displayStores.reduce((sum, s) => sum + getStoreStats(s.id, s.adminMarginPercent).grossSales, 0)
  const totalMargin = displayStores.reduce((sum, s) => sum + getStoreStats(s.id, s.adminMarginPercent).adminMargin, 0)
  const totalSettledAmt = displaySettlements.reduce((sum, s) => sum + (Number(s.amount) || 0), 0)
  const totalPending = displayStores.reduce((sum, s) => {
    const stats = getStoreStats(s.id, s.adminMarginPercent)
    const bal = s.walletBalance !== undefined && Number(s.walletBalance) > 0 ? Number(s.walletBalance) : stats.calculatedPending
    return sum + bal
  }, 0)

  // Partner Stats
  const totalPartnerBalance = partners.reduce((sum, p) => sum + getWalletBalance(p.id), 0)
  const totalPartnerSettledAmt = partnerSettlements.reduce((sum, s) => sum + (Number(s.amount) || 0), 0)
  const pendingPartnerPayouts = payoutRequests.filter(pr => pr.status === 'REQUESTED')

  // Customer Stats
  const totalCustomerBalance = customers.reduce((sum, c) => sum + getWalletBalance(c.id), 0)
  const totalCustomerSettledAmt = customerSettlements.reduce((sum, s) => sum + (Number(s.amount) || 0), 0)

  return (
    <div className="space-y-6 font-sans pb-12">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-ink/10 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">💰</span>
            <h1 className="text-xl md:text-2xl font-bold font-display text-ink">
              {isVendor ? 'Vendor Wallet & Weekly Settlements' : 'Financial Settlements & Payouts Hub'}
            </h1>
          </div>
          <p className="text-xs text-ink/60 mt-1">
            {isVendor 
              ? 'Track your store sales, company margin, live unsettled wallet balance, and weekly UPI payouts.'
              : 'Complete payment settlements engine for Vendor Stores, Delivery Partners, and Customers via Bank Transfer & UPI Transfer.'}
          </p>
        </div>

        {isVendor ? (
          <div className="bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl text-right">
            <span className="text-[10px] font-bold uppercase text-emerald-800">Your Assigned Store</span>
            <p className="font-bold text-sm text-emerald-950">{user?.storeName || 'Active Vendor'}</p>
          </div>
        ) : (
          <button
            onClick={loadData}
            className="text-xs bg-slate-100 hover:bg-slate-200 border border-ink/10 px-3.5 py-2 rounded-xl font-bold text-ink/70 transition-colors"
          >
            🔄 Refresh Hub
          </button>
        )}
      </div>

      {/* Super Admin Top Tabs: Vendor / Partner / Customer */}
      {!isVendor && (
        <div className="flex flex-wrap gap-2 bg-slate-200/80 p-1.5 rounded-2xl w-fit text-xs font-bold shadow-inner">
          <button
            onClick={() => setActiveTab('vendors')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
              activeTab === 'vendors'
                ? 'bg-forest text-cream shadow-sm scale-102'
                : 'text-ink/70 hover:text-ink hover:bg-white/60'
            }`}
          >
            <span>🏪</span> Vendor Settlements ({stores.length})
          </button>
          <button
            onClick={() => setActiveTab('partners')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
              activeTab === 'partners'
                ? 'bg-forest text-cream shadow-sm scale-102'
                : 'text-ink/70 hover:text-ink hover:bg-white/60'
            }`}
          >
            <span>🚴</span> Partner App Settlements ({partners.length})
            {pendingPartnerPayouts.length > 0 && (
              <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black animate-pulse">
                {pendingPartnerPayouts.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('customers')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
              activeTab === 'customers'
                ? 'bg-forest text-cream shadow-sm scale-102'
                : 'text-ink/70 hover:text-ink hover:bg-white/60'
            }`}
          >
            <span>👥</span> Customer Settlements & Refunds ({customers.length})
          </button>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <div className="p-4 bg-red-50 text-red-700 text-sm rounded-xl border border-red-200 flex items-center justify-between">
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)} className="font-bold text-red-500 hover:text-red-800">✕</button>
        </div>
      )}
      {success && (
        <div className="p-4 bg-green-50 text-green-700 text-sm rounded-xl border border-green-200 flex items-center justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="font-bold text-green-500 hover:text-green-800">✕</button>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          TAB 1: VENDOR STORES SETTLEMENTS
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'vendors' && (
        <div className="space-y-6">
          {/* KPI Stats Overview */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-ink/50 uppercase tracking-wider">Gross Sales Total</p>
              <p className="text-2xl font-bold text-ink mt-1">₹{totalGross.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-ink/40">From active customer orders</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-forest uppercase tracking-wider">
                {isVendor ? 'Admin Commission' : 'Super Admin Margin'}
              </p>
              <p className="text-2xl font-bold text-forest mt-1">₹{totalMargin.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-forest/70">Retained company commission</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border-2 border-amber-300 shadow-sm bg-gradient-to-br from-amber-50/50 to-white">
              <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                {isVendor ? 'Your Unsettled Balance' : 'Pending Vendor Payouts'}
              </p>
              <p className="text-2xl font-bold text-amber-700 mt-1">₹{totalPending.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-amber-700 font-medium">In wallet until Super Admin releases</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Total Settled (Paid Out)</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">₹{totalSettledAmt.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-emerald-600 font-medium">Completed via UPI settlements</span>
            </div>
          </div>

          {/* Stores Table */}
          <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-ink/10 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-ink">
                  {isVendor ? 'Store Settlement Status' : 'Vendor Stores & Wallet Balances'}
                </h3>
                <p className="text-xs text-ink/50">
                  {isVendor ? 'Review your store margin and wallet balance' : 'Initiate 1-click UPI payouts and record transaction UTR numbers'}
                </p>
              </div>
            </div>

            {displayStores.length === 0 ? (
              <div className="p-8 text-center text-ink/50 text-sm">
                Koi vendor store nahi mila. Kripya pehle "Vendor Stores" page se store create karein.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 text-ink/60 border-b border-ink/10 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-3.5">Store / Vendor Name</th>
                      <th className="p-3.5">Vendor UPI ID</th>
                      <th className="p-3.5">Admin Margin</th>
                      <th className="p-3.5">Gross Sales</th>
                      <th className="p-3.5 text-amber-800">Unsettled Wallet</th>
                      <th className="p-3.5 text-emerald-800">Total Settled</th>
                      {!isVendor && <th className="p-3.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {displayStores.map((store) => {
                      const stats = getStoreStats(store.id, store.adminMarginPercent)
                      const unsettledBal = store.walletBalance !== undefined && Number(store.walletBalance) > 0 
                        ? Number(store.walletBalance) 
                        : stats.calculatedPending
                      const hasPending = unsettledBal > 0

                      return (
                        <tr key={store.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-3.5">
                            <p className="font-bold text-ink text-sm">{store.name}</p>
                            <p className="text-[11px] text-ink/50">{store.vendorName || store.contactEmail || store.address}</p>
                          </td>
                          <td className="p-3.5 font-mono text-ink/80">
                            {store.vendorUpiId ? (
                              <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-bold text-forest border border-ink/10">
                                {store.vendorUpiId}
                              </span>
                            ) : (
                              <span className="text-red-500 italic text-[11px]">No UPI linked</span>
                            )}
                          </td>
                          <td className="p-3.5 font-bold text-ink">
                            {store.adminMarginPercent ?? 10}%
                          </td>
                          <td className="p-3.5 font-bold text-ink">
                            ₹{stats.grossSales.toLocaleString('en-IN')}
                            <span className="block text-[10px] font-normal text-ink/50">{stats.orderCount} orders</span>
                          </td>
                          <td className="p-3.5 font-bold text-amber-700 text-sm">
                            ₹{unsettledBal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3.5 font-bold text-emerald-700 text-sm">
                            ₹{(store.totalSettled ? Number(store.totalSettled) : stats.totalSettled).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          {!isVendor && (
                            <td className="p-3.5 text-right">
                              <button
                                onClick={() => openVendorPayoutModal(store)}
                                disabled={!hasPending}
                                className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all shadow-sm ${
                                  hasPending
                                    ? 'bg-forest hover:bg-forest-light text-cream cursor-pointer'
                                    : 'bg-slate-100 text-ink/30 cursor-not-allowed border border-ink/10'
                                }`}
                              >
                                {hasPending ? '💸 Release Settlement' : '✓ Settled'}
                              </button>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Vendor Settlements History Log */}
          <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-ink/10 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-ink">Vendor Settlement Payout History</h3>
                <p className="text-xs text-ink/50">Official log of settled weekly vendor payments and UPI UTR references</p>
              </div>
              <span className="text-xs font-bold text-ink/60 bg-white border border-ink/20 px-2.5 py-1 rounded-lg">
                {displaySettlements.length} Settlements
              </span>
            </div>

            {displaySettlements.length === 0 ? (
              <div className="p-8 text-center text-ink/50 text-xs">
                Abhi tak koi payout release nahi hua hai. Payouts complete hone ke baad yahan history show hogi.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 text-ink/60 border-b border-ink/10 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-3">Date & Time</th>
                      <th className="p-3">Vendor / Store</th>
                      <th className="p-3">Amount Settled</th>
                      <th className="p-3">UPI ID</th>
                      <th className="p-3">UTR / Ref No.</th>
                      <th className="p-3">Notes</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {displaySettlements.map((s) => {
                      const dateStr = s.settledAt?.toDate ? s.settledAt.toDate().toLocaleString('en-IN') : 'Recent'
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono text-[11px] text-ink/70">{dateStr}</td>
                          <td className="p-3 font-bold text-ink">{s.vendorName}</td>
                          <td className="p-3 font-bold text-emerald-700 text-sm">
                            ₹{Number(s.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 font-mono text-[11px] text-ink/70">{s.vendorUpiId || '—'}</td>
                          <td className="p-3 font-mono font-bold text-forest text-[11px]">
                            {s.utrRef || 'Direct Transfer'}
                          </td>
                          <td className="p-3 text-ink/60 text-[11px]">{s.notes || '—'}</td>
                          <td className="p-3">
                            <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded text-[10px]">
                              ✓ COMPLETED
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          TAB 2: DELIVERY PARTNER SETTLEMENTS (Bank & UPI Transfer)
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'partners' && !isVendor && (
        <div className="space-y-6">
          {/* Partner KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-ink/50 uppercase tracking-wider">Total Registered Riders</p>
              <p className="text-2xl font-bold text-ink mt-1">{partners.length}</p>
              <span className="text-[10px] text-ink/40">Active fleet members</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border-2 border-amber-300 shadow-sm bg-gradient-to-br from-amber-50/50 to-white">
              <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Total Partner Wallet Balance</p>
              <p className="text-2xl font-bold text-amber-700 mt-1">₹{totalPartnerBalance.toFixed(2)}</p>
              <span className="text-[10px] text-amber-700 font-medium">Pending settlement in wallets</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Total Settled via Bank & UPI</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">₹{totalPartnerSettledAmt.toFixed(2)}</p>
              <span className="text-[10px] text-emerald-600 font-medium">Disbursed to partners</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-red-200 shadow-sm">
              <p className="text-[11px] font-bold text-red-700 uppercase tracking-wider">Pending Payout Requests</p>
              <p className="text-2xl font-bold text-red-700 mt-1">{pendingPartnerPayouts.length}</p>
              <span className="text-[10px] text-red-600 font-medium">Riders awaiting transfer</span>
            </div>
          </div>

          {/* Pending Payout Requests Alert Banner */}
          {pendingPartnerPayouts.length > 0 && (
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-4 shadow-sm space-y-2.5">
              <div className="flex justify-between items-center">
                <h3 className="font-black text-xs text-emerald-950 flex items-center gap-2">
                  <span>💸</span> Urgent: Rider Withdrawal Requests ({pendingPartnerPayouts.length})
                </h3>
                <span className="text-[10px] bg-emerald-200 text-emerald-900 font-bold px-2 py-0.5 rounded-full">
                  Click to Settle Bank / UPI
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {pendingPartnerPayouts.map((pr) => {
                  const p = partners.find(item => item.id === pr.partnerId) || { id: pr.partnerId, name: pr.partnerName, phone: pr.partnerPhone }
                  return (
                    <div key={pr.id} className="bg-white rounded-xl p-3 border border-emerald-200 flex items-center justify-between gap-2 shadow-2xs">
                      <div className="min-w-0 text-xs">
                        <p className="font-bold text-ink">{pr.partnerName} • <span className="text-forest text-sm font-black">₹{pr.amount}</span></p>
                        <p className="text-[10px] text-ink/60 truncate font-mono">{pr.destination}</p>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedPartner(p)
                          setSelectedPayoutReq(pr)
                        }}
                        className="bg-forest text-cream text-[10px] font-bold px-3 py-1.5 rounded-lg shrink-0 hover:opacity-95 shadow-2xs"
                      >
                        Settle Bank / UPI →
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Delivery Partners Table */}
          <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-ink/10 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-ink">Delivery Partner Fleet & Wallet Settlement</h3>
                <p className="text-xs text-ink/50">Settle earnings via Bank Transfer (NEFT/IMPS) or UPI Transfer with automatic UTR logging</p>
              </div>
              <span className="text-xs font-bold text-ink/60 bg-white border border-ink/20 px-2.5 py-1 rounded-lg">
                {partners.length} Riders
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 text-ink/60 border-b border-ink/10 uppercase tracking-wider text-[10px] font-bold">
                    <th className="p-3.5">Partner Name & Contact</th>
                    <th className="p-3.5">Vehicle</th>
                    <th className="p-3.5">Duty Status</th>
                    <th className="p-3.5">Kit Security Status</th>
                    <th className="p-3.5 text-amber-800">Wallet Balance</th>
                    <th className="p-3.5 text-right">Settlement Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {partners.map((p) => {
                    const bal = getWalletBalance(p.id)
                    const kyc = p.kyc || {}
                    const secDeductions = kyc.securityDeductions || {}
                    const currentDeducted = Number(secDeductions.deductedAmount || 0)
                    const secRemaining = Math.max(0, Number(secDeductions.remainingAmount ?? (1000 - currentDeducted)))
                    const canDeduct = kyc.feePaid && secRemaining > 0

                    return (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5">
                          <p className="font-bold text-ink text-sm">{p.name || 'Delivery Partner'}</p>
                          <p className="text-[11px] text-ink/50 font-mono">{p.phone || 'No phone'}</p>
                        </td>
                        <td className="p-3.5 font-medium capitalize text-ink/70">
                          {p.vehicleType || 'Bike'}
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.status === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-800' :
                            p.status === 'ON_DELIVERY' ? 'bg-purple-100 text-purple-800' :
                            p.status === 'BLOCKED' ? 'bg-red-200 text-red-900' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {p.status || 'OFFLINE'}
                          </span>
                        </td>
                        <td className="p-3.5">
                          {canDeduct ? (
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-200">
                              ₹{secRemaining} rem (₹500/wk)
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              ✓ ₹1,500 Full Settled
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 font-bold text-forest text-sm">
                          ₹{bal.toFixed(2)}
                        </td>
                        <td className="p-3.5 text-right space-x-1.5">
                          <button
                            onClick={() => {
                              setSelectedPartner(p)
                              setSelectedPayoutReq(null)
                            }}
                            className="bg-forest hover:opacity-95 text-cream px-3 py-1.5 rounded-xl font-bold text-xs shadow-xs transition-all"
                          >
                            💸 Settle (Bank / UPI)
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Partner Settlement History Log */}
          <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-ink/10 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-ink">Partner Settlement History (बैंक व UPI भुगतान रिकॉर्ड)</h3>
                <p className="text-xs text-ink/50">Historical ledger of all Bank & UPI disbursements to delivery partners</p>
              </div>
              <span className="text-xs font-bold text-ink/60 bg-white border border-ink/20 px-2.5 py-1 rounded-lg">
                {partnerSettlements.length} Records
              </span>
            </div>

            {partnerSettlements.length === 0 ? (
              <div className="p-8 text-center text-ink/50 text-xs">
                Abhi tak koi partner settlement record nahi hua hai. Settlements karne ke baad yahan complete history show hogi.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 text-ink/60 border-b border-ink/10 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-3">Date & Time</th>
                      <th className="p-3">Partner Name</th>
                      <th className="p-3">Amount Settled</th>
                      <th className="p-3">Mode</th>
                      <th className="p-3">Destination / Account</th>
                      <th className="p-3">UTR Reference</th>
                      <th className="p-3">Kit Sec Deducted</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {partnerSettlements.map((ps) => {
                      const dateStr = ps.settledAt?.toDate ? ps.settledAt.toDate().toLocaleString('en-IN') : 'Recent'
                      const dest = ps.mode === 'UPI' 
                        ? `UPI: ${ps.upiId || '—'}`
                        : `${ps.bankDetails?.bankName || 'Bank'} •• ${String(ps.bankDetails?.accountNumber || '').slice(-4)} (${ps.bankDetails?.ifscCode || ''})`

                      return (
                        <tr key={ps.id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono text-[11px] text-ink/70">{dateStr}</td>
                          <td className="p-3 font-bold text-ink">{ps.partnerName}</td>
                          <td className="p-3 font-black text-emerald-700 text-sm">₹{Number(ps.amount).toFixed(2)}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              ps.mode === 'UPI' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {ps.mode === 'UPI' ? '⚡ UPI' : '🏦 Bank Transfer'}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-ink/80 truncate max-w-[200px]">{dest}</td>
                          <td className="p-3 font-mono font-bold text-forest text-[11px]">{ps.utrRef || '—'}</td>
                          <td className="p-3 text-[11px]">
                            {ps.deductSecurity ? (
                              <span className="text-amber-800 font-bold bg-amber-100 px-1.5 py-0.5 rounded">₹500 Deducted</span>
                            ) : (
                              <span className="text-ink/40">—</span>
                            )}
                          </td>
                          <td className="p-3">
                            <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded text-[10px]">
                              ✓ SETTLED
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          TAB 3: CUSTOMER SETTLEMENTS & REFUNDS (Bank & UPI Transfer)
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'customers' && !isVendor && (
        <div className="space-y-6">
          {/* Customer KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-ink/50 uppercase tracking-wider">Total Enrolled Customers</p>
              <p className="text-2xl font-bold text-ink mt-1">{customers.length}</p>
              <span className="text-[10px] text-ink/40">Verified user accounts</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border-2 border-amber-300 shadow-sm bg-gradient-to-br from-amber-50/50 to-white">
              <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Total Customer FTWallet Balance</p>
              <p className="text-2xl font-bold text-amber-700 mt-1">₹{totalCustomerBalance.toFixed(2)}</p>
              <span className="text-[10px] text-amber-700 font-medium">Customer funds held in wallets</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
              <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Total Refunds & Settlements Paid</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">₹{totalCustomerSettledAmt.toFixed(2)}</p>
              <span className="text-[10px] text-emerald-600 font-medium">Disbursed to customer accounts</span>
            </div>
          </div>

          {/* Customers Table */}
          <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-ink/10 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-ink">Customer Accounts & Refund Settlements</h3>
                <p className="text-xs text-ink/50">Disburse order refunds or wallet cashouts directly via Bank Transfer or UPI Transfer</p>
              </div>
              <span className="text-xs font-bold text-ink/60 bg-white border border-ink/20 px-2.5 py-1 rounded-lg">
                {customers.length} Customers
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 text-ink/60 border-b border-ink/10 uppercase tracking-wider text-[10px] font-bold">
                    <th className="p-3.5">Customer Name & Email</th>
                    <th className="p-3.5">Phone</th>
                    <th className="p-3.5 text-amber-800">FTWallet Balance</th>
                    <th className="p-3.5 text-right">Settlement Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {customers.map((c) => {
                    const bal = getWalletBalance(c.id)

                    return (
                      <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5">
                          <p className="font-bold text-ink text-sm">{c.name || 'Anonymous Customer'}</p>
                          <p className="text-[11px] text-ink/50">{c.email || 'No email'}</p>
                        </td>
                        <td className="p-3.5 font-mono text-ink/80">
                          {c.phone || '—'}
                        </td>
                        <td className="p-3.5 font-bold text-forest text-sm">
                          ₹{bal.toFixed(2)}
                        </td>
                        <td className="p-3.5 text-right space-x-1.5">
                          <button
                            onClick={() => setSelectedCustomer(c)}
                            className="bg-forest hover:opacity-95 text-cream px-3 py-1.5 rounded-xl font-bold text-xs shadow-xs transition-all"
                          >
                            💳 Settle / Refund (Bank / UPI)
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Customer Settlement History Log */}
          <div className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-ink/10 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-ink">Customer Settlement & Refund History</h3>
                <p className="text-xs text-ink/50">Audit log of customer order refunds, wallet cashouts, and disputes settled via Bank/UPI</p>
              </div>
              <span className="text-xs font-bold text-ink/60 bg-white border border-ink/20 px-2.5 py-1 rounded-lg">
                {customerSettlements.length} Records
              </span>
            </div>

            {customerSettlements.length === 0 ? (
              <div className="p-8 text-center text-ink/50 text-xs">
                Abhi tak koi customer settlement record nahi hua hai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 text-ink/60 border-b border-ink/10 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-3">Date & Time</th>
                      <th className="p-3">Customer Name</th>
                      <th className="p-3">Amount Settled</th>
                      <th className="p-3">Reason / Type</th>
                      <th className="p-3">Mode</th>
                      <th className="p-3">Destination / Account</th>
                      <th className="p-3">UTR Reference</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {customerSettlements.map((cs) => {
                      const dateStr = cs.settledAt?.toDate ? cs.settledAt.toDate().toLocaleString('en-IN') : 'Recent'
                      const dest = cs.mode === 'UPI' 
                        ? `UPI: ${cs.upiId || '—'}`
                        : `${cs.bankDetails?.bankName || 'Bank'} •• ${String(cs.bankDetails?.accountNumber || '').slice(-4)} (${cs.bankDetails?.ifscCode || ''})`

                      return (
                        <tr key={cs.id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono text-[11px] text-ink/70">{dateStr}</td>
                          <td className="p-3 font-bold text-ink">{cs.customerName}</td>
                          <td className="p-3 font-black text-emerald-700 text-sm">₹{Number(cs.amount).toFixed(2)}</td>
                          <td className="p-3 font-semibold text-ink/80 text-[11px]">{cs.settlementType || 'REFUND'}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              cs.mode === 'UPI' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {cs.mode === 'UPI' ? '⚡ UPI' : '🏦 Bank Transfer'}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-ink/80 truncate max-w-[200px]">{dest}</td>
                          <td className="p-3 font-mono font-bold text-forest text-[11px]">{cs.utrRef || '—'}</td>
                          <td className="p-3">
                            <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded text-[10px]">
                              ✓ SETTLED
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Release Vendor Payout Modal */}
      {selectedStore && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-ink/10 pb-3">
              <div>
                <h3 className="font-bold text-base text-ink">Confirm & Release Settlement</h3>
                <p className="text-xs text-ink/50">{selectedStore.name} ({selectedStore.vendorName})</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStore(null)}
                className="text-ink/50 hover:text-ink font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmVendorPayout} className="space-y-3.5">
              <div className="bg-slate-50 p-3 rounded-xl border border-ink/10 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-ink/60">Vendor UPI ID:</span>
                  <span className="font-mono font-bold text-forest">{selectedStore.vendorUpiId || 'Not set'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink/60">Super Admin Margin:</span>
                  <span className="font-bold text-ink">{selectedStore.adminMarginPercent ?? 10}%</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink/70 mb-1">
                  Payout Amount (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-base font-bold text-forest focus:outline-forest"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink/70 mb-1">
                  UPI Transaction UTR / Ref Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 428910293847"
                  value={utrRef}
                  onChange={(e) => setUtrRef(e.target.value)}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-sm font-mono focus:outline-forest"
                />
                <span className="text-[10px] text-ink/50 mt-0.5 block">
                  Payment transfer karne ke baad UPI app se 12-digit UTR number yahan enter karein.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink/70 mb-1">
                  Settlement Notes / Remarks
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs focus:outline-forest"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedStore(null)}
                  className="flex-1 py-2.5 border border-ink/20 rounded-xl text-xs font-bold text-ink/70 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-forest hover:bg-forest-light text-cream rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Releasing...' : '✓ Confirm & Release'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partner Settlement Modal (Bank & UPI Transfer) */}
      {selectedPartner && (
        <PartnerSettlementModal
          partner={selectedPartner}
          payoutRequest={selectedPayoutReq}
          onClose={() => {
            setSelectedPartner(null)
            setSelectedPayoutReq(null)
          }}
          onSuccess={(msg) => {
            setSuccess(msg)
            setSelectedPartner(null)
            setSelectedPayoutReq(null)
          }}
        />
      )}

      {/* Customer Settlement Modal (Bank & UPI Transfer) */}
      {selectedCustomer && (
        <CustomerSettlementModal
          customer={selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
          onSuccess={(msg) => {
            setSuccess(msg)
            setSelectedCustomer(null)
          }}
        />
      )}
    </div>
  )
}
