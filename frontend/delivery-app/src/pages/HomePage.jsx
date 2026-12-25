import React, { useState, useEffect } from 'react'
import { createYoupiPayment, getYoupiPaymentStatus } from '../lib/youpiGateway.js'
import { createCashfreeOrder, getCashfreeOrderStatus, openCashfreeModal } from '../lib/cashfreeGateway.js'

const SHIFT_SLOTS = [
  { id: 'morning', label: 'Morning', time: '6AM–11AM', icon: '🌅' },
  { id: 'lunch', label: 'Lunch Peak', time: '11AM–3PM', icon: '☀️' },
  { id: 'evening', label: 'Evening', time: '3PM–7PM', icon: '🌤️' },
  { id: 'dinner', label: 'Dinner Surge', time: '7PM–11PM', icon: '🌙' },
  { id: 'night', label: 'Late Night', time: '11PM–2AM', icon: '🦉' },
]

export default function HomePage({
  storeSettings = null,
  user,
  status = 'OFFLINE',
  activeOrder = null,
  history = [],
  todayOrdersCount = 0,
  partnerData = null,
  liveQueueCount = 0,
  currentCoords = null,
  distanceKm = 0,
  error = null,
  onSetStatus,
  onUpdateOrder,
  onAcceptOrder,
  onDeclineOrder,
  onToggleShiftSlot,
  onTriggerSos,
  onCompleteDelivery,
  onNavigate,
  collectionMethod = 'CASH',
  setCollectionMethod,
  showQrModal = false,
  setShowQrModal,
  qrCodeUrl,
  grandTotal,
  todayEarnings,
  codCollected = 0,
  cashHoldLimit = 500,
  isCashHoldLocked = false,
}) {
  const [activeTab, setActiveTab] = useState('active')
  const [checkedItems, setCheckedItems] = useState({})
  const [shiftElapsed, setShiftElapsed] = useState('')
  const [sosSent, setSosSent] = useState(false)
  const [showShiftSlots, setShowShiftSlots] = useState(false)
  const [declineReason, setDeclineReason] = useState('')
  const [showDeclineBox, setShowDeclineBox] = useState(false)

  useEffect(() => {
    if ((status !== 'AVAILABLE' && status !== 'ON_DELIVERY') || !partnerData?.onlineSince) {
      setShiftElapsed('')
      return
    }
    const startMs = partnerData.onlineSince?.toMillis ? partnerData.onlineSince.toMillis() : Date.now()
    const updateTimer = () => {
      const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000))
      const hrs = Math.floor(diffSec / 3600)
      const mins = Math.floor((diffSec % 3600) / 60)
      setShiftElapsed(`${hrs}h ${String(mins).padStart(2, '0')}m`)
    }
    updateTimer()
    const id = setInterval(updateTimer, 30000)
    return () => clearInterval(id)
  }, [status, partnerData?.onlineSince])
  
  // Local fallback state if props aren't provided by caller
  const [localCollectionMethod, setLocalCollectionMethod] = useState('CASH')
  const [localShowQrModal, setLocalShowQrModal] = useState(false)
  const [youpiSession, setYoupiSession] = useState(null)
  const [youpiStatus, setYoupiStatus] = useState('')
  const [youpiError, setYoupiError] = useState('')
  const [youpiBusy, setYoupiBusy] = useState(false)
  const [cashfreeSession, setCashfreeSession] = useState(null)

  const activeCollectionMethod = setCollectionMethod ? collectionMethod : localCollectionMethod
  const updateCollectionMethod = (method) => {
    if (setCollectionMethod) setCollectionMethod(method)
    else setLocalCollectionMethod(method)
  }

  const activeQrModal = setShowQrModal ? showQrModal : localShowQrModal
  const updateShowQrModal = (val) => {
    if (setShowQrModal) setShowQrModal(val)
    else setLocalShowQrModal(val)
  }

  async function initPartnerYoupi() {
    if (!activeOrder?.id) return
    setYoupiBusy(true)
    setYoupiError('')
    try {
      const cfOrderId = `FTP_${activeOrder.id.slice(0, 12)}_${Date.now().toString().slice(-4)}`
      const cf = await createCashfreeOrder({
        orderId: cfOrderId,
        amount: computedGrandTotal,
        customer: {
          name: activeOrder.customerName || 'FreshTokry Customer',
          phone: activeOrder.deliveryMobile
        },
        note: `Partner Doorstep Order #${activeOrder.id.slice(0, 8)}`
      })
      setCashfreeSession(cf)
      setYoupiSession(null)
      setYoupiBusy(false)
      try {
        await openCashfreeModal(cf.payment_session_id, cf.mode)
        const st = await getCashfreeOrderStatus(cf.order_id)
        if (st.paid && onCompleteDelivery) {
          onCompleteDelivery('CASHFREE')
        }
      } catch (_) {}
      return
    } catch (_) {
      setCashfreeSession(null)
    }
    try {
      const yp = await createYoupiPayment({
        orderId: activeOrder.id,
        amount: computedGrandTotal,
        customer: {
          name: activeOrder.customerName || 'FreshTokry Customer',
          phoneNumber: activeOrder.deliveryMobile
        },
        description: `Partner Doorstep Order #${activeOrder.id.slice(0, 8)}`
      })
      setYoupiSession(yp)
      setYoupiStatus(yp.status || 'INITIATED')
    } catch (err) {
      setYoupiSession(null)
      setYoupiStatus('')
      setYoupiError(`YouPI-PG (${err.message}) — Direct UPI QR active hai.`)
    } finally {
      setYoupiBusy(false)
    }
  }

  useEffect(() => {
    if (!activeQrModal || !youpiSession?.paymentId) return
    let active = true
    const poll = async () => {
      try {
        const st = await getYoupiPaymentStatus(youpiSession.paymentId)
        if (!active) return
        setYoupiStatus(st.status || '')
        if (st.status === 'SUCCESS' && onCompleteDelivery) {
          onCompleteDelivery('YOUPI_PG')
        }
      } catch (_) {}
    }
    const t = setInterval(poll, 3000)
    return () => { active = false; clearInterval(t) }
  }, [activeQrModal, youpiSession])

  // Calculated stats with fallbacks
  const computedEarnings = todayEarnings !== undefined
    ? todayEarnings
    : history.length * 40 + (history.length >= 5 ? 50 : 0)
  
  const computedGrandTotal = grandTotal !== undefined
    ? grandTotal
    : (activeOrder?.grandTotal || 0).toFixed(0)

  const activeStoreUpi = storeSettings?.upiId || 'freshtokry@upi'
  const activeStoreMerchant = encodeURIComponent(storeSettings?.merchantName || 'FreshTokry')
  const computedQrCodeUrl = qrCodeUrl ||
    `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=upi://pay?pa=${encodeURIComponent(activeStoreUpi)}%26pn=${activeStoreMerchant}%26am=${computedGrandTotal}`

  const partnerName = user?.displayName?.split('|')[0] || user?.email?.split('@')[0] || 'Rider'
  const partnerId = user?.uid ? user.uid.slice(0, 8).toUpperCase() : 'PARTNER'

  function openGoogleNav(lat, lng) {
    if (!lat || !lng) {
      if (activeOrder?.deliveryAddress) {
        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeOrder.deliveryAddress)}`, '_blank')
      }
      return
    }
    const originParam = currentCoords ? `&origin=${currentCoords.lat},${currentCoords.lng}` : ''
    window.open(`https://www.google.com/maps/dir/?api=1${originParam}&destination=${lat},${lng}&travelmode=two-wheeler`, '_blank')
  }

  function openWazeNav(lat, lng) {
    if (!lat || !lng) return
    window.open(`https://waze.com/ul?ll=${lat},${lng}&navigate=yes`, '_blank')
  }

  const toggleItemCheck = (idx) => {
    setCheckedItems((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }))
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24">
      {/* 1. Rider Earnings & Distance Dashboard Header */}
      <header className="bg-forest text-cream px-4 pt-5 pb-6 shadow-md rounded-b-3xl">
        <div className="max-w-md mx-auto">
          {/* Top Row: User identity & quick action */}
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-white border border-mango/40 flex items-center justify-center shadow-inner overflow-hidden p-0.5">
                <img src="/logo.png" alt="FreshTokry" className="w-full h-full object-contain rounded-full" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="font-display text-lg font-bold leading-tight">{partnerName}</h1>
                  <span className="bg-mango text-forest text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase">
                    PRO
                  </span>
                </div>
                <p className="text-[11px] text-cream/70 font-mono">ID: FT-{partnerId}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  if (onTriggerSos) {
                    const ok = await onTriggerSos('Rider clicked SOS button on Home Dashboard')
                    if (ok) {
                      setSosSent(true)
                      setTimeout(() => setSosSent(false), 5000)
                    }
                  }
                }}
                className={`text-xs font-extrabold px-2.5 py-1.5 rounded-xl border transition-all ${
                  sosSent
                    ? 'bg-emerald-500 text-white border-emerald-400'
                    : 'bg-red-600/90 hover:bg-red-600 text-white border-red-400/50 shadow-sm'
                }`}
                title="Trigger 24x7 SOS Alert to Admin & Safety Team"
              >
                {sosSent ? '✓ SOS Sent' : '🚨 SOS'}
              </button>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('wallet')}
                  className="bg-white/10 hover:bg-white/20 active:scale-95 transition-all text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 border border-cream/15"
                >
                  <span>👛 Wallet</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Dashboard Stats Cards */}
          <div className="grid grid-cols-4 gap-2 bg-cream/10 backdrop-blur-sm p-3 rounded-2xl border border-cream/15 text-center">
            <div className="bg-cream/5 rounded-xl p-1.5">
              <p className="text-[9px] text-cream/70 uppercase font-bold tracking-wider">Today</p>
              <p className="text-base font-extrabold text-mango mt-0.5">₹{computedEarnings}</p>
            </div>

            <div className="bg-cream/5 rounded-xl p-1.5">
              <p className="text-[9px] text-cream/70 uppercase font-bold tracking-wider">Orders</p>
              <p className="text-base font-extrabold text-cream mt-0.5">{todayOrdersCount}</p>
            </div>

            <div className="bg-cream/5 rounded-xl p-1.5">
              <p className="text-[9px] text-cream/70 uppercase font-bold tracking-wider">Shift Time</p>
              <p className="text-sm font-extrabold text-cream mt-0.5">{shiftElapsed || `${(distanceKm || 0).toFixed(1)} km`}</p>
            </div>

            <div className="bg-cream/5 rounded-xl p-1.5">
              <p className="text-[9px] text-cream/70 uppercase font-bold tracking-wider">Status</p>
              <div className="flex items-center justify-center gap-1 mt-0.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    status === 'AVAILABLE'
                      ? 'bg-emerald-400 animate-ping'
                      : status === 'ON_DELIVERY'
                      ? 'bg-purple-400'
                      : status === 'BREAK'
                      ? 'bg-amber-400'
                      : 'bg-slate-400'
                  }`}
                />
                <p
                  className={`text-[10px] font-bold truncate ${
                    status === 'AVAILABLE'
                      ? 'text-emerald-300'
                      : status === 'ON_DELIVERY'
                      ? 'text-purple-300'
                      : status === 'BREAK'
                      ? 'text-amber-300'
                      : 'text-cream/60'
                  }`}
                >
                  {status === 'AVAILABLE' ? 'Online' : status === 'ON_DELIVERY' ? 'On Duty' : status === 'BREAK' ? 'Break' : 'Offline'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-md mx-auto px-4 -mt-3 space-y-4">
        {/* Error notification banner */}
        {error && (
          <div className="bg-red-50 text-red-700 text-xs p-3.5 rounded-2xl border border-red-200 shadow-sm flex items-start gap-2">
            <span className="text-base">⚠️</span>
            <div className="flex-1 font-medium">{error}</div>
          </div>
        )}

        {/* 2 & 3. Duty Mode Selector & GPS Active Indicator */}
        <div className="bg-white rounded-2xl border border-ink/10 p-3.5 shadow-sm space-y-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink">Shift Duty Mode</span>
              {status === 'AVAILABLE' && (
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  Receiving Tasks
                </span>
              )}
            </div>

            {/* 3. GPS Active Indicator */}
            {currentCoords ? (
              <div className="flex items-center gap-1.5 text-[10px] font-mono font-medium text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>GPS: {currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-[10px] text-ink/40 bg-slate-100 px-2 py-0.5 rounded">
                <span>📡 GPS Standby</span>
              </div>
            )}
          </div>

          {/* 3 Duty Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => onSetStatus && onSetStatus('AVAILABLE')}
              disabled={isCashHoldLocked}
              className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm ${
                isCashHoldLocked
                  ? 'bg-red-100 text-red-700 border border-red-300 opacity-80 cursor-not-allowed'
                  : status === 'AVAILABLE'
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-600/30'
                    : 'bg-slate-50 text-ink/70 hover:bg-slate-100 border border-ink/10'
              }`}
            >
              <span>{isCashHoldLocked ? '🔒' : '🟢'}</span>
              <span>{isCashHoldLocked ? 'Locked' : 'Online'}</span>
            </button>

            <button
              onClick={() => onSetStatus && onSetStatus('BREAK')}
              className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm ${
                status === 'BREAK'
                  ? 'bg-amber-500 text-white ring-2 ring-amber-500/30'
                  : 'bg-slate-50 text-ink/70 hover:bg-slate-100 border border-ink/10'
              }`}
            >
              <span>☕</span>
              <span>On Break</span>
            </button>

            <button
              onClick={() => onSetStatus && onSetStatus('OFFLINE')}
              className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm ${
                status === 'OFFLINE'
                  ? 'bg-slate-800 text-white ring-2 ring-slate-800/30'
                  : 'bg-slate-50 text-ink/70 hover:bg-slate-100 border border-ink/10'
              }`}
            >
              <span>⚪</span>
              <span>Offline</span>
            </button>
          </div>

          {/* COD Cash Hold Meter */}
          <div className={`rounded-xl p-2.5 border text-xs space-y-1.5 ${isCashHoldLocked ? 'bg-red-50 border-red-300' : 'bg-amber-50/60 border-amber-200'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`font-bold text-[11px] ${isCashHoldLocked ? 'text-red-700' : 'text-ink/80'}`}>
                💵 COD Cash Hold: <strong className="font-black">₹{Number(codCollected || 0).toFixed(0)}</strong> / ₹{cashHoldLimit}
              </span>
              <button
                onClick={() => onNavigate && onNavigate('wallet')}
                className={`text-[10px] font-bold px-2.5 py-1 rounded-lg ${isCashHoldLocked ? 'bg-red-600 text-white shadow-xs' : 'bg-forest text-cream'}`}
              >
                {isCashHoldLocked ? '🔓 Clear Cash' : 'Settle Cash →'}
              </button>
            </div>
            <div className="w-full h-1.5 bg-white/80 rounded-full overflow-hidden border border-ink/10">
              <div
                style={{ width: `${Math.min(100, Math.round((Number(codCollected || 0) / Math.max(1, cashHoldLimit)) * 100))}%` }}
                className={`h-full transition-all ${isCashHoldLocked ? 'bg-red-600' : Number(codCollected || 0) >= cashHoldLimit * 0.75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
              />
            </div>
            {isCashHoldLocked && (
              <p className="text-[10px] font-bold text-red-700 leading-snug">
                ⚠️ Cash limit ₹{cashHoldLimit} poori ho gayi hai! Naye orders receive karne ke liye pehle cash clear karwayein.
              </p>
            )}
          </div>

          {/* Live Store Demand & Flexible Shift Slots Strip */}
          <div className="pt-1 border-t border-ink/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className={`px-2 py-0.5 rounded-full font-bold ${
                liveQueueCount >= 5
                  ? 'bg-red-100 text-red-700 animate-pulse'
                  : liveQueueCount >= 2
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-50 text-emerald-700'
              }`}>
                {liveQueueCount >= 5 ? '🔥 High Rush' : liveQueueCount >= 2 ? '⚡ Busy Zone' : '🟢 Normal Demand'} ({liveQueueCount} Live)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowShiftSlots((v) => !v)}
              className="text-[11px] font-bold text-forest bg-forest/10 px-2.5 py-1 rounded-lg hover:bg-forest/15"
            >
              📅 Shift Slots ({Array.isArray(partnerData?.bookedShifts) ? partnerData.bookedShifts.length : 0}) {showShiftSlots ? '▲' : '▼'}
            </button>
          </div>

          {showShiftSlots && (
            <div className="bg-slate-50 rounded-xl p-2.5 border border-ink/10 space-y-2">
              <p className="text-[10px] font-bold text-ink/70 uppercase">
                Choose Flexible Working Hours (Zomato-style Gigs)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {SHIFT_SLOTS.map((slot) => {
                  const booked = Array.isArray(partnerData?.bookedShifts) && partnerData.bookedShifts.includes(slot.id)
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onToggleShiftSlot && onToggleShiftSlot(slot.id)}
                      className={`p-2 rounded-xl border text-left transition-all ${
                        booked
                          ? 'bg-forest text-cream border-forest shadow-xs'
                          : 'bg-white text-ink border-ink/10 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>{slot.icon} {slot.label}</span>
                        <span>{booked ? '✓' : '+'}</span>
                      </div>
                      <p className={`text-[9px] mt-0.5 ${booked ? 'text-cream/80' : 'text-ink/50'}`}>{slot.time}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* 4. Two Tabs: Active Task | Shift History */}
        <div className="flex bg-slate-200/80 p-1 rounded-2xl">
          <button
            onClick={() => setActiveTab('active')}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'active'
                ? 'bg-white text-forest shadow-sm'
                : 'text-ink/60 hover:text-ink'
            }`}
          >
            <span>Active Task</span>
            {activeOrder && (
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'history'
                ? 'bg-white text-forest shadow-sm'
                : 'text-ink/60 hover:text-ink'
            }`}
          >
            <span>Shift History</span>
            <span className="bg-forest/10 text-forest text-[10px] px-1.5 py-0.2 rounded-full font-extrabold">
              {history.length}
            </span>
          </button>
        </div>

        {/* 5. Active Task Tab Content */}
        {activeTab === 'active' && (
          <div>
            {activeOrder ? (
              <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-4">
                {/* Order Header */}
                <div className="flex justify-between items-start border-b border-ink/10 pb-3">
                  <div>
                    <span className="text-[10px] uppercase font-extrabold text-purple-700 bg-purple-100 px-2.5 py-0.5 rounded-full tracking-wide">
                      {activeOrder.status ? activeOrder.status.replaceAll('_', ' ') : 'ORDER ASSIGNED'}
                    </span>
                    <h3 className="font-mono font-bold text-base text-ink mt-1">
                      Order #{activeOrder.id ? activeOrder.id.slice(0, 8).toUpperCase() : 'FT-TASK'}
                    </h3>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-ink/50 uppercase font-bold">Est. Payout</p>
                    <p className="text-base font-extrabold text-forest">
                      +₹{(
                        Number(storeSettings?.riderBasePayout || 40) +
                        Math.round(Number(activeOrder?.distanceKm || 0) * Number(storeSettings?.riderDistancePayPerKm || 5)) +
                        Number(activeOrder?.tipAmount || 0)
                      ).toFixed(0)}
                    </p>
                    {activeOrder?.tipAmount > 0 && (
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded-full inline-block mt-0.5">
                        incl. ₹{activeOrder.tipAmount} Tip 🎁
                      </span>
                    )}
                  </div>
                </div>

                {/* Incoming Order Accept / Decline Banner */}
                {activeOrder.status === 'ASSIGNED' && activeOrder.partnerAccepted !== true && (
                  <div className="bg-amber-50 border-2 border-mango rounded-2xl p-3.5 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-forest flex items-center gap-1.5">
                        <span className="animate-bounce">🔔</span> New Delivery Task Assigned!
                      </span>
                      <span className="text-[10px] font-bold bg-mango text-forest px-2 py-0.5 rounded-full">
                        {activeOrder.items?.length || 1} Items • {activeOrder.paymentMethod || 'UPI/COD'}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink/75">
                      Base ₹{storeSettings?.riderBasePayout || 40}
                      {Number(activeOrder?.distanceKm || 0) > 0
                        ? ` + Dist Pay ₹${Math.round(Number(activeOrder.distanceKm) * Number(storeSettings?.riderDistancePayPerKm || 5))}`
                        : ''}
                      {Number(activeOrder?.tipAmount || 0) > 0 ? ` + Customer Tip ₹${activeOrder.tipAmount}` : ''}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onAcceptOrder && onAcceptOrder()}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs shadow-sm"
                      >
                        ✓ Accept Order
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDeclineBox((v) => !v)}
                        className="bg-white border border-red-300 text-red-700 font-bold py-2.5 rounded-xl text-xs hover:bg-red-50"
                      >
                        ✕ Decline
                      </button>
                    </div>
                    {showDeclineBox && (
                      <div className="pt-1 space-y-2">
                        <input
                          type="text"
                          value={declineReason}
                          onChange={(e) => setDeclineReason(e.target.value)}
                          placeholder="Reason (e.g. Too far / Bike issue)"
                          className="w-full border border-ink/20 rounded-xl px-2.5 py-1.5 text-xs bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (onDeclineOrder) onDeclineOrder(declineReason || 'Partner declined')
                            setShowDeclineBox(false)
                            setDeclineReason('')
                          }}
                          className="w-full bg-red-600 text-white font-bold py-2 rounded-xl text-xs"
                        >
                          Confirm Decline & Pass Task
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 🗺️ Interactive Live Route Map (Store to Customer Destination) */}
                <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-sm space-y-2.5 p-3">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base">🗺️</span>
                      <span className="text-xs font-bold text-ink">
                        {activeOrder.status === 'ASSIGNED' || activeOrder.status === 'AT_STORE'
                          ? 'Pickup Phase: Proceed to Dark Store 🏪'
                          : 'Delivery Phase: Heading to Customer 📍'}
                      </span>
                    </div>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full animate-pulse">
                      Live Route
                    </span>
                  </div>

                  {/* Visual Route Points */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-ink/5">
                    <div className="border-r border-ink/5 pr-1">
                      <p className="text-[9px] text-purple-700 font-bold uppercase tracking-wider">Pickup Point</p>
                      <p className="font-bold text-ink truncate mt-0.5">🏪 Dark Store</p>
                    </div>
                    <div className="pl-1">
                      <p className="text-[9px] text-emerald-700 font-bold uppercase tracking-wider">Drop Destination</p>
                      <p className="font-bold text-ink truncate mt-0.5" title={activeOrder.deliveryAddress}>
                        📍 {activeOrder.deliveryAddress || 'Customer Doorstep'}
                      </p>
                    </div>
                  </div>

                  {/* Embedded Interactive Map */}
                  <div className="w-full h-52 rounded-xl overflow-hidden border border-ink/10 bg-slate-100 relative shadow-inner">
                    <iframe
                      title="Partner Route Map"
                      width="100%"
                      height="100%"
                      style={{ border: 0 }}
                      loading="lazy"
                      allowFullScreen
                      src={`https://maps.google.com/maps?q=${activeOrder.deliveryLat || currentCoords?.lat || 29.1324},${activeOrder.deliveryLng || currentCoords?.lng || 75.7519}&z=15&output=embed`}
                    />
                  </div>

                  {/* GPS Coordinates readout */}
                  {currentCoords && (
                    <div className="flex justify-between items-center text-[10px] bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 text-emerald-800 font-mono">
                      <span>Rider Live GPS: {currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)}</span>
                      <span className="font-bold">Streaming 📡</span>
                    </div>
                  )}

                  {/* 1-Click Live Turn-by-Turn Navigation Button */}
                  <button
                    onClick={() => openGoogleNav(activeOrder.deliveryLat, activeOrder.deliveryLng)}
                    className="w-full bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                  >
                    <span>🧭</span>
                    <span>Start Turn-by-Turn GPS Navigation (Google Maps)</span>
                  </button>
                </div>

                {/* Delivery Address & Navigation Actions */}
                <div className="bg-slate-50 p-3.5 rounded-2xl text-xs space-y-3 border border-ink/5">
                  <div>
                    <div className="flex items-center justify-between text-ink/50 text-[10px] uppercase font-bold mb-1">
                      <span>Delivery Drop Location</span>
                      {activeOrder.distance && <span>~{activeOrder.distance} away</span>}
                    </div>
                    <p className="font-semibold text-ink text-sm leading-snug">
                      📍 {activeOrder.deliveryAddress || 'Address details in dispatch note'}
                    </p>
                  </div>

                  {/* Customer details & quick call */}
                  {(activeOrder.customerName || activeOrder.customerPhone) && (
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-ink/10">
                      <div>
                        <p className="text-[10px] text-ink/50 uppercase font-bold">Customer</p>
                        <p className="font-bold text-ink text-xs">{activeOrder.customerName || 'Customer'}</p>
                      </div>
                      {activeOrder.customerPhone && (
                        <a
                          href={`tel:${activeOrder.customerPhone}`}
                          className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
                        >
                          📞 Call
                        </a>
                      )}
                    </div>
                  )}

                  {/* Navigation Buttons (Google Maps & Waze) */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      onClick={() => openGoogleNav(activeOrder.deliveryLat, activeOrder.deliveryLng)}
                      className="bg-blue-600 text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm hover:bg-blue-700 active:scale-98 transition-all"
                    >
                      <span>🗺️</span>
                      <span>Google Maps</span>
                    </button>
                    <button
                      onClick={() => openWazeNav(activeOrder.deliveryLat, activeOrder.deliveryLng)}
                      className="bg-cyan-600 text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm hover:bg-cyan-700 active:scale-98 transition-all"
                    >
                      <span>🚗</span>
                      <span>Waze Nav</span>
                    </button>
                  </div>

                  {/* Payment Info */}
                  <div className="flex justify-between items-center text-xs border-t border-ink/10 pt-2.5">
                    <span className="text-ink/70">
                      Payment Mode:{' '}
                      <strong className="text-forest font-bold uppercase">
                        {activeOrder.paymentMethod || 'UPI / ONLINE'}
                      </strong>
                    </span>
                    <span className="text-ink/70">
                      To Collect:{' '}
                      <strong className="text-forest text-sm font-extrabold">₹{computedGrandTotal}</strong>
                    </span>
                  </div>
                </div>

                {/* 7. COD Payment section with Cash/QR toggle */}
                {(activeOrder.status === 'OUT_FOR_DELIVERY' || activeOrder.status === 'AT_CUSTOMER') && (
                  <div className="bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-amber-950 flex items-center gap-1">
                        <span>💵</span> Payment Collection (₹{computedGrandTotal}):
                      </p>
                      <span className="text-[10px] font-bold text-amber-800 uppercase bg-amber-100 px-2 py-0.5 rounded">
                        Required
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          updateCollectionMethod('CASH')
                          updateShowQrModal(false)
                        }}
                        className={`p-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                          activeCollectionMethod === 'CASH' && !activeQrModal
                            ? 'bg-forest text-cream border-forest ring-2 ring-forest/20'
                            : 'bg-white text-ink border-ink/20 hover:bg-slate-50'
                        }`}
                      >
                        <span>💵</span>
                        <span>Cash Collected</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          updateCollectionMethod('QR_CODE')
                          updateShowQrModal(true)
                          initPartnerYoupi()
                        }}
                        className={`p-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                          activeQrModal
                            ? 'bg-forest text-cream border-forest ring-2 ring-forest/20'
                            : 'bg-white text-ink border-ink/20 hover:bg-slate-50'
                        }`}
                      >
                        <span>📱</span>
                        <span>Show UPI QR</span>
                      </button>
                    </div>

                    {/* QR Code / YouPI-PG Section */}
                    {activeQrModal && (
                      <div className="bg-white p-4 rounded-2xl border border-amber-200 text-center space-y-3 shadow-inner">
                        {youpiBusy ? (
                          <p className="text-xs font-bold text-forest py-4">Connecting to Payment Gateway...</p>
                        ) : cashfreeSession?.payment_session_id ? (
                          <div className="space-y-2.5">
                            <p className="text-xs font-bold text-forest">Cashfree Payment Ready — ₹{computedGrandTotal}</p>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  setYoupiError('')
                                  await openCashfreeModal(cashfreeSession.payment_session_id, cashfreeSession.mode)
                                  const st = await getCashfreeOrderStatus(cashfreeSession.order_id)
                                  if (st.paid && onCompleteDelivery) onCompleteDelivery('CASHFREE')
                                } catch (e) { setYoupiError(e.message) }
                              }}
                              className="w-full bg-forest text-cream font-bold py-2.5 rounded-xl text-xs shadow"
                            >
                              💳 Open Cashfree Payment Window
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const st = await getCashfreeOrderStatus(cashfreeSession.order_id)
                                  if (st.paid && onCompleteDelivery) onCompleteDelivery('CASHFREE')
                                  else setYoupiError(`Payment abhi verify nahi hui (Status: ${st.order_status || 'ACTIVE'}).`)
                                } catch (e) { setYoupiError(e.message) }
                              }}
                              className="w-full bg-emerald-600 text-white font-bold py-2.5 rounded-xl text-xs shadow"
                            >
                              🔄 Verify Cashfree Payment
                            </button>
                            {youpiError && <p className="text-[11px] text-red-600 font-semibold">{youpiError}</p>}
                          </div>
                        ) : youpiSession?.checkoutUrl ? (
                          <>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-forest">YouPI-PG Live QR</span>
                              <span className="font-bold bg-emerald-50 text-forest px-2 py-0.5 rounded-full border border-emerald-200">
                                {youpiStatus || 'INITIATED'}
                              </span>
                            </div>
                            <iframe
                              src={youpiSession.checkoutUrl}
                              title="YouPI-PG Partner Checkout"
                              className="w-full h-80 rounded-xl border border-slate-200 bg-slate-50"
                              allow="payment *"
                            />
                            <a
                              href={youpiSession.checkoutUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-[11px] font-bold text-forest underline"
                            >
                              🔗 Open YouPI-PG in New Tab ↗
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const st = await getYoupiPaymentStatus(youpiSession.paymentId)
                                  setYoupiStatus(st.status || '')
                                  if (st.status === 'SUCCESS' && onCompleteDelivery) {
                                    onCompleteDelivery('YOUPI_PG')
                                  } else {
                                    setYoupiError(`Payment abhi verify nahi hui (Status: ${st.status || 'PENDING'}).`)
                                  }
                                } catch (e) {
                                  setYoupiError(e.message)
                                }
                              }}
                              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs shadow transition-all"
                            >
                              🔄 Check &amp; Verify YouPI-PG Payment
                            </button>
                            {youpiError && <p className="text-[11px] text-red-600 font-semibold">{youpiError}</p>}
                          </>
                        ) : (
                          <>
                            {youpiError && <p className="text-[10px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200">{youpiError}</p>}
                            <p className="text-xs font-bold text-ink">Scan &amp; Pay via any UPI App</p>
                            <div className="inline-block p-2 bg-white rounded-2xl border-2 border-dashed border-mango shadow-sm">
                              <img
                                src={computedQrCodeUrl}
                                alt="FreshTokry UPI QR Code"
                                className="w-44 h-44 mx-auto rounded-lg object-contain"
                              />
                            </div>
                            <div>
                              <p className="text-sm font-extrabold text-forest">Amount: ₹{computedGrandTotal}</p>
                              <p className="text-[11px] text-ink/60 font-mono mt-0.5">UPI ID: {activeStoreUpi}</p>
                            </div>
                            <a
                              href={`upi://pay?pa=${encodeURIComponent(activeStoreUpi)}&pn=${activeStoreMerchant}&am=${computedGrandTotal}&cu=INR&tn=${encodeURIComponent(`FreshTokry Order ${activeOrder?.id || ''}`)}`}
                              className="w-full bg-gradient-to-r from-amber-500 to-mango text-ink font-bold py-2.5 rounded-xl text-xs shadow flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-98 transition-all"
                            >
                              <span>⚡</span>
                              <span>Open UPI App to Pay ₹{computedGrandTotal}</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                if (onCompleteDelivery) onCompleteDelivery('QR_CODE')
                              }}
                              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs shadow transition-all flex items-center justify-center gap-1"
                            >
                              <span>✓</span>
                              <span>Confirm QR Payment Received</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Items Checklist */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-xs font-bold text-ink/80">
                      Item Checklist ({activeOrder.items?.length || 0} items):
                    </p>
                    <span className="text-[10px] text-ink/40">Tap item to check</span>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-2.5 text-xs space-y-1.5 border border-ink/5 max-h-40 overflow-y-auto">
                    {(activeOrder.items || []).length > 0 ? (
                      activeOrder.items.map((item, idx) => {
                        const isChecked = !!checkedItems[idx]
                        return (
                          <div
                            key={idx}
                            onClick={() => toggleItemCheck(idx)}
                            className={`flex justify-between items-center p-2 rounded-xl cursor-pointer transition-colors border ${
                              isChecked
                                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                                : 'bg-white border-ink/5 text-ink/80 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-sm">{isChecked ? '✅' : '⬜'}</span>
                              <span className={`font-medium ${isChecked ? 'line-through text-ink/50' : ''}`}>
                                {item.productName || item.name || `Item #${idx + 1}`}
                              </span>
                            </div>
                            <span className="font-bold text-ink bg-slate-100 px-2 py-0.5 rounded-md border border-ink/10 text-[11px]">
                              x{item.quantity || 1}
                            </span>
                          </div>
                        )
                      })
                    ) : (
                      <p className="text-ink/40 text-center py-2">No item checklist attached to order</p>
                    )}
                  </div>
                </div>

                {/* 4-Step Delivery Pipeline Action Buttons */}
                <div className="pt-2 space-y-2">
                  {(!activeOrder.status || activeOrder.status === 'ASSIGNED') && (
                    <button
                      onClick={() => onUpdateOrder && onUpdateOrder('AT_STORE')}
                      className="w-full bg-purple-600 hover:bg-purple-700 active:scale-98 text-white font-bold py-3.5 rounded-xl shadow-md text-sm transition-all flex items-center justify-center gap-2"
                    >
                      <span>🏬</span>
                      <span>Reached Dark Store & Verify Items</span>
                    </button>
                  )}

                  {activeOrder.status === 'AT_STORE' && (
                    <button
                      onClick={() => onUpdateOrder && onUpdateOrder('OUT_FOR_DELIVERY')}
                      className="w-full bg-forest hover:opacity-90 active:scale-98 text-cream font-bold py-3.5 rounded-xl shadow-md text-sm transition-all flex items-center justify-center gap-2"
                    >
                      <span>📦</span>
                      <span>Picked Up Order & Start Delivery</span>
                    </button>
                  )}

                  {activeOrder.status === 'OUT_FOR_DELIVERY' && (
                    <button
                      onClick={() => onUpdateOrder && onUpdateOrder('AT_CUSTOMER')}
                      className="w-full bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold py-3.5 rounded-xl shadow-md text-sm transition-all flex items-center justify-center gap-2"
                    >
                      <span>📍</span>
                      <span>Reached Customer Location</span>
                    </button>
                  )}

                  {activeOrder.status === 'AT_CUSTOMER' && !activeQrModal && (
                    <button
                      onClick={() => {
                        if (activeOrder.deliveryOtp) {
                          const entered = window.prompt('Customer se 4-digit Delivery OTP pooch kar dalein:')
                          if (entered === null) return
                          if (String(entered).trim() !== String(activeOrder.deliveryOtp).trim()) {
                            alert('❌ Galat Delivery OTP! Customer ke app par dikh raha 4-digit OTP dalein.')
                            return
                          }
                        }
                        if (onCompleteDelivery) onCompleteDelivery(activeCollectionMethod)
                      }}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold py-3.5 rounded-xl shadow-md text-sm transition-all flex items-center justify-center gap-2"
                    >
                      <span>✅</span>
                      <span>Confirm Delivery & Collect Payment ({activeCollectionMethod})</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* 6. No Active Order Message (or Cash Hold Lock Alert) */
              isCashHoldLocked ? (
                <div className="bg-red-50 rounded-2xl border-2 border-red-300 p-7 text-center shadow-sm space-y-3">
                  <div className="w-16 h-16 bg-red-600 text-white rounded-full flex items-center justify-center mx-auto text-3xl shadow">
                    🔒
                  </div>
                  <h3 className="font-display font-extrabold text-red-800 text-base">
                    Order Receiving Locked (Cash Hold Limit Reached)
                  </h3>
                  <p className="text-xs text-red-700 max-w-xs mx-auto leading-relaxed font-medium">
                    Aapke paas <strong>₹{Number(codCollected || 0).toFixed(0)}</strong> COD cash hold hai (Max Limit: <strong>₹{cashHoldLimit}</strong>).
                    Next order tabhi milega jab aap outstanding cash jama karke Admin se ID unlock karwayenge.
                  </p>
                  <button
                    onClick={() => onNavigate && onNavigate('wallet')}
                    className="w-full max-w-xs mx-auto bg-forest text-cream font-bold py-3 px-4 rounded-xl text-xs shadow-md hover:opacity-95"
                  >
                    💵 Open Wallet & Submit Cash Clearance →
                  </button>
                </div>
              ) : (
              <div className="bg-white rounded-2xl border border-ink/10 p-8 text-center shadow-sm space-y-3">
                <div className="w-16 h-16 bg-mango/15 rounded-full flex items-center justify-center mx-auto text-3xl shadow-inner">
                  🛵
                </div>
                <h3 className="font-display font-bold text-ink text-base">No Active Delivery Order</h3>
                <p className="text-xs text-ink/60 max-w-xs mx-auto leading-relaxed">
                  {status === 'AVAILABLE'
                    ? 'You are online! As soon as an order is assigned by Admin, an audio alert will chime automatically.'
                    : 'Switch your duty status to "Online" above to start receiving deliveries.'}
                </p>

                {status === 'AVAILABLE' && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-[11px] text-emerald-800 font-medium flex items-center justify-center gap-2 mt-4">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    <span>Radar active • Looking for dark store pickups</span>
                  </div>
                )}

                {/* Quick rider tips */}
                <div className="bg-slate-50 rounded-xl p-3 border border-ink/5 text-left text-xs text-ink/70 space-y-1.5 mt-4">
                  <p className="font-bold text-ink text-[11px] uppercase tracking-wide">💡 Pro Rider Tips:</p>
                  <p className="text-[11px]">• Keep GPS accuracy set to high.</p>
                  <p className="text-[11px]">• Complete 5 deliveries today to unlock ₹50 bonus!</p>
                  <p className="text-[11px]">• Always wear your FreshTokry helmet & safety gear.</p>
                </div>
              </div>
              )
            )}
          </div>
        )}

        {/* 8. Shift History Tab Content */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            {history.length > 0 ? (
              history.map((h, idx) => (
                <div
                  key={h.id || idx}
                  className="bg-white p-3.5 rounded-2xl border border-ink/10 shadow-sm flex justify-between items-center text-xs hover:border-forest/30 transition-colors"
                >
                  <div className="space-y-1 pr-2 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-ink text-xs">
                        #{h.id ? h.id.slice(0, 8).toUpperCase() : `TASK-${idx + 1}`}
                      </span>
                      <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.2 rounded-full uppercase">
                        DELIVERED
                      </span>
                    </div>

                    <p className="text-ink/70 truncate text-xs">
                      📍 {h.deliveryAddress || 'Delivered to Customer'}
                    </p>

                    <p className="text-[10px] text-ink/50 font-medium">
                      Paid via:{' '}
                      <strong className="text-forest font-semibold">
                        {h.paymentCollectedVia || h.paymentMethod || 'CASH'}
                      </strong>
                    </p>
                  </div>

                  <div className="text-right pl-2 border-l border-ink/10">
                    <p className="text-[10px] text-ink/40 uppercase font-bold">Earnings</p>
                    <p className="font-extrabold text-forest text-sm mt-0.5">
                      +₹{(
                        Number(storeSettings?.riderBasePayout || 40) +
                        (Number(h.distanceKm || 0) > 0 ? Math.round(Number(h.distanceKm) * Number(storeSettings?.riderDistancePayPerKm || 5)) : 0) +
                        Number(h.tipAmount || 0)
                      ).toFixed(0)}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-white p-8 rounded-2xl border border-ink/10 text-center text-ink/40 text-xs shadow-sm space-y-2">
                <span className="text-3xl block">📋</span>
                <p className="font-bold text-ink/60 text-sm">No completed deliveries yet</p>
                <p className="text-xs text-ink/40">Deliveries completed during this shift will appear here.</p>
              </div>
            )}

            {history.length > 0 && (
              <div className="bg-forest/5 border border-forest/15 rounded-2xl p-3 text-center text-xs text-forest font-bold">
                Total Shift Payout: ₹{history.reduce((s, h) => s + Number(storeSettings?.riderBasePayout || 40) + (Number(h.distanceKm || 0) > 0 ? Math.round(Number(h.distanceKm) * Number(storeSettings?.riderDistancePayPerKm || 5)) : 0) + Number(h.tipAmount || 0), 0)} ({history.length} completed)
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
