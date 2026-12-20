import { doc, getDoc } from 'firebase/firestore'
import { db } from './firebase.js'

const DEFAULT_YOUPI_URL = import.meta.env.VITE_YOUPI_GATEWAY_URL || 'http://localhost:7000'
const DEFAULT_MERCHANT_ID = import.meta.env.VITE_YOUPI_MERCHANT_ID || ''

let cachedYoupiConfig = null

export async function getYoupiConfig() {
  if (cachedYoupiConfig) return cachedYoupiConfig
  let url = DEFAULT_YOUPI_URL
  let merchantId = DEFAULT_MERCHANT_ID
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'))
    if (snap.exists()) {
      const data = snap.data()
      if (data.youpiGatewayUrl) url = String(data.youpiGatewayUrl).trim().replace(/\/+$/, '')
      if (data.youpiMerchantId) merchantId = String(data.youpiMerchantId).trim()
    }
  } catch (_) {}
  cachedYoupiConfig = { url, merchantId }
  return cachedYoupiConfig
}

export async function createYoupiPayment({ orderId, amount, customer = {}, description = 'FreshTokry Order', returnUrl = '' }) {
  const { url, merchantId } = await getYoupiConfig()
  const headers = {
    'Content-Type': 'application/json',
    'Idempotency-Key': `ft_${orderId}`
  }
  if (merchantId) headers['X-Merchant-Id'] = merchantId

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(`${url}/api/v1/payments`, {
      method: 'POST',
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        orderId,
        amount: Number(amount || 0).toFixed(2),
        currency: 'INR',
        customer: {
          name: customer.name || 'FreshTokry Customer',
          email: customer.email || undefined,
          phoneNumber: customer.phoneNumber || undefined
        },
        description,
        returnUrl: returnUrl || `${window.location.origin}/checkout`
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.error || data.message || `YouPI-PG error (${res.status})`)
    }
    return { ...data, gatewayUrl: url }
  } finally {
    clearTimeout(timer)
  }
}

export async function getYoupiPaymentStatus(paymentId) {
  const { url } = await getYoupiConfig()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(`${url}/api/v1/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      signal: ctrl.signal
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.error || data.message || `Status check failed (${res.status})`)
    }
    return data
  } finally {
    clearTimeout(timer)
  }
}

export async function cancelYoupiPayment(paymentId) {
  if (!paymentId) return
  const { url } = await getYoupiConfig()
  try {
    await fetch(`${url}/api/v1/checkout/${encodeURIComponent(paymentId)}/cancel`, { method: 'POST' })
  } catch (_) {}
}
