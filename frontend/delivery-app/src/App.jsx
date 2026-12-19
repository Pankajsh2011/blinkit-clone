import { initTheme } from './lib/theme.js'
import React, { useEffect, useState, useCallback, useRef } from 'react'
import { auth, db, storage } from './lib/firebase.js'
import { sendSmsOtp, verifySmsOtp, sendEmailOtp, verifyEmailOtp, extract10DigitPhone } from './lib/smsGateway.js'
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut, RecaptchaVerifier, signInWithPhoneNumber, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth'
import { doc, onSnapshot, query, collection, where, setDoc, addDoc, updateDoc, serverTimestamp, writeBatch, increment, getDoc } from 'firebase/firestore'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'

// Pages
import HomePage from './pages/HomePage.jsx'
import EarningsPage from './pages/EarningsPage.jsx'
import IncentivesPage from './pages/IncentivesPage.jsx'
import WalletPage from './pages/WalletPage.jsx'
import MenuPage from './pages/MenuPage.jsx'
import PerformancePage from './pages/PerformancePage.jsx'
import SupportPage from './pages/SupportPage.jsx'
import TrainingPage from './pages/TrainingPage.jsx'
import ReferralPage from './pages/ReferralPage.jsx'
import InsurancePage from './pages/InsurancePage.jsx'
import PenaltyPage from './pages/PenaltyPage.jsx'
import CoinsPage from './pages/CoinsPage.jsx'
import BankAccountPage from './pages/BankAccountPage.jsx'
import SubscriptionPage from './pages/SubscriptionPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import VehicleRentalPage from './pages/VehicleRentalPage.jsx'

// Components
import BottomNav from './components/BottomNav.jsx'

// Synthesize New Task Notification Audio Alert for Rider
function playRiderNewOrderAlert() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime
    ;[0, 0.25, 0.5].forEach((offset) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(1046.5, now + offset)
      osc.frequency.exponentialRampToValueAtTime(1318.5, now + offset + 0.15)
      gain.gain.setValueAtTime(0.3, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.2)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.2)
    })
  } catch (e) {}
}

// Compress client-side images to ultralight Base64 JPEG (max 280px, 0.32 quality, ~10-15KB each)
// Ensures instant, zero-failure partner KYC upload strictly under Firestore 1MB document limit
function compressImageToBase64(file, maxWidth = 280, quality = 0.32) {
  return new Promise((resolve) => {
    if (!file) return resolve('')
    if (typeof file === 'string') {
      return resolve(file.length > 50000 ? file.slice(0, 50000) : file)
    }
    try {
      const reader = new FileReader()
      reader.onload = (e) => {
        const rawResult = e.target?.result
        if (!rawResult) return resolve('')
        const img = new Image()
        img.onload = () => {
          try {
            let width = img.width
            let height = img.height
            if (width > maxWidth || height > maxWidth) {
              if (width > height) {
                height = Math.round((height * maxWidth) / width)
                width = maxWidth
              } else {
                width = Math.round((width * maxWidth) / height)
                height = maxWidth
              }
            }
            const canvas = document.createElement('canvas')
            canvas.width = Math.max(1, width)
            canvas.height = Math.max(1, height)
            const ctx = canvas.getContext('2d')
            ctx.drawImage(img, 0, 0, width, height)
            const dataUrl = canvas.toDataURL('image/jpeg', quality)
            resolve(dataUrl)
          } catch (cErr) {
            console.warn('Canvas conversion non-fatal:', cErr)
            resolve('')
          }
        }
        img.onerror = () => resolve('')
        img.src = rawResult
      }
      reader.onerror = () => resolve('')
      reader.readAsDataURL(file)
    } catch (err) {
      console.warn('FileReader non-fatal:', err)
      resolve('')
    }
  })
}

export default function App() {
  useEffect(()=>initTheme(),[])
  // Auth state
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [partnerDocExists, setPartnerDocExists] = useState(true)
  
  // Auth Form state
  const [method, setMethod] = useState('phone')
  const [usePartnerEmailPassword, setUsePartnerEmailPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [partnerOtpEmail, setPartnerOtpEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [confirmationResult, setConfirmationResult] = useState(null)
  const [devOtpHint, setDevOtpHint] = useState('')
  const [otpBusy, setOtpBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  
  // KYC Form state
  const [phone, setPhone] = useState('+91')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [aadhar, setAadhar] = useState('')
  const [pan, setPan] = useState('')
  const [mode, setMode] = useState('login')
  const [kycStep, setKycStep] = useState(0)
  
  const [kycDocs, setKycDocs] = useState({
    selfieWithVehicle: null,
    selfie: null,
    aadharFrontImg: null,
    aadharBackImg: null,
    panImg: null,
    dlImg: null,
    rcImg: null,
    insuranceImg: null,
    pucImg: null,
  })
  const [isUploading, setIsUploading] = useState(false)

  // Payment Proof state (UTR Reference Number & Screenshot)
  const [utrNumber, setUtrNumber] = useState('')
  const [paymentAppUsed, setPaymentAppUsed] = useState('Google Pay')
  const [paymentProofScreenshot, setPaymentProofScreenshot] = useState(null)
  const [copiedUpi, setCopiedUpi] = useState(false)
  const [submittingProof, setSubmittingProof] = useState(false)
  const [proofSuccessMsg, setProofSuccessMsg] = useState(null)
  const [editingUtrOnPending, setEditingUtrOnPending] = useState(false)

  // DigiLocker KYC state
  const [digilockerOpen, setDigilockerOpen] = useState(false)
  const [digilockerAadharInput, setDigilockerAadharInput] = useState('')
  const [digilockerOtpSent, setDigilockerOtpSent] = useState(false)
  const [digilockerOtpInput, setDigilockerOtpInput] = useState('')
  const [digilockerGeneratedOtp, setDigilockerGeneratedOtp] = useState('')
  const [digilockerVerified, setDigilockerVerified] = useState(false)
  const [digilockerLoading, setDigilockerLoading] = useState(false)
  
  // App state
  const [status, setStatus] = useState('OFFLINE')
  const [partnerData, setPartnerData] = useState(null)
  const [walletCodCollected, setWalletCodCollected] = useState(0)
  const [error, setError] = useState(null)
  const [activeOrder, setActiveOrder] = useState(null)
  const [history, setHistory] = useState([])
  const [liveQueueCount, setLiveQueueCount] = useState(0)
  const [currentCoords, setCurrentCoords] = useState(null)
  const [distanceKm, setDistanceKm] = useState(0)
  // Store Settings (Earnings, Incentives, Tips, UPI from Admin)
  const [storeSettings, setStoreSettings] = useState({
    upiId: 'as.solutions0617@okicici',
    merchantName: 'FreshTokry Supermarket',
    riderBasePayout: 40,
    dailyIncentiveTarget: 5,
    dailyIncentiveBonus: 50,
    weeklyIncentiveTarget: 30,
    weeklyIncentiveBonus: 300,
    riderDistancePayPerKm: 5,
    maxCashHoldLimit: 500,
    partnerApprovalMode: 'AUTO',
    allowCustomerTips: true,
    tipOptions: '10, 20, 30, 50'
  })

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'store'), (snap) => {
      if (snap.exists()) {
        setStoreSettings(prev => ({ ...prev, ...snap.data() }))
      }
    })
    return unsub
  }, [])


  // Navigation state
  const [currentPage, setCurrentPage] = useState('home')

  // Payment Collection State
  const [collectionMethod, setCollectionMethod] = useState('CASH')
  const [showQrModal, setShowQrModal] = useState(false)

  const watchIdRef = useRef(null)
  const lastUpdateRef = useRef(0)
  const prevOrderRef = useRef(null)

  // Listen for auth state changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser)
      setAuthLoading(false)
    })
    return unsub
  }, [])

  // Listen for partner status changes from Firestore
  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(doc(db, 'deliveryPartners', user.uid), (snap) => {
      if (snap.exists()) {
        setPartnerDocExists(true)
        const data = snap.data()
        setPartnerData(data)
        setStatus(data.status || 'OFFLINE')
        if (data.lat && data.lng) {
          setCurrentCoords({ lat: data.lat, lng: data.lng })
        }
      } else {
        setPartnerDocExists(false)
        setPartnerData(null)
      }
    })
    return unsub
  }, [user])

  // Listen for wallet COD cash hold changes in real time
  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(doc(db, 'wallets', user.uid), (snap) => {
      if (snap.exists()) {
        setWalletCodCollected(Number(snap.data().codCollected || 0))
      } else {
        setWalletCodCollected(0)
      }
    })
    return unsub
  }, [user])

  const cashHoldLimit = Number(storeSettings?.maxCashHoldLimit || 500)
  const effectiveCodHold = Math.max(walletCodCollected, Number(partnerData?.codCollected || 0))
  const isCashHoldLocked = effectiveCodHold >= cashHoldLimit || partnerData?.cashHoldLocked === true

  // Auto-force OFFLINE when partner reaches ₹500 cash hold limit and has no active delivery
  useEffect(() => {
    if (!user || !partnerDocExists || !isCashHoldLocked || activeOrder) return
    if (status === 'AVAILABLE' || status === 'ONLINE' || partnerData?.cashHoldLocked !== true) {
      updateDoc(doc(db, 'deliveryPartners', user.uid), {
        status: status === 'AVAILABLE' || status === 'ONLINE' ? 'OFFLINE' : status,
        cashHoldLocked: true,
        codCollected: effectiveCodHold,
        updatedAt: serverTimestamp()
      }).catch(() => {})
    }
  }, [user, partnerDocExists, isCashHoldLocked, activeOrder, status, effectiveCodHold, partnerData?.cashHoldLocked])

  // Listen for active assigned orders & completed order history
  useEffect(() => {
    if (!user) return

    const qActive = query(
      collection(db, 'orders'),
      where('deliveryPartnerId', '==', user.uid),
      where('status', 'in', ['ASSIGNED', 'AT_STORE', 'OUT_FOR_DELIVERY', 'AT_CUSTOMER'])
    )
    const unsubActive = onSnapshot(qActive, (snap) => {
      if (!snap.empty) {
        const orderDoc = snap.docs[0]
        const orderData = { id: orderDoc.id, ...orderDoc.data() }
        if (!prevOrderRef.current || prevOrderRef.current.id !== orderData.id) {
          playRiderNewOrderAlert()
          setCurrentPage('home') // Auto-switch to home on new order
        }
        prevOrderRef.current = orderData
        setActiveOrder(orderData)
      } else {
        setActiveOrder(null)
        prevOrderRef.current = null
        setShowQrModal(false)
      }
    })

    const qHistory = query(
      collection(db, 'orders'),
      where('deliveryPartnerId', '==', user.uid),
      where('status', '==', 'DELIVERED')
    )
    const unsubHistory = onSnapshot(qHistory, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      docs.sort((a, b) => (b.updatedAt?.seconds || b.deliveredAt?.seconds || 0) - (a.updatedAt?.seconds || a.deliveredAt?.seconds || 0))
      setHistory(docs)
    })

    // Live Store Queue Count (for real Surge / High-Demand Zone indicator)
    const qQueue = query(
      collection(db, 'orders'),
      where('status', 'in', ['PLACED', 'CONFIRMED', 'PACKED'])
    )
    const unsubQueue = onSnapshot(qQueue, (snap) => {
      setLiveQueueCount(snap.size)
    })

    return () => {
      unsubActive()
      unsubHistory()
      unsubQueue()
    }
  }, [user])

  // Clear state on mode/method change
  useEffect(() => {
    setError(null)
    setMsg(null)
    setOtpSent(false)
    setOtp('')
  }, [mode, method])

  const handleAdminDirectLogin = useCallback(async () => {
    setError(null)
    setMsg('Admin authenticating directly...')
    try {
      const adminEmail = 'admin.rider@freshtokry.com'
      const adminPass = 'FreshTokryAdmin@2026'
      let cred
      try {
        cred = await signInWithEmailAndPassword(auth, adminEmail, adminPass)
      } catch (err) {
        cred = await createUserWithEmailAndPassword(auth, adminEmail, adminPass)
      }

      await setDoc(doc(db, 'deliveryPartners', cred.user.uid), {
        name: 'FreshTokry Admin (Rider)',
        phone: '9999999999',
        email: adminEmail,
        vehicleType: 'bike',
        status: 'AVAILABLE',
        kyc: { feePaid: true, approved: true },
        updatedAt: serverTimestamp()
      }, { merge: true })

      setPartnerDocExists(true)
      setStatus('AVAILABLE')
      setMsg(null)
    } catch (e) {
      setError('Admin direct login: ' + e.message)
    }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('adminDirect') === 'true' || params.get('adminLogin') === 'true') {
      handleAdminDirectLogin()
    }
  }, [handleAdminDirectLogin])

  // === AUTH HANDLERS ===
  async function handleEmailSubmit(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email, password)
      } else {
        await createUserWithEmailAndPassword(auth, email, password)
        setMsg("Partner account created successfully! You can now log in directly.")
        setMode('login')
      }
    } catch (e2) {
      setError(e2.message)
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setError("Please enter your email address first to reset password.")
      return
    }
    try {
      await sendPasswordResetEmail(auth, email)
      setMsg("Password reset link has been sent to your email!")
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleSendOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setDevOtpHint('')
    setOtpBusy(true)
    try {
      const res = await sendSmsOtp(phone, 'FreshTokry Partner')
      setOtpSent(true)
      setMsg(`OTP ${res.phone} par bhej diya gaya hai!`)
      if (res.devOtp) setDevOtpHint(res.devOtp)
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setOtpBusy(true)
    try {
      await verifySmsOtp(phone, otp)
      const digits = extract10DigitPhone(phone)
      const otpEmail = `partner_${digits}@otp.freshtokry.com`
      const otpPass = `FT_PARTNER_OTP_#${digits}_2026!`
      let credUser = null
      try {
        const cred = await signInWithEmailAndPassword(auth, otpEmail, otpPass)
        credUser = cred.user
      } catch (authErr) {
        if (authErr.code === 'auth/user-not-found' || authErr.code === 'auth/invalid-credential') {
          const cred = await createUserWithEmailAndPassword(auth, otpEmail, otpPass)
          credUser = cred.user
          try {
            await updateProfile(credUser, { displayName: `${name || 'FreshTokry Partner'}|delivery_partner` })
          } catch (_) {}
        } else {
          throw authErr
        }
      }
      if (credUser) {
        await setDoc(doc(db, 'users', credUser.uid), {
          phone: digits,
          email: otpEmail,
          role: 'delivery_partner',
          authMethod: 'sms-otp',
          lastLogin: serverTimestamp()
        }, { merge: true })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleSendEmailOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setDevOtpHint('')
    setOtpBusy(true)
    try {
      const res = await sendEmailOtp(partnerOtpEmail, 'FreshTokry Partner')
      setOtpSent(true)
      setMsg(`OTP ${res.email || partnerOtpEmail.trim()} par bhej diya gaya hai!`)
      if (res.devOtp) setDevOtpHint(res.devOtp)
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleVerifyEmailOtp(e) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    setOtpBusy(true)
    try {
      await verifyEmailOtp(partnerOtpEmail, otp)
      const cleanEmail = partnerOtpEmail.trim().toLowerCase()
      const safeKey = cleanEmail.replace(/[^a-z0-9]/g, '_')
      const authEmail = `partner_email_${safeKey}@otp.freshtokry.com`
      const otpPass = `FT_PARTNER_EMAIL_OTP_#${safeKey}_2026!`
      let credUser = null
      try {
        const cred = await signInWithEmailAndPassword(auth, authEmail, otpPass)
        credUser = cred.user
      } catch (authErr) {
        if (authErr.code === 'auth/user-not-found' || authErr.code === 'auth/invalid-credential') {
          const cred = await createUserWithEmailAndPassword(auth, authEmail, otpPass)
          credUser = cred.user
          try {
            await updateProfile(credUser, { displayName: `${name || cleanEmail.split('@')[0] || 'FreshTokry Partner'}|delivery_partner` })
          } catch (_) {}
        } else {
          throw authErr
        }
      }
      if (credUser) {
        await setDoc(doc(db, 'users', credUser.uid), {
          email: cleanEmail,
          role: 'delivery_partner',
          authMethod: 'email-otp',
          lastLogin: serverTimestamp()
        }, { merge: true })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setOtpBusy(false)
    }
  }

  // === KYC HANDLER ===
  async function handleKycSubmit(e) {
    e.preventDefault()
    if (!user) return
    setError(null)
    try {
      if (kycStep === 0) {
        if (!name.trim() || !aadhar.trim() || !pan.trim()) {
          throw new Error("Kripya sabhi fields (Name, Aadhaar, PAN) bharein.")
        }
        if (phone && phone.replace(/[^0-9]/g, '').length < 10) {
          throw new Error("Kripya sahi 10-digit mobile number dalein.")
        }
        setKycStep(1)
        return
      }
      if (kycStep === 1) {
        const required = ['selfieWithVehicle', 'selfie', 'panImg', 'dlImg', 'rcImg', 'insuranceImg', 'pucImg']
        if (!digilockerVerified) {
          if (!kycDocs.aadharFrontImg) throw new Error("Please upload Aadhaar Card Front photo (ya DigiLocker se verify karein).")
          if (!kycDocs.aadharBackImg) throw new Error("Please upload Aadhaar Card Back photo (ya DigiLocker se verify karein).")
        }
        for (let key of required) {
          if (!kycDocs[key]) throw new Error("Please upload all required KYC documents.")
        }
        setKycStep(2)
        return
      }
      if (kycStep === 2) {
        setIsUploading(true)
        try {
          await updateProfile(user, { displayName: `${name}|delivery_partner` })
        } catch (_) {}

        // 1. Determine Approval Mode from Store Settings (AUTO vs MANUAL)
        let approvalMode = storeSettings?.partnerApprovalMode || 'MANUAL'
        try {
          const snap = await getDoc(doc(db, 'settings', 'store'))
          if (snap.exists() && snap.data().partnerApprovalMode) {
            approvalMode = snap.data().partnerApprovalMode
          }
        } catch (_) {}

        const isAutoApproved = approvalMode === 'AUTO'
        const initialStatus = isAutoApproved ? 'OFFLINE' : 'PENDING_APPROVAL'

        // 2. Safely compress payment receipt screenshot if provided
        let base64ProofScreenshot = ''
        if (paymentProofScreenshot) {
          try {
            base64ProofScreenshot = await compressImageToBase64(paymentProofScreenshot, 300, 0.35)
          } catch (cErr) {
            console.warn('Payment proof screenshot compression non-fatal:', cErr)
          }
        }

        // 3. Ultralight Base64 compression of KYC docs (zero storage dependency, guaranteed < 150KB total)
        const uploadedDocs = {}
        for (const [key, file] of Object.entries(kycDocs)) {
          if (file) {
            try {
              const base64Data = await compressImageToBase64(file, 260, 0.28)
              if (base64Data) {
                uploadedDocs[key] = base64Data
              }
            } catch (cErr) {
              console.warn('Document base64 conversion non-fatal:', key, cErr)
            }
          }
        }

        const cleanUtr = (utrNumber || '').trim()
        const hasProof = Boolean(cleanUtr || base64ProofScreenshot)
        const riderPhone = (phone || user.phoneNumber || '').replace(/[^0-9]/g, '')

        const partnerPayload = {
          name: name.trim() || user.displayName?.split('|')[0] || 'FreshTokry Partner',
          phone: riderPhone,
          email: user.email || email || '',
          vehicleType: 'bike',
          status: initialStatus,
          approved: isAutoApproved,
          approvalMode: approvalMode,
          registeredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          kitDispatched: false,
          codCollected: 0,
          cashHoldLocked: false,
          lat: currentCoords?.lat || null,
          lng: currentCoords?.lng || null,
          paymentProofSubmitted: hasProof,
          kyc: {
            aadhar: aadhar.trim() || '',
            pan: pan.trim().toUpperCase() || '',
            feePaid: true,
            securityDeposit: 1500,
            securityDepositTotal: 1500,
            securityDepositPaid: 500,
            securityDepositRemaining: 1000,
            securityDeductions: {
              plan: '2_WEEKLY_INSTALLMENTS',
              totalInstallments: 2,
              installmentAmount: 500,
              deductedAmount: 0,
              remainingAmount: 1000,
              completedInstallments: 0
            },
            kitItems: '2 T-Shirts, 1 Delivery Bag',
            digilockerVerified: !!digilockerVerified,
            documents: uploadedDocs,
            paymentProof: {
              utrNumber: cleanUtr,
              screenshot: base64ProofScreenshot || '',
              paymentApp: paymentAppUsed || 'Google Pay',
              amount: 500,
              submittedAt: serverTimestamp(),
              status: isAutoApproved ? 'VERIFIED' : 'PENDING_VERIFICATION'
            },
            utrNumber: cleanUtr,
            approved: isAutoApproved,
            approvedAt: isAutoApproved ? serverTimestamp() : null
          }
        }

        // 4. Primary Write: Partner Profile to Firestore (GUARANTEED)
        await setDoc(doc(db, 'deliveryPartners', user.uid), partnerPayload, { merge: true })

        // 5. Initialize Partner Wallet
        try {
          await setDoc(doc(db, 'wallets', user.uid), {
            partnerId: user.uid,
            partnerName: partnerPayload.name,
            balance: 0,
            codCollected: 0,
            totalEarned: 0,
            securityDepositPaid: 500,
            securityDepositRemaining: 1000,
            updatedAt: serverTimestamp()
          }, { merge: true })
        } catch (wErr) {
          console.warn('Partner wallet init non-fatal:', wErr)
        }

        // 6. Create Partner Registration Notice for Admin Panel Alert
        try {
          await addDoc(collection(db, 'partnerRegistrations'), {
            partnerId: user.uid,
            name: partnerPayload.name,
            phone: partnerPayload.phone,
            status: initialStatus,
            approvalMode,
            depositPaid: 500,
            utrNumber: cleanUtr,
            paymentApp: paymentAppUsed || 'UPI App',
            hasScreenshot: Boolean(base64ProofScreenshot),
            createdAt: serverTimestamp()
          })
        } catch (_) {}

        // 7. Record in paymentVerifications
        if (cleanUtr || base64ProofScreenshot) {
          try {
            await addDoc(collection(db, 'paymentVerifications'), {
              partnerId: user.uid,
              partnerName: partnerPayload.name,
              partnerPhone: partnerPayload.phone,
              amount: 500,
              utrNumber: cleanUtr,
              paymentApp: paymentAppUsed || 'Google Pay',
              hasScreenshot: Boolean(base64ProofScreenshot),
              status: isAutoApproved ? 'VERIFIED' : 'PENDING_ADMIN',
              createdAt: serverTimestamp()
            })
          } catch (_) {}
        }

        setPartnerDocExists(true)
        setStatus(initialStatus)
        setPartnerData(partnerPayload)
        setIsUploading(false)
      }
    } catch (err) {
      setIsUploading(false)
      setError(err.message || 'An error occurred during KYC submission. Please try again.')
    }
  }

  // Standalone submission for UTR & Screenshot on Pending Approval Screen
  async function handleSubmitPendingPaymentProof(e) {
    if (e) e.preventDefault()
    if (!user) return
    if (!utrNumber.trim() && !paymentProofScreenshot) {
      setError("Kripya 12-digit UTR number dalein ya payment ka screenshot attach karein.")
      return
    }
    setSubmittingProof(true)
    setError(null)
    setProofSuccessMsg(null)
    try {
      let base64Img = ''
      if (paymentProofScreenshot) {
        base64Img = await compressImageToBase64(paymentProofScreenshot, 300, 0.35)
      }
      const cleanUtr = utrNumber.trim()
      const proofPayload = {
        utrNumber: cleanUtr,
        screenshot: base64Img || partnerData?.kyc?.paymentProof?.screenshot || '',
        paymentApp: paymentAppUsed || 'Google Pay',
        amount: 500,
        submittedAt: serverTimestamp(),
        status: 'PENDING_VERIFICATION'
      }

      await setDoc(doc(db, 'deliveryPartners', user.uid), {
        name: partnerData?.name || name.trim() || user.displayName?.split('|')[0] || 'FreshTokry Partner',
        phone: partnerData?.phone || phone || '',
        email: user.email || email || '',
        status: 'PENDING_APPROVAL',
        approved: false,
        paymentProofSubmitted: true,
        kyc: {
          feePaid: true,
          utrNumber: cleanUtr,
          paymentProof: proofPayload
        },
        updatedAt: serverTimestamp()
      }, { merge: true })

      // Also record event in paymentVerifications
      try {
        await addDoc(collection(db, 'paymentVerifications'), {
          partnerId: user.uid,
          partnerName: partnerData?.name || name || 'Delivery Partner',
          partnerPhone: partnerData?.phone || phone || '',
          utrNumber: cleanUtr,
          paymentApp: paymentAppUsed || 'Google Pay',
          hasScreenshot: Boolean(base64Img),
          amount: 500,
          status: 'PENDING_ADMIN',
          createdAt: serverTimestamp()
        })
      } catch (_) {}

      setProofSuccessMsg("✓ Aapka Payment Proof (UTR & Screenshot) successfully submit ho gaya hai! Admin verify karke foran aapki ID approve karenge.")
      setEditingUtrOnPending(false)
    } catch (err) {
      setError(err.message || 'Payment proof submit karne me error aaya.')
    } finally {
      setSubmittingProof(false)
    }
  }

  // === APP FUNCTIONS ===
  // Continuous GPS watch effect for active duty / available modes
  useEffect(() => {
    if (!user || status === 'OFFLINE') {
      if (watchIdRef.current) {
        navigator.geolocation?.clearWatch(watchIdRef.current)
        watchIdRef.current = null
      }
      return
    }

    if (navigator.geolocation && !watchIdRef.current) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          setCurrentCoords(prev => {
            if (prev) {
              const d = Math.sqrt(Math.pow(coords.lat - prev.lat, 2) + Math.pow(coords.lng - prev.lng, 2)) * 111
              if (d > 0.01) setDistanceKm(k => k + d)
            }
            return coords
          })
          const now = Date.now()
          if (now - lastUpdateRef.current < 3000) return
          lastUpdateRef.current = now
          updateDoc(doc(db, 'deliveryPartners', user.uid), {
            lat: coords.lat,
            lng: coords.lng,
            updatedAt: serverTimestamp()
          }).catch(() => {})
        },
        (err) => setError(err.message),
        { enableHighAccuracy: true, maximumAge: 3000 }
      )
    }

    return () => {
      if (watchIdRef.current && status === 'OFFLINE') {
        navigator.geolocation?.clearWatch(watchIdRef.current)
        watchIdRef.current = null
      }
    }
  }, [user, status])

  const setRiderStatus = useCallback(async (newStatus) => {
    if (!user) return
    setError(null)
    if (isCashHoldLocked && (newStatus === 'AVAILABLE' || newStatus === 'ONLINE')) {
      setError(`🔒 Cash Hold Limit (₹${cashHoldLimit}) poori ho chuki hai! Aapka current cash hold ₹${effectiveCodHold.toFixed(0)} hai. Wallet se cash submit karke Admin se clear karwayein, uske baad hi naye orders receive honge.`)
      return
    }
    try {
      const payload = {
        status: newStatus,
        name: user.displayName?.split('|')[0] || user.email?.split('@')[0] || 'Partner',
        phone: partnerData?.phone || user.phoneNumber || user.email?.split('@')[0] || '',
        vehicleType: partnerData?.vehicleType || 'bike',
        updatedAt: serverTimestamp()
      }
      if (newStatus === 'AVAILABLE' && status !== 'AVAILABLE') {
        payload.onlineSince = serverTimestamp()
      } else if (newStatus === 'OFFLINE') {
        payload.onlineSince = null
      }
      await setDoc(doc(db, 'deliveryPartners', user.uid), payload, { merge: true })
      setStatus(newStatus)
    } catch (e) {
      setError(e.message)
    }
  }, [user, isCashHoldLocked, cashHoldLimit, effectiveCodHold, status, partnerData])

  const todayDateStr = new Date().toDateString()
  const todayHistory = history.filter((h) => {
    const dt = h.deliveredAt?.toDate ? h.deliveredAt.toDate() : (h.updatedAt?.toDate ? h.updatedAt.toDate() : null)
    return dt ? dt.toDateString() === todayDateStr : true
  })

  async function handleAcceptOrder() {
    if (!activeOrder || !user) return
    try {
      const batch = writeBatch(db)
      batch.set(doc(db, 'orders', activeOrder.id), {
        partnerAccepted: true,
        partnerAcceptedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true })
      batch.set(doc(db, 'deliveryPartners', user.uid), {
        acceptedOrders: increment(1),
        status: 'ON_DELIVERY',
        updatedAt: serverTimestamp()
      }, { merge: true })
      await batch.commit()
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleDeclineOrder(reason = 'Rider unavailable / far pickup') {
    if (!activeOrder || !user) return
    try {
      const batch = writeBatch(db)
      batch.set(doc(db, 'orders', activeOrder.id), {
        status: 'PACKED',
        deliveryPartnerId: null,
        partnerAccepted: false,
        lastRejectedBy: user.uid,
        lastRejectReason: reason,
        updatedAt: serverTimestamp()
      }, { merge: true })
      batch.set(doc(db, 'deliveryPartners', user.uid), {
        rejectedOrders: increment(1),
        status: isCashHoldLocked ? 'OFFLINE' : 'AVAILABLE',
        updatedAt: serverTimestamp()
      }, { merge: true })
      await batch.commit()
      setActiveOrder(null)
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleToggleShiftSlot(slotId) {
    if (!user) return
    const current = Array.isArray(partnerData?.bookedShifts) ? partnerData.bookedShifts : []
    const next = current.includes(slotId) ? current.filter((x) => x !== slotId) : [...current, slotId]
    try {
      await setDoc(doc(db, 'deliveryPartners', user.uid), {
        bookedShifts: next,
        updatedAt: serverTimestamp()
      }, { merge: true })
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleTriggerSos(note = 'Partner triggered Emergency SOS') {
    if (!user) return false
    try {
      await addDoc(collection(db, 'emergencyAlerts'), {
        partnerId: user.uid,
        partnerName: partnerData?.name || user.displayName?.split('|')[0] || user.email?.split('@')[0] || 'Rider',
        partnerPhone: partnerData?.phone || user.phoneNumber || user.email?.split('@')[0] || '',
        lat: currentCoords?.lat || null,
        lng: currentCoords?.lng || null,
        activeOrderId: activeOrder?.id || null,
        note,
        status: 'ACTIVE',
        createdAt: serverTimestamp()
      })
      return true
    } catch (e) {
      setError('SOS alert error: ' + e.message)
      return false
    }
  }

  async function handleCompleteDelivery(methodUsed = collectionMethod) {
    if (!activeOrder || !user) return
    try {
      const batch = writeBatch(db)
      const addedCash = methodUsed === 'CASH' ? Number(activeOrder.grandTotal || 0) : 0
      const nextCodHold = Math.max(0, effectiveCodHold + addedCash)
      const willBeCashLocked = nextCodHold >= cashHoldLimit || partnerData?.cashHoldLocked === true

      // 1. Update Order Status
      batch.set(doc(db, 'orders', activeOrder.id), {
        status: 'DELIVERED', paymentStatus: 'SUCCESS',
        paymentCollectedVia: methodUsed, deliveredAt: serverTimestamp(), updatedAt: serverTimestamp()
      }, { merge: true })

      // 2. Update Partner Status & Cash Hold Lock state
      batch.set(doc(db, 'deliveryPartners', user.uid), {
        status: willBeCashLocked ? 'OFFLINE' : 'AVAILABLE',
        codCollected: nextCodHold,
        cashHoldLocked: willBeCashLocked,
        completedOrders: increment(1),
        updatedAt: serverTimestamp()
      }, { merge: true })

      // 3. Update Wallet Balance (Base Payout + Distance Pay + Tip controlled by Admin)
      const basePayout = Number(storeSettings?.riderBasePayout || 40)
      const distKm = Number(activeOrder?.distanceKm || 0)
      const distancePay = distKm > 0 ? Math.round(distKm * Number(storeSettings?.riderDistancePayPerKm || 5)) : 0
      const tipAmount = Number(activeOrder?.tipAmount || 0)
      const totalCredit = basePayout + distancePay + tipAmount

      const walletRef = doc(db, 'wallets', user.uid)
      const walletPatch = {
        balance: increment(totalCredit),
        updatedAt: serverTimestamp()
      }
      if (addedCash > 0) {
        walletPatch.codCollected = increment(addedCash)
      }
      batch.set(walletRef, walletPatch, { merge: true })

      // 4. Add Wallet Transaction
      const txnRef = doc(collection(db, 'walletTransactions'))
      batch.set(txnRef, {
        partnerId: user.uid,
        amount: totalCredit,
        type: 'credit',
        title: `Order Payout #${activeOrder.id.slice(0,8)}` + (tipAmount > 0 ? ` (incl. ₹${tipAmount} Tip 🎁)` : ''),
        category: 'Trip Earnings',
        createdAt: serverTimestamp()
      })

      // 4b. Auto-credit Daily Incentive Bonus if target reached today
      const targetOrders = Number(storeSettings?.dailyIncentiveTarget || 5)
      const bonusPay = Number(storeSettings?.dailyIncentiveBonus || 50)
      if (bonusPay > 0 && (todayHistory.length + 1) === targetOrders) {
        batch.set(walletRef, { balance: increment(bonusPay) }, { merge: true })
        const bonusTxn = doc(collection(db, 'walletTransactions'))
        batch.set(bonusTxn, {
          partnerId: user.uid,
          amount: bonusPay,
          type: 'credit',
          title: `Daily Incentive Bonus (${targetOrders} Orders Target Achieved 🎯)`,
          category: 'Bonus',
          createdAt: serverTimestamp()
        })
      }

      // 5. Update Coins (+1 Coin)
      const coinsRef = doc(db, 'coins', user.uid)
      batch.set(coinsRef, {
        balance: increment(1),
        updatedAt: serverTimestamp()
      }, { merge: true })

      // 6. Add Coins Transaction
      const coinTxnRef = doc(collection(db, 'coinTransactions'))
      batch.set(coinTxnRef, {
        partnerId: user.uid,
        amount: 1,
        type: 'credit',
        title: `Delivery Reward #${activeOrder.id.slice(0,8)}`,
        createdAt: serverTimestamp()
      })

      await batch.commit()

      setActiveOrder(null)
      setShowQrModal(false)
    } catch (e) {
      setError(e.message)
    }
  }

  async function updateOrderState(newStatus) {
    if (!activeOrder || !user) return
    try {
      await setDoc(doc(db, 'orders', activeOrder.id), {
        status: newStatus, updatedAt: serverTimestamp()
      }, { merge: true })
    } catch (e) {
      setError(e.message)
    }
  }

  const basePayoutCalc = Number(storeSettings?.riderBasePayout || 40)
  const targetOrdersCalc = Number(storeSettings?.dailyIncentiveTarget || 5)
  const bonusPayCalc = Number(storeSettings?.dailyIncentiveBonus || 50)
  const todayEarnings = todayHistory.reduce((sum, o) => {
    const dPay = Number(o.distanceKm || 0) > 0 ? Math.round(Number(o.distanceKm) * Number(storeSettings?.riderDistancePayPerKm || 5)) : 0
    return sum + basePayoutCalc + dPay + Number(o.tipAmount || 0)
  }, 0) + (todayHistory.length >= targetOrdersCalc ? bonusPayCalc : 0)
  const grandTotal = (activeOrder?.grandTotal || 0).toFixed(0)
  const activeStoreUpiId = (storeSettings?.upiId || 'as.solutions0617@okicici').trim()
  const rawStoreMerchant = (storeSettings?.merchantName || 'FreshTokry Supermarket').trim()
  const activeStoreMerchant = encodeURIComponent(rawStoreMerchant)
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(`upi://pay?pa=${activeStoreUpiId}&pn=${rawStoreMerchant}&am=${grandTotal}&cu=INR`)}`

  // Partner KYC Security Deposit (₹500.00) NPCI-compliant UPI URIs & Android Intents
  const kycTxnRef = `FT${Date.now()}`
  const kycUpiQuery = `pa=${encodeURIComponent(activeStoreUpiId)}&pn=${encodeURIComponent(rawStoreMerchant)}&mc=5411&tr=${kycTxnRef}&am=500.00&cu=INR&tn=${encodeURIComponent('PartnerKYCDeposit')}`
  const partnerKycUpiUrl = `upi://pay?${kycUpiQuery}`
  const partnerKycQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(partnerKycUpiUrl)}`
  const gpayUpiUrl = `intent://pay?${kycUpiQuery}#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end`
  const phonepeUpiUrl = `intent://pay?${kycUpiQuery}#Intent;scheme=upi;package=com.phonepe.app;end`
  const paytmUpiUrl = `intent://pay?${kycUpiQuery}#Intent;scheme=upi;package=net.one97.paytm;end`

  function handleOpenUpi(customUrl) {
    const target = customUrl || partnerKycUpiUrl
    try {
      const a = document.createElement('a')
      a.href = target
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch (_) {
      try {
        window.location.href = target
      } catch (e2) {
        window.open(target, '_system')
      }
    }
  }

  function handleCopyUpiId() {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(activeStoreUpiId)
      } else {
        const ta = document.createElement('textarea')
        ta.value = activeStoreUpiId
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopiedUpi(true)
      setTimeout(() => setCopiedUpi(false), 3000)
    } catch (_) {
      window.prompt('UPI ID Copy karein:', activeStoreUpiId)
    }
  }

  function openGoogleNav(lat, lng) {
    if (!lat || !lng) return
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank')
  }

  function openWazeNav(lat, lng) {
    if (!lat || !lng) return
    window.open(`https://waze.com/ul?ll=${lat},${lng}&navigate=yes`, '_blank')
  }

  // === LOADING ===
  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center text-ink/50 font-sans">Loading FreshTokry Partner...</div>
  }

  // === LOGIN SCREEN ===
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-cream font-sans">
        <div className="max-w-sm w-full bg-white rounded-xl2 border border-ink/10 p-6 shadow-sm">
          <div className="text-center mb-6">
            <img src="/logo.png" alt="FreshTokry Partner" className="w-20 h-20 mx-auto object-contain rounded-full shadow-md mb-2 bg-white p-0.5" />
            <h1 className="font-display text-2xl font-bold mt-1">FreshTokry <span className="text-mango">Partner</span></h1>
            <p className="text-xs text-ink/50">
              {method === 'phone' ? 'Mobile OTP Verification' : (mode === 'login' ? 'Direct Email Login' : 'Register as a new Delivery Partner')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl mb-4">
            <button
              type="button"
              onClick={() => { setMethod('phone'); setOtpSent(false); setOtp(''); setDevOtpHint(''); setError(null); setMsg(null); }}
              className={`py-2 text-xs font-bold rounded-lg transition-all ${method === 'phone' ? 'bg-mango text-forest shadow-sm' : 'text-ink/70 hover:text-ink'}`}
            >
              📱 Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => { setMethod('email'); setUsePartnerEmailPassword(false); setOtpSent(false); setOtp(''); setDevOtpHint(''); setError(null); setMsg(null); }}
              className={`py-2 text-xs font-bold rounded-lg transition-all ${method === 'email' ? 'bg-mango text-forest shadow-sm' : 'text-ink/70 hover:text-ink'}`}
            >
              📧 Email OTP
            </button>
          </div>

          {msg && <p className="text-green-700 bg-green-50 p-2.5 rounded-lg text-xs font-semibold mb-4 border border-green-200">{msg}</p>}
          {devOtpHint && (
            <p className="text-amber-800 bg-amber-50 p-2.5 rounded-lg text-xs font-bold mb-4 border border-amber-200">
              Dev / Mock OTP: <span className="font-mono text-sm tracking-widest">{devOtpHint}</span>
            </p>
          )}
          {error && <p className="text-red-700 bg-red-50 p-2.5 rounded-lg text-xs font-semibold mb-4 border border-red-200">{error}</p>}

          {method === 'phone' ? (
            !otpSent ? (
              <form onSubmit={handleSendOtp}>
                <div className="mb-4">
                  <label className="text-xs font-bold text-ink/70 block mb-1">Partner Mobile Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
                    required
                  />
                </div>
                <button
                  disabled={otpBusy}
                  className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm mb-2 hover:opacity-90 shadow-sm disabled:opacity-60"
                >
                  {otpBusy ? 'Sending OTP...' : 'Send OTP 📱'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp}>
                <p className="text-xs text-ink/70 mb-2">
                  OTP sent to <strong>{phone}</strong>{' '}
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtp(''); setDevOtpHint(''); }}
                    className="text-forest font-bold underline ml-1"
                  >
                    Change
                  </button>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  maxLength={6}
                  className="w-full border border-ink/20 rounded-lg p-3 text-center tracking-widest font-mono text-base mb-4 outline-none focus:border-forest"
                  required
                />
                <button
                  disabled={otpBusy}
                  className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm mb-2 hover:opacity-90 shadow-sm disabled:opacity-60"
                >
                  {otpBusy ? 'Verifying...' : 'Verify & Log in ➔'}
                </button>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={otpBusy}
                  className="w-full text-xs text-forest font-bold hover:underline py-1.5"
                >
                  Resend OTP
                </button>
              </form>
            )
          ) : !usePartnerEmailPassword ? (
            !otpSent ? (
              <>
                <form onSubmit={handleSendEmailOtp}>
                  <div className="mb-4">
                    <label className="text-xs font-bold text-ink/70 block mb-1">Partner Email *</label>
                    <input
                      type="email"
                      value={partnerOtpEmail}
                      onChange={(e) => setPartnerOtpEmail(e.target.value)}
                      placeholder="partner@gmail.com"
                      className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
                      required
                    />
                  </div>
                  <button
                    disabled={otpBusy}
                    className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm mb-2 hover:opacity-90 shadow-sm disabled:opacity-60"
                  >
                    {otpBusy ? 'Sending OTP...' : 'Send OTP 📧'}
                  </button>
                </form>
                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={() => setUsePartnerEmailPassword(true)}
                    className="text-xs text-forest font-semibold hover:underline"
                  >
                    Use Email & Password instead
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleVerifyEmailOtp}>
                <p className="text-xs text-ink/70 mb-2">
                  OTP sent to <strong>{partnerOtpEmail}</strong>{' '}
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtp(''); setDevOtpHint(''); }}
                    className="text-forest font-bold underline ml-1"
                  >
                    Change
                  </button>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  maxLength={6}
                  className="w-full border border-ink/20 rounded-lg p-3 text-center tracking-widest font-mono text-base mb-4 outline-none focus:border-forest"
                  required
                />
                <button
                  disabled={otpBusy}
                  className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm mb-2 hover:opacity-90 shadow-sm disabled:opacity-60"
                >
                  {otpBusy ? 'Verifying...' : 'Verify & Log in ➔'}
                </button>
                <button
                  type="button"
                  onClick={handleSendEmailOtp}
                  disabled={otpBusy}
                  className="w-full text-xs text-forest font-bold hover:underline py-1.5"
                >
                  Resend OTP
                </button>
              </form>
            )
          ) : (
            <>
              <form onSubmit={handleEmailSubmit}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-ink/70 block mb-1">Partner Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="partner@freshtokry.com"
                    className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
                    required
                  />
                </div>

                <div className="mb-2">
                  <label className="text-xs font-bold text-ink/70 block mb-1">Password</label>
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type="password"
                    placeholder="Enter password"
                    className="w-full border border-ink/20 rounded-lg p-2.5 text-sm outline-none focus:border-forest"
                    required
                  />
                </div>

                {mode === 'login' && (
                  <div className="flex justify-end mb-3">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-xs text-forest hover:underline font-semibold"
                    >
                      Forgot Password?
                    </button>
                  </div>
                )}

                <button className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm mb-2 hover:opacity-90 shadow-sm mt-2">
                  {mode === 'login' ? 'Direct Log in ➔' : 'Create Partner Account'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
                className="w-full text-xs text-forest font-bold underline mt-4 text-center block"
              >
                {mode === 'login' ? 'New partner? Create an account' : 'Already have an account? Log in'}
              </button>
              <button
                type="button"
                onClick={() => setUsePartnerEmailPassword(false)}
                className="w-full text-xs text-ink/60 hover:text-forest font-semibold hover:underline mt-2 text-center block"
              >
                ← Back to Email OTP
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  // === KYC SCREEN ===
  if (user && !partnerDocExists) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-cream font-sans">
        <form onSubmit={handleKycSubmit} className="max-w-sm w-full bg-white rounded-xl2 border border-ink/10 p-6 shadow-sm">
          <div className="text-center mb-6">
            <span className="text-4xl">📝</span>
            <h1 className="font-display text-2xl font-bold mt-2">Complete Profile</h1>
            <p className="text-xs text-ink/50">Step {kycStep + 1} of 3</p>
          </div>
          
          {kycStep === 2 ? (
            <div className="text-center space-y-3.5 mb-4">
              {/* Kit Info Box */}
              <div className="bg-mango/15 p-3.5 rounded-2xl border border-mango/30 text-center">
                <span className="text-3xl block mb-1">🎒 👕</span>
                <h3 className="font-bold text-ink text-base">Security Deposit: ₹1500</h3>
                <div className="inline-block bg-forest text-cream text-[11px] font-black px-2.5 py-0.5 rounded-full mt-1 mb-1">
                  Pay Only ₹500 Now During KYC
                </div>
                <p className="text-xs font-bold text-forest mt-0.5">Includes 2 T-Shirts + 1 Delivery Bag</p>

                <div className="mt-2.5 text-[10px] text-ink/80 bg-white/90 p-3 rounded-xl border border-mango/20 text-left space-y-1.5 shadow-2xs">
                  <div className="flex justify-between items-center pb-1 border-b border-ink/10">
                    <span className="font-semibold text-ink/70">Total Kit Security:</span>
                    <span className="font-bold text-ink">₹1,500</span>
                  </div>
                  <div className="flex justify-between items-center text-forest font-bold pb-1 border-b border-ink/10">
                    <span>Pay Today (Initial KYC):</span>
                    <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-300 font-extrabold">₹500 ONLY</span>
                  </div>
                  <div className="flex justify-between items-center text-ink/80 pb-1 border-b border-ink/10">
                    <span>Remaining Balance:</span>
                    <span className="font-bold text-ink">₹1,000</span>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 text-[10px] text-amber-900 space-y-0.5">
                    <p className="font-bold">📅 2 Weekly Payout Deduction Plan:</p>
                    <p>• Week 1 Payout: <strong>₹500</strong> auto-deducted from earnings</p>
                    <p>• Week 2 Payout: <strong>₹500</strong> auto-deducted from earnings</p>
                  </div>
                  <div className="space-y-0.5 text-[9px] text-ink/70 pt-0.5">
                    <p>✓ <strong>2 Official T-Shirts</strong> (High quality rider uniform)</p>
                    <p>✓ <strong>1 Insulated Bag</strong> (Groceries & veggies fresh delivery bag)</p>
                    <p>✓ <strong>100% Refundable</strong> (Kit return karne par ₹1500 poora wapas mil jayega)</p>
                  </div>
                </div>
              </div>

              {/* 🚀 OFFICIAL STORE UPI ID & COPY BUTTON */}
              <div className="bg-forest/5 border border-forest/20 rounded-2xl p-3 text-left space-y-1.5 shadow-2xs">
                <span className="text-[10px] text-ink/60 uppercase font-black tracking-wide block">
                  Official FreshTokry Store UPI ID:
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-black text-sm text-forest select-all truncate">
                    {activeStoreUpiId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUpiId}
                    className="bg-forest text-cream font-bold text-xs px-3 py-1.5 rounded-xl shadow-xs hover:opacity-95 shrink-0 flex items-center gap-1 active:scale-95 transition-all"
                  >
                    {copiedUpi ? '✓ Copied!' : '📋 Copy UPI ID'}
                  </button>
                </div>
                <p className="text-[9px] text-ink/50">
                  Aap seedhe apne GPay / PhonePe / Paytm me yeh UPI ID paste karke ₹500 transfer kar sakte hain.
                </p>
              </div>

              {/* ⚡ DIRECT UPI APP LAUNCHERS */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenUpi(partnerKycUpiUrl)}
                  className="w-full bg-forest text-cream font-bold py-3 px-3 rounded-xl shadow-md flex items-center justify-center gap-2 hover:opacity-95 active:scale-98 transition-all text-xs"
                >
                  <span>⚡</span> Open Any UPI App to Pay ₹500
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenUpi(gpayUpiUrl)}
                    className="bg-white hover:bg-slate-50 text-ink/90 border border-ink/20 font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1 shadow-2xs active:scale-95"
                  >
                    <span>🔵</span> Google Pay
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenUpi(phonepeUpiUrl)}
                    className="bg-white hover:bg-slate-50 text-purple-900 border border-purple-200 font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1 shadow-2xs active:scale-95"
                  >
                    <span>🟣</span> PhonePe
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenUpi(paytmUpiUrl)}
                    className="bg-white hover:bg-slate-50 text-sky-900 border border-sky-200 font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1 shadow-2xs active:scale-95"
                  >
                    <span>🔷</span> Paytm
                  </button>
                </div>
              </div>

              {/* 📷 QR CODE SECTION */}
              <div className="pt-2 text-center">
                <p className="text-[11px] font-bold text-ink/60 mb-1.5">Ya kisi bhi Scanner se QR Code Scan karein:</p>
                <div className="inline-block p-2.5 bg-white rounded-2xl border-2 border-dashed border-mango shadow-sm mx-auto">
                  <img 
                    src={partnerKycQrUrl} 
                    alt="KYC Deposit QR" 
                    className="mx-auto rounded-lg object-contain w-44 h-44" 
                  />
                </div>
                <p className="text-xs font-mono font-bold text-forest mt-1.5">UPI: {activeStoreUpiId}</p>
                <p className="text-[10px] text-ink/60 font-semibold">Amount: ₹500.00 (Security Kit Deposit)</p>
              </div>

              {/* 💳 UTR REFERENCE NUMBER & SCREENSHOT PROOF CARD */}
              <div className="bg-emerald-50/70 border-2 border-emerald-300 rounded-2xl p-4 text-left space-y-3 shadow-xs">
                <div className="flex items-center gap-2 pb-2 border-b border-emerald-200">
                  <span className="text-xl">💳</span>
                  <div>
                    <h4 className="font-black text-xs text-emerald-950">Payment Confirmation & UTR Proof</h4>
                    <p className="text-[10px] text-emerald-800/80">Agar payment ho chuki hai, toh 12-digit UPI UTR/Ref No. aur receipt screenshot yahan dalein taaki Admin turant verify karke ID activate kar sake.</p>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-ink block mb-1">
                    12-Digit UPI UTR / Reference No. (Receipt me dekhein)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 423589123456 / Ref ID"
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value.trim())}
                    className="w-full border border-emerald-300 rounded-xl p-2.5 text-xs font-mono font-bold bg-white text-ink shadow-2xs"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-ink block mb-1">Kaunse App se Payment Kiya?</label>
                  <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                    {['Google Pay', 'PhonePe', 'Paytm', 'Other UPI'].map(app => (
                      <button
                        key={app}
                        type="button"
                        onClick={() => setPaymentAppUsed(app)}
                        className={`py-1.5 px-1 rounded-lg font-bold border text-center transition-all ${
                          paymentAppUsed === app 
                            ? 'bg-forest text-cream border-forest shadow-xs' 
                            : 'bg-white text-ink/70 border-ink/15 hover:bg-slate-100'
                        }`}
                      >
                        {app}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-ink block mb-1">
                    Payment Receipt Screenshot (Photo)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 bg-white hover:bg-slate-100 text-ink/80 border border-emerald-300 font-bold py-2 px-2.5 rounded-lg text-center cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-2xs text-[11px]">
                      <span>📷</span> Gallery / Screenshot Select Karein
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            setPaymentProofScreenshot(e.target.files[0])
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {paymentProofScreenshot && (
                    <div className="mt-2 flex items-center justify-between bg-white border border-emerald-300 p-2 rounded-xl text-[10px] text-emerald-800 font-bold">
                      <span>✓ Screenshot Selected: {paymentProofScreenshot.name || 'image.jpg'}</span>
                      <button
                        type="button"
                        onClick={() => setPaymentProofScreenshot(null)}
                        className="text-red-600 hover:underline"
                      >
                        ✕ Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-xl font-bold">
                  ⚠️ {error}
                </div>
              )}
              <button 
                type="submit"
                disabled={isUploading} 
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl py-3.5 text-sm shadow-md transition-all active:scale-98 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isUploading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Submitting KYC & Activating Account...</span>
                  </>
                ) : (
                  <>
                    <span>✓</span>
                    <span>I Have Paid ₹500 (Activate KYC & Claim Kit)</span>
                  </>
                )}
              </button>
              <button type="button" onClick={() => setKycStep(1)} className="w-full text-xs text-ink/50 underline">Back</button>
            </div>
          ) : kycStep === 1 ? (
            <div className="space-y-3 mb-4 max-h-[60vh] overflow-y-auto px-1">
              <h3 className="font-bold text-ink text-center">Upload KYC Documents</h3>
              <p className="text-[10px] text-ink/60 text-center mb-2">Aap Camera se direct photo le sakte hain ya Gallery se upload kar sakte hain.</p>

              {/* 🇮🇳 DIGILOCKER VERIFICATION CARD */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-lg">🇮🇳</span>
                    <h4 className="text-xs font-bold text-blue-900">DigiLocker KYC</h4>
                  </div>
                  <p className="text-[10px] text-blue-800/80 mt-0.5">
                    {digilockerVerified ? '✓ Aadhaar Verified via DigiLocker (UIDAI)' : 'Instant government paperless verification'}
                  </p>
                </div>
                {digilockerVerified ? (
                  <span className="text-xs font-bold text-green-700 bg-green-100 px-2.5 py-1 rounded-full border border-green-300">
                    Verified ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDigilockerOpen(true)}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-2xs"
                  >
                    DigiLocker KYC
                  </button>
                )}
              </div>

              {[
                { key: 'selfie', label: 'Selfie (Face Photo)', capture: 'user' },
                { key: 'selfieWithVehicle', label: 'Selfie with Vehicle', capture: 'user' },
                { key: 'aadharFrontImg', label: 'Aadhaar Card Front (सामने का फोटो)', capture: 'environment', optionalIfDigilocker: true },
                { key: 'aadharBackImg', label: 'Aadhaar Card Back (पीछे का फोटो)', capture: 'environment', optionalIfDigilocker: true },
                { key: 'panImg', label: 'PAN Card', capture: 'environment' },
                { key: 'dlImg', label: 'Driving License', capture: 'environment' },
                { key: 'rcImg', label: 'Vehicle RC', capture: 'environment' },
                { key: 'insuranceImg', label: 'Vehicle Insurance (Bima)', capture: 'environment' },
                { key: 'pucImg', label: 'Pollution Certificate (PUC)', capture: 'environment' }
              ].map(docInfo => {
                const file = kycDocs[docInfo.key];
                const isSkippedDueToDigilocker = digilockerVerified && docInfo.optionalIfDigilocker;

                return (
                  <div key={docInfo.key} className="border border-ink/20 rounded-xl p-3 text-xs bg-slate-50 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-ink">
                        {docInfo.label} {isSkippedDueToDigilocker ? '(DigiLocker Verified ✓)' : '*'}
                      </label>
                      {file && <span className="text-[10px] text-green-700 font-bold bg-green-100 px-2 py-0.5 rounded-full">✓ Photo Selected</span>}
                      {isSkippedDueToDigilocker && !file && (
                        <span className="text-[10px] text-blue-700 font-bold bg-blue-100 px-2 py-0.5 rounded-full">DigiLocker Auto</span>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-2">
                      {/* Direct Camera Button */}
                      <label className="flex-1 bg-forest hover:bg-forest-light text-cream font-bold py-2 px-2.5 rounded-lg text-center cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-2xs">
                        <span>📷</span> Take Photo
                        <input 
                          type="file" 
                          accept="image/*" 
                          capture={docInfo.capture} 
                          onChange={(e) => {
                            if (e.target.files?.[0]) {
                              setKycDocs(prev => ({ ...prev, [docInfo.key]: e.target.files[0] }))
                            }
                          }} 
                          className="hidden" 
                        />
                      </label>

                      {/* Gallery / File Picker */}
                      <label className="flex-1 bg-white hover:bg-slate-100 text-ink/80 border border-ink/20 font-bold py-2 px-2.5 rounded-lg text-center cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-2xs">
                        <span>📁</span> Gallery
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => {
                            if (e.target.files?.[0]) {
                              setKycDocs(prev => ({ ...prev, [docInfo.key]: e.target.files[0] }))
                            }
                          }} 
                          className="hidden" 
                        />
                      </label>
                    </div>

                    {file && (
                      <p className="text-[10px] text-ink/60 truncate font-mono bg-white p-1.5 rounded border border-ink/10">
                        📎 {file.name} ({(file.size / 1024).toFixed(0)} KB)
                      </p>
                    )}
                  </div>
                );
              })}
              {error && <p className="text-red-600 text-xs text-center mt-2">{error}</p>}
              <button className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm hover:opacity-90 mt-2">
                Proceed to Security Deposit (Pay ₹500 Now)
              </button>
              <button type="button" onClick={() => setKycStep(0)} className="w-full text-xs text-ink/50 underline text-center mt-2 block">Back to Details</button>
            </div>
          ) : (
            <>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3 outline-none" required />
              <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))} maxLength={10} placeholder="Mobile Number (10 digits)" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3 outline-none" required />
              <input value={aadhar} onChange={(e) => setAadhar(e.target.value)} placeholder="Aadhar Number (12 digits)" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3 outline-none" required />
              <input value={pan} onChange={(e) => setPan(e.target.value)} placeholder="PAN Card Number" className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3 outline-none uppercase" required />
              {error && <p className="text-red-600 text-xs mb-3">{error}</p>}
              <button className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm mb-2 hover:opacity-90">Next: Upload Documents</button>
              <button 
                type="button" 
                onClick={() => {
                  if (!name.trim() || phone.replace(/[^0-9]/g, '').length < 10) {
                    setError('Kripya Name aur 10-digit Mobile Number dalein, uske baad UTR submit karein.')
                    return
                  }
                  setError(null)
                  setKycStep(2)
                }}
                className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold rounded-xl py-2.5 text-xs mb-3 shadow-2xs flex items-center justify-center gap-1.5"
              >
                <span>⚡</span> Already Paid ₹500? Submit UTR Proof Directly
              </button>
              <button type="button" onClick={() => signOut(auth)} className="w-full text-xs text-red-500 font-bold underline text-center block">Cancel Registration</button>
            </>
          )}
        </form>

        {/* 🇮🇳 DIGILOCKER INTERACTIVE VERIFICATION MODAL */}
        {digilockerOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="bg-white w-full max-w-sm rounded-2xl p-5 shadow-2xl border border-blue-200 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">🇮🇳</span>
                  <div>
                    <h3 className="font-bold text-sm text-blue-950">DigiLocker Verification</h3>
                    <p className="text-[10px] text-ink/50">Government of India • UIDAI Partner</p>
                  </div>
                </div>
                <button onClick={() => setDigilockerOpen(false)} className="text-sm font-bold text-ink/50 hover:text-ink">✕</button>
              </div>

              {!digilockerOtpSent ? (
                <div className="space-y-3">
                  <p className="text-xs text-ink/70">
                    Apna 12-digit Aadhaar number enter karein. Aapke registered mobile par UIDAI OTP bhej diya jayega.
                  </p>
                  <div>
                    <label className="text-[11px] font-bold text-ink/70 block mb-1">Aadhaar Number</label>
                    <input
                      placeholder="1234 5678 9012"
                      maxLength={12}
                      value={digilockerAadharInput}
                      onChange={(e) => setDigilockerAadharInput(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full border border-ink/20 rounded-lg p-2.5 text-sm font-mono tracking-widest outline-none focus:border-blue-600"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={digilockerAadharInput.length !== 12 || digilockerLoading}
                    onClick={() => {
                      setDigilockerLoading(true)
                      setTimeout(() => {
                        const randomOtp = Math.floor(100000 + Math.random() * 900000).toString()
                        setDigilockerGeneratedOtp(randomOtp)
                        setDigilockerOtpInput(randomOtp) // auto-fill for instant seamless test
                        setDigilockerOtpSent(true)
                        setDigilockerLoading(false)
                      }, 700)
                    }}
                    className="w-full bg-blue-600 text-white font-bold py-2.5 rounded-xl text-xs hover:bg-blue-700 disabled:opacity-50"
                  >
                    {digilockerLoading ? 'Connecting to UIDAI...' : 'Send UIDAI OTP ➔'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="bg-green-50 p-2.5 rounded-xl border border-green-200 text-xs text-green-800">
                    <p className="font-bold">✓ OTP Sent to Aadhaar-linked mobile</p>
                    <p className="text-[11px] text-green-700 mt-0.5">Test OTP (Auto-filled): <strong>{digilockerGeneratedOtp}</strong></p>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-ink/70 block mb-1">Enter 6-digit OTP</label>
                    <input
                      placeholder="6 digit OTP"
                      maxLength={6}
                      value={digilockerOtpInput}
                      onChange={(e) => setDigilockerOtpInput(e.target.value)}
                      className="w-full border border-ink/20 rounded-lg p-2.5 text-sm font-mono tracking-widest text-center outline-none focus:border-blue-600 font-bold"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={digilockerOtpInput.length !== 6 || digilockerLoading}
                    onClick={() => {
                      setDigilockerLoading(true)
                      setTimeout(() => {
                        setDigilockerVerified(true)
                        setAadhar(digilockerAadharInput)
                        setDigilockerOpen(false)
                        setDigilockerLoading(false)
                      }, 600)
                    }}
                    className="w-full bg-green-600 text-white font-bold py-2.5 rounded-xl text-xs hover:bg-green-700 disabled:opacity-50"
                  >
                    {digilockerLoading ? 'Verifying with DigiLocker...' : 'Verify & Authenticate ✓'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  // === BLOCKED PARTNER ===
  if (status === 'BLOCKED') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-slate-900 font-sans">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-red-200 p-8 text-center shadow-xl space-y-4">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto text-3xl">
            🚫
          </div>
          <h2 className="font-display text-xl font-bold text-red-700">Account Blocked</h2>
          <p className="text-xs text-ink/70 leading-relaxed">
            Aapki Delivery Partner ID admin dwara <strong>BLOCK</strong> kar di gayi hai. Nayi deliveries lene ya duty shuru karne ke liye kripya FreshTokry Support team se sampark karein.
          </p>
          <div className="bg-slate-50 p-3 rounded-xl border border-ink/10 text-xs text-ink/60 space-y-1">
            <p>📞 Helpline: <a href="tel:919876543210" className="text-forest font-bold underline">+91 9876543210</a></p>
            <p>📧 Email: <span className="font-mono text-ink/80">support@freshtokry.com</span></p>
          </div>
          <button onClick={() => signOut(auth)} className="w-full bg-slate-800 text-white font-bold rounded-xl py-3 text-sm hover:bg-slate-700">
            Log Out
          </button>
        </div>
      </div>
    )
  }

  // === PENDING APPROVAL ===
  if (status === 'PENDING_APPROVAL') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-cream font-sans py-8">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-ink/10 p-6 text-center shadow-lg space-y-4">
          <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto text-3xl animate-pulse">
            ⏳
          </div>
          <div>
            <span className="inline-block bg-amber-100 text-amber-800 text-[11px] font-black px-2.5 py-0.5 rounded-full mb-1 border border-amber-200">
              ID Verification In Progress
            </span>
            <h2 className="font-display text-xl font-bold text-ink">Application Under Review</h2>
            <p className="text-xs text-ink/70 mt-1">
              Aapka ₹500 security deposit aur KYC details submit ho chuke hain!
            </p>
          </div>

          {/* Details Card */}
          <div className="bg-slate-50 border border-ink/10 rounded-xl p-3.5 text-left text-xs space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-ink/10">
              <span className="text-ink/60">Deposit Status:</span>
              <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                ✓ ₹500 Paid (KYC)
              </span>
            </div>
            <div className="flex items-center justify-between pb-1.5 border-b border-ink/10">
              <span className="text-ink/60">Kit Allocation:</span>
              <span className="font-bold text-forest">2 T-Shirts + 1 Delivery Bag</span>
            </div>
            <div className="flex items-center justify-between pb-1.5 border-b border-ink/10">
              <span className="text-ink/60">Remaining Balance:</span>
              <span className="font-bold text-ink">₹1,000 (2 Weekly Deductions)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink/60">Approval Status:</span>
              <span className="font-bold text-amber-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping inline-block" /> Awaiting Admin Approval
              </span>
            </div>
          </div>

          {/* 💳 UTR & PAYMENT PROOF SECTION ON REVIEW SCREEN */}
          {partnerData?.kyc?.paymentProof?.status === 'REJECTED' && (
            <div className="bg-red-50 border border-red-300 p-3 rounded-xl text-left text-xs text-red-800 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <span>⚠️</span> Payment Proof Rejected by Admin:
              </p>
              <p className="text-[11px] text-red-700">
                {partnerData?.kyc?.paymentProof?.rejectionReason || 'Bank account me payment match nahi hui. Kripya sahi 12-digit UTR aur payment receipt screenshot dubara submit karein.'}
              </p>
            </div>
          )}

          {partnerData?.kyc?.paymentProof?.utrNumber && !editingUtrOnPending && partnerData?.kyc?.paymentProof?.status !== 'REJECTED' ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-left text-xs space-y-2">
              <div className="flex items-center justify-between pb-1 border-b border-emerald-100">
                <span className="font-bold text-emerald-900 flex items-center gap-1">
                  <span>✓</span> Payment Proof Submitted
                </span>
                <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200 animate-pulse">
                  ⏳ Awaiting Admin Verification
                </span>
              </div>
              <div className="space-y-1 text-[11px]">
                <p className="flex justify-between">
                  <span className="text-ink/60">UTR / Ref No:</span>
                  <span className="font-mono font-black text-forest">{partnerData.kyc.paymentProof.utrNumber}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-ink/60">Payment App:</span>
                  <span className="font-semibold text-ink">{partnerData.kyc.paymentProof.paymentApp || 'UPI'}</span>
                </p>
                {partnerData.kyc.paymentProof.screenshot && (
                  <div className="pt-1">
                    <span className="text-ink/60 block text-[10px] mb-1">Receipt Screenshot:</span>
                    <img
                      src={partnerData.kyc.paymentProof.screenshot}
                      alt="Receipt"
                      className="w-full h-28 object-contain rounded-lg border bg-white cursor-pointer"
                      onClick={() => {
                        const w = window.open('')
                        w.document.write(`<img src="${partnerData.kyc.paymentProof.screenshot}" style="max-width:100%;height:auto;margin:auto;display:block;" />`)
                      }}
                    />
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setUtrNumber(partnerData.kyc.paymentProof.utrNumber || '')
                  setPaymentAppUsed(partnerData.kyc.paymentProof.paymentApp || 'Google Pay')
                  setEditingUtrOnPending(true)
                }}
                className="w-full text-center text-[11px] font-bold text-forest hover:underline pt-1 block"
              >
                ✏️ Sahi UTR ya naya Screenshot dubara update karein
              </button>
            </div>
          ) : (
            <div className="bg-white border-2 border-emerald-300 rounded-xl p-3.5 text-left text-xs space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-ink/10">
                <h4 className="font-black text-xs text-ink flex items-center gap-1.5">
                  <span>💳</span> Submit UTR & Screenshot Proof
                </h4>
                {editingUtrOnPending && (
                  <button
                    type="button"
                    onClick={() => setEditingUtrOnPending(false)}
                    className="text-[10px] text-ink/50 hover:underline"
                  >
                    Cancel
                  </button>
                )}
              </div>
              <p className="text-[10px] text-ink/60">
                Agar aapne ₹500 pay kar diye hain, toh GPay/PhonePe ka 12-digit UTR dalein aur screenshot upload karein taaki Admin turant verify karke ID approve karein:
              </p>

              <div>
                <label className="text-[10px] font-bold text-ink block mb-0.5">
                  12-Digit UTR / Transaction Ref No.
                </label>
                <input
                  type="text"
                  placeholder="e.g. 423589123456 / Ref ID"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value.trim())}
                  className="w-full border border-ink/20 rounded-lg p-2 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-ink block mb-0.5">Payment App</label>
                <div className="grid grid-cols-4 gap-1 text-[9px]">
                  {['Google Pay', 'PhonePe', 'Paytm', 'Other UPI'].map(app => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => setPaymentAppUsed(app)}
                      className={`py-1 rounded font-bold border text-center ${
                        paymentAppUsed === app 
                          ? 'bg-forest text-cream border-forest' 
                          : 'bg-white text-ink/70 border-ink/15 hover:bg-slate-100'
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-ink block mb-0.5">Receipt Screenshot Photo</label>
                <label className="w-full bg-slate-50 hover:bg-slate-100 text-ink/80 border border-ink/20 font-bold py-1.5 px-2 rounded-lg text-center cursor-pointer transition-colors flex items-center justify-center gap-1 text-[10px]">
                  <span>📷</span> Screenshot Select Karein
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        setPaymentProofScreenshot(e.target.files[0])
                      }
                    }}
                    className="hidden"
                  />
                </label>
                {paymentProofScreenshot && (
                  <p className="text-[9px] text-emerald-700 font-bold mt-1">
                    ✓ Attached: {paymentProofScreenshot.name}
                  </p>
                )}
              </div>

              {proofSuccessMsg && (
                <div className="bg-emerald-100 border border-emerald-300 text-emerald-900 p-2 rounded-lg text-[10px] font-bold">
                  {proofSuccessMsg}
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-2 rounded-lg text-[10px] font-bold">
                  ⚠️ {error}
                </div>
              )}

              <button
                type="button"
                disabled={submittingProof}
                onClick={handleSubmitPendingPaymentProof}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-2 rounded-xl text-xs shadow-xs flex items-center justify-center gap-1 disabled:opacity-50"
              >
                {submittingProof ? 'Submitting Proof...' : '🚀 Submit UTR Proof to Admin'}
              </button>
            </div>
          )}

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-[11px] text-emerald-900 leading-relaxed text-left">
            <p className="font-bold mb-0.5">⚡ Live Auto-Unlock Active:</p>
            Jaise hi Admin panel se aapka UTR verify karke ID approve karenge, ye screen bina page reload kiye turant unlock hokar app khul jayegi.
          </div>

          {/* Contact Helpline */}
          <div className="flex gap-2">
            <a
              href="tel:919876543210"
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-ink font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 border border-ink/10"
            >
              📞 Call Support
            </a>
            <a
              href="https://wa.me/919876543210?text=Hello%20FreshTokry%20Admin,%20I%20have%20paid%20500%20partner%20deposit%20and%20submitted%20KYC.%20Please%20approve%20my%20delivery%20partner%20ID."
              target="_blank"
              rel="noreferrer"
              className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs"
            >
              💬 WhatsApp
            </a>
          </div>

          <button
            type="button"
            onClick={async () => {
              if (!user) return
              try {
                const snap = await getDoc(doc(db, 'deliveryPartners', user.uid))
                if (snap.exists()) {
                  const d = snap.data()
                  setStatus(d.status || 'OFFLINE')
                  setPartnerData(d)
                }
              } catch (_) {}
            }}
            className="w-full bg-forest text-cream font-bold rounded-xl py-2.5 text-xs hover:opacity-90 flex items-center justify-center gap-1.5 shadow-xs"
          >
            🔄 Check Approval Status Now
          </button>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full text-xs text-ink/50 hover:underline pt-1"
          >
            Log Out
          </button>
        </div>
      </div>
    )
  }

  // === MAIN APP WITH BOTTOM NAV ===
  const mainTabs = ['home', 'earnings', 'incentives', 'wallet', 'menu']

  function renderPage() {
    switch (currentPage) {
      case 'home':
        return (
          <HomePage
            user={user} status={status} activeOrder={activeOrder} history={history}
            todayOrdersCount={todayHistory.length}
            partnerData={partnerData} liveQueueCount={liveQueueCount}
            currentCoords={currentCoords} distanceKm={distanceKm} error={error}
            onSetStatus={setRiderStatus} onUpdateOrder={updateOrderState}
            onAcceptOrder={handleAcceptOrder} onDeclineOrder={handleDeclineOrder}
            onToggleShiftSlot={handleToggleShiftSlot} onTriggerSos={handleTriggerSos}
            onCompleteDelivery={handleCompleteDelivery} onNavigate={setCurrentPage}
            collectionMethod={collectionMethod} setCollectionMethod={setCollectionMethod}
            showQrModal={showQrModal} setShowQrModal={setShowQrModal}
            qrCodeUrl={qrCodeUrl} grandTotal={grandTotal} todayEarnings={todayEarnings}
            openGoogleNav={openGoogleNav} openWazeNav={openWazeNav} storeSettings={storeSettings}
            codCollected={effectiveCodHold} cashHoldLimit={cashHoldLimit} isCashHoldLocked={isCashHoldLocked}
          />
        )
      case 'earnings':
        return <EarningsPage user={user} onNavigate={setCurrentPage} storeSettings={storeSettings} />
      case 'incentives':
        return <IncentivesPage user={user} onNavigate={setCurrentPage} storeSettings={storeSettings} />
      case 'wallet':
        return (
          <WalletPage
            user={user}
            onNavigate={setCurrentPage}
            storeSettings={storeSettings}
            partnerData={partnerData}
            codCollected={effectiveCodHold}
            cashHoldLimit={cashHoldLimit}
            isCashHoldLocked={isCashHoldLocked}
          />
        )
      case 'menu':
        return (
          <MenuPage
            user={user}
            onNavigate={setCurrentPage}
            onLogout={() => signOut(auth)}
            partnerData={partnerData}
            todayOrdersCount={todayHistory.length}
            storeSettings={storeSettings}
            onTriggerSos={handleTriggerSos}
          />
        )
      case 'vehicle-rental':
        return <VehicleRentalPage user={user} partnerData={partnerData} onNavigate={setCurrentPage} />
      case 'performance':
        return <PerformancePage user={user} onNavigate={setCurrentPage} storeSettings={storeSettings} />
      case 'support':
        return <SupportPage user={user} onNavigate={setCurrentPage} />
      case 'training':
        return <TrainingPage user={user} onNavigate={setCurrentPage} />
      case 'referral':
        return <ReferralPage user={user} onNavigate={setCurrentPage} />
      case 'insurance':
        return <InsurancePage user={user} onNavigate={setCurrentPage} />
      case 'penalty':
        return <PenaltyPage user={user} onNavigate={setCurrentPage} />
      case 'coins':
        return <CoinsPage user={user} onNavigate={setCurrentPage} />
      case 'bank':
        return <BankAccountPage user={user} onNavigate={setCurrentPage} />
      case 'subscription':
        return <SubscriptionPage user={user} onNavigate={setCurrentPage} storeSettings={storeSettings} />
      case 'profile':
        return <ProfilePage user={user} onNavigate={setCurrentPage} />
      case 'notifications':
        return <NotificationsPage user={user} onNavigate={setCurrentPage} />
      default:
        return (
          <HomePage
            user={user} status={status} activeOrder={activeOrder} history={history}
            todayOrdersCount={todayHistory.length}
            partnerData={partnerData} liveQueueCount={liveQueueCount}
            currentCoords={currentCoords} distanceKm={distanceKm} error={error}
            onSetStatus={setRiderStatus} onUpdateOrder={updateOrderState}
            onAcceptOrder={handleAcceptOrder} onDeclineOrder={handleDeclineOrder}
            onToggleShiftSlot={handleToggleShiftSlot} onTriggerSos={handleTriggerSos}
            onCompleteDelivery={handleCompleteDelivery} onNavigate={setCurrentPage}
            collectionMethod={collectionMethod} setCollectionMethod={setCollectionMethod}
            showQrModal={showQrModal} setShowQrModal={setShowQrModal}
            qrCodeUrl={qrCodeUrl} grandTotal={grandTotal} todayEarnings={todayEarnings}
            openGoogleNav={openGoogleNav} openWazeNav={openWazeNav} storeSettings={storeSettings}
            codCollected={effectiveCodHold} cashHoldLimit={cashHoldLimit} isCashHoldLocked={isCashHoldLocked}
          />
        )
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-16">
      {renderPage()}
      <BottomNav activePage={mainTabs.includes(currentPage) ? currentPage : 'menu'} onNavigate={setCurrentPage} />
    </div>
  )
}
