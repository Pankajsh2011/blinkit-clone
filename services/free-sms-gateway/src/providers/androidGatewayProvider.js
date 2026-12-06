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
  if (url.includes('api.sms-gate.app') && url.endsWith('/message')) {
    url = url + 's';
  }

  const headers = { 'Content-Type': 'application/json' };
  if (user || pass) {
    const token = Buffer.from(`${user}:${pass}`).toString('base64');
    headers.Authorization = `Basic ${token}`;
  }

  const simNumber = process.env.ANDROID_GATEWAY_SIM ? Number(process.env.ANDROID_GATEWAY_SIM) : undefined;
  const payload = url.includes('/3rdparty/v1')
    ? {
        textMessage: { text: message },
        phoneNumbers: [to],
        ...(Number.isFinite(simNumber) ? { simNumber } : {}),
      }
    : { message, phoneNumbers: [to] };

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Android Gateway HTTP ${response.status}: ${body}`);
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
