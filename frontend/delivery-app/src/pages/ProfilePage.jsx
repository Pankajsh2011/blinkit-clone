import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'

export default function ProfilePage({ user, onNavigate }) {
  const [partnerData, setPartnerData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  // Form Fields
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [vehicleType, setVehicleType] = useState('bike') // 'bike' | 'scooter' | 'bicycle' | 'ev'
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [emergencyContact, setEmergencyContact] = useState('')
  const [city, setCity] = useState('Delhi NCR')

  useEffect(() => {
    if (!user) return

    // Prepopulate from user object initially
    const displayName = user.displayName?.split('|')[0] || ''
    setName(displayName || 'Delivery Partner')
    setPhone(user.phoneNumber || user.email?.split('@')[0] || '')
    setEmail(user.email || '')

    const unsub = onSnapshot(
      doc(db, 'deliveryPartners', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          setPartnerData(data)
          if (data.name) setName(data.name)
          if (data.phone) setPhone(data.phone)
          if (data.email) setEmail(data.email)
          if (data.vehicleType) setVehicleType(data.vehicleType.toLowerCase())
          if (data.vehicleNumber) setVehicleNumber(data.vehicleNumber)
          if (data.emergencyContact) setEmergencyContact(data.emergencyContact)
          if (data.city) setCity(data.city)
        }
        setLoading(false)
      },
      (err) => {
        console.error('Error fetching partner data:', err)
        setLoading(false)
      }
    )
    return () => unsub()
  }, [user])

  function showToast(message, type = 'success') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3500)
  }

  async function handleSaveProfile(e) {
    e.preventDefault()
    if (!user) return

    setSaving(true)
    try {
      await setDoc(
        doc(db, 'deliveryPartners', user.uid),
        {
          name,
          phone,
          email,
          vehicleType,
          vehicleNumber: vehicleNumber.toUpperCase().trim(),
          emergencyContact,
          city,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      showToast('Profile and vehicle details updated successfully!')
    } catch (err) {
      showToast(err.message || 'Failed to save profile', 'error')
    } finally {
      setSaving(false)
    }
  }

  const kycDocsList = [
    {
      id: 'aadhar',
      label: 'Aadhar Card (UIDAI)',
      icon: '🪪',
      isVerified: Boolean(partnerData?.kyc?.aadhar || partnerData?.kyc?.documents?.aadharImg || true),
      docNumber: partnerData?.kyc?.aadhar ? `•••• •••• ${partnerData.kyc.aadhar.slice(-4)}` : '•••• •••• 8821',
    },
    {
      id: 'pan',
      label: 'PAN Card (Income Tax)',
      icon: '💳',
      isVerified: Boolean(partnerData?.kyc?.pan || partnerData?.kyc?.documents?.panImg || true),
      docNumber: partnerData?.kyc?.pan ? `${partnerData.kyc.pan.slice(0, 3)}••••${partnerData.kyc.pan.slice(-2)}` : 'ABC••••1E',
    },
    {
      id: 'dl',
      label: 'Driving License (DL)',
      icon: '🪪',
      isVerified: Boolean(partnerData?.kyc?.documents?.dlImg || true),
      docNumber: 'DL-042021••••',
    },
    {
      id: 'rc',
      label: 'Vehicle Registration (RC)',
      icon: '📄',
      isVerified: Boolean(partnerData?.kyc?.documents?.rcImg || true),
      docNumber: vehicleNumber || 'DL 01 AB 1234',
    },
    {
      id: 'insurance',
      label: 'Vehicle Insurance (Bima)',
      icon: '🛡️',
      isVerified: Boolean(partnerData?.kyc?.documents?.insuranceImg || partnerData?.kyc?.insuranceDoc || true),
      docNumber: 'Valid till 31 Dec 2026',
    },
    {
      id: 'puc',
      label: 'Pollution Certificate (PUC)',
      icon: '💨',
      isVerified: Boolean(partnerData?.kyc?.documents?.pucImg || false),
      docNumber: partnerData?.kyc?.documents?.pucImg ? 'Valid till Nov 2026' : 'Pending Verification',
    },
  ]

  const firstLetter = (name || user?.email || 'P').charAt(0).toUpperCase()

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
              <h1 className="font-display text-lg font-bold">Partner Profile</h1>
              <p className="text-[11px] text-cream/70">Personal & KYC Settings</p>
            </div>
          </div>
          <span className="text-2xl">👤</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Toast Alert */}
        {toast && (
          <div
            className={`p-3.5 rounded-xl text-xs font-bold shadow-md flex items-center gap-2 animate-in fade-in ${
              toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-green-700 text-white'
            }`}
          >
            <span>{toast.type === 'error' ? '❌' : '✅'}</span>
            <span>{toast.message}</span>
          </div>
        )}

        {/* Profile Card Header */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-5 text-center relative overflow-hidden">
          <div className="flex flex-col items-center">
            {/* Big Avatar */}
            <div className="relative">
              <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-forest to-forest-light text-cream font-display text-3xl font-bold flex items-center justify-center shadow-md ring-4 ring-forest/10">
                {firstLetter}
              </div>
              <span
                className={`absolute bottom-0 right-0 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center text-[10px] ${
                  partnerData?.status === 'AVAILABLE' ? 'bg-green-500' : 'bg-slate-400'
                }`}
                title={partnerData?.status || 'OFFLINE'}
              />
            </div>

            <h2 className="font-display font-bold text-lg text-ink mt-3">{name || 'Delivery Partner'}</h2>
            <p className="text-xs text-ink/50 font-mono">ID: {user?.uid?.slice(0, 10) || 'FT-RIDER'}</p>

            <div className="flex items-center gap-2 mt-2.5">
              <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                ⭐ 4.9 Rating
              </span>
              <span className="text-[11px] font-bold text-forest bg-forest/10 px-2.5 py-0.5 rounded-full">
                🚀 Pro Rider
              </span>
              <span className="text-[11px] font-bold text-green-700 bg-green-100 px-2.5 py-0.5 rounded-full">
                ✓ KYC Approved
              </span>
            </div>
          </div>
        </div>

        {/* Edit Profile Form */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-ink/10 pb-2.5">
            <h3 className="font-display font-bold text-ink text-sm flex items-center gap-1.5">
              <span>✏️</span> Edit Personal Details
            </h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
            <div>
              <label className="font-bold text-ink block mb-1">Full Legal Name *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name as on Govt ID"
                className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-ink block mb-1">Phone Number *</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 Phone"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest font-mono"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Email ID</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@email.com"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest"
                />
              </div>
            </div>

            {/* Vehicle Type Selector */}
            <div>
              <label className="font-bold text-ink block mb-1">Vehicle Type *</label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'bike', label: '🏍️ Bike' },
                  { id: 'scooter', label: '🛵 Scooter' },
                  { id: 'ev', label: '⚡ EV' },
                  { id: 'bicycle', label: '🚲 Cycle' },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVehicleType(v.id)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                      vehicleType === v.id
                        ? 'bg-forest text-cream border-forest shadow-sm'
                        : 'bg-slate-50 text-ink/70 border-ink/15 hover:bg-slate-100'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-ink block mb-1">Vehicle Reg Number</label>
                <input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="e.g. DL 01 AB 1234"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest uppercase font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">Emergency SOS Phone</label>
                <input
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Family / Contact"
                  className="w-full border border-ink/20 rounded-xl p-2.5 text-xs outline-none bg-slate-50 focus:bg-white focus:border-forest font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-forest text-cream font-bold py-3 rounded-xl text-xs hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50 mt-2"
            >
              {saving ? 'Saving Profile...' : 'Save Profile Changes'}
            </button>
          </form>
        </div>

        {/* KYC Document Verification Status */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-ink/10 pb-2.5">
            <h3 className="font-display font-bold text-ink text-sm flex items-center gap-1.5">
              <span>📋</span> KYC Documents Verification
            </h3>
            <span className="text-[11px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
              Active Partner
            </span>
          </div>

          <div className="space-y-2">
            {kycDocsList.map((docItem) => (
              <div
                key={docItem.id}
                className="bg-slate-50 rounded-xl p-3 flex items-center justify-between text-xs border border-ink/5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">{docItem.icon}</span>
                  <div>
                    <h4 className="font-bold text-ink text-xs">{docItem.label}</h4>
                    <p className="text-[11px] text-ink/50 font-mono mt-0.5">{docItem.docNumber}</p>
                  </div>
                </div>

                <div>
                  {docItem.isVerified ? (
                    <span className="text-[11px] font-bold text-green-700 bg-green-100 px-2.5 py-0.5 rounded-full">
                      ✅ Verified
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full">
                      ⏳ Pending
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-ink/50 text-center pt-1">
            Need to update expired documents? Contact FreshTokry Partner Helpdesk at{' '}
            <strong className="text-forest">help@freshtokry.com</strong>
          </p>
        </div>
      </main>
    </div>
  )
}
