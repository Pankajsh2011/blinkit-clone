/**
 * Dispatches SMS via the open-source OpenSMS Android app
 * (https://github.com/Open-Layer/OpenSMS)
 */
async function send({ to, message }) {
  let baseUrl = (process.env.OPENSMS_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.OPENSMS_API_KEY || '').trim();

  if (!baseUrl) {
    throw new Error('OPENSMS_URL is not configured in environment variables.');
  }
  if (!apiKey) {
    throw new Error('OPENSMS_API_KEY is not configured in environment variables.');
  }

  const endpoint = baseUrl.endsWith('/v1/messages') ? baseUrl : `${baseUrl}/v1/messages`;
  const simSlot = process.env.OPENSMS_SIM ? Number(process.env.OPENSMS_SIM) : undefined;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'ngrok-skip-browser-warning': 'true',
      'User-Agent': 'FreshTokry-Gateway/1.0',
      'Idempotency-Key': `ft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    },
    body: JSON.stringify({
      to,
      message,
      ...(Number.isFinite(simSlot) ? { simSlot } : {}),
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`OpenSMS HTTP ${response.status}: ${body.slice(0, 200)}`);
  }

  const data = await response.json().catch(() => ({}));
  return {
    success: true,
    provider: 'opensms',
    id: data.operationId || data.id || data.messageId || null,
    status: data.status || 'QUEUED',
    raw: data,
  };
}

module.exports = { send };
