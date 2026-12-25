import { doc, getDoc } from 'firebase/firestore'
import { db } from './firebase.js'

const DEFAULT_GATEWAY_URL = import.meta.env.VITE_SMS_GATEWAY_URL || 'https://freshtokry-sms-gateway.onrender.com'
const DEFAULT_API_KEY = import.meta.env.VITE_SMS_GATEWAY_KEY || 'changeme-local-key'

let cachedConfig = null


async function gatewayFetch(url, opts = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 35000)
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal })
    } catch (e) {
      if (attempt === 2) throw e
      await new Promise((r) => setTimeout(r, 2500))
    } finally { clearTimeout(t) }
  }
}

export function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '')
  if (digits.length === 10) return `+91${digits}`
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`
  if (String(raw || '').trim().startsWith('+')) return String(raw).trim()
  return digits ? `+${digits}` : ''
}

export function extract10DigitPhone(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '')
  if (digits.length >= 10) return digits.slice(-10)
  return digits
}

async function getGatewayConfig() {
  if (cachedConfig) return cachedConfig
  let url = DEFAULT_GATEWAY_URL
  let apiKey = DEFAULT_API_KEY
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'))
    if (snap.exists()) {
      const data = snap.data()
      if (data.smsGatewayUrl) url = String(data.smsGatewayUrl).replace(/\/+$/, '')
      if (data.smsGatewayKey !== undefined) apiKey = String(data.smsGatewayKey)
    }
  } catch (_) {}
  cachedConfig = { url, apiKey }
  return cachedConfig
}

export async function sendSmsOtp(phone, appName = 'FreshTokry', email = '') {
  const normalized = normalizeIndianPhone(phone)
  if (!normalized || normalized.replace(/[^0-9]/g, '').length < 10) {
    throw new Error('Kripya sahi 10-digit mobile number dalein.')
  }

  const { url, apiKey } = await getGatewayConfig()
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey

  let res
  try {
    res = await gatewayFetch(`${url}/api/otp/send`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        phone: normalized,
        appName,
        ...(email && email.trim() ? { email: email.trim() } : {})
      })
    })
  } catch (err) {
    throw new Error('Network slow hai, kripya kuch seconds baad dobara Send OTP try karein.')
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.success === false) {
    throw new Error(data.error || 'OTP bhejne mein error aaya.')
  }
  return { ...data, phone: normalized }
}

export async function verifySmsOtp(phone, code) {
  const normalized = normalizeIndianPhone(phone)
  const cleanCode = String(code || '').trim()
  if (!cleanCode || cleanCode.length < 4) {
    throw new Error('Kripya sahi 6-digit OTP code dalein.')
  }

  const { url, apiKey } = await getGatewayConfig()
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey

  let res
  try {
    res = await gatewayFetch(`${url}/api/otp/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ phone: normalized, code: cleanCode })
    })
  } catch (err) {
    throw new Error('Server se connect nahi ho pa raha - dobara try karo.')
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.verified) {
    throw new Error(data.error || 'Galat ya expired OTP code.')
  }
  return { ...data, phone: normalized }
}

export async function sendEmailOtp(email, appName = 'FreshTokry') {
  const cleanEmail = String(email || '').trim().toLowerCase()
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Kripya sahi Email ID dalein.')
  }
  const { url, apiKey } = await getGatewayConfig()
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey

  let res
  try {
    res = await gatewayFetch(`${url}/api/otp/send`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: cleanEmail, appName })
    })
  } catch (err) {
    throw new Error('Network slow hai, kripya kuch seconds baad dobara Send OTP try karein.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.success === false) {
    throw new Error(data.error || 'Email OTP bhejne mein error aaya.')
  }
  return { ...data, email: cleanEmail }
}

export async function verifyEmailOtp(email, code) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const cleanCode = String(code || '').trim()
  if (!cleanCode || cleanCode.length < 4) {
    throw new Error('Kripya sahi 6-digit OTP code dalein.')
  }
  const { url, apiKey } = await getGatewayConfig()
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey

  let res
  try {
    res = await gatewayFetch(`${url}/api/otp/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: cleanEmail, code: cleanCode })
    })
  } catch (err) {
    throw new Error('Server se connect nahi ho pa raha - dobara try karo.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.verified) {
    throw new Error(data.error || 'Galat ya expired OTP code.')
  }
  return { ...data, email: cleanEmail }
}
