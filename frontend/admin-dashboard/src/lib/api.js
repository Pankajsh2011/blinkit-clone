import { db, storage, functions } from './firebase.js'
import { collection, query, where, orderBy, getDocs, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, limit, increment, writeBatch } from 'firebase/firestore'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { httpsCallable } from 'firebase/functions'

// ── Categories ──
export async function getCategories() {
  const snap = await getDocs(query(collection(db, 'categories'), orderBy('displayOrder')))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function createCategory(data) {
  const docRef = await addDoc(collection(db, 'categories'), {
    name: data.name,
    iconUrl: data.icon_url || data.iconUrl || null,
    displayOrder: data.display_order || data.displayOrder || 0,
    gstPercent: data.gstPercent !== undefined ? parseFloat(data.gstPercent) : 0,
    isActive: true,
  })
  return { id: docRef.id, ...data }
}

export async function updateCategory(id, data) {
  const updateData = {
    name: data.name,
    iconUrl: data.icon_url || data.iconUrl || null,
    displayOrder: data.display_order || data.displayOrder || 0,
    isActive: data.isActive !== undefined ? data.isActive : true,
  }
  if (data.gstPercent !== undefined) {
    updateData.gstPercent = parseFloat(data.gstPercent)
  }
  await updateDoc(doc(db, 'categories', id), updateData)
}

export async function deleteCategory(id) {
  await deleteDoc(doc(db, 'categories', id))
}

// ── Products ──
export async function getProducts() {
  const snap = await getDocs(collection(db, 'products'))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function createProduct(data) {
  const docRef = await addDoc(collection(db, 'products'), {
    name: data.name,
    description: data.description || '',
    categoryId: data.category_id || data.categoryId,
    unit: data.unit || '1 pc',
    mrp: parseFloat(data.mrp),
    sellingPrice: parseFloat(data.selling_price || data.sellingPrice),
    imageUrl: data.image_url || data.imageUrl || '',
    allowCutting: Boolean(data.allowCutting),
    cuttingPrice: data.cuttingPrice !== undefined ? Number(data.cuttingPrice) : null,
    variants: Array.isArray(data.variants) ? data.variants : [],
    isFoodItem: Boolean(data.isFoodItem),
    prepTimeMins: data.prepTimeMins ? Number(data.prepTimeMins) : null,
    addons: Array.isArray(data.addons) ? data.addons : [],
    storeId: data.storeId || data.darkStoreId || null,
    isActive: true,
    createdAt: serverTimestamp()
  })
  return { id: docRef.id }
}

export async function updateProduct(id, data) {
  const updateData = {
    name: data.name,
    description: data.description || '',
    categoryId: data.category_id || data.categoryId,
    unit: data.unit || '1 pc',
    mrp: parseFloat(data.mrp),
    sellingPrice: parseFloat(data.selling_price || data.sellingPrice),
    imageUrl: data.image_url || data.imageUrl || '',
    allowCutting: Boolean(data.allowCutting),
    cuttingPrice: data.cuttingPrice !== undefined ? Number(data.cuttingPrice) : null,
    variants: Array.isArray(data.variants) ? data.variants : [],
    isFoodItem: Boolean(data.isFoodItem),
    prepTimeMins: data.prepTimeMins ? Number(data.prepTimeMins) : null,
    addons: Array.isArray(data.addons) ? data.addons : [],
  }
  if (data.storeId !== undefined) {
    updateData.storeId = data.storeId
  }
  if (data.isActive !== undefined) {
    updateData.isActive = data.isActive
  }
  await updateDoc(doc(db, 'products', id), updateData)
}

export async function toggleProductActive(id, currentActive) {
  await updateDoc(doc(db, 'products', id), { isActive: !currentActive })
}

export async function deleteProduct(id) {
  await deleteDoc(doc(db, 'products', id))
}

// ── Dark Stores & Vendor Stores ──
export async function getDarkStores() {
  const snap = await getDocs(collection(db, 'darkStores'))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function createDarkStore(data) {
  return createVendorStore(data)
}

export async function getVendorStores() {
  const snap = await getDocs(collection(db, 'vendorStores'))
  if (snap.empty) {
    const dsSnap = await getDocs(collection(db, 'darkStores'))
    return dsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
  }
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export function onVendorStoresSnapshot(callback) {
  return onSnapshot(collection(db, 'vendorStores'), (snap) => {
    if (snap.empty) {
      getDarkStores().then(callback)
    } else {
      callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    }
  })
}

export async function createVendorStore(data) {
  const payload = {
    name: data.name,
    vendorName: data.vendorName || data.name,
    vendorEmail: (data.vendorEmail || '').trim().toLowerCase(),
    vendorPassword: (data.vendorPassword || '').trim(),
    vendorPhone: data.vendorPhone || data.phone || '',
    vendorUpiId: (data.vendorUpiId || '').trim(),
    adminMarginPercent: parseFloat(data.adminMarginPercent ?? 10),
    address: data.address || '',
    lat: parseFloat(data.lat || 19.076),
    lng: parseFloat(data.lng || 72.877),
    serviceRadiusKm: parseFloat(data.service_radius_km || data.serviceRadiusKm || 5),
    categories: Array.isArray(data.categories) ? data.categories : [],
    walletBalance: Number(data.walletBalance || 0),
    totalSettled: Number(data.totalSettled || 0),
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }

  const docRef = await addDoc(collection(db, 'vendorStores'), payload)
  
  // Backward compatibility with darkStores collection
  await setDoc(doc(db, 'darkStores', docRef.id), {
    ...payload,
    service_radius_km: payload.serviceRadiusKm
  }, { merge: true })

  return { id: docRef.id, ...payload }
}

export async function updateVendorStore(id, data) {
  const payload = { ...data, updatedAt: serverTimestamp() }
  if (data.serviceRadiusKm) {
    payload.service_radius_km = data.serviceRadiusKm
  }
  await setDoc(doc(db, 'vendorStores', id), payload, { merge: true })
  await setDoc(doc(db, 'darkStores', id), payload, { merge: true }).catch(() => {})
}

export async function deleteVendorStore(id) {
  await deleteDoc(doc(db, 'vendorStores', id))
  await deleteDoc(doc(db, 'darkStores', id)).catch(() => {})
}

export async function releaseVendorSettlement({ vendorStoreId, vendorName, vendorUpiId, amount, utrRef, notes }) {
  const settlementRef = await addDoc(collection(db, 'vendorSettlements'), {
    vendorStoreId,
    vendorName: vendorName || 'Vendor',
    vendorUpiId: vendorUpiId || '',
    amount: parseFloat(amount),
    utrRef: utrRef || '',
    notes: notes || 'Weekly UPI Settlement',
    status: 'COMPLETED',
    settledAt: serverTimestamp()
  })

  // Reset unsettled wallet balance to 0 and add to totalSettled
  await updateDoc(doc(db, 'vendorStores', vendorStoreId), {
    walletBalance: 0,
    totalSettled: increment(parseFloat(amount)),
    lastSettlementAt: serverTimestamp(),
    lastSettlementUtr: utrRef || ''
  }).catch(() => {})

  await updateDoc(doc(db, 'darkStores', vendorStoreId), {
    walletBalance: 0,
    totalSettled: increment(parseFloat(amount)),
    lastSettlementAt: serverTimestamp(),
    lastSettlementUtr: utrRef || ''
  }).catch(() => {})

  return { id: settlementRef.id }
}

export function onVendorSettlementsSnapshot(callback) {
  return onSnapshot(
    query(collection(db, 'vendorSettlements'), orderBy('settledAt', 'desc'), limit(100)),
    (snap) => {
      callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    }
  )
}

// ── Partner (Rider) Payment Settlements ──
export function onPartnerSettlementsSnapshot(callback) {
  return onSnapshot(
    query(collection(db, 'partnerSettlements'), orderBy('settledAt', 'desc'), limit(200)),
    (snap) => {
      callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    },
    () => {
      onSnapshot(collection(db, 'partnerSettlements'), (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        list.sort((a, b) => (b.settledAt?.seconds || 0) - (a.settledAt?.seconds || 0))
        callback(list)
      })
    }
  )
}

export async function settlePartnerPayment({
  partnerId,
  partnerName,
  partnerPhone,
  amount,
  mode = 'UPI', // 'UPI' | 'BANK_TRANSFER'
  utrRef = '',
  upiId = '',
  bankDetails = null, // { accountNumber, ifscCode, bankName, accountHolder }
  deductSecurity = false,
  notes = '',
  payoutRequestId = null
}) {
  if (!partnerId) throw new Error('Partner ID is required')
  const numAmt = parseFloat(amount)
  if (isNaN(numAmt) || numAmt <= 0) throw new Error('Valid settlement amount is required')
  if (!utrRef?.trim()) throw new Error('UTR / Transaction reference number is required')

  const batch = writeBatch(db)

  // 1. Decrement partner wallet balance
  const walletRef = doc(db, 'wallets', partnerId)
  batch.set(walletRef, {
    balance: increment(-numAmt),
    updatedAt: serverTimestamp()
  }, { merge: true })

  // 2. Add ledger transaction to walletTransactions
  const txnRef = doc(collection(db, 'walletTransactions'))
  batch.set(txnRef, {
    partnerId,
    title: `Payment Settlement via ${mode === 'UPI' ? 'UPI Transfer' : 'Bank Transfer'} (UTR: ${utrRef.trim()})`,
    type: 'debit',
    amount: numAmt,
    category: 'Settlement',
    mode,
    utrRef: utrRef.trim(),
    destination: mode === 'UPI' ? `UPI: ${upiId}` : `${bankDetails?.bankName || 'Bank'} A/C •• ${String(bankDetails?.accountNumber || '').slice(-4)}`,
    createdAt: serverTimestamp()
  })

  // 3. If deductSecurity is true, deduct ₹500 security deposit installment
  if (deductSecurity) {
    const pRef = doc(db, 'deliveryPartners', partnerId)
    const pSnap = await getDoc(pRef)
    if (pSnap.exists()) {
      const pData = pSnap.data()
      const kyc = pData.kyc || {}
      const deductions = kyc.securityDeductions || {}
      const currentDeducted = Number(deductions.deductedAmount || 0)
      const deductThisTime = Math.min(500, Math.max(0, 1000 - currentDeducted))
      const newDeducted = currentDeducted + deductThisTime
      const newRemaining = Math.max(0, 1000 - newDeducted)
      const newCompleted = (deductions.completedInstallments || 0) + 1

      const updatedKyc = {
        ...kyc,
        securityDepositPaid: (kyc.securityDepositPaid || 500) + deductThisTime,
        securityDepositRemaining: newRemaining,
        securityDeductions: {
          ...(kyc.securityDeductions || {}),
          plan: '2_WEEKLY_INSTALLMENTS',
          totalInstallments: 2,
          installmentAmount: 500,
          deductedAmount: newDeducted,
          remainingAmount: newRemaining,
          completedInstallments: newCompleted,
          lastDeductionAt: serverTimestamp()
        }
      }
      batch.set(pRef, {
        kyc: updatedKyc,
        updatedAt: serverTimestamp()
      }, { merge: true })

      const secTxnRef = doc(collection(db, 'walletTransactions'))
      batch.set(secTxnRef, {
        partnerId,
        title: `Kit Security Installment ${newCompleted}/2 Deducted in Settlement`,
        type: 'debit',
        amount: deductThisTime,
        category: 'SecurityDeposit',
        createdAt: serverTimestamp()
      })
    }
  }

  // 4. If linked to a payout request, mark it PAID
  if (payoutRequestId) {
    batch.update(doc(db, 'payoutRequests', payoutRequestId), {
      status: 'PAID',
      utr: utrRef.trim(),
      settledAt: serverTimestamp(),
      mode
    })
  }

  // 5. Create partnerSettlements document
  const settlementRef = doc(collection(db, 'partnerSettlements'))
  batch.set(settlementRef, {
    partnerId,
    partnerName: partnerName || 'Partner',
    partnerPhone: partnerPhone || '',
    amount: numAmt,
    mode, // 'UPI' | 'BANK_TRANSFER'
    utrRef: utrRef.trim(),
    upiId: mode === 'UPI' ? (upiId || '') : '',
    bankDetails: mode === 'BANK_TRANSFER' ? bankDetails : null,
    deductSecurity: Boolean(deductSecurity),
    notes: notes || 'Admin Partner Settlement',
    payoutRequestId: payoutRequestId || null,
    status: 'COMPLETED',
    settledAt: serverTimestamp()
  })

  await batch.commit()
  return { id: settlementRef.id }
}

// ── Customer Payment Settlements & Refunds ──
export function onCustomerSettlementsSnapshot(callback) {
  return onSnapshot(
    query(collection(db, 'customerSettlements'), orderBy('settledAt', 'desc'), limit(200)),
    (snap) => {
      callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    },
    () => {
      onSnapshot(collection(db, 'customerSettlements'), (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        list.sort((a, b) => (b.settledAt?.seconds || 0) - (a.settledAt?.seconds || 0))
        callback(list)
      })
    }
  )
}

export async function settleCustomerPayment({
  customerId,
  customerName,
  customerPhone,
  customerEmail,
  amount,
  mode = 'UPI', // 'UPI' | 'BANK_TRANSFER'
  utrRef = '',
  upiId = '',
  bankDetails = null, // { accountNumber, ifscCode, bankName, accountHolder }
  settlementType = 'REFUND', // 'REFUND' | 'WALLET_CASHOUT' | 'DISPUTE_COMPENSATION' | 'OTHER'
  orderId = null,
  settleFromWallet = true,
  notes = ''
}) {
  if (!customerId) throw new Error('Customer ID is required')
  const numAmt = parseFloat(amount)
  if (isNaN(numAmt) || numAmt <= 0) throw new Error('Valid settlement amount is required')
  if (!utrRef?.trim()) throw new Error('UTR / Transaction reference number is required')

  const batch = writeBatch(db)

  // 1. If settleFromWallet, decrement customer wallet balance
  if (settleFromWallet) {
    const walletRef = doc(db, 'wallets', customerId)
    batch.set(walletRef, {
      balance: increment(-numAmt),
      updatedAt: serverTimestamp()
    }, { merge: true })
  }

  // 2. Add transaction ledger entry
  const txnRef = doc(collection(db, 'walletTransactions'))
  batch.set(txnRef, {
    userId: customerId,
    customerId,
    title: `Customer Settlement (${settlementType}) via ${mode === 'UPI' ? 'UPI Transfer' : 'Bank Transfer'} (UTR: ${utrRef.trim()})`,
    description: notes || `Customer payment settlement via ${mode} (UTR: ${utrRef.trim()})`,
    type: 'debit',
    amount: numAmt,
    category: 'CustomerSettlement',
    mode,
    utrRef: utrRef.trim(),
    settlementType,
    orderId: orderId || null,
    createdAt: serverTimestamp(),
    timestamp: serverTimestamp()
  })

  // 3. If related to order, update order
  if (orderId) {
    batch.update(doc(db, 'orders', orderId), {
      refundSettled: true,
      refundSettledAt: serverTimestamp(),
      refundUtr: utrRef.trim(),
      refundMode: mode
    })
  }

  // 4. Create customerSettlements document
  const settlementRef = doc(collection(db, 'customerSettlements'))
  batch.set(settlementRef, {
    customerId,
    customerName: customerName || 'Customer',
    customerPhone: customerPhone || '',
    customerEmail: customerEmail || '',
    amount: numAmt,
    mode, // 'UPI' | 'BANK_TRANSFER'
    utrRef: utrRef.trim(),
    upiId: mode === 'UPI' ? (upiId || '') : '',
    bankDetails: mode === 'BANK_TRANSFER' ? bankDetails : null,
    settlementType,
    orderId: orderId || null,
    settleFromWallet: Boolean(settleFromWallet),
    notes: notes || 'Admin Customer Settlement',
    status: 'COMPLETED',
    settledAt: serverTimestamp()
  })

  await batch.commit()
  return { id: settlementRef.id }
}

export async function getBankAccountDetails(userId) {
  if (!userId) return null
  const snap = await getDoc(doc(db, 'bankAccounts', userId))
  return snap.exists() ? snap.data() : null
}

// ── Inventory / Stock ──
export async function getStock(storeId = null) {
  let q = collection(db, 'stock')
  if (storeId) {
    q = query(collection(db, 'stock'), where('darkStoreId', '==', storeId))
  }
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function upsertStock(data) {
  const storeId = data.dark_store_id || data.darkStoreId
  const productId = data.product_id || data.productId
  const stockDocId = `${storeId}_${productId}`
  
  await setDoc(doc(db, 'stock', stockDocId), {
    darkStoreId: storeId,
    productId: productId,
    quantity: parseInt(data.quantity, 10),
    reorderThreshold: parseInt(data.reorder_threshold || data.reorderThreshold || 10, 10),
    updatedAt: serverTimestamp()
  }, { merge: true })
  
  return { success: true }
}

export async function adjustStockQuantity(docId, currentQty, delta) {
  const newQty = Math.max(0, (currentQty || 0) + delta)
  await updateDoc(doc(db, 'stock', docId), {
    quantity: newQty,
    updatedAt: serverTimestamp()
  })
}

export async function deleteStock(docId) {
  await deleteDoc(doc(db, 'stock', docId))
}

export async function getUsers() {
  const snap = await getDocs(collection(db, 'users'))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function deleteCustomerUser(userId) {
  // 1. Delete from Firestore users collection
  await deleteDoc(doc(db, 'users', userId))
  // 2. Delete wallet document if exists
  await deleteDoc(doc(db, 'wallets', userId)).catch(() => {})
  // 3. Delete from Firebase Auth via Cloud Function if available
  try {
    const deleteAuthUser = httpsCallable(functions, 'deleteUserAccount')
    await deleteAuthUser({ uid: userId })
  } catch (e) {
    console.warn('deleteUserAccount function not active or skipped:', e.message)
  }
}

// ── Store Settings ──
export async function getStoreSettings() {
  const snap = await getDoc(doc(db, 'settings', 'store'))
  if (snap.exists()) {
    const data = snap.data()
    return {
      adminRecoveryPin: data.adminRecoveryPin || '7860',
      enableCuttingService: data.enableCuttingService !== false,
      cuttingCharge: data.cuttingCharge !== undefined ? Number(data.cuttingCharge) : 10,
      cuttingChargePopup: data.cuttingChargePopup !== false,
      defaultVendorMarginPercent: data.defaultVendorMarginPercent !== undefined ? Number(data.defaultVendorMarginPercent) : 10,
      packagingFee: data.packagingFee !== undefined ? Number(data.packagingFee) : 15,
      platformFee: data.platformFee !== undefined ? Number(data.platformFee) : 5,
      codFee: data.codFee !== undefined ? Number(data.codFee) : 10,
      defaultGstPercent: data.defaultGstPercent !== undefined ? Number(data.defaultGstPercent) : 5,
      maxCashHoldLimit: data.maxCashHoldLimit !== undefined ? Number(data.maxCashHoldLimit) : 500,
      partnerApprovalMode: data.partnerApprovalMode || 'AUTO',
      smsGatewayUrl: data.smsGatewayUrl || 'https://freshtokry-sms-gateway.onrender.com',
      smsGatewayKey: data.smsGatewayKey !== undefined ? data.smsGatewayKey : 'changeme-local-key',
      youpiGatewayUrl: data.youpiGatewayUrl || 'http://localhost:7000',
      youpiMerchantId: data.youpiMerchantId || '',
      ...data,
    }
  }
  return {
    upiId: 'as.solutions0617@okicici',
    merchantName: 'FreshTokry Supermarket',
    supportPhone: '+91 9876543210',
    deliveryFee: 25,
    freeDeliveryThreshold: 200,
    packagingFee: 15,
    platformFee: 5,
    codFee: 10,
    defaultGstPercent: 5,
    enableCuttingService: true,
    cuttingCharge: 10,
    cuttingChargePopup: true,
    defaultVendorMarginPercent: 10,
    riderBasePayout: 40,
    dailyIncentiveTarget: 5,
    dailyIncentiveBonus: 50,
    weeklyIncentiveTarget: 30,
    weeklyIncentiveBonus: 300,
    riderDistancePayPerKm: 5,
    maxCashHoldLimit: 500,
    partnerApprovalMode: 'AUTO',
    allowCustomerTips: true,
    tipOptions: '10, 20, 30, 50',
    adminRecoveryPin: '7860'
  }
}

const safeFloat = (v, fb) => {
  if (v === undefined || v === null || v === '') return fb
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : fb
}

export async function updateStoreSettings(data) {
  await setDoc(doc(db, 'settings', 'store'), {
    upiId: data.upiId || 'as.solutions0617@okicici',
    merchantName: data.merchantName || 'FreshTokry Supermarket',
    supportPhone: data.supportPhone || '',
    deliveryFee: safeFloat(data.deliveryFee, 25),
    freeDeliveryThreshold: safeFloat(data.freeDeliveryThreshold, 200),
    packagingFee: safeFloat(data.packagingFee, 15),
    platformFee: safeFloat(data.platformFee, 5),
    codFee: safeFloat(data.codFee, 10),
    defaultGstPercent: safeFloat(data.defaultGstPercent, 5),
    enableCuttingService: data.enableCuttingService !== false,
    cuttingCharge: safeFloat(data.cuttingCharge, 10),
    cuttingChargePopup: data.cuttingChargePopup !== false,
    defaultVendorMarginPercent: safeFloat(data.defaultVendorMarginPercent, 10),
    riderBasePayout: safeFloat(data.riderBasePayout, 40),
    dailyIncentiveTarget: parseInt(data.dailyIncentiveTarget || 5, 10) || 5,
    dailyIncentiveBonus: safeFloat(data.dailyIncentiveBonus, 50),
    weeklyIncentiveTarget: parseInt(data.weeklyIncentiveTarget || 30, 10) || 30,
    weeklyIncentiveBonus: safeFloat(data.weeklyIncentiveBonus, 300),
    riderDistancePayPerKm: safeFloat(data.riderDistancePayPerKm, 5),
    maxCashHoldLimit: safeFloat(data.maxCashHoldLimit, 500),
    partnerApprovalMode: data.partnerApprovalMode || 'AUTO',
    allowCustomerTips: data.allowCustomerTips !== false,
    tipOptions: data.tipOptions || '10, 20, 30, 50',
    adminRecoveryPin: data.adminRecoveryPin ? String(data.adminRecoveryPin).trim() : '7860',
    smsGatewayUrl: data.smsGatewayUrl ? String(data.smsGatewayUrl).trim().replace(/\/+$/, '') : 'https://freshtokry-sms-gateway.onrender.com',
    smsGatewayKey: data.smsGatewayKey !== undefined ? String(data.smsGatewayKey).trim() : 'changeme-local-key',
    youpiGatewayUrl: data.youpiGatewayUrl ? String(data.youpiGatewayUrl).trim().replace(/\/+$/, '') : 'http://localhost:7000',
    youpiMerchantId: data.youpiMerchantId ? String(data.youpiMerchantId).trim() : '',
    updatedAt: serverTimestamp()
  }, { merge: true })
  return { success: true }
}

export async function setPartnerApprovalMode(mode) {
  await setDoc(doc(db, 'settings', 'store'), {
    partnerApprovalMode: mode,
    updatedAt: serverTimestamp()
  }, { merge: true })
}

// ── Delivery Partners ──
export async function getDeliveryPartners() {
  const snap = await getDocs(collection(db, 'deliveryPartners'))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export function onPartnersSnapshot(callback) {
  return onSnapshot(collection(db, 'deliveryPartners'), (snap) => {
    const partners = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    callback(partners)
  })
}

export async function updatePartnerStatus(partnerId, status) {
  const updates = {
    status,
    updatedAt: serverTimestamp()
  }
  if (status === 'AVAILABLE' || status === 'OFFLINE') {
    updates.approved = true
    updates.kyc = updates.kyc || {}
    updates['kyc.approved'] = true
    updates['kyc.feePaid'] = true
    updates.approvedAt = serverTimestamp()
  } else if (status === 'REJECTED') {
    updates.approved = false
    updates.kyc = updates.kyc || {}
    updates['kyc.approved'] = false
    updates.rejectedAt = serverTimestamp()
  }
  await setDoc(doc(db, 'deliveryPartners', partnerId), updates, { merge: true })
}

export async function verifyPartnerPaymentProof(partnerId, { approved, notes = '' }) {
  const updates = {
    updatedAt: serverTimestamp()
  }
  if (approved) {
    updates.status = 'OFFLINE'
    updates.approved = true
    updates.approvedAt = serverTimestamp()
    updates['kyc.feePaid'] = true
    updates['kyc.approved'] = true
    updates['kyc.paymentProof.status'] = 'VERIFIED'
    updates['kyc.paymentProof.verifiedAt'] = serverTimestamp()
    if (notes) updates['kyc.paymentProof.notes'] = notes
  } else {
    updates['kyc.paymentProof.status'] = 'REJECTED'
    updates['kyc.paymentProof.rejectedAt'] = serverTimestamp()
    updates['kyc.paymentProof.rejectionReason'] = notes || 'Invalid UTR or payment not received'
  }
  await setDoc(doc(db, 'deliveryPartners', partnerId), updates, { merge: true })
}

export async function deletePartner(partnerId) {
  await deleteDoc(doc(db, 'deliveryPartners', partnerId))
}

export async function createManualPartner({ name, phone, email = '', vehicleType = 'bike', depositReceived = 500 }) {
  const cleanPhone = (phone || '').replace(/[^0-9]/g, '')
  const partnerId = cleanPhone ? `p_${cleanPhone}` : `partner_${Date.now()}`
  const partnerPayload = {
    name: (name || 'New Rider').trim(),
    phone: cleanPhone,
    email: (email || '').trim().toLowerCase(),
    vehicleType: vehicleType || 'bike',
    status: 'OFFLINE',
    approved: true,
    approvalMode: 'MANUAL_ADMIN_ADDED',
    registeredAt: serverTimestamp(),
    approvedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    kitDispatched: true,
    codCollected: 0,
    cashHoldLocked: false,
    paymentProofSubmitted: true,
    kyc: {
      feePaid: true,
      approved: true,
      securityDepositTotal: 1500,
      securityDepositPaid: Number(depositReceived || 500),
      securityDepositRemaining: 1500 - Number(depositReceived || 500),
      securityDeductions: {
        plan: '2_WEEKLY_INSTALLMENTS',
        totalInstallments: 2,
        installmentAmount: 500,
        deductedAmount: 0,
        remainingAmount: 1000,
        completedInstallments: 0
      },
      kitItems: '2 T-Shirts, 1 Delivery Bag'
    }
  }

  await setDoc(doc(db, 'deliveryPartners', partnerId), partnerPayload, { merge: true })
  await setDoc(doc(db, 'wallets', partnerId), {
    partnerId: partnerId,
    partnerName: partnerPayload.name,
    balance: 0,
    codCollected: 0,
    totalEarned: 0,
    securityDepositPaid: Number(depositReceived || 500),
    securityDepositRemaining: 1000,
    updatedAt: serverTimestamp()
  }, { merge: true })

  return { id: partnerId, ...partnerPayload }
}

export function onWalletsSnapshot(callback) {
  return onSnapshot(collection(db, 'wallets'), (snap) => {
    const wallets = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    callback(wallets)
  })
}

export function onCashClearancesSnapshot(callback) {
  return onSnapshot(collection(db, 'cashClearances'), (snap) => {
    const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    callback(docs)
  })
}

/** Clear partner COD cash hold and unlock partner ID if remaining hold drops below limit. */
export async function clearPartnerCashHold({
  partnerId,
  partnerName = 'Partner',
  amountCleared,
  previousHold = 0,
  mode = 'CASH_HANDOVER',
  notes = '',
  maxLimit = 500
}) {
  if (!partnerId) throw new Error('Partner ID missing')
  const cleared = Math.max(0, Number(amountCleared || 0))
  const prev = Math.max(0, Number(previousHold || 0))
  const remainingHold = Math.max(0, Math.round((prev - cleared) * 100) / 100)
  const limit = Number(maxLimit || 500)
  const stillLocked = remainingHold >= limit

  await setDoc(doc(db, 'wallets', partnerId), {
    codCollected: remainingHold,
    updatedAt: serverTimestamp()
  }, { merge: true })

  await setDoc(doc(db, 'deliveryPartners', partnerId), {
    codCollected: remainingHold,
    cashHoldLocked: stillLocked,
    lastCashClearedAt: serverTimestamp(),
    lastClearedAmount: cleared,
    updatedAt: serverTimestamp()
  }, { merge: true })

  // Approve any pending clearance requests for this partner
  const pendingSnap = await getDocs(
    query(collection(db, 'cashClearances'), where('partnerId', '==', partnerId))
  )
  let updatedAnyPending = false
  for (const d of pendingSnap.docs) {
    if (d.data().status === 'PENDING_ADMIN') {
      updatedAnyPending = true
      await updateDoc(doc(db, 'cashClearances', d.id), {
        status: 'APPROVED',
        clearedAmount: cleared,
        remainingHold,
        mode,
        adminNotes: notes || 'Verified & cleared by Admin',
        resolvedAt: serverTimestamp()
      })
    }
  }

  if (!updatedAnyPending) {
    await addDoc(collection(db, 'cashClearances'), {
      partnerId,
      partnerName,
      amount: cleared,
      clearedAmount: cleared,
      previousHold: prev,
      remainingHold,
      mode,
      status: 'APPROVED',
      adminNotes: notes || 'Cleared directly by Admin',
      createdAt: serverTimestamp(),
      resolvedAt: serverTimestamp()
    })
  }

  await addDoc(collection(db, 'walletTransactions'), {
    partnerId: partnerId,
    userId: partnerId,
    type: 'debit',
    title: `Cash Hold Cleared (${mode})`,
    category: 'COD Cash Clearance',
    amount: cleared,
    remainingHold,
    mode,
    description: notes || `Admin Cash Clearance (${mode}) - Remaining Hold: ₹${remainingHold}`,
    createdAt: serverTimestamp(),
    timestamp: serverTimestamp()
  })

  return { remainingHold, stillLocked, cleared }
}

// ── Rider SOS Alerts, Payout Withdrawals, EV Rentals & Delivery Kit ──
export function onEmergencyAlertsSnapshot(callback) {
  return onSnapshot(collection(db, 'emergencyAlerts'), (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  })
}

export async function resolveEmergencyAlert(alertId) {
  await updateDoc(doc(db, 'emergencyAlerts', alertId), {
    status: 'RESOLVED',
    resolvedAt: serverTimestamp()
  })
}

export function onPayoutRequestsSnapshot(callback) {
  return onSnapshot(collection(db, 'payoutRequests'), (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  })
}

export async function markPayoutRequestPaid(payoutId, utr = '') {
  await updateDoc(doc(db, 'payoutRequests', payoutId), {
    status: 'PAID',
    utr: utr || '',
    paidAt: serverTimestamp()
  })
}

export function onVehicleRentalsSnapshot(callback) {
  return onSnapshot(collection(db, 'vehicleRentalRequests'), (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  })
}

export async function updateVehicleRentalStatus(reqId, status) {
  await updateDoc(doc(db, 'vehicleRentalRequests', reqId), {
    status,
    updatedAt: serverTimestamp()
  })
}

export async function togglePartnerKitDispatched(partnerId, nextVal) {
  await updateDoc(doc(db, 'deliveryPartners', partnerId), {
    kitDispatched: Boolean(nextVal),
    updatedAt: serverTimestamp()
  })
}

export async function deductWeeklySecurityInstallment(partnerId, amount = 500) {
  const pRef = doc(db, 'deliveryPartners', partnerId)
  const pSnap = await getDoc(pRef)
  if (!pSnap.exists()) throw new Error('Partner not found')
  const pData = pSnap.data()
  const kyc = pData.kyc || {}
  const deductions = kyc.securityDeductions || {}
  const currentDeducted = Number(deductions.deductedAmount || 0)
  const totalDue = Number(kyc.securityDepositRemaining ?? (1000 - currentDeducted))
  if (totalDue <= 0 && currentDeducted >= 1000) {
    throw new Error('Security deposit is already fully settled!')
  }
  const deductThisTime = Math.min(amount, Math.max(0, 1000 - currentDeducted))
  const newDeducted = currentDeducted + deductThisTime
  const newRemaining = Math.max(0, 1000 - newDeducted)
  const newCompleted = (deductions.completedInstallments || 0) + 1

  const batch = writeBatch(db)
  const updatedKyc = {
    ...kyc,
    securityDepositPaid: (kyc.securityDepositPaid || 500) + deductThisTime,
    securityDepositRemaining: newRemaining,
    securityDeductions: {
      ...(kyc.securityDeductions || {}),
      plan: '2_WEEKLY_INSTALLMENTS',
      totalInstallments: 2,
      installmentAmount: 500,
      deductedAmount: newDeducted,
      remainingAmount: newRemaining,
      completedInstallments: newCompleted,
      lastDeductionAt: serverTimestamp()
    }
  }
  batch.set(pRef, {
    kyc: updatedKyc,
    updatedAt: serverTimestamp()
  }, { merge: true })

  // Add ledger transaction to partner wallet
  const txnRef = doc(collection(db, 'walletTransactions'))
  batch.set(txnRef, {
    partnerId,
    title: `Weekly Kit Security Deduction (Installment ${newCompleted}/2)`,
    type: 'debit',
    amount: deductThisTime,
    category: 'SecurityDeposit',
    createdAt: serverTimestamp()
  })

  // Decrement wallet balance
  batch.set(doc(db, 'wallets', partnerId), {
    balance: increment(-deductThisTime),
    updatedAt: serverTimestamp()
  }, { merge: true })

  await batch.commit()
  return { deductThisTime, newRemaining, newCompleted }
}

// ── Orders ──
export function onOrdersSnapshot(callback) {
  return onSnapshot(
    query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(500)),
    (snap) => {
      const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      callback(orders)
    }
  )
}

export async function updateOrderStatus(orderId, data) {
  const updateData = {
    status: data.status,
    updatedAt: serverTimestamp()
  }
  if (data.deliveryPartnerId) {
    updateData.deliveryPartnerId = data.deliveryPartnerId
  }
  if (data.acceptedVendorId !== undefined) {
    updateData.acceptedVendorId = data.acceptedVendorId
  }
  if (data.acceptedVendorName !== undefined) {
    updateData.acceptedVendorName = data.acceptedVendorName
  }
  if (data.darkStoreId !== undefined) {
    updateData.darkStoreId = data.darkStoreId
    updateData.storeId = data.darkStoreId
  }
  if (data.rejectReason !== undefined) {
    updateData.rejectReason = data.rejectReason
    updateData.rejectedBy = data.rejectedBy || 'ADMIN'
  }
  await setDoc(doc(db, 'orders', orderId), updateData, { merge: true })
  
  if (data.deliveryPartnerId) {
    let partnerNextStatus = 'ON_DELIVERY'
    if (data.status === 'DELIVERED') {
      partnerNextStatus = 'AVAILABLE'
      try {
        const [pSnap, wSnap, sSnap] = await Promise.all([
          getDoc(doc(db, 'deliveryPartners', data.deliveryPartnerId)),
          getDoc(doc(db, 'wallets', data.deliveryPartnerId)),
          getDoc(doc(db, 'settings', 'store'))
        ])
        const limitAmt = Number(sSnap.exists() ? (sSnap.data().maxCashHoldLimit ?? 500) : 500)
        const pHold = Number(pSnap.exists() ? (pSnap.data().codCollected || 0) : 0)
        const wHold = Number(wSnap.exists() ? (wSnap.data().codCollected || 0) : 0)
        const isLocked = Math.max(pHold, wHold) >= limitAmt || (pSnap.exists() && pSnap.data().cashHoldLocked === true)
        if (isLocked) partnerNextStatus = 'OFFLINE'
      } catch {}
    }
    await setDoc(doc(db, 'deliveryPartners', data.deliveryPartnerId), {
      status: partnerNextStatus,
      updatedAt: serverTimestamp()
    }, { merge: true }).catch(() => {})
  }

  // When order is DELIVERED, credit vendor wallet with their share (100% - margin %)
  if (data.status === 'DELIVERED') {
    try {
      const orderSnap = await getDoc(doc(db, 'orders', orderId))
      if (orderSnap.exists()) {
        const orderData = orderSnap.data()
        const storeId = orderData.storeId || orderData.darkStoreId
        if (storeId && storeId !== 'default-store' && !orderData.vendorSettledInWallet) {
          let marginPercent = 10
          const storeSnap = await getDoc(doc(db, 'vendorStores', storeId))
          if (storeSnap.exists()) {
            marginPercent = Number(storeSnap.data().adminMarginPercent ?? 10)
          }
          const salesAmt = Number(orderData.grandTotal || orderData.itemsTotal || 0)
          const vendorShare = Math.round((salesAmt * (100 - marginPercent)) / 100)
          
          if (vendorShare > 0) {
            await updateDoc(doc(db, 'vendorStores', storeId), {
              walletBalance: increment(vendorShare),
              updatedAt: serverTimestamp()
            }).catch(() => {})
            await updateDoc(doc(db, 'darkStores', storeId), {
              walletBalance: increment(vendorShare),
              updatedAt: serverTimestamp()
            }).catch(() => {})
            await updateDoc(doc(db, 'orders', orderId), {
              vendorSettledInWallet: true,
              vendorEarning: vendorShare
            }).catch(() => {})
          }
        }
      }
    } catch (e) {
      console.warn('Vendor wallet increment fallback:', e)
    }
  }

  return { success: true }
}

export async function deleteOrder(orderId) {
  await deleteDoc(doc(db, 'orders', orderId))
  return { success: true }
}

// ── Client-side image compression for fast mobile/web product uploads ──
async function compressImageFile(file, maxDim = 600, quality = 0.78) {
  if (typeof document === 'undefined' || !file.type.startsWith('image/') || file.type === 'image/gif') {
    return { blob: file, contentType: file.type, ext: (file.name || 'img.png').split('.').pop(), dataUrl: null }
  }
  try {
    const bitmap = await createImageBitmap(file)
    let { width, height } = bitmap
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width)
        width = maxDim
      } else {
        width = Math.round((width * maxDim) / height)
        height = maxDim
      }
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()

    const dataUrl = canvas.toDataURL('image/jpeg', 0.76)
    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', quality)
    )
    if (blob && blob.size < file.size) {
      return { blob, contentType: 'image/webp', ext: 'webp', dataUrl }
    }
    return { blob: file, contentType: file.type, ext: (file.name || 'img.jpg').split('.').pop(), dataUrl }
  } catch {
    // Fallback to original file if canvas compression is unsupported
  }
  return { blob: file, contentType: file.type, ext: (file.name || 'img.jpg').split('.').pop(), dataUrl: null }
}

// ── Image Upload (Fast compression + 4s Storage upload with instant DataURL fallback) ──
export async function uploadProductImage(file) {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!file || !allowedTypes.includes(file.type)) {
    throw new Error('Only JPG, PNG, WEBP, or GIF images are allowed.')
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image size must be 10 MB or less.')
  }
  const { blob, contentType, ext, dataUrl } = await compressImageFile(file)
  const baseName = String(file.name || 'image').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_')
  const filename = `${Date.now()}_${baseName}.${ext}`
  const storageRef = ref(storage, `products/${filename}`)
  try {
    const url = await Promise.race([
      uploadBytes(storageRef, blob, { contentType }).then(() => getDownloadURL(storageRef)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('storage-timeout')), 4000))
    ])
    return url
  } catch (err) {
    if (dataUrl && dataUrl.length < 700000) {
      return dataUrl
    }
    throw err
  }
}

export const api = {
  categories: getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  products: getProducts,
  createProduct,
  updateProduct,
  toggleProductActive,
  deleteProduct,
  darkStores: getDarkStores,
  createDarkStore,
  stock: getStock,
  upsertStock,
  adjustStockQuantity,
  deleteStock,
  getUsers,
  getDeliveryPartners,
  createManualPartner,
  onPartnersSnapshot,
  onWalletsSnapshot,
  onCashClearancesSnapshot,
  clearPartnerCashHold,
  updatePartnerStatus,
  verifyPartnerPaymentProof,
  updateOrderStatus,
  deleteOrder,
  uploadProductImage,
  getStoreSettings,
  updateStoreSettings,
  setPartnerApprovalMode,
  deductWeeklySecurityInstallment,
  onPartnerSettlementsSnapshot,
  settlePartnerPayment,
  onCustomerSettlementsSnapshot,
  settleCustomerPayment,
  getBankAccountDetails,
}

export async function pushWalletVoucher(customerId, amount, reason = 'Admin Free Voucher Credit') {
  if (!customerId || !amount) return;
  await setDoc(doc(db, 'wallets', customerId), { balance: increment(amount) }, { merge: true });
  await addDoc(collection(db, 'walletTransactions'), { userId: customerId, type: 'credit', amount: amount, description: reason || 'Admin Free Voucher Credit', timestamp: serverTimestamp() });
}
