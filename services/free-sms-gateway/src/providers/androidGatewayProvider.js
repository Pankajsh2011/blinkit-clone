/**
 * Dispatches SMS via the free open-source Android SMS Gateway app
 * (https://github.com/capcom6/android-sms-gateway) running on your Android phone.
 */
async function send({ to, message }) {
  let url = (process.env.ANDROID_GATEWAY_URL || '').trim();
  const user = process.env.ANDROID_GATEWAY_USER || '';
  const pass = process.env.ANDROID_GATEWAY_PASS || '';

  if (!url) {
    throw new Error('ANDROID_GATEWAY_URL is not configured in .env');
  }

  // Normalize sms-gate.app cloud endpoint (/3rdparty/v1/messages)
  if (url.includes('api.sms-gate.app')) {
    if (!url.includes('/3rdparty/v1/messages')) {
      url = 'https://api.sms-gate.app/3rdparty/v1/messages';
    }
  }
  if (/^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url)) {
    throw new Error('ANDROID_GATEWAY_URL me ghar ke WiFi wala local IP dala hai - Render cloud server use reach nahi kar sakta. SMS Gateway app me Cloud ON karke https://api.sms-gate.app/3rdparty/v1/messages use karo.');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (user || pass) {
    const token = Buffer.from(`${user}:${pass}`).toString('base64');
    headers.Authorization = `Basic ${token}`;
  }

  const simNumber = process.env.ANDROID_GATEWAY_SIM ? Number(process.env.ANDROID_GATEWAY_SIM) : undefined;
  // Indian dual-SIM phones (esp. Airtel) par +91 wala number programmatic SMS me
  // aksar 'Not Sent' ho jata hai; manual resend 10-digit number se chalta hai.
  // Isliye gateway ko hamesha 10-digit national number bhejo.
  const nationalTo = to.startsWith('+91') && to.length === 13 ? to.slice(3) : to;
  const payload = url.includes('/3rdparty/v1')
    ? {
        textMessage: { text: message },
        phoneNumbers: [nationalTo],
        ...(Number.isFinite(simNumber) ? { simNumber } : {}),
      }
    : { message, phoneNumbers: [nationalTo] };

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text();
    const hint = response.status === 401 || response.status === 403
      ? ' - ANDROID_GATEWAY_USER/PASS galat hai (SMS Gateway app ke Cloud login se hi aate hain)'
      : response.status === 404
        ? ' - ANDROID_GATEWAY_URL galat hai, sahi cloud URL: https://api.sms-gate.app/3rdparty/v1/messages'
        : '';
    throw new Error(`Android Gateway HTTP ${response.status}${hint}: ${body.slice(0, 200)}`);
  }

  const data = await response.json().catch(() => ({}));
  return {
    success: true,
    provider: 'android-gateway',
    messageId: data.id || `agw_${Date.now()}`,
    to,
    raw: data,
  };
}

module.exports = { send };
