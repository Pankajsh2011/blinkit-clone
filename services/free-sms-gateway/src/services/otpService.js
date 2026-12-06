const crypto = require('crypto');

const otpStore = new Map();

function getExpiryMs() {
  const seconds = Number(process.env.OTP_EXPIRY_SECONDS || 300);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 300) * 1000;
}

function generateOtp(phone) {
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = Date.now() + getExpiryMs();
  otpStore.set(phone, { code, expiresAt, attempts: 0 });
  return { code, expiresAt };
}

function verifyOtp(phone, code) {
  const record = otpStore.get(phone);
  if (!record) {
    return { valid: false, reason: 'No active OTP found for this phone number.' };
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(phone);
    return { valid: false, reason: 'OTP has expired. Please request a new one.' };
  }
  record.attempts += 1;
  if (record.attempts > 5) {
    otpStore.delete(phone);
    return { valid: false, reason: 'Too many failed attempts. Request a new OTP.' };
  }
  if (record.code !== String(code).trim()) {
    return { valid: false, reason: 'Invalid OTP code.' };
  }
  otpStore.delete(phone);
  return { valid: true };
}

module.exports = { generateOtp, verifyOtp };
