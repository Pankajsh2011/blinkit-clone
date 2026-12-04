import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot } from 'firebase/firestore'

export default function MenuPage({
  user,
  onNavigate,
  onLogout,
  partnerData = null,
  todayOrdersCount = 0,
  storeSettings = null,
  onTriggerSos,
}) {
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [currentLang, setCurrentLang] = useState('English')
  const [coinsBalance, setCoinsBalance] = useState(0)
  const [sosToast, setSosToast] = useState(false)

  useEffect(() => {
    if (!user?.uid) return
    const unsub = onSnapshot(doc(db, 'coins', user.uid), (snap) => {
      if (snap.exists()) setCoinsBalance(Number(snap.data().balance || 0))
    })
    return unsub
  }, [user?.uid])

  const partnerName = partnerData?.name || user?.displayName?.split('|')[0] || user?.email?.split('@')[0] || 'Delivery Partner'
  const partnerId = user?.uid ? user.uid.slice(0, 8).toUpperCase() : 'PARTNER'
  const contactInfo = partnerData?.phone || user?.phoneNumber || user?.email || 'No contact'
  const accepted = Number(partnerData?.acceptedOrders || 0)
  const rejected = Number(partnerData?.rejectedOrders || 0)
  const acceptanceRate = accepted + rejected > 0 ? Math.round((accepted / (accepted + rejected)) * 100) : 100
  const dailyTarget = Number(storeSettings?.dailyIncentiveTarget || 5)
  const completedOrders = Number(partnerData?.completedOrders || 0)
  const tierName = completedOrders >= 351 ? 'PLATINUM' : completedOrders >= 151 ? 'GOLD' : completedOrders >= 51 ? 'SILVER' : 'BRONZE'

  const menuSections = [
    {
      title: 'Account & Verification',
      items: [
        {
          id: 'profile',
          label: 'Profile & Documents',
          icon: '👤',
          badge: partnerData?.kyc?.digilockerVerified || partnerData?.status !== 'PENDING_APPROVAL' ? 'Verified' : 'Pending',
          badgeColor: 'bg-emerald-100 text-emerald-800',
          desc: 'KYC, Driving License, RC & Aadhar',
        },
        {
          id: 'bank',
          label: 'Bank Accounts & UPI Payout',
          icon: '🏦',
          desc: 'Manage payout bank accounts & UPI',
        },
        {
          id: 'vehicle-rental',
          label: 'EV Rental & Delivery Kit',
          icon: '⚡',
          badge: partnerData?.kitDispatched ? 'Kit Ready' : 'Rent EV',
          badgeColor: 'bg-amber-100 text-amber-800',
          desc: 'Rent EV bike/scooter & track T-shirt + bag kit',
        },
        {
          id: 'insurance',
          label: 'Insurance Info',
          icon: '🛡️',
          badge: 'Active',
          badgeColor: 'bg-blue-100 text-blue-800',
          desc: '₹7,00,000 Accidental & Life cover by FreshTokry',
        },
      ],
    },
    {
      title: 'Growth & Rewards',
      items: [
        {
          id: 'performance',
          label: 'My Performance',
          icon: '📊',
          desc: 'Live acceptance, completion, ratings & tier',
        },
        {
          id: 'coins',
          label: 'FreshTokry Coins',
          icon: '💎',
          badge: `${coinsBalance} Coins`,
          badgeColor: 'bg-amber-100 text-amber-900',
          desc: 'Earned from completed deliveries',
        },
        {
          id: 'subscription',
          label: 'Subscription Plans',
          icon: '👑',
          badge: 'Pro Tier',
          badgeColor: 'bg-purple-100 text-purple-800',
          desc: 'Zero commission weekly passes',
        },
        {
          id: 'referral',
          label: 'Refer & Earn',
          icon: '👥',
          badge: '₹200 Bonus',
          badgeColor: 'bg-green-100 text-green-800',
          desc: 'Invite friends & track referral payouts live',
        },
      ],
    },
    {
      title: 'Learning & Safety',
      items: [
        {
          id: 'training',
          label: 'Training & Videos',
          icon: '🎓',
          desc: 'Dark store handling & safety guidelines',
        },
        {
          id: 'penalty',
          label: 'Penalties & Fines',
          icon: '⚠️',
          desc: 'Audit logs, late fees & dispute center',
        },
      ],
    },
    {
      title: 'Preferences & Support',
      items: [
        {
          id: 'notifications',
          label: 'Notifications',
          icon: '🔔',
          desc: 'Order alerts, peak surge & bonuses',
        },
        {
          id: 'language',
          label: `Language: ${currentLang}`,
          icon: '🌐',
          desc: 'Change display language (English/Hindi)',
          customAction: () => {
            const nextLang = currentLang === 'English' ? 'हिन्दी (Hindi)' : 'English'
            setCurrentLang(nextLang)
          },
        },
        {
          id: 'support',
          label: 'Support & Help',
          icon: '🎫',
          desc: '24x7 Rider Helpline & Ticket resolution',
        },
      ],
    },
  ]

  const handleItemClick = (item) => {
    if (item.customAction) {
      item.customAction()
    } else if (onNavigate) {
      onNavigate(item.id)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-28">
      {/* Top Header */}
      <header className="bg-forest text-cream px-4 pt-5 pb-6 shadow-md rounded-b-3xl">
        <div className="max-w-md mx-auto space-y-4">
          <div className="flex justify-between items-center">
            <h1 className="font-display text-xl font-bold">Rider Account</h1>
            <button
              onClick={() => onNavigate && onNavigate('home')}
              className="text-xs bg-cream/10 hover:bg-cream/20 px-3 py-1.5 rounded-xl text-cream font-medium transition-all"
            >
              ← Back to Dashboard
            </button>
          </div>

          {/* User Info Card */}
          <div className="bg-cream/10 backdrop-blur-sm rounded-2xl p-4 border border-cream/15">
            <div className="flex items-center gap-3.5">
              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-mango/20 border-2 border-mango flex items-center justify-center text-2xl shadow-md">
                  👨‍✈️
                </div>
                <span className="absolute -bottom-1 -right-1 bg-emerald-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px] border border-forest">
                  ✓
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display font-bold text-base text-cream truncate">
                    {partnerName}
                  </h2>
                  <span className="bg-mango text-forest text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase">
                    {tierName}
                  </span>
                </div>

                <p className="text-xs text-cream/70 truncate">{contactInfo}</p>

                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[11px] font-mono text-mango font-bold">
                    ID: FT-{partnerId}
                  </span>
                  <span className="text-cream/40">•</span>
                  <span className="text-[11px] text-cream/90 font-medium">
                    ⭐ {partnerData?.rating ? Number(partnerData.rating).toFixed(2) : '5.0'} ({completedOrders} deliveries)
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Stats Ribbon */}
            <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t border-cream/10 text-center">
              <div>
                <p className="text-[9px] text-cream/60 uppercase font-bold">Vehicle</p>
                <p className="text-xs font-bold text-cream capitalize">🏍️ {partnerData?.vehicleType || 'Bike / EV'}</p>
              </div>
              <div>
                <p className="text-[9px] text-cream/60 uppercase font-bold">Acceptance</p>
                <p className="text-xs font-bold text-emerald-400">{acceptanceRate}%</p>
              </div>
              <div>
                <p className="text-[9px] text-cream/60 uppercase font-bold">Today Target</p>
                <p className="text-xs font-bold text-mango">{todayOrdersCount} / {dailyTarget}</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Menu Categories List */}
      <main className="max-w-md mx-auto px-4 -mt-2 space-y-4">
        {menuSections.map((section, sIdx) => (
          <div key={sIdx} className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden">
            <div className="bg-slate-50/80 px-4 py-2 border-b border-ink/5">
              <h3 className="text-[11px] font-bold text-ink/50 uppercase tracking-wider">
                {section.title}
              </h3>
            </div>

            <div className="divide-y divide-ink/5">
              {section.items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleItemClick(item)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 active:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <span className="text-xl p-2 rounded-xl bg-slate-100/80 border border-ink/5 flex-shrink-0">
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink text-xs sm:text-sm">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                              item.badgeColor || 'bg-slate-100 text-ink/70'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-ink/50 truncate mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  <span className="text-ink/30 font-bold text-base">›</span>
                </button>
              ))}
            </div>
          </div>
        ))}

        {/* Emergency SOS & Helpline */}
        <div className="bg-red-50 rounded-2xl border border-red-200 p-3.5 flex items-center justify-between shadow-sm gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🚨</span>
            <div>
              <p className="text-xs font-bold text-red-900">Rider Safety Emergency SOS</p>
              <p className="text-[10px] text-red-700">
                {sosToast ? '✓ Live GPS Alert Admin ko bhej diya gaya!' : 'Admin & 24x7 Safety Team ko turant GPS SOS bhejein'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                if (onTriggerSos) {
                  const ok = await onTriggerSos('SOS triggered from Menu Safety Center')
                  if (ok) {
                    setSosToast(true)
                    setTimeout(() => setSosToast(false), 5000)
                  }
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-sm"
            >
              {sosToast ? 'Sent ✓' : 'Alert Admin'}
            </button>
            <a
              href="tel:112"
              className="bg-white border border-red-300 text-red-700 font-bold text-xs px-2.5 py-1.5 rounded-xl"
            >
              112
            </a>
          </div>
        </div>

        {/* Logout Button (Red) */}
        <div className="pt-2">
          {!showLogoutConfirm ? (
            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold py-3.5 rounded-2xl text-xs transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              <span>🚪</span>
              <span>Log Out of Shift</span>
            </button>
          ) : (
            <div className="bg-red-50 border border-red-200 p-4 rounded-2xl text-center space-y-2 shadow-sm">
              <p className="text-xs font-bold text-red-900">Are you sure you want to log out?</p>
              <p className="text-[10px] text-red-700">You will stop receiving delivery alerts until you log back in.</p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="bg-white border border-ink/20 text-ink font-bold py-2 rounded-xl text-xs hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (onLogout) onLogout()
                  }}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded-xl text-xs shadow"
                >
                  Yes, Log Out
                </button>
              </div>
            </div>
          )}
        </div>

        {/* App Version & Footer */}
        <div className="text-center py-4 space-y-1">
          <p className="text-[11px] font-bold text-ink/40">FreshTokry Delivery Partner App</p>
          <p className="text-[10px] text-ink/30">Version 2.4.0 (Build 419) • Made for Riders with ❤️</p>
        </div>
      </main>
    </div>
  )
}
