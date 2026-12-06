async function send({ to, message }) {
  return {
    success: true,
    provider: 'mock',
    messageId: `mock_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    to,
    message,
    note: 'Simulated locally (no carrier charge)',
  };
}

module.exports = { send };
