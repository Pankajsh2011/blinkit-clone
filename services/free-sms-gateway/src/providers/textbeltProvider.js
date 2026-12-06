/**
 * Dispatches SMS via Textbelt (https://textbelt.com).
 * Use TEXTBELT_KEY=textbelt for 1 free SMS/day per IP, or your own key.
 */
async function send({ to, message }) {
  const key = process.env.TEXTBELT_KEY || 'textbelt';

  const response = await fetch('https://textbelt.com/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: to,
      message,
      key,
    }),
  });

  const data = await response.json();
  if (!data.success) {
    throw new Error(data.error || 'Textbelt failed to send SMS');
  }

  return {
    success: true,
    provider: 'textbelt',
    messageId: String(data.textId || `tb_${Date.now()}`),
    to,
    quotaRemaining: data.quotaRemaining,
  };
}

module.exports = { send };
