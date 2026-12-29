import { db, auth } from './firebase.js'
import { collection, query, where, orderBy, getDocs, doc, getDoc, setDoc, addDoc, onSnapshot, serverTimestamp, increment, arrayUnion } from 'firebase/firestore'

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const dlat = (lat2 - lat1) * (Math.PI / 180)
  const dlng = (lng2 - lng1) * (Math.PI / 180)
  const a =
    Math.sin(dlat / 2) * Math.sin(dlat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dlng / 2) * Math.sin(dlng / 2)
  return R * 2 * Math.asin(Math.sqrt(a))
}

// ── Catalog ──
export async function getCategories() {
  const snap = await getDocs(query(collection(db, 'categories'), orderBy('displayOrder')))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function getProducts(categoryId = null, search = '', darkStoreId = null, storesRanked = []) {
  let q = query(collection(db, 'products'), where('isActive', '==', true))
  if (categoryId) {
    q = query(collection(db, 'products'), where('isActive', '==', true), where('categoryId', '==', categoryId))
  }
  const [snap, stockSnap] = await Promise.all([
    getDocs(q),
    getDocs(collection(db, 'stock')).catch(() => null)
  ])

  const stockMap = {}
  if (stockSnap) {
    stockSnap.docs.forEach(d => {
      const s = d.data()
      const pid = s.productId || s.product_id
      const sid = s.darkStoreId || s.dark_store_id
      if (!pid) return
      const qty = Number(s.quantity ?? 0)
      if (!stockMap[pid]) {
        stockMap[pid] = { totalQty: 0, hasRecord: true, byStore: {} }
      }
      stockMap[pid].totalQty += qty
      if (sid) stockMap[pid].byStore[sid] = qty
    })
  }

  const distMap = {}
  ;(storesRanked || []).forEach((s, idx) => {
    distMap[s.id] = Number.isFinite(s.distanceKm) ? s.distanceKm : idx
  })

  let products = snap.docs.map(d => {
    const data = d.data()
    const stockInfo = stockMap[d.id]
    let stockQuantity = null
    let inStock = data.inStock !== false
    const effectiveStoreId = data.storeId || darkStoreId

    if (inStock && stockInfo?.hasRecord) {
      if (effectiveStoreId && stockInfo.byStore[effectiveStoreId] !== undefined) {
        stockQuantity = stockInfo.byStore[effectiveStoreId]
      } else {
        stockQuantity = stockInfo.totalQty
      }
      inStock = stockQuantity > 0
    }

    const storeDist = data.storeId
      ? (distMap[data.storeId] !== undefined ? distMap[data.storeId] : (data.storeId === darkStoreId ? 0 : 9999))
      : 5000

    return { id: d.id, ...data, stockQuantity, inStock, _storeDist: storeDist }
  })

  // Deduplicate same products across multiple vendors by normalized name + unit (nearest in-stock vendor wins)
  const normalizeProductKey = (name, unit) => {
    const cleanName = String(name || '')
      .toLowerCase()
      .replace(/\(.*?\)/g, ' ') // strip parenthetical aliases like "(Tamatar)" or "(1 kg)"
      .replace(/\b(fresh|organic|local|desi|hybrid|farm)\b/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/s$/, '') // simple singularize ("tomatoes" -> "tomatoe", "apples" -> "apple")
    const cleanUnit = String(unit || '')
      .toLowerCase()
      .replace(/\s+/g, '')
    return `${cleanName}::${cleanUnit}`
  }

  const dedupedMap = new Map()
  for (const p of products) {
    const normKey = p.masterProductId || normalizeProductKey(p.name, p.unit)
    const existing = dedupedMap.get(normKey)
    if (!existing) {
      dedupedMap.set(normKey, p)
      continue
    }
    const pScore = (p.inStock ? 0 : 100000) + p._storeDist
    const eScore = (existing.inStock ? 0 : 100000) + existing._storeDist
    if (pScore < eScore || (pScore === eScore && Number(p.sellingPrice || 0) < Number(existing.sellingPrice || 0))) {
      dedupedMap.set(normKey, p)
    }
  }
  products = Array.from(dedupedMap.values())

  if (search) {
    const lower = search.toLowerCase()
    products = products.filter(p => p.name.toLowerCase().includes(lower))
  }
  return products
}

export async function getNearestStore(lat, lng) {
  try {
    const [vsSnap, dsSnap] = await Promise.all([
      getDocs(collection(db, 'vendorStores')).catch(() => null),
      getDocs(collection(db, 'darkStores')).catch(() => null)
    ])
    const vsStores = vsSnap ? vsSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.isActive !== false) : []
    const dsStores = dsSnap ? dsSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.isActive !== false) : []
    const stores = vsStores.length > 0 ? vsStores : dsStores
    if (stores.length > 0) {
      const ranked = stores.map((s) => {
        const d = (s.lat && s.lng) ? haversineKm(lat, lng, parseFloat(s.lat), parseFloat(s.lng)) : 9999
        return { ...s, distanceKm: d }
      }).sort((a, b) => a.distanceKm - b.distanceKm)
      return { ...ranked[0], storesRanked: ranked }
    }
  } catch (e) {
    console.warn('Dark store lookup fallback:', e)
  }
  return { id: 'default-store', name: 'FreshTokry Main Store', storesRanked: [] }
}

const safeNum = (v, fb) => {
  if (v === undefined || v === null || v === '') return fb
  const n = Number(v)
  return Number.isFinite(n) ? n : fb
}

export async function getStoreSettings() {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'))
    if (snap.exists()) {
      const d = snap.data()
      return {
        ...d,
        freeDeliveryThreshold: safeNum(d.freeDeliveryThreshold, 200),
        deliveryFee: safeNum(d.deliveryFee, 25),
        packagingFee: safeNum(d.packagingFee, 15),
        platformFee: safeNum(d.platformFee, 5),
        codFee: safeNum(d.codFee, 10),
        defaultGstPercent: safeNum(d.defaultGstPercent, 5),
        enableCuttingService: d.enableCuttingService !== false,
        cuttingCharge: safeNum(d.cuttingCharge, 10),
        cuttingChargePopup: d.cuttingChargePopup !== false
      }
    }
  } catch (e) {}
  return {
    upiId: 'as.solutions0617@okicici',
    merchantName: 'FreshTokry Supermarket',
    freeDeliveryThreshold: 200,
    deliveryFee: 25,
    packagingFee: 15,
    platformFee: 5,
    codFee: 10,
    defaultGstPercent: 5,
    enableCuttingService: true,
    cuttingCharge: 10,
    cuttingChargePopup: true
  }
}

// ── Orders ──
export async function placeOrder(data) {
  if (!Array.isArray(data.items) || data.items.length === 0) {
    throw new Error('Cart is empty.')
  }

  // Check 1 & 2: Validate positive integer quantities & verify prices against Firestore products
  const verifiedItems = []
  let itemsTotal = 0
  for (const rawItem of data.items) {
    const qty = Math.floor(Number(rawItem.quantity || 0))
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100) {
      throw new Error(`Invalid quantity for ${rawItem.product_name || 'item'}`)
    }
    const pid = rawItem.product_id || rawItem.productId
    let verifiedPrice = Math.max(0, Number(rawItem.unitPrice || rawItem.unit_price || 0))
    if (pid) {
      try {
        const pSnap = await getDoc(doc(db, 'products', pid))
        if (pSnap.exists()) {
          const pData = pSnap.data()
          const cutFee = (rawItem.cuttingPreference && rawItem.cuttingPreference !== 'Whole (No Cut)') ? 10 : 0
          const dbPrice = Number(pData.sellingPrice ?? pData.selling_price ?? verifiedPrice)
          if (Number.isFinite(dbPrice) && dbPrice >= 0) {
            verifiedPrice = dbPrice + cutFee
          }
        }
      } catch (_) {}
    }
    itemsTotal += verifiedPrice * qty
    verifiedItems.push({ ...rawItem, unitPrice: verifiedPrice, unit_price: verifiedPrice, quantity: qty })
  }

  // Check 4: Enforce single-use coupons per customer
  const cleanCoupon = (data.couponCode || '').trim().toUpperCase()
  let discountAmount = 0
  if (cleanCoupon) {
    if (auth.currentUser?.uid && (cleanCoupon === 'WELCOME100' || cleanCoupon === 'FIRST20')) {
      const userRef = doc(db, 'users', auth.currentUser.uid)
      const uSnap = await getDoc(userRef).catch(() => null)
      const used = Array.isArray(uSnap?.data()?.usedCoupons) ? uSnap.data().usedCoupons : []
      if (used.includes(cleanCoupon)) {
        throw new Error(`Coupon ${cleanCoupon} already used on this account.`)
      }
    }
    if (cleanCoupon === 'WELCOME100') discountAmount = Math.min(itemsTotal, 100)
    else if (cleanCoupon === 'FRESH50') discountAmount = Math.min(itemsTotal, 50)
    else if (cleanCoupon === 'FIRST20') discountAmount = Math.min(itemsTotal, Math.round(itemsTotal * 0.20))
  }

  const deliveryFee = (itemsTotal >= 200)
    ? 0
    : ((data.deliveryFee !== undefined && data.deliveryFee !== null && Number.isFinite(Number(data.deliveryFee)) && Number(data.deliveryFee) >= 0)
      ? Number(data.deliveryFee)
      : 25)
  const packagingFee = Math.max(0, Number(data.packagingFee ?? 15))
  const platformFee = Math.max(0, Number(data.platformFee ?? 5))
  const codFee = data.paymentMethod === 'COD' ? Math.max(0, Number(data.codFee ?? 10)) : 0
  const gstAmount = Math.max(0, Number(data.gstAmount ?? 0))
  const tipAmount = Math.max(0, Number(data.tipAmount || 0))
  const roundOff = 0
  const grandTotal = Math.round(Math.max(0, itemsTotal - discountAmount) + deliveryFee + packagingFee + platformFee + codFee + gstAmount + tipAmount)

  const docRef = await addDoc(collection(db, 'orders'), {
    customerId: auth.currentUser?.uid || 'guest-customer',
    customerPhone: auth.currentUser?.phoneNumber || null,
    customerEmail: auth.currentUser?.email || null,
    darkStoreId: data.darkStoreId || data.storeId || 'default-store',
    storeId: data.storeId || data.darkStoreId || 'default-store',
    deliveryPartnerId: null,
    status: 'PLACED',
    deliveryLat: data.deliveryLat || 19.076,
    deliveryLng: data.deliveryLng || 72.877,
    deliveryAddress: data.deliveryAddress || 'Home',
    paymentMethod: data.paymentMethod || 'UPI',
    paymentStatus: data.paymentStatus || (data.paymentMethod === 'COD' ? 'PENDING' : 'PENDING'),
    paymentCollectedVia: data.paymentCollectedVia || null,
    itemsTotal,
    packagingFee,
    platformFee,
    codFee,
    gstAmount,
    deliveryFee,
    discountAmount,
    couponCode: cleanCoupon || null,
    tipAmount,
    roundOff,
    instructions: data.instructions || '',
    freebie: data.freebie || null,
    grandTotal,
    etaMinutes: 15,
    deliveryOtp: String(Math.floor(1000 + Math.random() * 9000)),
    items: verifiedItems,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  if (cleanCoupon && auth.currentUser?.uid && (cleanCoupon === 'WELCOME100' || cleanCoupon === 'FIRST20')) {
    await setDoc(doc(db, 'users', auth.currentUser.uid), {
      usedCoupons: arrayUnion(cleanCoupon)
    }, { merge: true }).catch(() => {})
  }

  // Auto-Cashback / Voucher Logic
  if (grandTotal >= 500 && auth.currentUser?.uid) {
    await setDoc(doc(db, 'wallets', auth.currentUser.uid), {
      balance: increment(100)
    }, { merge: true })
    
    await addDoc(collection(db, 'walletTransactions'), {
      userId: auth.currentUser.uid,
      type: 'credit',
      amount: 100,
      description: '?100 Cashback for order > ?500',
      timestamp: serverTimestamp()
    })
  }

  // Decrement inventory stock if stock record exists for this store/product
  try {
    const { updateDoc } = await import('firebase/firestore')
    const storeId = data.darkStoreId || data.storeId || 'default-store'
    for (const item of data.items || []) {
      const pid = item.productId || item.product_id
      if (!pid) continue
      const stockRef = doc(db, 'stock', `${storeId}_${pid}`)
      const stockSnap = await getDoc(stockRef)
      if (stockSnap.exists()) {
        const curQty = Number(stockSnap.data()?.quantity || 0)
        const nextQty = Math.max(0, curQty - Number(item.quantity || 1))
        await updateDoc(stockRef, { quantity: nextQty, updatedAt: serverTimestamp() })
      }
    }
  } catch (e) {
    console.warn('Stock decrement skipped:', e)
  }

  return { id: docRef.id }
}

export async function getOrder(orderId) {
  const snap = await getDoc(doc(db, 'orders', orderId))
  if (!snap.exists()) throw new Error('Order not found')
  return { id: snap.id, ...snap.data() }
}

export async function getUserOrders(userId) {
  if (!userId) return []
  const snap = await getDocs(query(collection(db, 'orders'), where('customerId', '==', userId)))
  let orders = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  orders.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
  return orders
}

export function onOrderUpdate(orderId, callback) {
  return onSnapshot(doc(db, 'orders', orderId), (snap) => {
    if (snap.exists()) {
      callback({ id: snap.id, ...snap.data() })
    }
  })
}

export function onPartnerLocationUpdate(partnerId, callback) {
  return onSnapshot(doc(db, 'deliveryPartners', partnerId), (snap) => {
    if (snap.exists()) {
      callback({ id: snap.id, ...snap.data() })
    }
  })
}

export async function submitOrderReview(orderId, reviewData) {
  await addDoc(collection(db, 'reviews'), {
    orderId,
    customerId: auth.currentUser?.uid || 'guest',
    ...reviewData,
    createdAt: serverTimestamp()
  })
}

export const api = {
  categories: getCategories,
  products: getProducts,
  nearestStore: getNearestStore,
  placeOrder: placeOrder,
  getOrder: getOrder,
  getUserOrders: getUserOrders,
  getStoreSettings: getStoreSettings,
}

