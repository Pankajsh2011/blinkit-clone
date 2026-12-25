import React, { useState, useEffect } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { placeOrder, getNearestStore, getStoreSettings, getCategories } from '../lib/api.js'
import { createYoupiPayment, getYoupiPaymentStatus, cancelYoupiPayment } from '../lib/youpiGateway.js'
import { createCashfreeOrder, getCashfreeOrderStatus, openCashfreeModal } from '../lib/cashfreeGateway.js'
import { db } from '../lib/firebase.js'
import { doc, onSnapshot, setDoc, collection, addDoc, updateDoc, deleteDoc, increment, serverTimestamp, query, where, getDocs, limit } from 'firebase/firestore'

// Generate precise UPI payment deep links and Android Intents
function getUpiDetails(upiId, merchantName, amount, orderId) {
  const cleanUpiId = (upiId || 'freshtokry@upi').trim()
  const name = encodeURIComponent((merchantName || 'FreshTokry Supermarket').trim())
  const note = encodeURIComponent(`FreshTokry Order ${orderId ? '#' + orderId.slice(0, 8) : ''}`)
  const amtStr = Number(amount || 0).toFixed(2)
  const upiQuery = `pa=${encodeURIComponent(cleanUpiId)}&pn=${name}&am=${amtStr}&cu=INR&tn=${note}`

  // Standard Universal UPI intent (opens OS app picker on Android/iOS)
  const universal = `upi://pay?${upiQuery}`

  // Google Pay
  const gpayIntent = `intent://pay?${upiQuery}#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end`
  const gpayTez = `tez://upi/pay?${upiQuery}`

  // PhonePe
  const phonepeIntent = `intent://pay?${upiQuery}#Intent;scheme=upi;package=com.phonepe.app;end`
  const phonepeScheme = `phonepe://pay?${upiQuery}`

  // Paytm
  const paytmIntent = `intent://pay?${upiQuery}#Intent;scheme=paytmmp;package=net.one97.paytm;end`
  const paytmScheme = `paytmmp://pay?${upiQuery}`

  return {
    cleanUpiId,
    universal,
    gpay: { intent: gpayIntent, fallback: gpayTez, direct: universal },
    phonepe: { intent: phonepeIntent, fallback: phonepeScheme, direct: universal },
    paytm: { intent: paytmIntent, fallback: paytmScheme, direct: universal },
  }
}

export default function Checkout() {
  const { items, itemsTotal, clearCart } = useCart()
  const { user, userProfile } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const {
    discount = 0,
    tip = 0,
    instructions = '',
    freebie = null,
    deliveryFee: passedDeliveryFee,
    packagingFee: passedPackagingFee,
    platformFee: passedPlatformFee,
    codFee: passedCodFee,
    gstAmount: passedGstAmount,
    appliedPromo = null
  } = state || {}

  // Address & Contact
  const [address, setAddress] = useState(() => localStorage.getItem('freshtokri_active_location') || '')
  const [city, setCity] = useState(userProfile?.city || '')
  const [pincode, setPincode] = useState(userProfile?.pincode || '')
  const [mobile, setMobile] = useState(userProfile?.phone || '')
  const [email, setEmail] = useState(() => {
    const raw = userProfile?.email || user?.email || ''
    return raw && !raw.endsWith('@otp.freshtokry.com') ? raw : ''
  })
  const [addrSavedMsg, setAddrSavedMsg] = useState('')
  const [lat, setLat] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('freshtokry_location') || 'null')
      return saved?.lat ? Number(saved.lat).toFixed(5) : '29.1492'
    } catch { return '29.1492' }
  })
  const [lng, setLng] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('freshtokry_location') || 'null')
      return saved?.lng ? Number(saved.lng).toFixed(5) : '75.7217'
    } catch { return '75.7217' }
  })

  // Payment Selection
  const [paymentMethod, setPaymentMethod] = useState('UPI')
  const [upiApp, setUpiApp] = useState('phonepe') // 'phonepe' | 'paytm' | 'gpay' | 'any'
  const [storeUpiId, setStoreUpiId] = useState('as.solutions0617@okicici')
  const [upiIdList, setUpiIdList] = useState(['as.solutions0617@okicici'])
  const [splitPart, setSplitPart] = useState(0) // 0=full amount, 1=pehla hissa baki, 2=dusra hissa baki
  const [storeMerchantName, setStoreMerchantName] = useState('FreshTokry Supermarket')
  const [storeSettings, setStoreSettings] = useState(null)
  const [categoryMap, setCategoryMap] = useState({})

  // UI State
  const [step, setStep] = useState('address') // 'address' | 'payment' | 'upi_waiting'
  const [pendingOrder, setPendingOrder] = useState(null)
  const [pendingDraft, setPendingDraft] = useState(null)
  const [upiUtr, setUpiUtr] = useState('')
  const [youpiSession, setYoupiSession] = useState(null)
  const [youpiStatus, setYoupiStatus] = useState('')
  const [youpiNotice, setYoupiNotice] = useState('')
  const [cashfreeSession, setCashfreeSession] = useState(null)
  const [cashfreeStatus, setCashfreeStatus] = useState('')
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState(null)
  const [geoStatus, setGeoStatus] = useState('')
  const [walletBalance, setWalletBalance] = useState(0)
  const [copiedUpi, setCopiedUpi] = useState(false)
  const [showUpiHelp, setShowUpiHelp] = useState(false)

  // Load category tax slabs
  useEffect(() => {
    getCategories().then(cats => {
      if (cats && Array.isArray(cats)) {
        const map = {}
        cats.forEach(c => {
          if (c.gstPercent !== undefined && c.gstPercent !== null && c.gstPercent !== '') {
            map[c.id] = Number(c.gstPercent)
          } else {
            const nameLower = (c.name || '').toLowerCase()
            if (nameLower.includes('veg') || nameLower.includes('fruit') || nameLower.includes('sabzi') || nameLower.includes('fresh')) {
              map[c.id] = 0
            } else {
              map[c.id] = 5
            }
          }
        })
        setCategoryMap(map)
      }
    }).catch(() => {})
  }, [])

  const toNum = (val, fallback) => {
    if (val === undefined || val === null || val === '') return fallback
    const n = Number(val)
    return Number.isFinite(n) ? n : fallback
  }

  // Dynamic fee calculations based on Admin Settings & Cart
  const freeThreshold = toNum(storeSettings?.freeDeliveryThreshold, 200)
  const defaultFee = toNum(storeSettings?.deliveryFee, 25)
  const isFreeDelivery = Number(itemsTotal) >= freeThreshold || Number(itemsTotal) >= 200
  const deliveryFee = isFreeDelivery ? 0 : (passedDeliveryFee !== undefined && Number.isFinite(Number(passedDeliveryFee)) ? Number(passedDeliveryFee) : defaultFee)
  const packagingFee = passedPackagingFee !== undefined && Number.isFinite(Number(passedPackagingFee)) ? Number(passedPackagingFee) : toNum(storeSettings?.packagingFee, 15)
  const platformFee = passedPlatformFee !== undefined && Number.isFinite(Number(passedPlatformFee)) ? Number(passedPlatformFee) : toNum(storeSettings?.platformFee, 5)
  const codFeeRate = passedCodFee !== undefined && Number.isFinite(Number(passedCodFee)) ? Number(passedCodFee) : toNum(storeSettings?.codFee, 10)
  const effectiveCodFee = paymentMethod === 'COD' ? codFeeRate : 0

  const calculatedGst = passedGstAmount !== undefined ? Number(passedGstAmount) : items.reduce((sum, item) => {
    let slab = Number(storeSettings?.defaultGstPercent ?? 5)
    if (item.categoryId && categoryMap[item.categoryId] !== undefined) {
      slab = categoryMap[item.categoryId]
    } else {
      const name = (item.product_name || '').toLowerCase()
      if (name.includes('tamatar') || name.includes('aalu') || name.includes('pyaz') || name.includes('onion') || name.includes('potato') || name.includes('vegetable') || name.includes('fruit')) {
        slab = 0
      }
    }
    const lineTotal = Number(item.unit_price || 0) * Number(item.quantity || 1)
    return sum + (lineTotal * slab) / 100
  }, 0)

  // Dynamic Grand Total & Round Off
  const rawTotal = Math.max(0, itemsTotal - discount) + packagingFee + platformFee + deliveryFee + calculatedGst + tip + effectiveCodFee
  const grandTotal = Math.round(rawTotal)
  const roundOff = Number((grandTotal - rawTotal).toFixed(2))

  // Savings Breakdown
  const mrpTotal = items.reduce((sum, item) => sum + (Number(item.mrp || item.unit_price || 0) * Number(item.quantity || 1)), 0)
  const mrpSavings = Math.max(0, mrpTotal - itemsTotal)
  const deliverySavings = isFreeDelivery ? defaultFee : 0
  const onlineCodSavings = (paymentMethod !== 'COD' && codFeeRate > 0) ? codFeeRate : 0
  const totalSavings = mrpSavings + discount + deliverySavings + onlineCodSavings

  // Load wallet balance
  useEffect(() => {
    if (user?.uid) {
      const unsub = onSnapshot(doc(db, 'wallets', user.uid), (docSnap) => {
        if (docSnap.exists()) setWalletBalance(docSnap.data().balance || 0)
      })
      return () => unsub()
    }
  }, [user])

  // Load store UPI ID & detect location
  useEffect(() => {
    getStoreSettings().then(s => {
      if (s) {
        setStoreSettings(s)
        const parsedIds = (Array.isArray(s.upiIds) ? s.upiIds.join(',') : (s.upiIds || s.upiId || ''))
          .split(',').map((x) => x.trim()).filter(Boolean)
        if (parsedIds.length) { setUpiIdList(parsedIds); setStoreUpiId(parsedIds[0]) }
        if (s.merchantName) setStoreMerchantName(s.merchantName)
      }
    }).catch(() => {})

    // Pre-fill address from active location if available
    const cachedAddress = localStorage.getItem('freshtokri_active_location')
    if (cachedAddress && !address) {
      setAddress(cachedAddress)
    }

    detectAndFillGPS()
  }, [])

  async function detectAndFillGPS() {
    if (!navigator.geolocation) {
      setGeoStatus('GPS not supported on this device')
      return
    }

    setGeoStatus('Detecting exact GPS location...')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude
        const longitude = pos.coords.longitude
        setLat(latitude.toFixed(5))
        setLng(longitude.toFixed(5))
        localStorage.setItem('freshtokry_location', JSON.stringify({ lat: latitude, lng: longitude }))

        // 1. Try OpenStreetMap Nominatim (zoom=18) FIRST for exact sector/colony/road
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`)
          if (res.ok) {
            const data = await res.json()
            const addr = data.address || {}
            const detectedCity = addr.city || addr.town || addr.state_district || ''
            const detectedPin = addr.postcode || ''
            if (detectedCity) setCity(detectedCity)
            if (detectedPin) setPincode(detectedPin)
            const exactStr = [
              addr.house_number,
              addr.road,
              addr.neighbourhood || addr.suburb || addr.residential || addr.city_district,
              addr.city || addr.town || addr.state_district,
              addr.state,
              addr.postcode
            ].filter(Boolean).join(', ') || data.display_name
            if (exactStr) {
              setAddress(exactStr)
              setGeoStatus('Exact GPS Address auto-detected ✓')
              localStorage.setItem('freshtokri_active_location', exactStr)
              const shortStr = [addr.neighbourhood || addr.suburb || addr.residential || addr.road || addr.city_district, addr.city || addr.town].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')
              if (shortStr) localStorage.setItem('freshtokri_short_location', shortStr)
              return
            }
          }
        } catch (e) {}

        // 2. Fallback to BigDataCloud
        try {
          const bdc = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`)
          if (bdc.ok) {
            const data = await bdc.json()
            if (data.city) setCity(data.city)
            if (data.postcode) setPincode(data.postcode)
            const fullStr = [data.locality, data.city, data.principalSubdivision, data.postcode].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')
            if (fullStr) {
              setAddress(fullStr)
              setGeoStatus('GPS Address auto-detected ✓')
              localStorage.setItem('freshtokri_active_location', fullStr)
              return
            }
          }
        } catch (e) {}

        setGeoStatus('GPS Coordinates detected ✓')
      },
      (err) => {
        setGeoStatus('Location access not enabled — please type address below')
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  // Pre-fill mobile, email, city, pincode from profile
  useEffect(() => {
    if (userProfile?.phone && !mobile) setMobile(userProfile.phone)
    if (userProfile?.city && !city) setCity(userProfile.city)
    if (userProfile?.pincode && !pincode) setPincode(userProfile.pincode)
    const rawEmail = userProfile?.email || user?.email || ''
    if (rawEmail && !rawEmail.endsWith('@otp.freshtokry.com') && !email) setEmail(rawEmail)
  }, [userProfile, user])

  // Validate address step & save address immediately
  async function handleProceedToPayment() {
    if (!address.trim()) { setError('Please select or enter a delivery address'); return }
    if (!city.trim()) { setError('Please enter your city'); return }
    if (!pincode.trim() || pincode.trim().length < 6) { setError('Please enter a valid 6-digit Pin Code'); return }
    if (!mobile.trim() || mobile.replace(/[^0-9]/g, '').length < 10) { setError('Please enter a valid 10-digit mobile number'); return }
    setError(null)
    await saveNewAddress()
    setStep('payment')
  }

  // Save address if new (both localStorage + Firestore)
  async function saveNewAddress(showFeedback = false) {
    const clean = address.trim()
    if (!clean) return
    const cleanCity = city.trim()
    const cleanPin = pincode.trim()
    const cleanMobile = mobile.replace(/[^0-9]/g, '').slice(-10)
    const cleanEmail = email.trim()

    const parts = [clean]
    if (cleanCity && !clean.toLowerCase().includes(cleanCity.toLowerCase())) parts.push(cleanCity)
    if (cleanPin && !clean.includes(cleanPin)) parts.push(cleanPin)
    const fullText = parts.join(', ')

    localStorage.setItem('freshtokri_active_location', fullText)
    let localList = []
    try {
      localList = JSON.parse(localStorage.getItem('freshtokri_saved_addresses') || '[]')
      if (!Array.isArray(localList)) localList = []
    } catch { localList = [] }

    const dbList = userProfile?.savedAddresses || []
    const merged = [...dbList]
    localList.forEach((la) => {
      if (la?.text && !merged.some((m) => m.text === la.text)) merged.push(la)
    })
    const entry = {
      id: Date.now().toString(),
      text: fullText,
      addressLine: clean,
      city: cleanCity,
      pincode: cleanPin,
      mobile: cleanMobile,
      email: cleanEmail
    }
    if (!merged.some((a) => a.text === fullText)) {
      merged.push(entry)
    }
    localStorage.setItem('freshtokri_saved_addresses', JSON.stringify(merged))
    if (user?.uid) {
      await setDoc(doc(db, 'users', user.uid), {
        savedAddresses: merged,
        ...(cleanMobile ? { phone: cleanMobile } : {}),
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(cleanCity ? { city: cleanCity } : {}),
        ...(cleanPin ? { pincode: cleanPin } : {})
      }, { merge: true }).catch(() => {})
    }
    if (showFeedback) {
      setAddrSavedMsg('Address & details saved ✓')
      setTimeout(() => setAddrSavedMsg(''), 3000)
    }
  }

  // Get Primary Action URL for selected UPI app
  function getSelectedAppUrl(appChoice, orderId) {
    const details = getUpiDetails(storeUpiId, storeMerchantName, grandTotal, orderId)
    // On Android WebViews/Capacitor, universal upi://pay works reliably across all UPI apps
    return details.universal
  }

  // Place order handler
  async function handlePlaceOrder() {
    setPlacing(true)
    setError(null)
    try {
      await saveNewAddress()
      const store = await getNearestStore(parseFloat(lat), parseFloat(lng))

      const orderPayload = {
        darkStoreId: store.id,
        storeId: store.id,
        deliveryLat: parseFloat(lat),
        deliveryLng: parseFloat(lng),
        deliveryAddress: address,
        deliveryMobile: mobile,
        paymentMethod: paymentMethod,
        paymentStatus: paymentMethod === 'FTWallet' ? 'SUCCESS' : 'PENDING',
        paymentCollectedVia: paymentMethod === 'UPI' ? `UPI_${upiApp.toUpperCase()}` : null,
        items: items.map((i) => ({
          productId: i.product_id,
          productName: i.product_name,
          unit: i.unit || '1 pc',
          unitPrice: i.unit_price,
          quantity: i.quantity,
          cuttingPreference: i.cuttingPreference || null,
          categoryId: i.categoryId || null
        })),
        itemsTotal,
        packagingFee,
        platformFee,
        codFee: effectiveCodFee,
        gstAmount: calculatedGst,
        deliveryFee,
        discountAmount: discount,
        couponCode: appliedPromo || null,
        tipAmount: tip,
        roundOff,
        grandTotal,
        instructions,
        freebie
      }

      // Handle UPI / Online Payment Flow: Try Cashfree PG first -> YouPI-PG -> Direct UPI + mandatory UTR
      if (paymentMethod === 'UPI') {
        const tempRef = 'FT' + Date.now().toString().slice(-8)
        setPendingDraft(orderPayload)
        setPendingOrder({ id: tempRef, ...orderPayload })
        setUpiUtr('')
        setSplitPart(0)

        // 1. Try Cashfree Payment Gateway (Production / Sandbox via Render backend)
        try {
          const cf = await createCashfreeOrder({
            orderId: tempRef,
            amount: grandTotal,
            customer: {
              id: user?.uid || undefined,
              name: userProfile?.name || 'FreshTokry Customer',
              email: email || undefined,
              phone: mobile
            },
            note: `FreshTokry Order #${tempRef}`
          })
          setCashfreeSession(cf)
          setCashfreeStatus(cf.order_status || 'ACTIVE')
          setYoupiSession(null)
          setYoupiNotice('')
          setStep('upi_waiting')
          try {
            await openCashfreeModal(cf.payment_session_id, cf.mode)
            const st = await getCashfreeOrderStatus(cf.order_id)
            setCashfreeStatus(st.order_status || '')
            if (st.paid) {
              await finalizeCashfreeOrder(orderPayload, st)
            }
          } catch (_) {}
          return
        } catch (cfErr) {
          setCashfreeSession(null)
          setCashfreeStatus('')
        }

        // 2. Fallback to YouPI-PG
        try {
          const yp = await createYoupiPayment({
            orderId: tempRef,
            amount: grandTotal,
            customer: {
              name: userProfile?.name || 'FreshTokry Customer',
              email: email || undefined,
              phoneNumber: mobile
            },
            description: `FreshTokry Order #${tempRef}`
          })
          setYoupiSession(yp)
          setYoupiStatus(yp.status || 'INITIATED')
          setYoupiNotice('')
          setStep('upi_waiting')
          return
        } catch (ypErr) {
          setYoupiSession(null)
          setYoupiStatus('')
          setYoupiNotice(`YouPI-PG (${ypErr.message}) — Direct UPI + 12-digit UTR verification active hai.`)
          setStep('upi_waiting')
          const targetUrl = getSelectedAppUrl(upiApp, tempRef)
          try {
            window.location.href = targetUrl
          } catch (e) {
            console.warn('Auto redirect failed, user can tap manual button:', e)
          }
          return
        }
      }

      const order = await placeOrder(orderPayload)

      // Scratch card
      if (user?.uid) {
        await addDoc(collection(db, `scratchCards/${user.uid}/cards`), {
          orderId: order.id, status: 'unscratched', createdAt: serverTimestamp()
        }).catch(() => {})
      }

      // Handle FTWallet
      if (paymentMethod === 'FTWallet') {
        await updateDoc(doc(db, 'wallets', user.uid), { balance: increment(-grandTotal) })
        await addDoc(collection(db, 'walletTransactions'), {
          userId: user.uid, amount: grandTotal, type: 'debit',
          description: `Order payment: ${order.id}`, timestamp: serverTimestamp()
        })
        clearCart()
        navigate(`/orders/${order.id}`)
        return
      }

      // Handle COD
      if (paymentMethod === 'COD') {
        clearCart()
        navigate(`/orders/${order.id}`)
        return
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setPlacing(false)
    }
  }

  // Confirm UPI Payment Completed
  const splitFirstAmt = Math.ceil((grandTotal || 0) / 2)
  const splitSecondAmt = Math.max(0, Math.round(((grandTotal || 0) - splitFirstAmt) * 100) / 100)

  function rotateUpiId() {
    if (upiIdList.length < 2) return
    const next = upiIdList[(upiIdList.indexOf(storeUpiId) + 1) % upiIdList.length]
    setStoreUpiId(next)
  }

  const youpiFinalizingRef = React.useRef(false)

  async function finalizeYoupiOrder(draft, paymentData) {
    if (youpiFinalizingRef.current || !draft) return
    youpiFinalizingRef.current = true
    try {
      setPlacing(true)
      const order = await placeOrder({
        ...draft,
        paymentMethod: 'UPI',
        paymentStatus: 'SUCCESS',
        paymentCollectedVia: 'YOUPI_PG',
        youpiPaymentId: paymentData.paymentId,
        youpiVerificationLevel: paymentData.verificationLevel ?? 1
      })
      if (user?.uid) {
        await addDoc(collection(db, `scratchCards/${user.uid}/cards`), {
          orderId: order.id, status: 'unscratched', createdAt: serverTimestamp()
        }).catch(() => {})
      }
      clearCart()
      navigate(`/orders/${order.id}`)
    } catch (err) {
      youpiFinalizingRef.current = false
      setError('Order creation error: ' + err.message)
      setPlacing(false)
    }
  }

  // Auto-poll YouPI-PG payment status every 3s while on upi_waiting
  useEffect(() => {
    if (step !== 'upi_waiting' || !youpiSession?.paymentId || !pendingDraft) return
    let active = true
    const poll = async () => {
      try {
        const st = await getYoupiPaymentStatus(youpiSession.paymentId)
        if (!active) return
        setYoupiStatus(st.status || '')
        if (st.status === 'SUCCESS') {
          await finalizeYoupiOrder(pendingDraft, st)
        } else if (st.status === 'FAILED' || st.status === 'EXPIRED' || st.status === 'CANCELLED') {
          setError(`Payment ${st.status} ho gaya hai. Dobara try karein ya COD chunein.`)
        }
      } catch (_) {}
    }
    const timer = setInterval(poll, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [step, youpiSession, pendingDraft])

  async function finalizeCashfreeOrder(draft, cfData) {
    if (youpiFinalizingRef.current || !draft) return
    youpiFinalizingRef.current = true
    try {
      setPlacing(true)
      const order = await placeOrder({
        ...draft,
        paymentMethod: 'UPI',
        paymentStatus: 'SUCCESS',
        paymentCollectedVia: 'CASHFREE',
        cashfreeOrderId: cfData.order_id,
        cfOrderId: cfData.cf_order_id || null,
        bankReference: cfData.bank_reference || null
      })
      if (user?.uid) {
        await addDoc(collection(db, `scratchCards/${user.uid}/cards`), {
          orderId: order.id, status: 'unscratched', createdAt: serverTimestamp()
        }).catch(() => {})
      }
      clearCart()
      navigate(`/orders/${order.id}`)
    } catch (err) {
      youpiFinalizingRef.current = false
      setError('Order creation error: ' + err.message)
      setPlacing(false)
    }
  }

  async function handleConfirmUpiPaid() {
    if (!pendingOrder || !pendingDraft) return

    // If Cashfree session is active, verify strictly via Cashfree API
    if (cashfreeSession?.order_id) {
      try {
        setPlacing(true)
        setError(null)
        const st = await getCashfreeOrderStatus(cashfreeSession.order_id)
        setCashfreeStatus(st.order_status || '')
        if (st.paid) {
          await finalizeCashfreeOrder(pendingDraft, st)
          return
        }
        setError(`Cashfree payment abhi complete nahi hui (Status: ${st.order_status || 'ACTIVE'}). Pehle payment complete karein!`)
      } catch (err) {
        setError('Cashfree status check failed: ' + err.message)
      } finally {
        setPlacing(false)
      }
      return
    }

    // If YouPI-PG session is active, verify strictly via YouPI-PG API
    if (youpiSession?.paymentId) {
      try {
        setPlacing(true)
        setError(null)
        const st = await getYoupiPaymentStatus(youpiSession.paymentId)
        setYoupiStatus(st.status || '')
        if (st.status === 'SUCCESS') {
          await finalizeYoupiOrder(pendingDraft, st)
          return
        }
        setError(`Payment abhi verify nahi hui (Status: ${st.status || 'PENDING'}). Pehle YouPI-PG par payment complete karein!`)
      } catch (err) {
        setError('YouPI-PG status check failed: ' + err.message)
      } finally {
        setPlacing(false)
      }
      return
    }

    if (splitPart === 1) { setSplitPart(2); setError(null); window.scrollTo({ top: 0, behavior: 'smooth' }); return }

    const cleanUtr = upiUtr.trim().toUpperCase()
    if (!/^[A-Z0-9]{12,24}$/.test(cleanUtr)) {
      setError('Kripya sahi 12-digit UPI UTR / Transaction ID dalein. Bina payment verification ke order place nahi hoga!')
      return
    }
    if (/^(.)\1+$/.test(cleanUtr) || cleanUtr === '123456789012') {
      setError('Kripya asli UPI UTR / Reference Number dalein (fake number valid nahi hai).')
      return
    }

    try {
      setPlacing(true)
      setError(null)
      const dupSnap = await getDocs(query(collection(db, 'orders'), where('upiUtr', '==', cleanUtr), limit(1)))
      if (!dupSnap.empty) {
        setError('Yeh UTR / Transaction ID pehle hi kisi order mein use ho chuka hai. Kripya apni payment ka sahi UTR dalein.')
        setPlacing(false)
        return
      }

      const order = await placeOrder({
        ...pendingDraft,
        paymentMethod: 'UPI',
        paymentStatus: 'PENDING_VERIFICATION',
        paymentCollectedVia: `UPI_${upiApp.toUpperCase()}${splitPart === 2 ? '_SPLIT2' : ''}`,
        upiUtr: cleanUtr,
        upiTempRef: pendingOrder.id
      })
      if (user?.uid) {
        await addDoc(collection(db, `scratchCards/${user.uid}/cards`), {
          orderId: order.id, status: 'unscratched', createdAt: serverTimestamp()
        }).catch(() => {})
      }
      clearCart()
      navigate(`/orders/${order.id}`)
    } catch (err) {
      setError('Verification error: ' + err.message)
    } finally {
      setPlacing(false)
    }
  }

  // Switch to Cash on Delivery (Fail-safe if UPI fails)
  async function handleSwitchToCod() {
    if (!pendingDraft) return
    try {
      setPlacing(true)
      setError(null)
      const order = await placeOrder({
        ...pendingDraft,
        paymentMethod: 'COD',
        paymentStatus: 'PENDING',
        paymentCollectedVia: null
      })
      if (user?.uid) {
        await addDoc(collection(db, `scratchCards/${user.uid}/cards`), {
          orderId: order.id, status: 'unscratched', createdAt: serverTimestamp()
        }).catch(() => {})
      }
      clearCart()
      navigate(`/orders/${order.id}`)
    } catch (err) {
      setError('Error switching to COD: ' + err.message)
    } finally {
      setPlacing(false)
    }
  }

  // Cancel pending order
  async function handleCancelPendingOrder() {
    if (!pendingOrder) return
    if (!window.confirm('Kya aap wapas payment method chunna chahte hain?')) return
    if (youpiSession?.paymentId) {
      await cancelYoupiPayment(youpiSession.paymentId)
    }
    setYoupiSession(null)
    setYoupiStatus('')
    setYoupiNotice('')
    setCashfreeSession(null)
    setCashfreeStatus('')
    setPendingOrder(null)
    setPendingDraft(null)
    setUpiUtr('')
    setStep('payment')
    setError(null)
  }

  function copyUpiId() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(storeUpiId)
      setCopiedUpi(true)
      setTimeout(() => setCopiedUpi(false), 2500)
    }
  }

  const savedAddresses = React.useMemo(() => {
    const dbList = userProfile?.savedAddresses || []
    let localList = []
    try {
      localList = JSON.parse(localStorage.getItem('freshtokri_saved_addresses') || '[]')
      if (!Array.isArray(localList)) localList = []
    } catch { localList = [] }
    const merged = [...dbList]
    localList.forEach((la) => {
      if (la?.text && !merged.some((m) => m.text === la.text)) merged.push(la)
    })
    return merged
  }, [userProfile, address, step])
  const upiLinks = pendingOrder ? getUpiDetails(storeUpiId, storeMerchantName, grandTotal, pendingOrder.id) : null

  return (
    <div className="max-w-lg mx-auto">
      <h2 className="text-xl font-bold mb-4">Checkout</h2>

      {/* Step Indicator */}
      <div className="flex items-center gap-2 mb-4">
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${step === 'address' ? 'bg-forest text-cream' : 'bg-forest/20 text-forest'}`}>
          1. Address
        </span>
        <div className="h-px flex-1 bg-ink/10" />
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${step === 'payment' ? 'bg-forest text-cream' : step === 'upi_waiting' ? 'bg-forest/20 text-forest' : 'bg-ink/10 text-ink/40'}`}>
          2. Payment
        </span>
        {step === 'upi_waiting' && (
          <>
            <div className="h-px flex-1 bg-ink/10" />
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-forest text-cream animate-pulse">
              3. UPI Pay
            </span>
          </>
        )}
      </div>

      {/* ========== STEP 1: ADDRESS ========== */}
      {step === 'address' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-ink/10 p-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-bold">Delivery Address</h3>
              <Link to="/addresses" className="text-[10px] text-forest font-bold underline">Manage Addresses</Link>
            </div>

            {/* Saved Addresses */}
            {savedAddresses.length > 0 && (
              <div className="flex flex-col gap-2 mb-3">
                <p className="text-xs text-ink/50 font-semibold">Select a saved address:</p>
                {savedAddresses.map(a => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setAddress(a.addressLine || a.text)
                      if (a.city) setCity(a.city)
                      if (a.pincode) setPincode(a.pincode)
                      if (a.mobile) setMobile(a.mobile)
                      if (a.email) setEmail(a.email)
                    }}
                    className={`text-left text-xs p-3 rounded-lg border transition-all ${address === (a.addressLine || a.text) || address === a.text ? 'border-forest bg-forest/5 ring-1 ring-forest' : 'border-ink/10 hover:bg-ink/5'}`}
                  >
                    📍 {a.text}
                  </button>
                ))}
              </div>
            )}

            {/* New Address */}
            <div className="flex justify-between items-center mb-1">
              <p className="text-xs text-ink/70 font-bold">{savedAddresses.length > 0 ? 'Or type/detect new address:' : 'Enter your delivery address:'}</p>
              <button 
                type="button" 
                onClick={detectAndFillGPS}
                className="text-[11px] bg-forest/10 hover:bg-forest/20 text-forest font-bold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors"
                title="Detect current location and auto-fill address"
              >
                <span>📍</span> Use Current GPS
              </button>
            </div>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Flat no, building, street, landmark"
              className="w-full border border-ink/20 rounded-lg p-2.5 text-sm mb-3"
              rows={2}
              required
            />

            {/* City & Pin Code */}
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs font-bold text-ink/60 block mb-1">City *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Hisar"
                  className="w-full border border-ink/20 rounded-lg p-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-ink/60 block mb-1">Pin Code *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder="6-digit PIN"
                  className="w-full border border-ink/20 rounded-lg p-2.5 text-sm"
                  maxLength={6}
                  required
                />
              </div>
            </div>

            {/* Mobile Number & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs font-bold text-ink/60 block mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full border border-ink/20 rounded-lg p-2.5 text-sm"
                  maxLength={10}
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-ink/60 block mb-1">Email ID</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full border border-ink/20 rounded-lg p-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-[11px] text-ink/40">{geoStatus || 'GPS auto-detecting...'}</p>
              <button
                type="button"
                onClick={() => saveNewAddress(true)}
                className="text-xs bg-forest/10 hover:bg-forest/20 text-forest font-bold px-3 py-1.5 rounded-lg transition-colors shrink-0"
              >
                💾 Save Address
              </button>
            </div>
            {addrSavedMsg && <p className="text-xs font-semibold text-green-700">{addrSavedMsg}</p>}
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}

          <button
            onClick={handleProceedToPayment}
            disabled={items.length === 0}
            className="w-full bg-forest text-cream font-semibold rounded-xl py-3 disabled:opacity-50"
          >
            Continue to Payment →
          </button>
        </div>
      )}

      {/* ========== STEP 2: PAYMENT ========== */}
      {step === 'payment' && (
        <div className="space-y-4">
          {/* Address Summary */}
          <div className="bg-forest/5 border border-forest/20 rounded-xl p-3 text-xs">
            <div className="flex justify-between items-start">
              <div>
                <p className="font-bold text-forest text-sm mb-1">Delivering to:</p>
                <p className="text-ink/80">📍 {address}</p>
                <p className="text-ink/80 mt-0.5">📞 {mobile}</p>
              </div>
              <button onClick={() => setStep('address')} className="text-forest font-bold underline text-[11px]">Change</button>
            </div>
          </div>

          {/* Payment Methods */}
          <div className="bg-white rounded-xl border border-ink/10 p-4">
            <h3 className="text-sm font-bold mb-3">Select Payment Method</h3>
            <div className="space-y-2">
              {/* UPI */}
              <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${paymentMethod === 'UPI' ? 'border-forest bg-forest/5' : 'border-ink/10'}`}>
                <div className="flex items-center gap-3">
                  <input type="radio" name="payment" checked={paymentMethod === 'UPI'} onChange={() => setPaymentMethod('UPI')} className="accent-forest" />
                  <div>
                    <p className="text-sm font-semibold">UPI Payment (GPay, PhonePe, Paytm)</p>
                    <p className="text-xs text-ink/50">Redirects directly to your selected UPI app</p>
                  </div>
                </div>
                <span className="text-xl">📲</span>
              </label>

              {paymentMethod === 'UPI' && (
                <div className="ml-7 p-3.5 bg-cream/80 border border-mango/30 rounded-xl text-xs space-y-2.5 animate-in fade-in">
                  <p className="font-bold text-ink">Select UPI App to open:</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setUpiApp('gpay')}
                      className={`p-2.5 rounded-xl border font-bold text-xs flex flex-col items-center gap-1 transition-all ${
                        upiApp === 'gpay'
                          ? 'bg-forest text-cream border-forest shadow-sm ring-2 ring-forest/30'
                          : 'bg-white text-ink hover:bg-slate-50 border-ink/15'
                      }`}
                    >
                      <span className="text-lg">🟢</span>
                      <span>Google Pay</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUpiApp('phonepe')}
                      className={`p-2.5 rounded-xl border font-bold text-xs flex flex-col items-center gap-1 transition-all ${
                        upiApp === 'phonepe'
                          ? 'bg-purple-700 text-white border-purple-800 shadow-sm ring-2 ring-purple-300'
                          : 'bg-white text-ink hover:bg-slate-50 border-ink/15'
                      }`}
                    >
                      <span className="text-lg">🟣</span>
                      <span>PhonePe</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUpiApp('paytm')}
                      className={`p-2.5 rounded-xl border font-bold text-xs flex flex-col items-center gap-1 transition-all ${
                        upiApp === 'paytm'
                          ? 'bg-sky-600 text-white border-sky-700 shadow-sm ring-2 ring-sky-300'
                          : 'bg-white text-ink hover:bg-slate-50 border-ink/15'
                      }`}
                    >
                      <span className="text-lg">🔵</span>
                      <span>Paytm</span>
                    </button>
                  </div>

                  <p className="text-ink/60 text-[11px] leading-tight">
                    ⚡ Tapping Proceed will automatically launch <strong className="text-ink font-semibold">{upiApp === 'gpay' ? 'Google Pay' : upiApp === 'phonepe' ? 'PhonePe' : 'Paytm'}</strong> with amount <strong className="text-forest">₹{grandTotal.toFixed(0)}</strong> pre-filled.
                  </p>
                </div>
              )}

              {/* COD */}
              <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${paymentMethod === 'COD' ? 'border-forest bg-forest/5' : 'border-ink/10'}`}>
                <div className="flex items-center gap-3">
                  <input type="radio" name="payment" checked={paymentMethod === 'COD'} onChange={() => setPaymentMethod('COD')} className="accent-forest" />
                  <div>
                    <p className="text-sm font-semibold">Cash on Delivery (COD)</p>
                    <p className="text-xs text-ink/50">Pay cash or scan QR when delivery partner arrives</p>
                  </div>
                </div>
                <span className="text-xl">💵</span>
              </label>

              {/* FTWallet */}
              <label className={`flex items-center justify-between p-3 rounded-xl border ${walletBalance >= grandTotal ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} ${paymentMethod === 'FTWallet' ? 'border-forest bg-forest/5' : 'border-ink/10'}`}>
                <div className="flex items-center gap-3">
                  <input type="radio" name="payment" checked={paymentMethod === 'FTWallet'} onChange={() => walletBalance >= grandTotal && setPaymentMethod('FTWallet')} disabled={walletBalance < grandTotal} className="accent-forest" />
                  <div>
                    <p className="text-sm font-semibold">FTWallet (₹{walletBalance})</p>
                    {walletBalance < grandTotal ? (
                      <p className="text-xs text-red-500">Insufficient Balance - <Link to="/wallet" className="underline">Add Money</Link></p>
                    ) : (
                      <p className="text-xs text-ink/50">Instant 1-click checkout with wallet balance</p>
                    )}
                  </div>
                </div>
                <span className="text-xl">👛</span>
              </label>
            </div>
          </div>

          {/* Bill Summary (Zomato/Blinkit Style) */}
          <div className="bg-white rounded-2xl border border-ink/10 p-4 text-xs space-y-3 shadow-xs">
            <div className="flex items-center justify-between pb-2 border-b border-ink/10">
              <div className="flex items-center gap-1.5 font-bold text-sm text-ink">
                <span>🧾</span>
                <span>Bill Summary</span>
              </div>
              {totalSavings > 0 && (
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  Saving ₹{totalSavings.toFixed(0)}
                </span>
              )}
            </div>

            {/* Item Total */}
            <div className="flex justify-between items-center text-ink/80">
              <div>
                <span className="font-medium">Item total</span>
                {mrpSavings > 0 && (
                  <p className="text-[10px] text-emerald-700">Saved ₹{mrpSavings.toFixed(0)} on MRP</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-bold">
                {mrpSavings > 0 && (
                  <span className="text-[11px] line-through text-ink/40">₹{mrpTotal.toFixed(0)}</span>
                )}
                <span>₹{itemsTotal.toFixed(2)}</span>
              </div>
            </div>

            {/* Store Packaging Charges */}
            <div className="flex justify-between items-start text-ink/80">
              <div>
                <span className="font-medium">Store packaging charges</span>
                <p className="text-[10px] text-ink/45">This is decided & charged by the store/firm</p>
              </div>
              <span className="font-semibold text-ink">₹{packagingFee.toFixed(2)}</span>
            </div>

            {/* Delivery Partner Fee */}
            <div className="flex justify-between items-start text-ink/80">
              <div>
                <span className="font-medium">Delivery partner fee</span>
                <p className="text-[10px] text-ink/45">
                  {isFreeDelivery ? `Free delivery unlocked on orders above ₹${freeThreshold}` : `Standard 15-minute quick delivery`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {isFreeDelivery ? (
                  <>
                    <span className="line-through text-ink/40 font-semibold text-[11px]">₹{defaultFee}</span>
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">FREE</span>
                  </>
                ) : (
                  <span className="font-semibold text-ink">₹{deliveryFee.toFixed(2)}</span>
                )}
              </div>
            </div>

            {/* Platform Fee */}
            <div className="flex justify-between items-start text-ink/80">
              <div>
                <span className="font-medium">Platform fee</span>
                <p className="text-[10px] text-ink/45">Supports seamless app experience & tech</p>
              </div>
              <span className="font-semibold text-ink">₹{platformFee.toFixed(2)}</span>
            </div>

            {/* Pay on Delivery Fee (Interactive based on payment method) */}
            {paymentMethod === 'COD' ? (
              <div className="flex justify-between items-start text-ink/80 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200">
                <div>
                  <span className="font-medium text-amber-900">Pay on delivery fee</span>
                  <p className="text-[10px] text-amber-800">Applied for Cash on Delivery collection</p>
                  <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">💡 Tip: Switch to UPI to save ₹{codFeeRate}!</p>
                </div>
                <span className="font-bold text-amber-900">+₹{codFeeRate.toFixed(2)}</span>
              </div>
            ) : (
              <div className="flex justify-between items-start text-ink/80 bg-emerald-50/60 p-2.5 rounded-xl border border-emerald-200/50">
                <div>
                  <span className="font-medium text-emerald-900">Pay on delivery fee</span>
                  <p className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                    <span>🎉</span> You saved ₹{codFeeRate} by paying online now
                  </p>
                </div>
                <div className="flex items-center gap-1.5 font-bold">
                  <span className="line-through text-ink/40 text-[11px]">₹{codFeeRate}</span>
                  <span className="text-emerald-700 text-[11px] bg-white px-1.5 py-0.5 rounded border border-emerald-200">FREE</span>
                </div>
              </div>
            )}

            {/* Govt. Taxes (GST) */}
            <div className="flex justify-between items-start text-ink/80">
              <div>
                <span className="font-medium">Govt. Taxes (GST)</span>
                <p className="text-[10px] text-ink/45">Calculated automatically as per category tax slabs (0% on vegetables & produce)</p>
              </div>
              <span className="font-semibold text-ink">₹{calculatedGst.toFixed(2)}</span>
            </div>

            {/* Coupon Discount */}
            {discount > 0 && (
              <div className="flex justify-between items-center text-emerald-700 font-bold bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200/60">
                <div>
                  <span>Coupon Discount ({appliedPromo || 'PROMO'})</span>
                  <p className="text-[10px] font-normal text-emerald-600">Promo discount applied</p>
                </div>
                <span>-₹{discount.toFixed(2)}</span>
              </div>
            )}

            {/* Rider Tip */}
            {tip > 0 && (
              <div className="flex justify-between items-center text-amber-900 font-medium bg-amber-50/40 p-2.5 rounded-xl border border-amber-200/40">
                <div>
                  <span>Rider Tip</span>
                  <p className="text-[10px] text-amber-700">100% transferred to delivery hero</p>
                </div>
                <span className="font-bold">₹{tip.toFixed(2)}</span>
              </div>
            )}

            {/* Cash Round Off */}
            {roundOff !== 0 && (
              <div className="flex justify-between items-center text-ink/50 text-[11px] pt-1">
                <span>Cash round off</span>
                <span className="font-mono">{roundOff > 0 ? `+₹${roundOff.toFixed(2)}` : `-₹${Math.abs(roundOff).toFixed(2)}`}</span>
              </div>
            )}

            {/* Final To Pay */}
            <div className="flex justify-between items-center text-sm font-extrabold text-ink border-t border-ink/10 pt-3">
              <div className="flex flex-col">
                <span className="text-base text-forest">To Pay</span>
                <span className="text-[10px] text-ink/40 font-normal">Inclusive of all taxes & charges</span>
              </div>
              <span className="text-xl text-forest font-extrabold">₹{grandTotal.toFixed(0)}</span>
            </div>

            {/* Savings Highlight Banner (Exact match to user reference image) */}
            {totalSavings > 0 && (
              <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl p-3 text-xs font-bold flex items-center gap-2 mt-2 shadow-2xs">
                <span className="text-base">🎉</span>
                <span className="leading-snug">
                  You saved ₹{totalSavings.toFixed(0)} on this order{deliverySavings > 0 ? `, including ₹${defaultFee} with Free Delivery` : ''}!
                </span>
              </div>
            )}
          </div>

          {error && <p className="text-red-600 text-sm bg-red-50 p-2.5 rounded-lg border border-red-200">{error}</p>}

          <button
            onClick={handlePlaceOrder}
            disabled={placing || items.length === 0 || (paymentMethod === 'FTWallet' && walletBalance < grandTotal)}
            className="w-full bg-mango text-forest font-bold rounded-xl py-3.5 text-base disabled:opacity-50 shadow-md hover:opacity-95 transition-opacity"
          >
            {placing
              ? 'Opening Payment...'
              : paymentMethod === 'UPI'
                ? `Pay ₹${grandTotal.toFixed(0)} via ${upiApp === 'phonepe' ? 'PhonePe' : upiApp === 'paytm' ? 'Paytm' : 'Google Pay'} →`
                : `Place Order · ₹${grandTotal.toFixed(0)}`}
          </button>

          <button onClick={() => setStep('address')} className="w-full text-center text-xs text-ink/50 underline py-1">
            ← Go back to address
          </button>
        </div>
      )}

      {/* ========== STEP 3: UPI WAITING & REDIRECT SCREEN ========== */}
      {step === 'upi_waiting' && pendingOrder && upiLinks && (
        <div className="space-y-4 animate-in fade-in">
          {cashfreeSession?.payment_session_id ? (
            <div className="bg-white rounded-2xl border border-emerald-200 p-5 text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 bg-emerald-50 text-forest rounded-full flex items-center justify-center text-2xl mx-auto">
                💳
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-ink">
                  Cashfree Secure Payment — ₹{Number(grandTotal || 0).toFixed(0)}
                </h3>
                <p className="text-xs text-ink/60 mt-0.5">
                  Order Ref #{cashfreeSession.order_id} · Status: <strong className="text-forest">{cashfreeStatus || 'ACTIVE'}</strong>
                </p>
              </div>

              {error && <p className="text-red-600 text-sm bg-red-50 p-2.5 rounded-lg border border-red-200">{error}</p>}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setError(null)
                      await openCashfreeModal(cashfreeSession.payment_session_id, cashfreeSession.mode)
                      const st = await getCashfreeOrderStatus(cashfreeSession.order_id)
                      setCashfreeStatus(st.order_status || '')
                      if (st.paid) await finalizeCashfreeOrder(pendingDraft, st)
                    } catch (e) {
                      setError(e.message)
                    }
                  }}
                  disabled={placing}
                  className="w-full bg-forest text-cream font-bold py-3.5 px-4 rounded-xl shadow-md text-sm hover:opacity-95 disabled:opacity-50"
                >
                  💳 Open Cashfree Payment Window
                </button>
                <button
                  type="button"
                  onClick={handleConfirmUpiPaid}
                  disabled={placing}
                  className="w-full bg-emerald-600 text-white font-bold py-3 px-4 rounded-xl shadow-sm text-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  {placing ? 'Verifying Payment...' : '🔄 Verify Cashfree Payment & Place Order'}
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToCod}
                  disabled={placing}
                  className="w-full bg-white border border-forest text-forest font-semibold py-2.5 px-4 rounded-xl text-xs hover:bg-forest/5"
                >
                  💵 Pay Cash on Delivery (COD) Instead
                </button>
                <button
                  type="button"
                  onClick={handleCancelPendingOrder}
                  disabled={placing}
                  className="w-full text-center text-xs text-red-500 hover:text-red-700 py-1"
                >
                  ✕ Cancel &amp; change payment method
                </button>
              </div>
            </div>
          ) : youpiSession?.checkoutUrl ? (
            <div className="bg-white rounded-2xl border border-emerald-200 p-4 sm:p-5 text-center space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-left">
                  <h3 className="text-base sm:text-lg font-extrabold text-ink">
                    YouPI-PG Secure Payment — ₹{Number(grandTotal || 0).toFixed(0)}
                  </h3>
                  <p className="text-xs text-ink/60">
                    Ref #{pendingOrder.id} · Auto-verifying payment in real time
                  </p>
                </div>
                <span className="text-[11px] font-bold bg-emerald-50 text-forest border border-emerald-200 px-3 py-1 rounded-full">
                  Status: {youpiStatus || 'INITIATED'}
                </span>
              </div>

              <iframe
                src={youpiSession.checkoutUrl}
                title="YouPI-PG Checkout"
                className="w-full h-[540px] rounded-2xl border border-slate-200 bg-slate-50"
                allow="payment *"
              />

              <div className="flex justify-center">
                <a
                  href={youpiSession.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-bold text-forest bg-forest/10 hover:bg-forest/20 px-4 py-2 rounded-xl transition-colors"
                >
                  🔗 Open YouPI-PG Checkout in New Tab ↗
                </a>
              </div>

              {error && <p className="text-red-600 text-sm bg-red-50 p-2.5 rounded-lg border border-red-200">{error}</p>}

              <div className="space-y-2 pt-1">
                <button
                  onClick={handleConfirmUpiPaid}
                  disabled={placing}
                  className="w-full bg-emerald-600 text-white font-bold py-3.5 px-4 rounded-xl shadow-md text-sm hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  {placing ? 'Checking Payment Status...' : '🔄 Check & Verify Payment Status'}
                </button>
                <button
                  onClick={handleSwitchToCod}
                  disabled={placing}
                  className="w-full bg-white border border-forest text-forest font-semibold py-2.5 px-4 rounded-xl text-xs hover:bg-forest/5 transition-colors"
                >
                  💵 Pay Cash on Delivery (COD) Instead
                </button>
                <button
                  onClick={handleCancelPendingOrder}
                  disabled={placing}
                  className="w-full text-center text-xs text-red-500 hover:text-red-700 py-1"
                >
                  ✕ Cancel & change payment method
                </button>
              </div>
            </div>
          ) : (
          <>
          {/* Header Card */}
          <div className="bg-white rounded-2xl border border-ink/10 p-5 text-center shadow-md space-y-3">
            {youpiNotice && (
              <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-left">
                ℹ️ {youpiNotice}
              </p>
            )}
            <div className="w-16 h-16 rounded-full bg-mango/20 text-forest mx-auto flex items-center justify-center text-3xl animate-bounce">
              📲
            </div>

            <div>
              <h3 className="text-lg font-bold text-ink">
                Complete ₹{(splitPart === 2 ? splitSecondAmt : splitPart === 1 ? splitFirstAmt : grandTotal).toFixed(0)} UPI Payment{splitPart > 0 ? ` (Hissa ${splitPart} of 2)` : ''}
              </h3>
              <p className="text-xs text-ink/60 mt-0.5">
                Order #{pendingOrder.id.slice(0, 8)} · Paying to <strong className="text-forest">{storeMerchantName}</strong>
              </p>
            </div>

            {/* Dynamic QR Code & Store UPI ID */}
            <div className="bg-slate-50 border border-ink/10 rounded-2xl p-4 text-center space-y-2">
              <p className="text-xs font-bold text-ink/80">Scan this QR code with any UPI App:</p>
              
              <div className="inline-block p-2.5 bg-white border border-ink/15 rounded-2xl shadow-sm">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiLinks.universal)}`}
                  alt="FreshTokry UPI QR Code"
                  className="w-48 h-48 mx-auto rounded-xl object-contain"
                />
              </div>

              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(upiLinks.universal)}`
                      const resp = await fetch(qrUrl)
                      const blob = await resp.blob()
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = `FreshTokry-UPI-QR-${pendingOrder.id.slice(0, 6)}.png`
                      a.click()
                      URL.revokeObjectURL(url)
                    } catch (_) {
                      window.open(`https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(upiLinks.universal)}`, '_blank')
                    }
                  }}
                  className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg hover:bg-blue-100"
                >
                  📥 Save QR (Gallery se Scan karein)
                </button>
              </div>

              {/* Store UPI ID with 1-click copy */}
              <div className="flex items-center justify-center gap-2 max-w-xs mx-auto bg-white border border-ink/15 p-2 rounded-xl text-xs font-mono">
                <span className="text-ink/80 font-bold select-all truncate">{storeUpiId}</span>
                <button
                  type="button"
                  onClick={copyUpiId}
                  className="text-[11px] font-sans font-bold bg-forest text-cream px-2.5 py-1 rounded-lg hover:opacity-90 transition-opacity"
                >
                  {copiedUpi ? '✓ Copied!' : 'Copy UPI ID'}
                </button>
              </div>
            </div>

            {/* Direct 1-Click UPI App Launch Buttons */}
            <div className="space-y-2 pt-1 text-left">
              <p className="text-xs font-bold text-ink/80">Or Tap Your Preferred UPI App:</p>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <a
                  href={getSelectedAppUrl('phonepe', pendingOrder.id)}
                  className="w-full bg-[#5f259f] hover:bg-[#4b1d7d] text-white font-bold py-3 px-3 rounded-xl shadow-sm flex items-center justify-center gap-2 text-xs transition-transform active:scale-98"
                >
                  <span className="text-base">🟣</span>
                  <span>Pay via PhonePe</span>
                </a>

                <a
                  href={getSelectedAppUrl('paytm', pendingOrder.id)}
                  className="w-full bg-[#002e6e] hover:bg-[#002252] text-white font-bold py-3 px-3 rounded-xl shadow-sm flex items-center justify-center gap-2 text-xs transition-transform active:scale-98"
                >
                  <span className="text-base">🔵</span>
                  <span>Pay via Paytm</span>
                </a>

                <a
                  href={getSelectedAppUrl('gpay', pendingOrder.id)}
                  className="w-full bg-[#1a73e8] hover:bg-[#1557b0] text-white font-bold py-3 px-3 rounded-xl shadow-sm flex items-center justify-center gap-2 text-xs transition-transform active:scale-98"
                >
                  <span className="text-base">🟢</span>
                  <span>Pay via Google Pay</span>
                </a>
              </div>

              <a
                href={upiLinks.universal}
                className="w-full py-2.5 border border-forest/30 text-forest bg-forest/5 rounded-xl text-center text-xs font-bold hover:bg-forest/10 block"
              >
                ⚡ Open Any Other UPI App (CRED, BHIM, Axis, iMobile)
              </a>
            </div>
          </div>

          {error && <p className="text-red-600 text-sm bg-red-50 p-2.5 rounded-lg border border-red-200">{error}</p>}

          {/* Collapsible Payment Troubleshooting Help (hidden by default for clean checkout UI) */}
          <div className="text-center">
            <button
              type="button"
              onClick={() => setShowUpiHelp((prev) => !prev)}
              className="text-xs font-semibold text-ink/60 hover:text-forest underline underline-offset-2"
            >
              {showUpiHelp || splitPart > 0 ? 'Hide payment help ▲' : 'Having a payment issue? (Bank limit / GPay tip) ▼'}
            </button>
          </div>

          {(showUpiHelp || splitPart > 0) && (
            <div className="bg-slate-50 border border-ink/10 rounded-2xl p-4 text-left space-y-3">
              <div className="space-y-1">
                <p className="font-bold text-ink text-xs flex items-center gap-1.5">
                  <span>💡</span> Google Pay &apos;Add bank account&apos; Tip
                </p>
                <p className="text-[11px] text-ink/70 leading-relaxed">
                  Agar Google Pay me <em>&apos;Add bank account&apos;</em> ya <em>&apos;Could not load banking name&apos;</em> aaye, to PhonePe ya Paytm se pay karein ya upar diya QR Code scan karein.
                </p>
              </div>

              <div className="border-t border-ink/10 pt-3 space-y-2">
                <p className="font-bold text-ink text-xs">⚠ &quot;Bank limit exceeded&quot; / &quot;Retry with a smaller amount&quot;?</p>
                <p className="text-[11px] text-ink/70 leading-relaxed">
                  Agar bank ki daily UPI limit aa rahi hai, to aap amount 2 hisso me pay kar sakte hain ya dusri UPI ID / COD try kar sakte hain:
                </p>
                <div className="space-y-1.5">
                  <button type="button" onClick={() => setSplitPart(splitPart === 1 ? 2 : 1)} className="w-full bg-forest text-cream font-bold py-2.5 px-3 rounded-xl text-xs hover:opacity-90">
                    💳 Amount 2 hisso me pay karo: ₹{splitFirstAmt.toFixed(0)} + ₹{splitSecondAmt.toFixed(0)}
                  </button>
                  {splitPart > 0 && (
                    <a href={getUpiDetails(storeUpiId, storeMerchantName, splitPart === 2 ? splitSecondAmt : splitFirstAmt, pendingOrder.id + '-P' + splitPart).universal} className="w-full bg-white border border-forest/30 text-forest font-bold py-2.5 px-3 rounded-xl text-xs text-center block">
                      📱 Hissa {splitPart} pay karo — ₹{(splitPart === 2 ? splitSecondAmt : splitFirstAmt).toFixed(0)} (UPI App khulega)
                    </a>
                  )}
                  {upiIdList.length > 1 && (
                    <button type="button" onClick={rotateUpiId} className="w-full bg-white border border-ink/15 text-ink font-bold py-2.5 px-3 rounded-xl text-xs">
                      🔄 Dusri UPI ID par try karo (abhi: {storeUpiId})
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Mandatory UPI UTR / Transaction ID Verification */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-left space-y-2">
            <label className="text-xs font-extrabold text-forest block">
              Enter 12-digit UPI UTR / Transaction ID *
            </label>
            <input
              type="text"
              value={upiUtr}
              onChange={(e) => setUpiUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24))}
              placeholder="e.g. 435612890123 (12-digit UTR)"
              maxLength={24}
              className="w-full bg-white border border-forest/30 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-wider outline-none focus:border-forest focus:ring-2 focus:ring-forest/15"
            />
            <p className="text-[11px] text-ink/70 leading-relaxed">
              Payment complete karne ke baad PhonePe / Google Pay / Paytm se <strong>12-digit UTR / Ref ID</strong> yahan dalein — bina valid UTR ke order place nahi hoga.
            </p>
          </div>

          {/* Action Buttons: Confirm Paid or Switch to COD */}
          <div className="space-y-2 pt-1">
            <button
              onClick={handleConfirmUpiPaid}
              disabled={placing}
              className="w-full bg-emerald-600 text-white font-bold py-3.5 px-4 rounded-xl shadow-md text-sm hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              {placing ? 'Verifying Payment...' : '✅ Verify Payment & Place Order'}
            </button>

            <button
              onClick={handleSwitchToCod}
              disabled={placing}
              className="w-full bg-white border border-forest text-forest font-semibold py-2.5 px-4 rounded-xl text-xs hover:bg-forest/5 transition-colors"
            >
              💵 Pay Cash on Delivery (COD) Instead
            </button>

            <button
              onClick={handleCancelPendingOrder}
              disabled={placing}
              className="w-full text-center text-xs text-red-500 hover:text-red-700 py-1"
            >
              ✕ Cancel this order & change payment method
            </button>
          </div>
          </>
          )}
        </div>
      )}
    </div>
  )
}
