import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot } from 'firebase/firestore'

export default function InsurancePage({ user, onNavigate }) {
  const [partnerData, setPartnerData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeModal, setActiveModal] = useState(null) // 'claim' | 'details' | null

  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(
      doc(db, 'deliveryPartners', user.uid),
      (snap) => {
        if (snap.exists()) {
          setPartnerData(snap.data())
        }
        setLoading(false)
      },
      () => setLoading(false)
    )
    return () => unsub()
  }, [user])

  const hasVehicleInsuranceDoc = Boolean(
    partnerData?.kyc?.documents?.insuranceImg || partnerData?.kyc?.insuranceDoc
  )
  const vehicleInsuranceExpiry =
    partnerData?.kyc?.insuranceExpiry || (hasVehicleInsuranceDoc ? '31 Dec 2026' : null)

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
              <h1 className="font-display text-lg font-bold">Partner Insurance</h1>
              <p className="text-[11px] text-cream/70">Safety & Comprehensive Coverage</p>
            </div>
          </div>
          <span className="text-2xl">🛡️</span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Coverage Overview Banner */}
        <div className="bg-gradient-to-br from-forest to-forest-light text-cream rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-1.5 bg-mango/20 text-mango px-2.5 py-0.5 rounded-full text-[11px] font-bold mb-2">
              <span>✨</span> Active FreshTokry Partner Care
            </div>
            <h2 className="text-xl font-display font-bold">Total Protection: ₹7,00,000</h2>
            <p className="text-xs text-cream/80 mt-1">
              You are automatically covered under FreshTokry Rider Shield while on duty.
            </p>
            <div className="mt-3 pt-3 border-t border-cream/10 flex items-center justify-between text-xs">
              <span className="text-cream/70">Partner ID: {user?.uid?.slice(0, 8) || 'FT-RIDER'}</span>
              <span className="text-green-300 font-bold flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
                Policy Active
              </span>
            </div>
          </div>
        </div>

        {/* Card 1: Vehicle Insurance */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-2xl">
                🛵
              </div>
              <div>
                <h3 className="font-bold text-ink text-sm">Vehicle Insurance (Bima)</h3>
                <p className="text-xs text-ink/50">Mandatory Comprehensive Cover</p>
              </div>
            </div>
            {hasVehicleInsuranceDoc ? (
              <span className="text-[11px] font-bold text-green-700 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full">
                ✅ Verified
              </span>
            ) : (
              <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                ⚠️ Not Uploaded
              </span>
            )}
          </div>

          <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1.5 border border-ink/5">
            <div className="flex justify-between">
              <span className="text-ink/60">Policy Expiry:</span>
              <span className="font-bold text-ink">
                {vehicleInsuranceExpiry ? vehicleInsuranceExpiry : 'Not uploaded in KYC'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60">Vehicle Registered:</span>
              <span className="font-bold text-ink">
                {partnerData?.vehicleType ? partnerData.vehicleType.toUpperCase() : 'Two-Wheeler'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60">Third Party Liability:</span>
              <span className="font-bold text-forest">Covered (Up to ₹5,00,000)</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              onClick={() => onNavigate && onNavigate('profile')}
              className="text-xs font-bold text-forest hover:text-mango flex items-center gap-1 transition-colors"
            >
              📄 Update Document in Profile →
            </button>
            <button
              onClick={() => setActiveModal('vehicle')}
              className="text-xs text-ink/60 hover:text-ink underline"
            >
              View Details
            </button>
          </div>
        </div>

        {/* Card 2: Life Insurance */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-2xl">
                👨‍👩‍👧
              </div>
              <div>
                <h3 className="font-bold text-ink text-sm">Group Term Life Insurance</h3>
                <p className="text-xs text-ink/50">Family Security & Critical Support</p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-forest bg-forest/10 border border-forest/20 px-2.5 py-0.5 rounded-full">
              🛡️ ₹5,00,000 Cover
            </span>
          </div>

          <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1.5 border border-ink/5">
            <div className="flex justify-between">
              <span className="text-ink/60">Coverage Type:</span>
              <span className="font-bold text-ink">Accidental & Natural Demise</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60">Premium Paid By:</span>
              <span className="font-bold text-forest">100% Paid by FreshTokry</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60">Nominee Status:</span>
              <span className="font-bold text-green-700">Registered with KYC</span>
            </div>
          </div>

          <p className="text-[11px] text-ink/60">
            In unfortunate events while delivering or during shift transit, full claim benefit goes directly to your registered family nominee.
          </p>
        </div>

        {/* Card 3: Health & Accidental Mediclaim */}
        <div className="bg-white rounded-2xl border border-ink/10 shadow-sm p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl">
                🏥
              </div>
              <div>
                <h3 className="font-bold text-ink text-sm">Health & Accidental Mediclaim</h3>
                <p className="text-xs text-ink/50">Cashless Hospitalization</p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-green-700 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full">
              ⚡ ₹2,00,000 Cover
            </span>
          </div>

          <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1.5 border border-ink/5">
            <div className="flex justify-between">
              <span className="text-ink/60">Hospital Network:</span>
              <span className="font-bold text-ink">6,500+ Cashless Hospitals</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60">OPD & Trauma Care:</span>
              <span className="font-bold text-forest">Up to ₹20,000 Instant OPD</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60">Ambulance Reimbursement:</span>
              <span className="font-bold text-ink">100% Emergency Coverage</span>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <a
              href="tel:18002089999"
              className="flex-1 bg-forest text-cream text-center font-bold py-2.5 rounded-xl text-xs hover:opacity-90 flex items-center justify-center gap-1.5"
            >
              📞 24x7 Claim Helpline
            </a>
            <button
              onClick={() => setActiveModal('claim')}
              className="flex-1 bg-slate-100 text-ink text-center font-bold py-2.5 rounded-xl text-xs hover:bg-slate-200"
            >
              📝 How to Claim
            </button>
          </div>
        </div>

        {/* Document Update Prompt Note */}
        <div className="bg-mango/15 border border-mango/30 rounded-2xl p-4 flex items-start gap-3">
          <span className="text-2xl">⚠️</span>
          <div className="text-xs space-y-1">
            <h4 className="font-bold text-ink">Keep Your KYC & Insurance Updated</h4>
            <p className="text-ink/70">
              Expired vehicle insurance or missing documents may temporarily pause order allocation. Upload new renewal slips instantly in your profile.
            </p>
            <button
              onClick={() => onNavigate && onNavigate('profile')}
              className="inline-block mt-1 font-bold text-forest underline hover:text-mango"
            >
              Go to Profile & KYC Docs →
            </button>
          </div>
        </div>
      </main>

      {/* Claim Guide Modal */}
      {activeModal === 'claim' && (
        <div className="fixed inset-0 bg-ink/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl animate-in fade-in">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-ink text-base">How to File an Insurance Claim</h3>
              <button
                onClick={() => setActiveModal(null)}
                className="text-ink/40 hover:text-ink text-lg font-bold"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs text-ink/80">
              <div className="flex gap-2">
                <span className="w-5 h-5 rounded-full bg-forest text-cream text-[10px] font-bold flex items-center justify-center shrink-0">1</span>
                <p>Call the 24x7 Partner Care helpline (<strong>1800-208-9999</strong>) within 24 hours of incident.</p>
              </div>
              <div className="flex gap-2">
                <span className="w-5 h-5 rounded-full bg-forest text-cream text-[10px] font-bold flex items-center justify-center shrink-0">2</span>
                <p>Provide your Partner ID (<strong>{user?.uid?.slice(0, 8)}</strong>) and Dark Store location.</p>
              </div>
              <div className="flex gap-2">
                <span className="w-5 h-5 rounded-full bg-forest text-cream text-[10px] font-bold flex items-center justify-center shrink-0">3</span>
                <p>Show your Digital FreshTokry ID card at any network hospital for 100% cashless treatment.</p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full bg-forest text-cream font-bold py-2.5 rounded-xl text-xs hover:opacity-90"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* Vehicle Info Modal */}
      {activeModal === 'vehicle' && (
        <div className="fixed inset-0 bg-ink/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-ink text-base">Vehicle Insurance Guidelines</h3>
              <button
                onClick={() => setActiveModal(null)}
                className="text-ink/40 hover:text-ink text-lg font-bold"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2 text-xs text-ink/80">
              <p>• Commercial/Private Two-Wheeler policy must have valid third-party and own damage cover.</p>
              <p>• Ensure the vehicle registration number matches the RC uploaded during onboarding.</p>
              <p>• Keep a physical copy or mParivahan DigiLocker copy while on delivery shifts.</p>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full bg-forest text-cream font-bold py-2.5 rounded-xl text-xs"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
