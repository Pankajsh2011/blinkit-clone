import { doc, getDoc } from 'firebase/firestore'
import { db } from './firebase.js'

const DEFAULT_API_URL = import.meta.env.VITE_SMS_GATEWAY_URL || 'https://freshtokry-sms-gateway.onrender.com'

let cachedApiUrl = null
let sdkPromise = null

async function getBackendUrl() {
  if (cachedApiUrl) return cachedApiUrl
  let url = DEFAULT_API_URL
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'))
    if (snap.exists() && snap.data().smsGatewayUrl) {
      url = String(snap.data().smsGatewayUrl).trim().replace(/\/+$/, '')
    }
  } catch (_) {}
  cachedApiUrl = url
  return cachedApiUrl
}

export function loadCashfreeSdk() {
  if (window.Cashfree) return Promise.resolve(window.Cashfree)
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js'
    script.async = true
    script.onload = () => {
      if (window.Cashfree) resolve(window.Cashfree)
      else reject(new Error('Cashfree SDK failed to initialize'))
    }
    script.onerror = () => reject(new Error('Failed to load Cashfree SDK'))
    document.head.appendChild(script)
  })
  return sdkPromise
}

export async function createCashfreeOrder({ orderId, amount, customer = {}, returnUrl = '', note = 'FreshTokry Order' }) {
  const baseUrl = await getBackendUrl()
  const safeOrigin = (window.location.origin && !/localhost|127\.0\.0\.1/i.test(window.location.origin))
    ? window.location.origin
    : 'https://freshtokry.com'
  const finalReturnUrl = (returnUrl && !/localhost|127\.0\.0\.1/i.test(returnUrl))
    ? returnUrl
    : `${safeOrigin}/checkout?cf_order_id={order_id}`

  let lastErr = null
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 35000)
    try {
      const res = await fetch(`${baseUrl}/api/cashfree/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          order_id: orderId,
          order_amount: Number(amount || 0).toFixed(2),
          order_currency: 'INR',
          customer_details: {
            customer_id: customer.id || undefined,
            customer_phone: customer.phone || '9999999999',
            customer_email: customer.email || undefined,
            customer_name: customer.name || 'FreshTokry Customer'
          },
          order_meta: {
            return_url: finalReturnUrl
          },
          order_note: note
        })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) {
        const err = new Error(data.error || 'Cashfree order creation failed')
        err.code = data.code
        throw err
      }
      return data
    } catch (e) {
      lastErr = e
      if (e.name === 'AbortError' || /network|fetch/i.test(e.message || '')) {
        await new Promise((r) => setTimeout(r, 2000))
        continue
      }
      throw e
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr || new Error('Cashfree connection failed')
}

export async function getCashfreeOrderStatus(orderId) {
  const baseUrl = await getBackendUrl()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  try {
    const res = await fetch(`${baseUrl}/api/cashfree/order-status/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      signal: ctrl.signal
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.success === false) {
      throw new Error(data.error || 'Failed to verify Cashfree payment')
    }
    return data
  } finally {
    clearTimeout(timer)
  }
}

export async function openCashfreeModal(paymentSessionId, mode = 'production') {
  const Cashfree = await loadCashfreeSdk()
  const cf = Cashfree({ mode: mode === 'sandbox' ? 'sandbox' : 'production' })
  return cf.checkout({
    paymentSessionId,
    redirectTarget: '_modal'
  })
}
