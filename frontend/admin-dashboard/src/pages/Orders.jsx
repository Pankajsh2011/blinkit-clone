import React, { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { onOrdersSnapshot, updateOrderStatus, getDeliveryPartners, onPartnersSnapshot, onWalletsSnapshot, getStoreSettings, pushWalletVoucher, deleteOrder, getVendorStores, updateVendorStore, getProducts } from '../lib/api.js'

const NEXT_STATUS = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PACKED',
  PACKED: 'ASSIGNED',
  ASSIGNED: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
}

const STATUS_COLOR = {
  PLACED: 'bg-ink/10 text-ink',
  CONFIRMED: 'bg-blue-100 text-blue-700',
  PACKED: 'bg-yellow-100 text-yellow-700',
  ASSIGNED: 'bg-purple-100 text-purple-700',
  OUT_FOR_DELIVERY: 'bg-orange-100 text-orange-700',
  DELIVERED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
}

// 🔔 Web Audio Alarms
function playNewOrderAlarm() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime
    ;[0, 0.3, 0.6].forEach((offset) => {
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain = ctx.createGain()
      osc1.type = 'triangle'
      osc2.type = 'square'
      osc1.frequency.setValueAtTime(880, now + offset)
      osc1.frequency.exponentialRampToValueAtTime(1760, now + offset + 0.15)
      osc2.frequency.setValueAtTime(1320, now + offset)
      osc2.frequency.exponentialRampToValueAtTime(2640, now + offset + 0.15)
      gain.gain.setValueAtTime(0.3, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.25)
      osc1.connect(gain)
      osc2.connect(gain)
      gain.connect(ctx.destination)
      osc1.start(now + offset)
      osc2.start(now + offset)
      osc1.stop(now + offset + 0.25)
      osc2.stop(now + offset + 0.25)
    })
  } catch (e) {
    console.warn('Audio alarm blocked:', e)
  }
}

function playDeliveredAlarm() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime
    const notes = [523.25, 659.25, 784.00, 1046.50]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.12)
      gain.gain.setValueAtTime(0.25, now + idx * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.12 + 0.3)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.12)
      osc.stop(now + idx * 0.12 + 0.3)
    })
  } catch (e) {
    console.warn('Audio alarm blocked:', e)
  }
}

export default function Orders({ user }) {
  const isVendor = user?.role === 'vendor'
  const vendorStoreId = user?.vendorStoreId || user?.storeId

  const [orders, setOrders] = useState([])
  const [partners, setPartners] = useState([])
  const [vendorStores, setVendorStores] = useState([])
  const [productsMap, setProductsMap] = useState({})
  const [walletsMap, setWalletsMap] = useState({})
  const [maxCashHoldLimit, setMaxCashHoldLimit] = useState(500)
  const [selectedPartnerMap, setSelectedPartnerMap] = useState({})
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [error, setError] = useState(null)

  // Search & Filter state
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  // Selection & Deletion state
  const [selectedOrderIds, setSelectedOrderIds] = useState([])
  const [deletingId, setDeletingId] = useState(null)
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)

  // Order Details Modal
  const [viewOrderModal, setViewOrderModal] = useState(null)

  const isInitialMount = useRef(true)
  const prevOrdersRef = useRef({})

  useEffect(() => {
    getDeliveryPartners().then(setPartners).catch(() => {})
    getStoreSettings().then((s) => setMaxCashHoldLimit(Number(s?.maxCashHoldLimit ?? 500))).catch(() => {})
    getVendorStores().then(setVendorStores).catch(() => {})
    getProducts().then((prods) => {
      const m = {}
      prods.forEach((p) => { m[p.id] = p })
      setProductsMap(m)
    }).catch(() => {})

    const unsubPartners = onPartnersSnapshot(setPartners)
    const unsubWallets = onWalletsSnapshot((wallets) => {
      const map = {}
      wallets.forEach((w) => { map[w.id] = w })
      setWalletsMap(map)
    })

    const unsub = onOrdersSnapshot((newOrders) => {
      setOrders(newOrders)

      // Sound Alarm Trigger Logic
      if (!isInitialMount.current && soundEnabled) {
        let hasNewOrder = false
        let hasDeliveredOrder = false

        newOrders.forEach((o) => {
          const prevStatus = prevOrdersRef.current[o.id]
          if (!prevStatus && (o.status === 'PLACED' || o.status === 'CONFIRMED')) {
            hasNewOrder = true
          }
          if (prevStatus && prevStatus !== 'DELIVERED' && o.status === 'DELIVERED') {
            hasDeliveredOrder = true
          }
        })

        if (hasNewOrder) {
          playNewOrderAlarm()
        } else if (hasDeliveredOrder) {
          playDeliveredAlarm()
        }
      }

      const nextMap = {}
      newOrders.forEach((o) => {
        nextMap[o.id] = o.status
      })
      prevOrdersRef.current = nextMap

      if (isInitialMount.current) {
        isInitialMount.current = false
      }
    })

    return () => {
      unsub()
      unsubPartners()
      unsubWallets()
    }
  }, [soundEnabled])

  function getPartnerCashHold(partner) {
    if (!partner) return { codHold: 0, isCashLocked: false }
    const wallet = walletsMap[partner.id]
    const codHold = Math.max(Number(wallet?.codCollected || 0), Number(partner.codCollected || 0))
    const isCashLocked = codHold >= maxCashHoldLimit || partner.cashHoldLocked === true
    return { codHold, isCashLocked }
  }

  async function advance(order, targetStatus = null, partnerId = null) {
    const next = targetStatus || NEXT_STATUS[order.status]
    if (!next) return
    const assignedPartner = partnerId || selectedPartnerMap[order.id] || order.deliveryPartnerId

    if (assignedPartner && (next === 'ASSIGNED' || targetStatus === 'ASSIGNED' || !order.deliveryPartnerId)) {
      const pObj = partners.find((p) => p.id === assignedPartner)
      if (pObj) {
        const { codHold, isCashLocked } = getPartnerCashHold(pObj)
        if (isCashLocked) {
          alert(`🔒 ${pObj.name || 'Partner'} ka Cash Hold ₹${codHold.toFixed(0)} (Limit ₹${maxCashHoldLimit}) exceed ho chuka hai aur ID LOCKED hai! Pehle Riders panel se cash clear karein.`)
          return
        }
      }
    }

    try {
      await updateOrderStatus(order.id, {
        status: next,
        deliveryPartnerId: assignedPartner || null
      })
    } catch (e) { setError(e.message) }
  }

  function getPartnerInfo(partnerId) {
    if (!partnerId) return null
    return partners.find((p) => p.id === partnerId) || { id: partnerId, name: 'Partner ' + partnerId.slice(0, 5) }
  }

  async function handleSendVoucher(order) {
    if (!order.customerId || order.customerId === 'guest-customer') {
      alert('Cannot send voucher to a guest customer!')
      return
    }
    const amtStr = window.prompt(`Enter Voucher Amount (₹) to send to customer of order #${order.id.slice(0, 8)}:`)
    if (!amtStr) return
    const amt = parseFloat(amtStr)
    if (isNaN(amt) || amt <= 0) {
      alert('Invalid amount')
      return
    }

    try {
      await pushWalletVoucher(order.customerId, amt)
      alert(`₹${amt} successfully credited to the customer's wallet!`)
    } catch (err) {
      alert('Error: ' + err.message)
    }
  }

  // 🗑️ Delete Single Order
  async function handleDeleteOrder(order) {
    const orderNum = order.id ? order.id.slice(0, 8) : 'Unknown'
    const confirmMsg = `⚠️ Kya aap Order #${orderNum} ko delete karna chahte hain?\n\nYe order database se permanently delete ho jayega aur wapas nahi laya ja sakega.`
    if (!window.confirm(confirmMsg)) return

    try {
      setDeletingId(order.id)
      await deleteOrder(order.id)
      setSelectedOrderIds((prev) => prev.filter((id) => id !== order.id))
      if (viewOrderModal?.id === order.id) {
        setViewOrderModal(null)
      }
      alert(`✅ Order #${orderNum} successfully delete kar diya gaya!`)
    } catch (err) {
      alert('Order delete karne me error aaya: ' + err.message)
    } finally {
      setDeletingId(null)
    }
  }

  // 🗑️ Bulk Delete Selected Orders
  async function handleBulkDelete() {
    if (selectedOrderIds.length === 0) return
    const confirmMsg = `⚠️ Kya aap select kiye gaye ${selectedOrderIds.length} orders ko permanently delete karna chahte hain?`
    if (!window.confirm(confirmMsg)) return

    setIsBulkDeleting(true)
    try {
      let count = 0
      for (const id of selectedOrderIds) {
        await deleteOrder(id)
        count++
      }
      setSelectedOrderIds([])
      if (viewOrderModal && selectedOrderIds.includes(viewOrderModal.id)) {
        setViewOrderModal(null)
      }
      alert(`✅ ${count} orders successfully delete kar diye gaye!`)
    } catch (err) {
      alert('Bulk delete ke dauran error aaya: ' + err.message)
    } finally {
      setIsBulkDeleting(false)
    }
  }

  // 🗑️ Delete by status (e.g. Purge DELIVERED or CANCELLED)
  async function handleDeleteByStatus(targetStatus) {
    const targets = orders.filter((o) => o.status === targetStatus)
    if (targets.length === 0) {
      alert(`Koi bhi ${targetStatus} order nahi mila.`)
      return
    }
    const confirmMsg = `⚠️ Kya aap sabhi ${targets.length} "${targetStatus}" orders ko permanently delete karna chahte hain?`
    if (!window.confirm(confirmMsg)) return

    setIsBulkDeleting(true)
    try {
      let count = 0
      for (const o of targets) {
        await deleteOrder(o.id)
        count++
      }
      setSelectedOrderIds((prev) => prev.filter((id) => !targets.some((t) => t.id === id)))
      alert(`✅ Sabhi ${count} "${targetStatus}" orders delete kar diye gaye!`)
    } catch (err) {
      alert('Delete karne me error aaya: ' + err.message)
    } finally {
      setIsBulkDeleting(false)
    }
  }

  // Selection toggle
  function toggleSelectOrder(orderId) {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    )
  }

  function toggleSelectAll(filteredList) {
    const allFilteredIds = filteredList.map((o) => o.id)
    const isAllSelected = allFilteredIds.every((id) => selectedOrderIds.includes(id))
    if (isAllSelected) {
      setSelectedOrderIds((prev) => prev.filter((id) => !allFilteredIds.includes(id)))
    } else {
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...allFilteredIds])))
    }
  }

  const currentVendorStore = vendorStores.find((s) => s.id === vendorStoreId)
  const vendorCategories = Array.isArray(currentVendorStore?.categories) ? currentVendorStore.categories : []

  function orderMatchesVendor(o) {
    if (o.acceptedVendorId) {
      return o.acceptedVendorId === vendorStoreId
    }
    if (o.darkStoreId === vendorStoreId || o.storeId === vendorStoreId) {
      return true
    }
    if (o.darkStoreId || o.storeId) {
      return false
    }
    if (vendorCategories.length === 0) {
      return false
    }
    const itemCatIds = (o.items || [])
      .map((it) => it.categoryId || it.category_id || productsMap[it.productId || it.id]?.categoryId || productsMap[it.productId || it.id]?.category_id)
      .filter(Boolean)
    return itemCatIds.length === 0 || itemCatIds.some((cid) => vendorCategories.includes(cid))
  }

  async function acceptVendorOrder(order) {
    setError(null)
    try {
      await updateOrderStatus(order.id, {
        status: 'CONFIRMED',
        acceptedVendorId: vendorStoreId,
        acceptedVendorName: currentVendorStore?.name || user?.storeName || user?.name || 'Vendor',
        darkStoreId: vendorStoreId,
      })
    } catch (err) {
      setError(err.message)
    }
  }

  // Scoped orders based on vendor role (category-routed until accepted, then locked to accepting vendor)
  const scopedOrders = isVendor
    ? orders.filter(orderMatchesVendor)
    : orders

  // Filtered orders list
  const filteredOrders = scopedOrders.filter((o) => {
    const matchesStatus = statusFilter === 'ALL' || o.status === statusFilter
    const q = search.toLowerCase().trim()
    if (!q) return matchesStatus
    const matchId = (o.id || '').toLowerCase().includes(q)
    const matchAddress = (o.deliveryAddress || '').toLowerCase().includes(q)
    const matchCustomer = (o.customerName || o.customerPhone || o.customerId || '').toLowerCase().includes(q)
    const matchPayment = (o.paymentMethod || '').toLowerCase().includes(q)
    return matchesStatus && (matchId || matchAddress || matchCustomer || matchPayment)
  })

  // Status Counts
  const statusCounts = scopedOrders.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1
    return acc
  }, {})

  const allFilteredSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => selectedOrderIds.includes(o.id))

  const pendingPartners = partners.filter(p => p.status === 'PENDING_APPROVAL')

  return (
    <div className="space-y-4">
      {/* 🚨 Pending Delivery Partner KYC Alert Banner */}
      {pendingPartners.length > 0 && !isVendor && (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white p-3.5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-3 border border-amber-300">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl animate-bounce">🚨</span>
            <div>
              <p className="text-xs font-black">
                {pendingPartners.length} New Delivery Partner(s) Waiting for KYC / UTR Payment Approval!
              </p>
              <p className="text-[11px] text-amber-100">
                Partner ne ₹500 security deposit / UTR proof submit kiya hai. Review karke ID approve karein taaki wo online deliver kar sakein.
              </p>
            </div>
          </div>
          <Link
            to="/riders"
            className="bg-white text-amber-900 hover:bg-amber-50 font-black text-xs px-3.5 py-1.5 rounded-xl shadow-xs shrink-0 transition-colors"
          >
            Review & Approve Riders ({pendingPartners.length}) →
          </Link>
        </div>
      )}

      {/* Header with Sound Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            📦 {isVendor ? `Store Orders (${user?.storeName || 'Vendor'})` : 'Live Orders Management'}
            <span className="text-xs font-semibold bg-forest/10 text-forest px-2.5 py-0.5 rounded-full">
              {scopedOrders.length} Total
            </span>
          </h2>
          <p className="text-xs text-ink/50">
            {isVendor 
              ? 'Fulfill, prepare and dispatch customer orders assigned to your store' 
              : 'Real-time order state, tracking & deletion control'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isVendor && currentVendorStore && (
            <button
              onClick={async () => {
                const nextActive = currentVendorStore.isActive === false
                await updateVendorStore(currentVendorStore.id, { isActive: nextActive })
                setVendorStores(prev => prev.map(s => s.id === currentVendorStore.id ? { ...s, isActive: nextActive } : s))
              }}
              className={`text-xs font-bold px-3 py-1.5 rounded-full border transition-colors ${
                currentVendorStore.isActive === false
                  ? 'bg-red-100 text-red-700 border-red-300'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
            >
              {currentVendorStore.isActive === false ? '🔴 Store Closed (Click to Open)' : '🟢 Store Open'}
            </button>
          )}
          {/* Sound Alarm Toggle Button */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`text-xs font-bold px-3 py-1.5 rounded-full border transition-colors flex items-center gap-1 ${
              soundEnabled ? 'bg-green-100 text-green-800 border-green-300' : 'bg-slate-100 text-slate-600 border-slate-300'
            }`}
          >
            {soundEnabled ? '🔔 Sound Alarms Active' : '🔇 Sound Alarms Muted'}
          </button>

          {/* Alarm Test Buttons */}
          <button
            onClick={playNewOrderAlarm}
            className="text-[11px] bg-mango/20 text-forest font-bold px-2.5 py-1 rounded-lg border border-mango/30 hover:bg-mango/30"
            title="Test New Order Alarm Sound"
          >
            🚨 Test New Order Alarm
          </button>
          <button
            onClick={playDeliveredAlarm}
            className="text-[11px] bg-purple-100 text-purple-800 font-bold px-2.5 py-1 rounded-lg border border-purple-300 hover:bg-purple-200"
            title="Test Order Delivered Alarm Sound"
          >
            🎉 Test Delivered Alarm
          </button>
        </div>
      </div>

      {error && <p className="text-red-600 text-sm bg-red-50 p-2 rounded-lg border border-red-200">{error}</p>}

      {/* Search & Status Filter Toolbar */}
      <div className="bg-white rounded-xl border border-ink/10 p-3 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-2 justify-between items-center">
          {/* Search Box */}
          <div className="relative w-full md:w-80">
            <input
              type="text"
              placeholder="🔍 Search Order ID, Customer, Address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-ink/20 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-forest"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1.5 text-xs text-ink/40 hover:text-ink"
              >
                ✕
              </button>
            )}
          </div>

          {/* Quick Purge Options */}
          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            {statusCounts['DELIVERED'] > 0 && (
              <button
                onClick={() => handleDeleteByStatus('DELIVERED')}
                disabled={isBulkDeleting}
                className="text-[11px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-semibold px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                title="Purge all delivered orders"
              >
                🧹 Purge Delivered ({statusCounts['DELIVERED']})
              </button>
            )}
            {statusCounts['CANCELLED'] > 0 && (
              <button
                onClick={() => handleDeleteByStatus('CANCELLED')}
                disabled={isBulkDeleting}
                className="text-[11px] bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-semibold px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                title="Purge all cancelled orders"
              >
                🧹 Purge Cancelled ({statusCounts['CANCELLED']})
              </button>
            )}
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-ink/5">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`text-xs px-2.5 py-1 rounded-full font-semibold transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-forest text-cream shadow-sm'
                : 'bg-ink/5 text-ink/70 hover:bg-ink/10'
            }`}
          >
            All ({orders.length})
          </button>
          {Object.keys(STATUS_COLOR).map((status) => {
            const count = statusCounts[status] || 0
            if (count === 0 && status !== 'PLACED' && status !== 'CONFIRMED' && status !== 'DELIVERED') return null
            return (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`text-xs px-2.5 py-1 rounded-full font-semibold transition-colors flex items-center gap-1 ${
                  statusFilter === status
                    ? 'bg-forest text-cream shadow-sm'
                    : 'bg-ink/5 text-ink/70 hover:bg-ink/10'
                }`}
              >
                <span>{status.replaceAll('_', ' ')}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${statusFilter === status ? 'bg-cream/20' : 'bg-ink/10'}`}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Bulk Action Sticky Banner */}
      {selectedOrderIds.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="bg-amber-500 text-white font-bold text-xs px-2 py-0.5 rounded-full">
              {selectedOrderIds.length} Selected
            </span>
            <span className="text-xs text-amber-900 font-medium">
              Orders ready for bulk actions
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleBulkDelete}
              disabled={isBulkDeleting}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isBulkDeleting ? '⏳ Deleting Selected...' : `🗑️ Delete Selected (${selectedOrderIds.length})`}
            </button>
            <button
              onClick={() => setSelectedOrderIds([])}
              className="text-xs font-semibold text-ink/60 hover:text-ink px-2.5 py-1.5 rounded-lg border border-ink/20 hover:bg-white"
            >
              Cancel Selection
            </button>
          </div>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-ink/5 text-left">
              <tr>
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={() => toggleSelectAll(filteredOrders)}
                    className="rounded text-forest focus:ring-forest cursor-pointer"
                    title="Select / Deselect all visible orders"
                  />
                </th>
                <th className="p-3">Order Details</th>
                <th className="p-3">Payment Info</th>
                <th className="p-3">Delivery Address & Map</th>
                <th className="p-3">Partner Assignment & Live GPS</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredOrders.map((o) => {
                const partner = getPartnerInfo(o.deliveryPartnerId)
                const isSelected = selectedOrderIds.includes(o.id)
                const isDeleting = deletingId === o.id
                const itemCount = o.items ? o.items.length : 0

                return (
                  <tr key={o.id} className={isSelected ? 'bg-amber-50/50' : 'hover:bg-slate-50/60'}>
                    {/* Checkbox */}
                    <td className="p-3 align-top text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOrder(o.id)}
                        className="rounded text-forest focus:ring-forest cursor-pointer mt-1"
                      />
                    </td>

                    {/* Order Details */}
                    <td className="p-3 align-top">
                      <div className="flex items-center gap-1.5">
                        <p className="font-mono text-xs font-bold text-ink">#{o.id.slice(0, 8)}</p>
                        {itemCount > 0 && (
                          <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-medium">
                            {itemCount} {itemCount === 1 ? 'item' : 'items'}
                          </span>
                        )}
                      </div>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_COLOR[o.status] || 'bg-ink/10 text-ink'}`}>
                        {o.status.replaceAll('_', ' ')}
                      </span>
                      {o.rejectReason && (
                        <p className="text-[10px] text-red-600 font-semibold mt-0.5">Reason: {o.rejectReason}</p>
                      )}
                      <p className="text-xs font-bold mt-1 text-forest">₹{(o.grandTotal || 0).toFixed(0)}</p>
                      {o.acceptedVendorName && (
                        <p className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded mt-1 inline-block">
                          🏪 {o.acceptedVendorName}
                        </p>
                      )}
                      {o.createdAt?.toDate && (
                        <p className="text-[10px] text-ink/40 mt-0.5">
                          {o.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                    </td>

                    {/* Payment Info */}
                    <td className="p-3 align-top text-xs space-y-1">
                      <p className="font-semibold text-ink">{o.paymentMethod || 'UPI'}</p>
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${o.paymentStatus === 'SUCCESS' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                        {o.paymentStatus || 'SUCCESS'}
                      </span>
                      {o.paymentCollectedVia && (
                        <p className="text-[10px] text-green-700 font-bold">
                          Mode: {o.paymentCollectedVia}
                        </p>
                      )}
                      {o.cashfreeOrderId && (
                        <p className="text-[10px] text-ink/70 font-mono">
                          CF: {o.cashfreeOrderId}
                        </p>
                      )}
                      {o.bankReference && (
                        <p className="text-[10px] text-ink/70 font-mono">
                          Ref: {o.bankReference}
                        </p>
                      )}
                      {o.upiUtr && (
                        <p className="text-[10px] text-ink/70 font-mono">
                          UTR: {o.upiUtr}
                        </p>
                      )}
                      {o.youpiPaymentId && (
                        <p className="text-[10px] text-ink/70 font-mono">
                          YouPI: {o.youpiPaymentId.slice(0, 12)}
                        </p>
                      )}
                      {o.paymentStatus === 'PENDING_VERIFICATION' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await updateDoc(doc(db, 'orders', o.id), {
                                paymentStatus: 'SUCCESS',
                                updatedAt: serverTimestamp()
                              })
                            } catch (e) {
                              alert('Verify error: ' + e.message)
                            }
                          }}
                          className="mt-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2 py-1 rounded text-[10px]"
                        >
                          ✓ Verify Payment
                        </button>
                      )}
                      {o.tipAmount > 0 && (
                        <p className="text-[10px] text-amber-700 font-semibold">
                          🎁 Tip: +₹{o.tipAmount}
                        </p>
                      )}
                    </td>

                    {/* Delivery Address & Map */}
                    <td className="p-3 align-top text-xs max-w-xs space-y-1">
                      <p className="font-medium text-ink leading-tight">{o.deliveryAddress || 'Home'}</p>
                      {o.deliveryLat && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${o.deliveryLat},${o.deliveryLng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] text-blue-600 font-bold underline inline-block"
                        >
                          🗺️ View Destination Map ↗
                        </a>
                      )}
                    </td>

                    {/* Partner Assignment & Live GPS */}
                    <td className="p-3 align-top text-xs space-y-1">
                      {partner ? (
                        <div className="bg-forest/5 p-2 rounded-lg border border-forest/20 space-y-1">
                          <p className="font-semibold text-forest">🚴 {partner.name || 'Assigned Partner'}</p>
                          {partner.phone && <p className="text-[10px] text-ink/60">📞 {partner.phone}</p>}
                          {partner.lat && (
                            <div>
                              <p className="text-[10px] text-green-700 font-mono font-bold">
                                📡 Live GPS: {partner.lat.toFixed(4)}, {partner.lng.toFixed(4)}
                              </p>
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${partner.lat},${partner.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] text-blue-600 font-bold underline inline-block mt-0.5"
                              >
                                📍 View Rider Live Map ↗
                              </a>
                            </div>
                          )}
                        </div>
                      ) : isVendor ? (
                        <div className="bg-slate-50 p-2 rounded-lg border border-ink/10">
                          <p className="text-[11px] text-ink/60 font-medium">⏳ Main Admin will assign Delivery Partner</p>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-ink/40 text-[11px]">No partner assigned</p>
                          <select
                            value={selectedPartnerMap[o.id] || ''}
                            onChange={(e) => setSelectedPartnerMap({ ...selectedPartnerMap, [o.id]: e.target.value })}
                            className="border border-ink/20 rounded p-1 text-xs w-full bg-white"
                          >
                            <option value="">Select Partner</option>
                            {partners.map((p) => {
                              const { codHold, isCashLocked } = getPartnerCashHold(p)
                              const blockedOrLocked = isCashLocked || p.status === 'BLOCKED' || p.status === 'PENDING_APPROVAL'
                              return (
                                <option key={p.id} value={p.id} disabled={blockedOrLocked}>
                                  {isCashLocked
                                    ? `🔒 ${p.name || 'Partner'} (LOCKED: ₹${codHold.toFixed(0)}/${maxCashHoldLimit} Cash Hold)`
                                    : `${p.name || 'Partner'} (${p.status || 'AVAILABLE'}${codHold > 0 ? ` • ₹${codHold.toFixed(0)} Cash` : ''})`}
                                </option>
                              )
                            })}
                          </select>
                          {selectedPartnerMap[o.id] ? (
                            <button
                              onClick={() => advance(o, 'ASSIGNED', selectedPartnerMap[o.id])}
                              className="bg-purple-600 text-white text-[10px] font-bold px-2 py-1 rounded w-full mt-1"
                            >
                              Assign Partner Now
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                const eligible = partners.filter((p) => {
                                  const { isCashLocked } = getPartnerCashHold(p)
                                  return !isCashLocked && p.status === 'AVAILABLE'
                                })
                                if (eligible.length === 0) {
                                  alert('No AVAILABLE (unlocked) delivery partner online right now.')
                                  return
                                }
                                const oLat = Number(o.deliveryLat || 29.1492)
                                const oLng = Number(o.deliveryLng || 75.7217)
                                const nearest = [...eligible].sort((a, b) => {
                                  const da = Math.hypot((Number(a.lat || oLat) - oLat), (Number(a.lng || oLng) - oLng))
                                  const db = Math.hypot((Number(b.lat || oLat) - oLat), (Number(b.lng || oLng) - oLng))
                                  return da - db
                                })[0]
                                advance(o, 'ASSIGNED', nearest.id)
                              }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-2 py-1 rounded w-full mt-1"
                            >
                              ⚡ Auto-Assign Nearest
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="p-3 align-top text-right space-y-1.5 min-w-[140px]">
                      {isVendor && o.status === 'PLACED' && !o.acceptedVendorId ? (
                        <button
                          onClick={() => acceptVendorOrder(o)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg block w-full text-center shadow-sm"
                        >
                          ✅ Accept Order
                        </button>
                      ) : NEXT_STATUS[o.status] && !(isVendor && NEXT_STATUS[o.status] === 'ASSIGNED') && (
                        <button
                          onClick={() => advance(o)}
                          className="bg-mango text-forest font-semibold text-xs px-3 py-1.5 rounded-lg hover:opacity-90 block w-full text-center"
                        >
                          Mark {NEXT_STATUS[o.status].replaceAll('_', ' ')}
                        </button>
                      )}

                      {/* Reject Order with Reason */}
                      {(o.status === 'PLACED' || o.status === 'CONFIRMED') && (
                        <button
                          onClick={async () => {
                            const reason = window.prompt('Order reject karne ka reason likhein (e.g. Out of stock / Store closing):')
                            if (!reason || !reason.trim()) return
                            await updateOrderStatus(o.id, {
                              status: 'CANCELLED',
                              rejectReason: reason.trim(),
                              rejectedBy: isVendor ? 'VENDOR' : 'ADMIN'
                            })
                          }}
                          className="bg-red-50 border border-red-200 text-red-700 font-semibold text-xs px-3 py-1.5 rounded-lg hover:bg-red-100 transition-colors block w-full text-center"
                        >
                          ✕ Reject Order
                        </button>
                      )}

                      {/* View Items / Details */}
                      <button
                        onClick={() => setViewOrderModal(o)}
                        className="bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-xs px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors block w-full text-center"
                      >
                        👁️ View Details
                      </button>

                      {/* Send Voucher */}
                      <button
                        onClick={() => handleSendVoucher(o)}
                        className="bg-forest/10 border border-forest text-forest font-semibold text-xs px-3 py-1.5 rounded-lg hover:bg-forest hover:text-cream transition-colors block w-full text-center"
                      >
                        🎁 Send Voucher
                      </button>

                      {/* 🗑️ DELETE ORDER BUTTON */}
                      <button
                        onClick={() => handleDeleteOrder(o)}
                        disabled={isDeleting}
                        className="bg-rose-50 border border-rose-300 text-rose-600 hover:bg-rose-600 hover:text-white font-semibold text-xs px-3 py-1.5 rounded-lg transition-colors block w-full text-center disabled:opacity-50"
                        title="Delete this order permanently"
                      >
                        {isDeleting ? '⏳ Deleting...' : '🗑️ Delete Order'}
                      </button>
                    </td>
                  </tr>
                )
              })}

              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-ink/40">
                    {search || statusFilter !== 'ALL'
                      ? 'No orders found matching the filter or search.'
                      : 'No orders placed yet. Place an order from the Customer App!'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 📦 Order Details Modal */}
      {viewOrderModal && (
        <div className="fixed inset-0 bg-ink/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-ink/10 p-5 space-y-4">
            <div className="flex justify-between items-start border-b border-ink/10 pb-3">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  Order #{viewOrderModal.id.slice(0, 8)}
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_COLOR[viewOrderModal.status] || 'bg-ink/10 text-ink'}`}>
                    {viewOrderModal.status.replaceAll('_', ' ')}
                  </span>
                </h3>
                <p className="text-xs text-ink/50 font-mono">Full ID: {viewOrderModal.id}</p>
              </div>
              <button
                onClick={() => setViewOrderModal(null)}
                className="text-ink/40 hover:text-ink text-xl font-bold px-2 py-0.5 rounded-lg hover:bg-ink/5"
              >
                ✕
              </button>
            </div>

            {/* Delivery & Customer Info */}
            <div className="bg-slate-50 p-3 rounded-xl border border-ink/5 space-y-1.5 text-xs">
              <p className="font-bold text-ink">📍 Delivery Destination:</p>
              <p className="text-ink/80 leading-relaxed">{viewOrderModal.deliveryAddress || 'Address not specified'}</p>
              {viewOrderModal.instructions && (
                <p className="text-ink/60 italic">Note: "{viewOrderModal.instructions}"</p>
              )}
              {viewOrderModal.deliveryLat && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${viewOrderModal.deliveryLat},${viewOrderModal.deliveryLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 font-bold underline inline-block mt-1"
                >
                  🗺️ Open in Google Maps ↗
                </a>
              )}
            </div>

            {/* Items List */}
            <div>
              <p className="font-bold text-xs text-ink/70 mb-2">Ordered Items ({viewOrderModal.items?.length || 0}):</p>
              {viewOrderModal.items && viewOrderModal.items.length > 0 ? (
                <div className="border border-ink/10 rounded-xl overflow-hidden divide-y text-xs">
                  {viewOrderModal.items.map((item, idx) => (
                    <div key={idx} className="p-2.5 flex justify-between items-center bg-white hover:bg-slate-50">
                      <div>
                        <p className="font-semibold text-ink">{item.productName || item.name || 'Item'}</p>
                        <div className="flex items-center gap-2 flex-wrap mt-0.5">
                          <p className="text-[11px] text-ink/50">
                            {item.unit ? <span className="font-semibold text-ink/70">[{item.unit}] </span> : ''}
                            Qty: {item.quantity} × ₹{item.unitPrice || 0}
                          </p>
                          {item.cuttingPreference && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.2 rounded-full font-bold flex items-center gap-1">
                              <span>🔪</span> Cut: {item.cuttingPreference}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="font-bold text-ink">₹{((item.quantity || 1) * (item.unitPrice || 0)).toFixed(0)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-ink/40 italic p-3 bg-slate-50 rounded-lg text-center">No item breakdown stored for this order.</p>
              )}
            </div>

            {/* Bill Summary */}
            <div className="bg-forest/5 p-3 rounded-xl border border-forest/15 space-y-1.5 text-xs">
              <p className="font-bold text-ink/80 text-[11px] uppercase tracking-wider mb-1">Bill Breakdown</p>
              <div className="flex justify-between text-ink/70">
                <span>Items Subtotal:</span>
                <span className="font-semibold text-ink">₹{(viewOrderModal.itemsTotal || viewOrderModal.grandTotal - (viewOrderModal.deliveryFee || 0)).toFixed(2)}</span>
              </div>
              {viewOrderModal.packagingFee !== undefined && (
                <div className="flex justify-between text-ink/70">
                  <span>Store Packaging Charges:</span>
                  <span className="font-semibold text-ink">₹{Number(viewOrderModal.packagingFee).toFixed(2)}</span>
                </div>
              )}
              {viewOrderModal.deliveryFee !== undefined && (
                <div className="flex justify-between text-ink/70">
                  <span>Delivery Partner Fee:</span>
                  <span className="font-semibold text-ink">{Number(viewOrderModal.deliveryFee) === 0 ? <strong className="text-emerald-700">FREE</strong> : `₹${Number(viewOrderModal.deliveryFee).toFixed(2)}`}</span>
                </div>
              )}
              {viewOrderModal.platformFee !== undefined && (
                <div className="flex justify-between text-ink/70">
                  <span>Platform Fee:</span>
                  <span className="font-semibold text-ink">₹{Number(viewOrderModal.platformFee).toFixed(2)}</span>
                </div>
              )}
              {viewOrderModal.codFee !== undefined && Number(viewOrderModal.codFee) > 0 && (
                <div className="flex justify-between text-amber-900 font-medium">
                  <span>Pay on Delivery (COD) Fee:</span>
                  <span>+₹{Number(viewOrderModal.codFee).toFixed(2)}</span>
                </div>
              )}
              {viewOrderModal.gstAmount !== undefined && (
                <div className="flex justify-between text-ink/70">
                  <span>Govt. Taxes (GST):</span>
                  <span className="font-semibold text-ink">₹{Number(viewOrderModal.gstAmount).toFixed(2)}</span>
                </div>
              )}
              {viewOrderModal.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Promo Discount:</span>
                  <span>-₹{Number(viewOrderModal.discountAmount).toFixed(2)}</span>
                </div>
              )}
              {viewOrderModal.tipAmount > 0 && (
                <div className="flex justify-between text-amber-700 font-semibold">
                  <span>Rider Tip:</span>
                  <span>+₹{Number(viewOrderModal.tipAmount).toFixed(2)}</span>
                </div>
              )}
              {viewOrderModal.roundOff !== undefined && Number(viewOrderModal.roundOff) !== 0 && (
                <div className="flex justify-between text-ink/50 text-[11px]">
                  <span>Cash Round Off:</span>
                  <span>{Number(viewOrderModal.roundOff) > 0 ? `+₹${Number(viewOrderModal.roundOff).toFixed(2)}` : `-₹${Math.abs(Number(viewOrderModal.roundOff)).toFixed(2)}`}</span>
                </div>
              )}
              <div className="flex justify-between text-forest font-extrabold text-sm pt-2 border-t border-forest/20">
                <span>Grand Total:</span>
                <span className="text-base">₹{(viewOrderModal.grandTotal || 0).toFixed(0)}</span>
              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex justify-between items-center pt-2 border-t border-ink/10">
              <button
                onClick={() => handleDeleteOrder(viewOrderModal)}
                disabled={deletingId === viewOrderModal.id}
                className="bg-rose-50 hover:bg-rose-600 hover:text-white border border-rose-300 text-rose-600 font-bold text-xs px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                {deletingId === viewOrderModal.id ? '⏳ Deleting...' : '🗑️ Delete This Order'}
              </button>

              <button
                onClick={() => setViewOrderModal(null)}
                className="bg-slate-100 hover:bg-slate-200 text-ink font-semibold text-xs px-4 py-2 rounded-xl transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
