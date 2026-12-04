import React, { useEffect, useState, useRef } from 'react'
import {
  onPartnersSnapshot,
  onOrdersSnapshot,
  onWalletsSnapshot,
  onCashClearancesSnapshot,
  clearPartnerCashHold,
  onEmergencyAlertsSnapshot,
  resolveEmergencyAlert,
  onPayoutRequestsSnapshot,
  markPayoutRequestPaid,
  onVehicleRentalsSnapshot,
  updateVehicleRentalStatus,
  togglePartnerKitDispatched,
  deductWeeklySecurityInstallment,
  getStoreSettings,
  setPartnerApprovalMode,
  updatePartnerStatus,
  verifyPartnerPaymentProof,
  createManualPartner,
  deletePartner
} from '../lib/api.js'
import PartnerSettlementModal from '../components/PartnerSettlementModal.jsx'

// Synthesize Audio Chime for New Partner Application Notification
function playPartnerAlertChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime
    ;[0, 0.18, 0.36].forEach((offset, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime([587.33, 739.99, 880.00][idx], now + offset)
      gain.gain.setValueAtTime(0.35, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.28)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.28)
    })
  } catch (e) {
    console.warn('Audio chime blocked:', e)
  }
}

const STATUS_COLOR = {
  AVAILABLE: 'bg-green-100 text-green-800',
  ON_DELIVERY: 'bg-purple-100 text-purple-800',
  BREAK: 'bg-yellow-100 text-yellow-800',
  OFFLINE: 'bg-slate-100 text-slate-600',
  PENDING_APPROVAL: 'bg-orange-100 text-orange-800',
  REJECTED: 'bg-red-100 text-red-800',
  BLOCKED: 'bg-red-200 text-red-900 border border-red-300 font-extrabold',
}

export default function Riders() {
  const [partners, setPartners] = useState([])
  const [orders, setOrders] = useState([])
  const [walletsMap, setWalletsMap] = useState({})
  const [clearances, setClearances] = useState([])
  const [sosAlerts, setSosAlerts] = useState([])
  const [payoutRequests, setPayoutRequests] = useState([])
  const [rentalRequests, setRentalRequests] = useState([])
  const [maxCashHoldLimit, setMaxCashHoldLimit] = useState(500)
  const [filter, setFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [selectedRider, setSelectedRider] = useState(null)
  const [loading, setLoading] = useState(true)
  const [settlePartner, setSettlePartner] = useState(null)
  const [settlePayoutReq, setSettlePayoutReq] = useState(null)

  // Partner ID Approval Mode & Verification State
  const [approvalMode, setApprovalMode] = useState('AUTO')
  const [togglingApproval, setTogglingApproval] = useState(false)
  const [kycModalPartner, setKycModalPartner] = useState(null)
  const prevPendingRef = useRef(null)

  // Quick Add Manual Rider Modal State
  const [showAddPartnerModal, setShowAddPartnerModal] = useState(false)
  const [newPartnerForm, setNewPartnerForm] = useState({
    name: '',
    phone: '',
    email: '',
    vehicleType: 'bike',
    depositReceived: 500
  })
  const [savingNewPartner, setSavingNewPartner] = useState(false)

  // Cash Hold Clearance Modal State
  const [clearModalRider, setClearModalRider] = useState(null)
  const [clearAmount, setClearAmount] = useState('')
  const [clearMode, setClearMode] = useState('CASH_HANDOVER')
  const [clearNotes, setClearNotes] = useState('')
  const [clearing, setClearing] = useState(false)

  // Bulk WhatsApp Broadcast State
  const [showBroadcast, setShowBroadcast] = useState(false)
  const [broadcastMsg, setBroadcastMsg] = useState(
    'Hello {name}! 🚴 FreshTokry fleet alert: Aaj high delivery demand chal rahi hai. Please online rahein aur fast delivery complete karein!'
  )
  const [selectedRiderIds, setSelectedRiderIds] = useState([])

  // Sequential Queue Sender Modal State
  const [queueIndex, setQueueIndex] = useState(null)
  const [queueList, setQueueList] = useState([])

  useEffect(() => {
    getStoreSettings().then((s) => {
      setMaxCashHoldLimit(Number(s?.maxCashHoldLimit ?? 500))
      setApprovalMode(s?.partnerApprovalMode || 'AUTO')
    }).catch(() => {})

    const unsubPartners = onPartnersSnapshot((data) => {
      setPartners(data)
      setLoading(false)
      if (data.length > 0 && !selectedRider) {
        setSelectedRider(data.find(p => p.lat && p.lng) || data[0])
      }

      // Audio notification chime on new pending partner registration
      const pendingCountNow = data.filter(p => p.status === 'PENDING_APPROVAL').length
      if (prevPendingRef.current !== null && pendingCountNow > prevPendingRef.current) {
        playPartnerAlertChime()
      }
      prevPendingRef.current = pendingCountNow

      // Pre-select riders with valid phone
      const withPhone = data.filter(p => formatPhone(p.phone).length >= 10).map(p => p.id)
      setSelectedRiderIds(withPhone)
    })

    const unsubOrders = onOrdersSnapshot(setOrders)
    const unsubWallets = onWalletsSnapshot((list) => {
      const map = {}
      list.forEach((w) => { map[w.id] = w })
      setWalletsMap(map)
    })
    const unsubClearances = onCashClearancesSnapshot(setClearances)
    const unsubSos = onEmergencyAlertsSnapshot(setSosAlerts)
    const unsubPayouts = onPayoutRequestsSnapshot(setPayoutRequests)
    const unsubRentals = onVehicleRentalsSnapshot(setRentalRequests)

    return () => {
      unsubPartners()
      unsubOrders()
      unsubWallets()
      unsubClearances()
      unsubSos()
      unsubPayouts()
      unsubRentals()
    }
  }, [])

  function getPartnerCashInfo(p) {
    const wallet = walletsMap[p.id]
    const codHold = Math.max(Number(wallet?.codCollected || 0), Number(p.codCollected || 0))
    const isCashLocked = codHold >= maxCashHoldLimit || p.cashHoldLocked === true
    const pendingClearance = clearances
      .filter((c) => c.partnerId === p.id && c.status === 'PENDING_ADMIN')
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))[0] || null
    return { codHold, isCashLocked, pendingClearance }
  }

  function openClearModal(p) {
    const { codHold, pendingClearance } = getPartnerCashInfo(p)
    setClearModalRider(p)
    setClearAmount(String(pendingClearance?.amount || codHold || 0))
    setClearMode(pendingClearance?.utr ? 'UPI_DEPOSIT' : 'CASH_HANDOVER')
    setClearNotes(pendingClearance?.utr ? `Partner UTR: ${pendingClearance.utr}` : '')
  }

  async function handleConfirmClearCash(e) {
    e.preventDefault()
    if (!clearModalRider) return
    const { codHold } = getPartnerCashInfo(clearModalRider)
    const amt = parseFloat(clearAmount)
    if (isNaN(amt) || amt <= 0) {
      alert('Valid clearance amount (₹) enter karein!')
      return
    }
    setClearing(true)
    try {
      const res = await clearPartnerCashHold({
        partnerId: clearModalRider.id,
        partnerName: clearModalRider.name || 'Partner',
        amountCleared: amt,
        previousHold: codHold,
        mode: clearMode,
        notes: clearNotes,
        maxLimit: maxCashHoldLimit
      })
      setClearModalRider(null)
      alert(
        res.stillLocked
          ? `₹${res.cleared} clear ho gaya, lekin bacha hua hold ₹${res.remainingHold} abhi bhi limit ₹${maxCashHoldLimit} se upar hai (still locked).`
          : `✅ ₹${res.cleared} cash clear ho gaya! ${clearModalRider.name || 'Partner'} ki ID ab UNLOCK ho chuki hai aur naye orders receive kar sakti hai.`
      )
    } catch (err) {
      alert('Cash clear error: ' + err.message)
    } finally {
      setClearing(false)
    }
  }

  function formatPhone(phoneStr) {
    if (!phoneStr) return ''
    const clean = phoneStr.replace(/[^0-9]/g, '')
    if (clean.length === 10) return '91' + clean
    if (clean.length > 10 && clean.startsWith('91')) return clean
    return clean
  }

  function getRiderOrderStats(riderId) {
    const active = orders.find(o => o.deliveryPartnerId === riderId && ['ASSIGNED', 'AT_STORE', 'OUT_FOR_DELIVERY', 'AT_CUSTOMER'].includes(o.status))
    const completed = orders.filter(o => o.deliveryPartnerId === riderId && o.status === 'DELIVERED').length
    return { active, completed }
  }

  // WhatsApp Functions
  function handleSingleWhatsApp(p) {
    const phone = formatPhone(p.phone)
    if (!phone) { alert('Valid phone number nahi hai!'); return }
    const personalized = broadcastMsg.replace(/\{name\}/g, p.name || 'Rider')
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(personalized)}`
    window.open(url, '_blank')
  }

  const eligiblePhoneRiders = partners.filter(p => formatPhone(p.phone).length >= 10)

  function toggleSelectAll() {
    if (selectedRiderIds.length === eligiblePhoneRiders.length) {
      setSelectedRiderIds([])
    } else {
      setSelectedRiderIds(eligiblePhoneRiders.map(p => p.id))
    }
  }

  function toggleRiderSelection(id) {
    setSelectedRiderIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  // Start Bulk Queue Sender
  function startBulkQueue() {
    if (!broadcastMsg.trim()) { alert('Kripya koi message likhein!'); return }
    const targets = partners.filter(p => selectedRiderIds.includes(p.id) && formatPhone(p.phone).length >= 10)
    if (targets.length === 0) { alert('Kam se kam 1 rider select karein jiska phone number ho!'); return }
    
    setQueueList(targets)
    setQueueIndex(0)
    sendCurrentQueueItem(targets, 0)
  }

  function sendCurrentQueueItem(list, idx) {
    const target = list[idx]
    if (!target) return
    const phone = formatPhone(target.phone)
    const personalized = broadcastMsg.replace(/\{name\}/g, target.name || 'Rider')
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(personalized)}`
    window.open(url, '_blank')
  }

  function handleNextQueue() {
    const nextIdx = queueIndex + 1
    if (nextIdx < queueList.length) {
      setQueueIndex(nextIdx)
      sendCurrentQueueItem(queueList, nextIdx)
    } else {
      alert('🎉 Bulk WhatsApp Campaign complete ho gaya! Sabhi selected riders ko message bhej diya gaya.')
      setQueueIndex(null)
      setQueueList([])
    }
  }

  function handleCancelQueue() {
    setQueueIndex(null)
    setQueueList([])
  }

  // Copy All Numbers
  function copyAllNumbers() {
    const targets = partners.filter(p => selectedRiderIds.includes(p.id) && formatPhone(p.phone).length >= 10)
    const numbers = targets.map(p => formatPhone(p.phone)).join(', ')
    if (!numbers) { alert('Koi valid numbers nahi mile'); return }
    navigator.clipboard.writeText(numbers)
    alert(`✅ ${targets.length} Rider phone numbers clipboard par copy ho gaye!`)
  }

  // Export CSV
  function exportCSV() {
    const targets = partners.filter(p => selectedRiderIds.includes(p.id) && formatPhone(p.phone).length >= 10)
    if (targets.length === 0) { alert('Koi riders select nahi hain'); return }
    let csv = 'Name,MobileNumber,Vehicle,Status\n'
    targets.forEach(p => {
      csv += `"${(p.name || 'Rider').replace(/"/g, '""')}","${formatPhone(p.phone)}","${p.vehicleType || 'Bike'}","${p.status || 'OFFLINE'}"\n`
    })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `FreshTokry_Riders_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  const filteredPartners = partners.filter((p) => {
    const matchesSearch = !search || (p.name || '').toLowerCase().includes(search.toLowerCase()) || (p.phone || '').includes(search)
    const { isCashLocked, pendingClearance } = getPartnerCashInfo(p)
    const matchesStatus =
      filter === 'ALL'
        ? true
        : filter === 'CASH_LOCKED'
          ? isCashLocked
          : filter === 'PENDING_CLEARANCE'
            ? Boolean(pendingClearance)
            : p.status === filter
    return matchesSearch && matchesStatus
  })

  const mapLat = selectedRider?.lat || 19.076
  const mapLng = selectedRider?.lng || 72.877

  const onlineCount = partners.filter(p => p.status === 'AVAILABLE').length
  const onDeliveryCount = partners.filter(p => p.status === 'ON_DELIVERY').length
  const breakCount = partners.filter(p => p.status === 'BREAK').length
  const offlineCount = partners.filter(p => p.status === 'OFFLINE' || !p.status).length
  const pendingCount = partners.filter(p => p.status === 'PENDING_APPROVAL').length
  const blockedCount = partners.filter(p => p.status === 'BLOCKED').length
  const cashLockedCount = partners.filter(p => getPartnerCashInfo(p).isCashLocked).length
  const pendingClearanceCount = partners.filter(p => Boolean(getPartnerCashInfo(p).pendingClearance)).length
  const totalCashHold = partners.reduce((sum, p) => sum + getPartnerCashInfo(p).codHold, 0)
  const activeSosAlerts = sosAlerts.filter(a => a.status === 'ACTIVE')
  const pendingPayouts = payoutRequests.filter(p => p.status === 'REQUESTED')
  const pendingRentals = rentalRequests.filter(r => r.status === 'PENDING_ADMIN')
  const pendingPartners = partners.filter(p => p.status === 'PENDING_APPROVAL' || (!p.approved && p.status !== 'REJECTED' && p.status !== 'BLOCKED' && (p.kyc?.feePaid || p.paymentProofSubmitted)))

  const handleCreateManualRider = async (e) => {
    e.preventDefault()
    if (!newPartnerForm.name.trim()) { alert('Rider Name zaroori hai!'); return }
    const cleanPh = newPartnerForm.phone.replace(/[^0-9]/g, '')
    if (cleanPh.length < 10) { alert('Valid 10-digit mobile number dalein!'); return }
    try {
      setSavingNewPartner(true)
      await createManualPartner(newPartnerForm)
      alert(`✅ Delivery Partner "${newPartnerForm.name}" successfully add aur ACTIVE ho gaya hai! Ab ye Rider App me login karke deliver kar sakte hain.`)
      setShowAddPartnerModal(false)
      setNewPartnerForm({ name: '', phone: '', email: '', vehicleType: 'bike', depositReceived: 500 })
    } catch (err) {
      alert('Error creating partner: ' + err.message)
    } finally {
      setSavingNewPartner(false)
    }
  }

  const handleToggleApprovalMode = async (newMode) => {
    try {
      setTogglingApproval(true)
      setApprovalMode(newMode)
      await setPartnerApprovalMode(newMode)
    } catch (e) {
      alert('Error updating approval mode: ' + e.message)
    } finally {
      setTogglingApproval(false)
    }
  }

  const handleApprovePartner = async (partner) => {
    try {
      await updatePartnerStatus(partner.id, 'OFFLINE')
      window.alert(`✅ Partner "${partner.name || 'Rider'}" ID has been APPROVED & ACTIVATED! The partner app has unlocked.`)
      if (kycModalPartner?.id === partner.id) setKycModalPartner(null)
    } catch (e) {
      window.alert('Error approving partner: ' + e.message)
    }
  }

  const handleRejectPartner = async (partner) => {
    const reason = window.prompt(`Partner "${partner.name || 'Rider'}" application reject karni hai? Reason dalein (optional):`)
    if (reason === null) return
    try {
      await updatePartnerStatus(partner.id, 'REJECTED')
      window.alert('Partner application rejected.')
      if (kycModalPartner?.id === partner.id) setKycModalPartner(null)
    } catch (e) {
      window.alert('Error rejecting partner: ' + e.message)
    }
  }

  const handleVerifyPaymentProof = async (partner, approved) => {
    if (!partner?.id) return
    let notes = ''
    if (!approved) {
      notes = window.prompt(`Partner "${partner.name || 'Rider'}" ka UTR payment proof reject karne ka reason likhein (e.g. Bank statement me payment nahi mili / UTR invalid):`)
      if (notes === null) return
    } else {
      const u = partner.kyc?.paymentProof?.utrNumber || partner.kyc?.utrNumber || 'N/A'
      const ok = window.confirm(`Confirm verify ₹500 payment for partner "${partner.name || 'Rider'}" (UTR: ${u}) aur ID approve karein?`)
      if (!ok) return
    }
    try {
      await verifyPartnerPaymentProof(partner.id, { approved, notes })
      if (approved) {
        window.alert(`✅ Partner "${partner.name || 'Rider'}" ID has been VERIFIED & ACTIVATED! Partner app has unlocked.`)
      } else {
        window.alert(`Payment proof rejected. Partner will be notified to resubmit.`)
      }
      if (kycModalPartner?.id === partner.id) setKycModalPartner(null)
    } catch (e) {
      window.alert('Error verifying payment proof: ' + e.message)
    }
  }

  const handleDeductWeeklySecurity = async (partner) => {
    if (!partner?.id) return
    const kyc = partner.kyc || {}
    const deductions = kyc.securityDeductions || {}
    const currentCompleted = Number(deductions.completedInstallments || ((deductions.deductedAmount || 0) >= 1000 ? 2 : (deductions.deductedAmount || 0) >= 500 ? 1 : 0))
    const nextWeek = Math.min(2, currentCompleted + 1)
    const ok = window.confirm(`Partner ${partner.name || 'Rider'} ke weekly payout se ₹500 security deposit (Week ${nextWeek} of 2) deduct karein?`)
    if (!ok) return
    try {
      await deductWeeklySecurityInstallment(partner.id, 500)
      window.alert(`✅ ₹500 successfully deducted for Week ${nextWeek} security deposit installment!`)
    } catch (err) {
      window.alert('Error: ' + err.message)
    }
  }

  if (loading) return <div className="text-center py-10 text-ink/50">Loading riders fleet management...</div>

  return (
    <div className="space-y-4">
      {/* LIVE RIDER SOS EMERGENCY BANNER */}
      {activeSosAlerts.length > 0 && (
        <div className="bg-red-600 text-white rounded-2xl p-4 shadow-lg border-2 border-red-300 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm flex items-center gap-2">
              <span className="animate-ping">🚨</span> LIVE RIDER SOS EMERGENCY ({activeSosAlerts.length})
            </h3>
            <span className="text-[10px] font-bold bg-black/25 px-2 py-0.5 rounded-full">Immediate Action Required</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {activeSosAlerts.map((al) => (
              <div key={al.id} className="bg-white text-ink rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-black text-red-700">{al.partnerName} ({al.partnerPhone || '—'})</p>
                  <p className="text-[10px] text-ink/60">{al.note}</p>
                  {al.lat && al.lng && (
                    <a
                      href={`https://maps.google.com/?q=${al.lat},${al.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] font-bold text-blue-600 underline"
                    >
                      📍 Open Rider GPS ({al.lat.toFixed(4)}, {al.lng.toFixed(4)})
                    </a>
                  )}
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  {al.partnerPhone && (
                    <a href={`tel:${al.partnerPhone}`} className="bg-emerald-600 text-white font-bold px-2.5 py-1 rounded text-[10px] text-center">
                      📞 Call
                    </a>
                  )}
                  <button
                    onClick={() => resolveEmergencyAlert(al.id)}
                    className="bg-slate-800 text-white font-bold px-2.5 py-1 rounded text-[10px]"
                  >
                    ✓ Resolve SOS
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 🚨 NEW DELIVERY PARTNER KYC SUBMITTED BANNER */}
      {pendingPartners.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white rounded-2xl p-4 shadow-lg border-2 border-amber-300 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/20">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl animate-bounce">🚨</span>
              <div>
                <h3 className="font-black text-sm md:text-base flex items-center gap-2">
                  NEW DELIVERY PARTNER KYC SUBMITTED ({pendingPartners.length} Awaiting Verification)
                </h3>
                <p className="text-xs text-amber-100">
                  New rider ne ₹500 security deposit pay karke documents upload kiye hain. Review karke ID approve/reject karein.
                </p>
              </div>
            </div>
            <span className="bg-black/30 text-amber-100 text-[11px] font-black px-3 py-1 rounded-full border border-amber-200/40">
              {approvalMode === 'MANUAL' ? '🛡️ Manual Verification Active' : '⚡ Auto-Approve Mode'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingPartners.map(p => (
              <div key={p.id} className="bg-white text-ink rounded-xl p-3.5 shadow-sm border border-amber-200 flex flex-col justify-between gap-2.5 text-xs">
                <div>
                  <div className="flex items-center justify-between">
                    <p className="font-black text-sm text-ink">{p.name || 'New Rider'}</p>
                    <span className="bg-emerald-100 text-emerald-800 font-extrabold text-[10px] px-2 py-0.5 rounded-full border border-emerald-300">
                      ✓ ₹500 Deposit
                    </span>
                  </div>
                  <p className="text-[11px] text-ink/70 mt-0.5">📞 {p.phone || 'No phone'} • ✉️ {p.email || '—'}</p>
                  
                  {/* UTR & Payment Proof Highlights */}
                  {p.kyc?.paymentProof?.utrNumber || p.kyc?.utrNumber ? (
                    <div className="mt-2 bg-emerald-50 border border-emerald-300 p-2.5 rounded-lg text-[10px] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-950 flex items-center gap-1">
                          <span>💳</span> UTR: <span className="font-mono font-black select-all">{p.kyc?.paymentProof?.utrNumber || p.kyc?.utrNumber}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const u = p.kyc?.paymentProof?.utrNumber || p.kyc?.utrNumber
                            navigator.clipboard.writeText(u)
                            alert('UTR copied: ' + u)
                          }}
                          className="text-[9px] bg-white border border-emerald-300 px-1.5 py-0.5 rounded font-bold text-emerald-800 hover:bg-emerald-100 shadow-2xs"
                        >
                          📋 Copy
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-ink/70">
                        <span>App: <strong>{p.kyc?.paymentProof?.paymentApp || 'UPI App'}</strong></span>
                        {p.kyc?.paymentProof?.screenshot && (
                          <button
                            type="button"
                            onClick={() => setKycModalPartner(p)}
                            className="text-blue-600 font-bold underline flex items-center gap-0.5"
                          >
                            🖼️ View Receipt
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 text-[10px] text-amber-800 font-semibold bg-amber-50 p-2 rounded-lg border border-amber-200">
                      ⏳ ₹500 Deposit marked (No UTR submitted yet)
                    </div>
                  )}

                  <div className="mt-2 bg-slate-50 p-2.5 rounded-lg border border-ink/10 space-y-1 text-[10px]">
                    <div className="flex justify-between">
                      <span className="text-ink/60">Aadhaar:</span>
                      <span className="font-mono font-bold text-ink">
                        {p.kyc?.aadhar || '—'} {p.kyc?.digilockerVerified ? '(DigiLocker ✓)' : ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink/60">PAN:</span>
                      <span className="font-mono font-bold text-ink">{p.kyc?.pan || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink/60">Uniform Kit:</span>
                      <span className="font-bold text-forest">2 T-Shirts + 1 Bag</span>
                    </div>
                    <div className="flex justify-between text-ink/60">
                      <span>Submitted:</span>
                      <span>{p.updatedAt?.seconds ? new Date(p.updatedAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-ink/10">
                  <button
                    type="button"
                    onClick={() => setKycModalPartner(p)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-ink font-bold py-2 px-2 rounded-lg text-[11px] flex items-center justify-center gap-1 border border-ink/10 transition-colors"
                  >
                    <span>🔍</span> Docs {p.kyc?.paymentProof?.screenshot ? '& Receipt' : ''}
                  </button>
                  {p.kyc?.paymentProof?.utrNumber || p.kyc?.utrNumber ? (
                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentProof(p, true)}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-2 px-2 rounded-lg text-[11px] flex items-center justify-center gap-1 shadow-xs transition-colors"
                    >
                      <span>✓</span> Verify & Approve
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleApprovePartner(p)}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-2 px-2 rounded-lg text-[11px] flex items-center justify-center gap-1 shadow-xs transition-colors"
                    >
                      <span>✓</span> Approve ID
                    </button>
                  )}
                  {p.kyc?.paymentProof?.utrNumber || p.kyc?.utrNumber ? (
                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentProof(p, false)}
                      className="bg-red-50 hover:bg-red-100 text-red-700 font-bold py-2 px-2 rounded-lg text-[11px] border border-red-200 transition-colors"
                      title="Reject UTR"
                    >
                      ✕ Reject UTR
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRejectPartner(p)}
                      className="bg-red-50 hover:bg-red-100 text-red-700 font-bold py-2 px-2 rounded-lg text-[11px] border border-red-200 transition-colors"
                      title="Reject Application"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ⚡ PARTNER APPROVAL MODE LIVE TOGGLE BAR */}
      <div className="bg-white rounded-xl border border-ink/10 p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl">⚡</span>
          <div>
            <h3 className="font-bold text-xs text-ink flex items-center gap-2">
              Delivery Partner Onboarding Approval Mode
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                approvalMode === 'AUTO' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'
              }`}>
                {approvalMode === 'AUTO' ? '🟢 AUTO-APPROVE ACTIVE' : '🟠 MANUAL VERIFICATION REQUIRED'}
              </span>
            </h3>
            <p className="text-[10px] text-ink/50 mt-0.5">
              {approvalMode === 'AUTO' 
                ? 'Naya rider ₹500 security deposit pay karte hi turant AUTO-APPROVED ho jata hai aur seedhe delivery shuru kar sakta hai.' 
                : 'Naya rider ₹500 pay karne ke baad Under Review rahega jab tak Admin yahan se KYC verify karke Approve na kare.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddPartnerModal(true)}
            className="bg-forest hover:bg-forest-light text-cream font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
          >
            <span>➕</span> Add / Activate Rider
          </button>

          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-ink/10">
            <button
              type="button"
              disabled={togglingApproval}
              onClick={() => handleToggleApprovalMode('AUTO')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                approvalMode === 'AUTO'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              <span>🟢</span> Auto-Approve (Instant)
            </button>
            <button
              type="button"
              disabled={togglingApproval}
              onClick={() => handleToggleApprovalMode('MANUAL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                approvalMode === 'MANUAL'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              <span>🟠</span> Manual Approval
            </button>
          </div>
        </div>
      </div>

      {/* Fleet Analytics Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-ink/50 font-bold uppercase">Total Fleet Size</p>
          <p className="text-xl font-bold text-ink mt-0.5">{partners.length} Riders</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-green-200 shadow-sm">
          <p className="text-xs text-green-700 font-bold uppercase">🟢 Online & Ready</p>
          <p className="text-xl font-bold text-green-700 mt-0.5">{onlineCount}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-purple-200 shadow-sm">
          <p className="text-xs text-purple-700 font-bold uppercase">🟣 On Active Duty</p>
          <p className="text-xl font-bold text-purple-700 mt-0.5">{onDeliveryCount}</p>
        </div>
        <div className={`p-3.5 rounded-xl border shadow-sm ${cashLockedCount > 0 ? 'bg-red-50 border-red-300' : 'bg-white border-amber-200'}`}>
          <p className={`text-xs font-bold uppercase ${cashLockedCount > 0 ? 'text-red-700' : 'text-amber-700'}`}>
            💵 Total Cash Hold (Max ₹{maxCashHoldLimit})
          </p>
          <p className={`text-xl font-bold mt-0.5 ${cashLockedCount > 0 ? 'text-red-700' : 'text-amber-800'}`}>
            ₹{totalCashHold.toFixed(0)}
          </p>
          <p className="text-[10px] font-bold text-red-600 mt-0.5">
            🔒 {cashLockedCount} Locked • 📩 {pendingClearanceCount} Clear Req
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-emerald-200 shadow-sm">
          <p className="text-xs text-emerald-700 font-bold uppercase">💬 WhatsApp Ready</p>
          <p className="text-xl font-bold text-emerald-700 mt-0.5">{eligiblePhoneRiders.length}</p>
        </div>
      </div>

      {/* Pending Payout Withdrawals & EV Rental Requests */}
      {(pendingPayouts.length > 0 || pendingRentals.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pendingPayouts.length > 0 && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2">
              <h3 className="text-xs font-black text-emerald-900">💸 Pending Rider Payout Withdrawals ({pendingPayouts.length})</h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {pendingPayouts.map((pr) => {
                  const partner = partners.find(p => p.id === pr.partnerId)
                  const secRemaining = Math.max(0, Number(partner?.kyc?.securityDeductions?.remainingAmount ?? (1000 - Number(partner?.kyc?.securityDeductions?.deductedAmount || 0))))
                  const hasDueSec = partner?.kyc?.feePaid && secRemaining > 0
                  return (
                    <div key={pr.id} className="bg-white rounded-lg p-2.5 border border-emerald-100 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-ink">{pr.partnerName} • ₹{pr.amount}</p>
                        <p className="text-[10px] text-ink/60 truncate">{pr.destination}</p>
                        {hasDueSec && (
                          <span className="inline-block text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded mt-0.5">
                            ⚠️ Kit Sec Due: ₹500 (Rem: ₹{secRemaining})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {hasDueSec && (
                          <button
                            type="button"
                            onClick={() => handleDeductWeeklySecurity(partner)}
                            className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold px-2 py-1 rounded-lg"
                            title="Deduct ₹500 weekly security deposit installment"
                          >
                            ✂️ Deduct ₹500
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSettlePartner(partner || { id: pr.partnerId, name: pr.partnerName, phone: pr.partnerPhone })
                            setSettlePayoutReq(pr)
                          }}
                          className="bg-forest text-cream text-[10px] font-bold px-2.5 py-1 rounded-lg shrink-0 shadow-2xs hover:opacity-95"
                        >
                          💳 Settle Bank / UPI →
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {pendingRentals.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2">
              <h3 className="text-xs font-black text-amber-950">⚡ EV / Bike Rental Requests ({pendingRentals.length})</h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {pendingRentals.map((req) => (
                  <div key={req.id} className="bg-white rounded-lg p-2.5 border border-amber-100 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{req.partnerName} • {req.planTitle}</p>
                      <p className="text-[10px] text-ink/60">Hub: {req.preferredHub} • ₹{req.weeklyRent}/wk</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        onClick={() => updateVehicleRentalStatus(req.id, 'APPROVED')}
                        className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-1 rounded"
                      >
                        ✓ Approve
                      </button>
                      <button
                        onClick={() => updateVehicleRentalStatus(req.id, 'REJECTED')}
                        className="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-1 rounded"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
        <div>
          <h2 className="text-xl font-bold">Riders Fleet & GPS Control Center</h2>
          <p className="text-xs text-ink/50">Live tracking, duty management & bulk WhatsApp notifications</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowBroadcast(!showBroadcast)}
            className="bg-green-600 hover:bg-green-700 text-white text-xs px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <span>💬</span> {showBroadcast ? 'Hide WhatsApp Panel' : 'Bulk WhatsApp to Riders'}
          </button>
          <span className="text-xs font-bold text-green-700 bg-green-100 px-3 py-1 rounded-full flex items-center gap-1 animate-pulse">
            🔴 Live GPS Stream
          </span>
        </div>
      </div>

      {/* 🚀 BULK WHATSAPP CAMPAIGN PANEL FOR RIDERS */}
      {showBroadcast && (
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-300 rounded-2xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-bold text-green-900 text-base flex items-center gap-2">
                <span>🚴</span> Riders Bulk WhatsApp Broadcast
              </h3>
              <p className="text-xs text-green-700 mt-0.5">
                Sabhi delivery riders ko urgent duty alerts, incentive updates ya notices bhejein. <span className="font-bold">{'{name}'}</span> rider ke real name se replace hoga.
              </p>
            </div>
            <span className="bg-green-200 text-green-900 text-xs font-bold px-3 py-1 rounded-full">
              🎯 {selectedRiderIds.length} Riders Selected
            </span>
          </div>

          <div>
            <label className="text-xs font-bold text-green-800 block mb-1">Rider Alert Message:</label>
            <textarea
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              placeholder="Type notification for riders..."
              className="w-full border border-green-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-green-500 bg-white shadow-inner"
              rows={3}
            />
            <p className="text-[11px] text-green-700 mt-1">
              Tip: Use <code className="bg-green-100 px-1 py-0.5 rounded font-mono font-bold text-green-800">{'{name}'}</code> to personalize each message with rider's name.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-green-200">
            <button
              onClick={startBulkQueue}
              className="bg-green-600 hover:bg-green-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm shadow-md flex items-center gap-2 transition-transform active:scale-95"
            >
              <span>🚀</span> Start WhatsApp Broadcast ({selectedRiderIds.length})
            </button>
            <button
              onClick={copyAllNumbers}
              className="bg-white hover:bg-green-50 text-green-800 border border-green-400 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
            >
              <span>📋</span> Copy Numbers
            </button>
            <button
              onClick={exportCSV}
              className="bg-white hover:bg-green-50 text-green-800 border border-green-400 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
            >
              <span>📥</span> Export CSV
            </button>
            <button
              onClick={toggleSelectAll}
              className="text-green-800 underline text-xs font-bold ml-auto px-2 py-1"
            >
              {selectedRiderIds.length === eligiblePhoneRiders.length ? 'Deselect All' : `Select All (${eligiblePhoneRiders.length})`}
            </button>
          </div>
        </div>
      )}

      {/* 🚀 QUEUE MODAL FOR RIDERS */}
      {queueIndex !== null && queueList.length > 0 && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-green-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-base text-ink flex items-center gap-2">
                <span>🚴</span> Messaging Rider ({queueIndex + 1} of {queueList.length})
              </h3>
              <button onClick={handleCancelQueue} className="text-gray-400 hover:text-ink text-sm font-bold">✕</button>
            </div>

            <div className="bg-green-50 rounded-xl p-4 border border-green-200">
              <p className="text-xs text-green-700 font-semibold uppercase">Currently Sending To:</p>
              <p className="text-lg font-bold text-green-950 mt-1">{queueList[queueIndex]?.name || 'Rider'}</p>
              <p className="text-sm font-mono text-green-800 font-bold">📞 {queueList[queueIndex]?.phone}</p>
              <span className={`inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${STATUS_COLOR[queueList[queueIndex]?.status] || 'bg-slate-200'}`}>
                {queueList[queueIndex]?.status || 'OFFLINE'}
              </span>
            </div>

            <div>
              <div className="flex justify-between text-xs text-ink/60 mb-1">
                <span>Progress:</span>
                <span className="font-bold">{Math.round(((queueIndex + 1) / queueList.length) * 100)}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div 
                  className="bg-green-600 h-2.5 rounded-full transition-all duration-300" 
                  style={{ width: `${((queueIndex + 1) / queueList.length) * 100}%` }}
                />
              </div>
            </div>

            <p className="text-xs text-ink/60 bg-slate-50 p-2.5 rounded-lg border text-center">
              WhatsApp chat tab open ho chuka hai. Send dabane ke baad <strong>"Next Rider ➔"</strong> click karein.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleNextQueue}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-3 rounded-xl text-sm shadow-md transition-colors"
              >
                {queueIndex + 1 < queueList.length ? 'Send Next Rider ➔' : 'Done & Finish 🎉'}
              </button>
              <button
                onClick={handleCancelQueue}
                className="px-4 py-3 border border-ink/20 text-ink/70 font-bold rounded-xl text-xs hover:bg-slate-50"
              >
                Stop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Live Google Map showing Selected Rider */}
      <div className="bg-white rounded-xl border border-ink/10 p-4 shadow-sm space-y-2">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              🗺️ Live Rider Map — <span className="text-forest font-bold">{selectedRider?.name || 'Selected Rider'}</span>
              {selectedRider?.status && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_COLOR[selectedRider.status]}`}>
                  {selectedRider.status}
                </span>
              )}
            </h3>
            {selectedRider?.phone && (
              <div className="flex gap-3 text-xs text-ink/60 mt-0.5">
                <span>📞 Phone: <a href={`tel:${selectedRider.phone}`} className="font-semibold text-forest underline">{selectedRider.phone}</a></span>
                <span>💬 WhatsApp: <a href={`https://wa.me/${formatPhone(selectedRider.phone)}`} target="_blank" rel="noreferrer" className="font-semibold text-green-700 underline">Send Message</a></span>
              </div>
            )}
          </div>

          {selectedRider?.lat && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${mapLat},${mapLng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-blue-600 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg shadow-sm hover:bg-blue-700 flex items-center gap-1"
            >
              Open in Google Maps App ↗
            </a>
          )}
        </div>

        <div className="w-full h-72 rounded-xl overflow-hidden border border-ink/10 bg-slate-100 relative shadow-inner">
          <iframe
            title="Selected Rider Live Google Map"
            width="100%"
            height="100%"
            style={{ border: 0 }}
            loading="lazy"
            allowFullScreen
            src={`https://maps.google.com/maps?q=${mapLat},${mapLng}&z=16&output=embed`}
          />
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-3 rounded-xl border border-ink/10 flex flex-col md:flex-row gap-3 justify-between items-center shadow-sm flex-wrap">
        <input
          placeholder="🔍 Search rider by name or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-ink/20 rounded-lg px-3 py-1.5 text-xs w-full md:w-64"
        />

        <div className="flex gap-2 w-full md:w-auto flex-wrap">
          <button onClick={() => setFilter('ALL')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'ALL' ? 'bg-forest text-cream' : 'bg-white border text-ink/70'}`}>All ({partners.length})</button>
          <button onClick={() => setFilter('AVAILABLE')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'AVAILABLE' ? 'bg-green-600 text-white' : 'bg-white border text-green-700'}`}>🟢 Online ({onlineCount})</button>
          <button onClick={() => setFilter('ON_DELIVERY')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'ON_DELIVERY' ? 'bg-purple-600 text-white' : 'bg-white border text-purple-700'}`}>🟣 On Duty ({onDeliveryCount})</button>
          <button onClick={() => setFilter('BREAK')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'BREAK' ? 'bg-yellow-600 text-white' : 'bg-white border text-yellow-700'}`}>☕ Break ({breakCount})</button>
          <button onClick={() => setFilter('OFFLINE')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'OFFLINE' ? 'bg-slate-700 text-white' : 'bg-white border text-slate-600'}`}>⚪ Offline ({offlineCount})</button>
          <button onClick={() => setFilter('PENDING_APPROVAL')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'PENDING_APPROVAL' ? 'bg-orange-600 text-white' : 'bg-white border text-orange-700'}`}>⏳ Pending ({pendingCount})</button>
          <button onClick={() => setFilter('CASH_LOCKED')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'CASH_LOCKED' ? 'bg-red-600 text-white' : 'bg-white border border-red-300 text-red-700'}`}>🔒 Cash Locked ({cashLockedCount})</button>
          <button onClick={() => setFilter('PENDING_CLEARANCE')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'PENDING_CLEARANCE' ? 'bg-amber-600 text-white' : 'bg-white border border-amber-300 text-amber-700'}`}>📩 Clear Req ({pendingClearanceCount})</button>
          <button onClick={() => setFilter('BLOCKED')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${filter === 'BLOCKED' ? 'bg-red-700 text-white' : 'bg-white border text-red-700'}`}>🚫 Blocked ({blockedCount})</button>
        </div>
      </div>

      {/* Riders Table */}
      <div className="bg-white rounded-xl border border-ink/10 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left">
            <tr>
              <th className="p-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={selectedRiderIds.length > 0 && selectedRiderIds.length === eligiblePhoneRiders.length}
                  onChange={toggleSelectAll}
                  className="rounded accent-forest cursor-pointer"
                  title="Select / Deselect all riders for WhatsApp"
                />
              </th>
              <th className="p-3">Rider Name & Vehicle</th>
              <th className="p-3">Contact & Chat</th>
              <th className="p-3">Duty Status</th>
              <th className="p-3">Cash Hold (Limit ₹{maxCashHoldLimit})</th>
              <th className="p-3">Completed Deliveries</th>
              <th className="p-3">Live GPS Location</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filteredPartners.map((p) => {
              const isSelected = selectedRider?.id === p.id
              const isChecked = selectedRiderIds.includes(p.id)
              const hasPhone = formatPhone(p.phone).length >= 10
              const { active, completed } = getRiderOrderStats(p.id)
              const { codHold, isCashLocked, pendingClearance } = getPartnerCashInfo(p)
              const holdPercent = Math.min(100, Math.round((codHold / Math.max(1, maxCashHoldLimit)) * 100))

              return (
                <tr key={p.id} className={isSelected ? 'bg-forest/5' : isChecked ? 'bg-green-50/20' : 'hover:bg-slate-50'}>
                  <td className="p-3 text-center">
                    {hasPhone ? (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleRiderSelection(p.id)}
                        className="rounded accent-forest cursor-pointer"
                      />
                    ) : (
                      <span className="text-gray-300 text-xs">✕</span>
                    )}
                  </td>
                  <td className="p-3">
                    <p className="font-bold text-ink">{p.name || 'Rider'}</p>
                    <p className="text-[10px] text-ink/50 uppercase font-mono">Vehicle: {p.vehicleType || 'Bike'}</p>
                    {p.kyc && (
                      <div className="mt-1 text-[10px] bg-slate-100 p-1.5 rounded inline-block text-ink/70 border border-ink/10">
                        <span className="block font-semibold">Aadhar: {p.kyc.aadhar}</span>
                        <span className="block font-semibold">PAN: {p.kyc.pan}</span>
                        {p.kyc.feePaid && (
                          <div className="mt-1 pt-1 border-t border-ink/10 space-y-0.5">
                            <span className="block font-bold text-emerald-800">
                              Security: ₹{p.kyc.securityDepositPaid || (p.kyc.feePaid ? 500 : 0)} Paid (KYC)
                            </span>
                            <span className="block text-[9px] text-ink/70 font-semibold">
                              Weekly Deductions: ₹{p.kyc.securityDeductions?.deductedAmount || 0} / ₹{p.kyc.securityDeductions?.remainingAmount !== undefined ? ((p.kyc.securityDeductions?.deductedAmount || 0) + (p.kyc.securityDeductions?.remainingAmount || 0)) : 1000} ({(p.kyc.securityDeductions?.completedInstallments || ((p.kyc.securityDeductions?.deductedAmount || 0) >= 1000 ? 2 : (p.kyc.securityDeductions?.deductedAmount || 0) >= 500 ? 1 : 0))}/2 wks)
                            </span>
                            {(p.kyc.securityDeductions?.remainingAmount ?? (1000 - (p.kyc.securityDeductions?.deductedAmount || 0))) > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleDeductWeeklySecurity(p)}
                                className="mt-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[9px] px-2 py-0.5 rounded shadow-2xs flex items-center gap-1 transition-colors"
                              >
                                <span>✂️</span> Deduct Wk Payout (₹500)
                              </button>
                            ) : (
                              <span className="inline-block mt-0.5 text-[9px] text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.5 rounded">
                                ✓ ₹1500 Full Settled
                              </span>
                            )}
                          </div>
                        )}

                        {/* UTR & Payment Proof Highlights in Table */}
                        {(p.kyc.paymentProof?.utrNumber || p.kyc.utrNumber) && (
                          <div className="mt-1.5 bg-emerald-50 border border-emerald-300 p-1.5 rounded-lg text-[10px] space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-emerald-950 flex items-center gap-1">
                                <span>💳</span> UTR: <span className="font-mono font-black">{p.kyc.paymentProof?.utrNumber || p.kyc.utrNumber}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const u = p.kyc.paymentProof?.utrNumber || p.kyc.utrNumber
                                  navigator.clipboard.writeText(u)
                                  alert('UTR copied: ' + u)
                                }}
                                className="text-[9px] bg-white border border-emerald-300 px-1 py-0.2 rounded font-bold text-emerald-800"
                                title="Copy UTR"
                              >
                                📋
                              </button>
                            </div>
                            <div className="flex items-center justify-between text-[9px] text-ink/70">
                              <span>App: <strong>{p.kyc.paymentProof?.paymentApp || 'UPI'}</strong></span>
                              {p.kyc.paymentProof?.screenshot && (
                                <button
                                  type="button"
                                  onClick={() => setKycModalPartner(p)}
                                  className="text-blue-600 font-bold underline"
                                >
                                  🖼️ View Receipt
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {p.kyc.documents && (
                          <div className="mt-1 border-t border-ink/10 pt-1 flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => setKycModalPartner(p)}
                              className="text-[9px] font-bold text-forest bg-forest/10 hover:bg-forest hover:text-cream px-1.5 py-0.5 rounded border border-forest/20 flex items-center gap-1 transition-colors"
                            >
                              🔍 View Photos ({Object.keys(p.kyc.documents).length})
                            </button>
                            {Object.entries(p.kyc.documents).map(([key, url]) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setKycModalPartner(p)}
                                className="text-[9px] bg-white border border-ink/20 px-1 py-0.5 rounded text-blue-600 hover:underline"
                              >
                                📎 {key}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="p-3 text-xs">
                    {p.phone ? (
                      <div className="flex items-center gap-2">
                        <a href={`tel:${p.phone}`} className="font-bold text-forest hover:underline">📞 Call</a>
                        <button onClick={() => handleSingleWhatsApp(p)} className="font-bold text-green-700 hover:underline flex items-center gap-1">
                          💬 WhatsApp
                        </button>
                      </div>
                    ) : (
                      <span className="text-ink/40">—</span>
                    )}
                  </td>

                  <td className="p-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${STATUS_COLOR[p.status] || 'bg-slate-100 text-slate-700'}`}>
                      {p.status?.replaceAll('_', ' ') || 'OFFLINE'}
                    </span>
                    {active && (
                      <p className="text-[10px] text-purple-700 font-bold mt-1">
                        Active Order: #{active.id.slice(0, 6)}
                      </p>
                    )}
                    <div className="flex flex-col gap-1 mt-2">
                      {p.status === 'PENDING_APPROVAL' && (
                        <div className="bg-amber-50 p-1.5 rounded-lg border border-amber-200 space-y-1 mb-1">
                          <span className="text-[9px] font-black text-amber-800 uppercase block">Pending Review</span>
                          <button onClick={() => setKycModalPartner(p)} className="w-full text-[10px] bg-white hover:bg-slate-100 text-ink border border-ink/15 px-2 py-1 rounded font-bold">🔍 View KYC Docs</button>
                          {p.kyc?.paymentProof?.utrNumber || p.kyc?.utrNumber ? (
                            <button onClick={() => handleVerifyPaymentProof(p, true)} className="w-full text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded font-bold shadow-2xs">✓ Verify UTR & Approve</button>
                          ) : (
                            <button onClick={() => handleApprovePartner(p)} className="w-full text-[10px] bg-green-600 hover:bg-green-700 text-white px-2 py-1 rounded font-bold shadow-2xs">✓ Approve Partner</button>
                          )}
                          <button onClick={() => p.kyc?.paymentProof?.utrNumber ? handleVerifyPaymentProof(p, false) : handleRejectPartner(p)} className="w-full text-[10px] bg-red-100 hover:bg-red-200 text-red-700 px-2 py-1 rounded font-bold">✕ Reject</button>
                        </div>
                      )}
                      {p.status === 'BLOCKED' ? (
                        <button onClick={() => { if(window.confirm(`Unblock ${p.name || 'this partner'}?`)) updatePartnerStatus(p.id, 'OFFLINE') }} className="text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded font-bold text-left w-fit shadow-xs">🟢 Unblock Partner</button>
                      ) : (
                        <button onClick={() => { if(window.confirm(`Are you sure you want to BLOCK ${p.name || 'this partner'}? They will be locked out immediately.`)) updatePartnerStatus(p.id, 'BLOCKED') }} className="text-[10px] bg-red-50 hover:bg-red-600 hover:text-white text-red-700 border border-red-200 px-2 py-1 rounded font-bold text-left w-fit transition-colors">🚫 Block Partner</button>
                      )}
                      <button
                        onClick={() => togglePartnerKitDispatched(p.id, !p.kitDispatched)}
                        className={`text-[10px] px-2 py-1 rounded font-bold text-left w-fit border ${p.kitDispatched ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}
                      >
                        {p.kitDispatched ? '🎒 Kit Given ✓' : '🎒 Mark Kit Given'}
                      </button>
                      <button
                        onClick={() => {
                          setSettlePartner(p)
                          setSettlePayoutReq(null)
                        }}
                        className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-1 rounded font-bold text-left w-fit transition-colors"
                      >
                        💸 Settle (Bank / UPI)
                      </button>
                      <button onClick={() => { if(window.confirm('Delete this partner permanently?')) deletePartner(p.id) }} className="text-[10px] bg-slate-200 hover:bg-red-100 hover:text-red-700 text-slate-700 px-2 py-1 rounded font-bold text-left w-fit">🗑️ Delete Partner</button>
                    </div>
                  </td>

                  <td className="p-3 min-w-[180px]">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-black text-sm ${isCashLocked ? 'text-red-700' : codHold > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                          ₹{codHold.toFixed(0)} <span className="text-[10px] font-semibold text-ink/50">/ ₹{maxCashHoldLimit}</span>
                        </span>
                        {isCashLocked && (
                          <span className="text-[10px] font-black bg-red-600 text-white px-2 py-0.5 rounded-full animate-pulse">
                            🔒 LOCKED
                          </span>
                        )}
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${isCashLocked ? 'bg-red-600' : holdPercent >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                          style={{ width: `${holdPercent}%` }}
                        />
                      </div>
                      {pendingClearance && (
                        <div className="bg-amber-50 border border-amber-300 rounded-lg px-2 py-1 text-[10px] text-amber-900">
                          <p className="font-bold">📩 Clear Request: ₹{Number(pendingClearance.amount || 0).toFixed(0)}</p>
                          {pendingClearance.utr && <p className="font-mono text-[9px]">UTR: {pendingClearance.utr}</p>}
                        </div>
                      )}
                      {(codHold > 0 || isCashLocked || pendingClearance) && (
                        <button
                          onClick={() => openClearModal(p)}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-xs w-full text-center transition-colors ${
                            isCashLocked
                              ? 'bg-forest text-cream hover:opacity-90'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          💵 Clear Cash & Unlock
                        </button>
                      )}
                    </div>
                  </td>

                  <td className="p-3 text-xs font-bold text-forest">
                    {completed} Orders Delivered
                  </td>

                  <td className="p-3 text-xs">
                    {p.lat && p.lng ? (
                      <div>
                        <p className="font-mono text-green-700 font-bold">📍 {p.lat.toFixed(4)}, {p.lng.toFixed(4)}</p>
                      </div>
                    ) : (
                      <span className="text-ink/40">No GPS fix</span>
                    )}
                  </td>

                  <td className="p-3 text-right">
                    {p.lat && p.lng && (
                      <button
                        onClick={() => setSelectedRider(p)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors ${isSelected ? 'bg-forest text-cream border-forest' : 'bg-white text-forest border-forest hover:bg-forest/10'}`}
                      >
                        {isSelected ? '✓ Viewing' : '🗺️ View Map'}
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
            {filteredPartners.length === 0 && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-ink/40">
                  No riders matching your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Cash Hold Clearance & ID Unlock Modal */}
      {clearModalRider && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmClearCash}
            className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-ink/10 space-y-4"
          >
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="text-base font-black text-ink">💵 Clear Partner Cash Hold</h3>
                <p className="text-xs text-ink/60 mt-0.5">
                  Partner: <strong>{clearModalRider.name || 'Rider'}</strong> ({clearModalRider.phone || '—'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClearModalRider(null)}
                className="text-ink/50 hover:text-ink text-lg font-bold px-2"
              >
                ✕
              </button>
            </div>

            {(() => {
              const info = getPartnerCashInfo(clearModalRider)
              return (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex justify-between items-center text-xs">
                  <div>
                    <p className="text-red-700 font-bold uppercase text-[10px]">Current Cash in Hand</p>
                    <p className="text-2xl font-black text-red-700">₹{info.codHold.toFixed(0)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-ink/60 font-semibold">Limit: ₹{maxCashHoldLimit}</p>
                    <p className={`font-bold mt-0.5 ${info.isCashLocked ? 'text-red-700' : 'text-emerald-700'}`}>
                      {info.isCashLocked ? '🔒 ID Currently LOCKED' : '🟢 ID Active'}
                    </p>
                  </div>
                </div>
              )
            })()}

            <div>
              <label className="text-xs font-bold text-ink">Received / Cleared Amount (₹)</label>
              <input
                type="number"
                required
                min="1"
                step="0.5"
                value={clearAmount}
                onChange={(e) => setClearAmount(e.target.value)}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-sm font-black text-forest mt-1"
              />
              <p className="text-[10px] text-ink/50 mt-1">
                Full cash clear hone par remaining balance &lt; ₹{maxCashHoldLimit} hote hi Partner ID automatically UNLOCK ho jayegi.
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-ink">Settlement Mode</label>
              <select
                value={clearMode}
                onChange={(e) => setClearMode(e.target.value)}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-sm font-semibold mt-1 bg-white"
              >
                <option value="CASH_HANDOVER">💵 Store Counter Cash Handover</option>
                <option value="UPI_DEPOSIT">📱 Store UPI Payment Verified</option>
                <option value="WALLET_ADJUST">⚖️ Payout Wallet Adjustment</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-ink">UTR / Verification Notes (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Cash received at store desk / UPI UTR..."
                value={clearNotes}
                onChange={(e) => setClearNotes(e.target.value)}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-sm mt-1"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClearModalRider(null)}
                className="flex-1 bg-slate-100 text-ink font-bold text-xs py-3 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={clearing}
                className="flex-1 bg-forest text-cream font-black text-xs py-3 rounded-xl shadow-md hover:opacity-95 disabled:opacity-50"
              >
                {clearing ? 'Clearing...' : '✓ Confirm Clear & Unlock ID'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Partner Settlement Modal (Bank & UPI Transfer) */}
      {settlePartner && (
        <PartnerSettlementModal
          partner={settlePartner}
          payoutRequest={settlePayoutReq}
          onClose={() => {
            setSettlePartner(null)
            setSettlePayoutReq(null)
          }}
          onSuccess={(msg) => {
            alert(msg)
            setSettlePartner(null)
            setSettlePayoutReq(null)
          }}
        />
      )}

      {/* KYC Documents Preview Modal */}
      {kycModalPartner && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-ink/10">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                  KYC Verification Review
                </span>
                <h2 className="text-xl font-black text-ink mt-1">
                  {kycModalPartner.name || 'Delivery Partner'}
                </h2>
                <p className="text-xs text-ink/60">
                  📞 {kycModalPartner.phone || '—'} • ✉️ {kycModalPartner.email || '—'} • Vehicle: {kycModalPartner.vehicleType || 'Bike'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKycModalPartner(null)}
                className="text-ink/40 hover:text-ink text-2xl font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* 💳 PARTNER ₹500 SECURITY DEPOSIT PAYMENT PROOF */}
            <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border-2 border-emerald-300 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
                <div className="flex items-center gap-2">
                  <span className="text-xl">💳</span>
                  <div>
                    <h3 className="font-black text-sm text-emerald-950">
                      Partner ₹500 Security Deposit Payment Proof
                    </h3>
                    <p className="text-[10px] text-emerald-800">
                      Rider dwara submit kiya gaya UPI UTR Reference Number aur Payment Screenshot
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                  kycModalPartner.kyc?.paymentProof?.status === 'VERIFIED'
                    ? 'bg-emerald-200 text-emerald-900 border border-emerald-400'
                    : kycModalPartner.kyc?.paymentProof?.status === 'REJECTED'
                      ? 'bg-red-200 text-red-900 border border-red-300'
                      : 'bg-amber-200 text-amber-900 border border-amber-300 animate-pulse'
                }`}>
                  {kycModalPartner.kyc?.paymentProof?.status === 'VERIFIED' ? '✓ VERIFIED' : kycModalPartner.kyc?.paymentProof?.status === 'REJECTED' ? '✕ REJECTED' : '⏳ AWAITING VERIFICATION'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2 text-xs">
                  <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                    <span className="text-[10px] text-ink/50 font-bold block">UTR / Transaction Reference No.</span>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="font-mono font-black text-base text-forest select-all">
                        {kycModalPartner.kyc?.paymentProof?.utrNumber || kycModalPartner.kyc?.utrNumber || 'Not submitted'}
                      </span>
                      {(kycModalPartner.kyc?.paymentProof?.utrNumber || kycModalPartner.kyc?.utrNumber) && (
                        <button
                          type="button"
                          onClick={() => {
                            const u = kycModalPartner.kyc?.paymentProof?.utrNumber || kycModalPartner.kyc?.utrNumber
                            navigator.clipboard.writeText(u)
                            alert('UTR copied: ' + u)
                          }}
                          className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-bold px-2 py-1 rounded-lg border border-emerald-300 flex items-center gap-1 shadow-2xs"
                        >
                          📋 Copy UTR
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="bg-white p-2.5 rounded-xl border border-emerald-200 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-ink/50 font-bold block">Payment App</span>
                      <span className="font-bold text-ink">
                        {kycModalPartner.kyc?.paymentProof?.paymentApp || 'UPI App'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-ink/50 font-bold block">Amount Paid</span>
                      <span className="font-extrabold text-emerald-700">₹500.00</span>
                    </div>
                  </div>

                  {/* Quick verification buttons inside payment proof box */}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentProof(kycModalPartner, true)}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-2.5 px-3 rounded-xl text-xs shadow-md flex items-center justify-center gap-1.5 transition-all"
                    >
                      <span>✓</span> Verify UTR & Approve ID
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentProof(kycModalPartner, false)}
                      className="bg-red-50 hover:bg-red-100 text-red-700 font-bold py-2.5 px-3 rounded-xl text-xs border border-red-200 transition-all"
                    >
                      ✕ Reject UTR
                    </button>
                  </div>
                </div>

                {/* Screenshot Display */}
                <div className="bg-white p-2.5 rounded-xl border border-emerald-200 flex flex-col justify-between">
                  <span className="text-[10px] text-ink/50 font-bold block mb-1">Payment Receipt Screenshot</span>
                  <div className="w-full h-44 bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center border border-ink/10">
                    {kycModalPartner.kyc?.paymentProof?.screenshot ? (
                      <img
                        src={kycModalPartner.kyc.paymentProof.screenshot}
                        alt="Payment Screenshot"
                        className="w-full h-full object-contain cursor-pointer hover:scale-105 transition-transform"
                        onClick={() => {
                          const w = window.open('')
                          w.document.write(`<img src="${kycModalPartner.kyc.paymentProof.screenshot}" style="max-width:100%;height:auto;margin:auto;display:block;" />`)
                        }}
                      />
                    ) : (
                      <div className="text-center p-4 text-ink/40 text-xs">
                        <span className="text-2xl block mb-1">🖼️</span>
                        No receipt screenshot uploaded.
                      </div>
                    )}
                  </div>
                  {kycModalPartner.kyc?.paymentProof?.screenshot && (
                    <span className="text-[9px] text-ink/40 text-center block mt-1">Click photo to zoom full receipt</span>
                  )}
                </div>
              </div>
            </div>

            {/* Overview Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/10">
                <span className="text-[10px] text-ink/50 font-bold block">Security Deposit</span>
                <span className="font-extrabold text-emerald-700 text-sm">
                  {kycModalPartner.kyc?.feePaid ? '✓ ₹500 Paid' : 'Pending'}
                </span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/10">
                <span className="text-[10px] text-ink/50 font-bold block">Aadhaar Card</span>
                <span className="font-mono font-bold text-ink">
                  {kycModalPartner.kyc?.aadhar || '—'}
                </span>
                {kycModalPartner.kyc?.digilockerVerified && (
                  <span className="block text-[9px] text-blue-700 font-bold">DigiLocker ✓</span>
                )}
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/10">
                <span className="text-[10px] text-ink/50 font-bold block">PAN Card</span>
                <span className="font-mono font-bold text-ink">
                  {kycModalPartner.kyc?.pan || '—'}
                </span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/10">
                <span className="text-[10px] text-ink/50 font-bold block">Uniform Kit</span>
                <span className="font-bold text-forest">
                  2 T-Shirts + 1 Bag
                </span>
              </div>
            </div>

            {/* Documents Image Gallery */}
            <div>
              <h4 className="font-black text-xs text-ink mb-2">Uploaded Identity & Vehicle Documents:</h4>
              {kycModalPartner.kyc?.documents && Object.keys(kycModalPartner.kyc.documents).length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {Object.entries(kycModalPartner.kyc.documents).map(([docKey, docData]) => {
                    const labelMap = {
                      selfie: 'Selfie (Face)',
                      selfieWithVehicle: 'Selfie with Vehicle',
                      aadharFrontImg: 'Aadhaar Card Front',
                      aadharBackImg: 'Aadhaar Card Back',
                      panImg: 'PAN Card',
                      dlImg: 'Driving License (DL)',
                      rcImg: 'Vehicle RC',
                      insuranceImg: 'Vehicle Insurance',
                      pucImg: 'Pollution (PUC)'
                    }
                    const displayLabel = labelMap[docKey] || docKey
                    return (
                      <div key={docKey} className="border border-ink/15 rounded-xl p-2 bg-slate-50 space-y-1.5 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-[11px] font-bold text-ink">
                          <span>{displayLabel}</span>
                        </div>
                        <div className="w-full h-44 bg-white rounded-lg border border-ink/10 overflow-hidden flex items-center justify-center p-1">
                          {docData ? (
                            <img
                              src={docData}
                              alt={displayLabel}
                              className="w-full h-full object-contain cursor-pointer hover:scale-105 transition-transform"
                              onClick={() => {
                                const w = window.open('')
                                w.document.write(`<img src="${docData}" style="max-width:100%;height:auto;margin:auto;display:block;" />`)
                              }}
                            />
                          ) : (
                            <span className="text-[10px] text-ink/40">No photo uploaded</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-1 text-[10px]">
                          <span className="text-emerald-700 font-bold">✓ Submitted</span>
                          <span className="text-ink/40 text-[9px]">Click photo to zoom</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-ink/50 bg-slate-50 rounded-xl border border-dashed">
                  No document photos available.
                </div>
              )}
            </div>

            {/* Footer Decision Buttons */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-ink/10">
              <button
                type="button"
                onClick={() => setKycModalPartner(null)}
                className="bg-slate-100 hover:bg-slate-200 text-ink font-bold px-4 py-2.5 rounded-xl text-xs"
              >
                Close
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRejectPartner(kycModalPartner)}
                  className="bg-red-50 hover:bg-red-100 text-red-700 font-bold px-4 py-2.5 rounded-xl text-xs border border-red-200 transition-colors"
                >
                  ✕ Reject Application
                </button>
                <button
                  type="button"
                  onClick={() => handleApprovePartner(kycModalPartner)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-6 py-2.5 rounded-xl text-xs shadow-md flex items-center gap-1.5 transition-colors"
                >
                  <span>✓</span> Approve Partner ID & Activate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ➕ QUICK ADD & ACTIVATE MANUAL RIDER MODAL */}
      {showAddPartnerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateManualRider}
            className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-ink/10 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="font-black text-base text-ink flex items-center gap-2">
                  <span>➕</span> Add & Activate Delivery Partner
                </h3>
                <p className="text-xs text-ink/60">
                  Store counter se direct rider add karke ID approve karein (Instant Active)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPartnerModal(false)}
                className="text-ink/40 hover:text-ink text-sm font-bold w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1">Rider Full Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Ramesh Kumar"
                value={newPartnerForm.name}
                onChange={(e) => setNewPartnerForm({ ...newPartnerForm, name: e.target.value })}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-bold outline-none focus:border-forest"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1">Mobile Number (10 digits) *</label>
              <input
                type="tel"
                required
                maxLength={10}
                placeholder="e.g. 9876543210"
                value={newPartnerForm.phone}
                onChange={(e) => setNewPartnerForm({ ...newPartnerForm, phone: e.target.value.replace(/[^0-9]/g, '') })}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-mono font-bold outline-none focus:border-forest"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1">Email ID (Optional)</label>
              <input
                type="email"
                placeholder="e.g. rider@freshtokry.com"
                value={newPartnerForm.email}
                onChange={(e) => setNewPartnerForm({ ...newPartnerForm, email: e.target.value })}
                className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none focus:border-forest"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-ink block mb-1">Vehicle Type</label>
                <select
                  value={newPartnerForm.vehicleType}
                  onChange={(e) => setNewPartnerForm({ ...newPartnerForm, vehicleType: e.target.value })}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-semibold bg-white outline-none"
                >
                  <option value="bike">🏍️ Bike / Motorcycle</option>
                  <option value="scooter">🛵 Scooter / Scooty</option>
                  <option value="ev">⚡ Electric Vehicle (EV)</option>
                  <option value="bicycle">🚲 Bicycle</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">Deposit Paid (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={newPartnerForm.depositReceived}
                  onChange={(e) => setNewPartnerForm({ ...newPartnerForm, depositReceived: Number(e.target.value) })}
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs font-bold text-forest bg-slate-50 outline-none"
                />
              </div>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <span>✓</span> ID Direct ACTIVE / APPROVED hogi
              </p>
              <p className="text-[11px] text-emerald-800">
                Rider Partner App me apne mobile number / email se turant login karke orders deliver karna shuru kar sakta hai.
              </p>
            </div>

            <div className="flex gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setShowAddPartnerModal(false)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-ink/70 font-bold py-2.5 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNewPartner}
                className="flex-1 bg-forest hover:bg-forest-light text-cream font-black py-2.5 rounded-xl text-xs shadow-md disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {savingNewPartner ? 'Adding...' : '✓ Add & Activate ID'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
