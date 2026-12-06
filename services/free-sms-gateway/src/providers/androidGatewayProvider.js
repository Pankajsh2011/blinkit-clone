/**
 * Dispatches SMS via the free open-source Android SMS Gateway app
 * (https://github.com/capcom6/android-sms-gateway) running on your Android phone.
 */
async function send({ to, message }) {
  const url = process.env.ANDROID_GATEWAY_URL;
  const user = process.env.ANDROID_GATEWAY_USER || '';
  const pass = process.env.ANDROID_GATEWAY_PASS || '';

  if (!url) {
    throw new Error('ANDROID_GATEWAY_URL is not configured in .env');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (user || pass) {
    const token = Buffer.from(`${user}:${pass}`).toString('base64');
    headers.Authorization = `Basic ${token}`;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message,
      phoneNumbers: [to],
    }),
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
