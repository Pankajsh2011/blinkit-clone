import { db, auth } from './firebase.js'
import { collection, query, where, orderBy, getDocs, doc, getDoc, setDoc, addDoc, onSnapshot, serverTimestamp, increment } from 'firebase/firestore'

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

export async function getProducts(categoryId = null, search = '', darkStoreId = null) {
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

  let products = snap.docs.map(d => {
    const data = d.data()
    const stockInfo = stockMap[d.id]
    let stockQuantity = null
    let inStock = data.inStock !== false

    if (inStock && stockInfo?.hasRecord) {
      if (darkStoreId && stockInfo.byStore[darkStoreId] !== undefined) {
        stockQuantity = stockInfo.byStore[darkStoreId]
      } else {
        stockQuantity = stockInfo.totalQty
      }
      inStock = stockQuantity > 0
    }

    return { id: d.id, ...data, stockQuantity, inStock }
  })

  if (search) {
    const lower = search.toLowerCase()
    products = products.filter(p => p.name.toLowerCase().includes(lower))
  }
  return products
}

export async function getNearestStore(lat, lng) {
  try {
    const snap = await getDocs(collection(db, 'darkStores'))
    const stores = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    if (stores.length > 0) {
      let best = stores[0]
      let minDist = Infinity
      for (const s of stores) {
        if (s.lat && s.lng) {
          const d = haversineKm(lat, lng, parseFloat(s.lat), parseFloat(s.lng))
          if (d < minDist) {
            minDist = d
            best = s
          }
        }
      }
      return best
    }
  } catch (e) {
    console.warn('Dark store lookup fallback:', e)
  }
  return { id: 'default-store', name: 'FreshTokry Main Store' }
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
  const itemsTotal = data.items.reduce((sum, i) => sum + (Number(i.unitPrice || i.unit_price) * Number(i.quantity || 1)), 0)
  const discountAmount = Number(data.discountAmount || 0)
  const deliveryFee = (itemsTotal >= 200)
    ? 0
    : ((data.deliveryFee !== undefined && data.deliveryFee !== null && Number.isFinite(Number(data.deliveryFee)))
      ? Number(data.deliveryFee)
      : 25)
  const packagingFee = data.packagingFee !== undefined ? Number(data.packagingFee) : 15
  const platformFee = data.platformFee !== undefined ? Number(data.platformFee) : 5
  const codFee = data.paymentMethod === 'COD' ? Number(data.codFee ?? 10) : 0
  const gstAmount = data.gstAmount !== undefined ? Number(data.gstAmount) : 0
  const tipAmount = Number(data.tipAmount || 0)
  const roundOff = data.roundOff !== undefined ? Number(data.roundOff) : 0
  const grandTotal = data.grandTotal !== undefined 
    ? Number(data.grandTotal) 
    : Math.round(Math.max(0, itemsTotal - discountAmount) + deliveryFee + packagingFee + platformFee + codFee + gstAmount + tipAmount)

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
    couponCode: data.couponCode || null,
    tipAmount,
    roundOff,
    instructions: data.instructions || '',
    freebie: data.freebie || null,
    grandTotal,
    etaMinutes: 15,
    items: data.items,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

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

