const express = require('express');
const { getProvider, availableProviders } = require('../providers');
const { generateOtp, verifyOtp } = require('../services/otpService');
const { sendOtpEmail } = require('../services/emailService');
const { apiKeyAuth } = require('../middleware/auth');

const router = express.Router();
const smsLogs = [];

function recordLog(entry) {
  smsLogs.unshift({
    ...entry,
    timestamp: new Date().toISOString(),
  });
  if (smsLogs.length > 100) smsLogs.pop();
}

function normalizePhone(phone) {
  return String(phone || '').trim();
}

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: 'free-sms-gateway',
    activeProvider: (process.env.SMS_PROVIDER || 'mock').toLowerCase(),
    availableProviders,
    totalLogs: smsLogs.length,
    androidGateway: {
      urlConfigured: Boolean(process.env.ANDROID_GATEWAY_URL),
      isCloudUrl: String(process.env.ANDROID_GATEWAY_URL || '').includes('api.sms-gate.app'),
      isLocalIpUrl: /^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(String(process.env.ANDROID_GATEWAY_URL || '')),
      userConfigured: Boolean(process.env.ANDROID_GATEWAY_USER),
      passConfigured: Boolean(process.env.ANDROID_GATEWAY_PASS),
    },
  });
});

router.post('/sms/send', apiKeyAuth, async (req, res) => {
  try {
    const to = normalizePhone(req.body.to);
    const message = String(req.body.message || '').trim();
    const providerOverride = req.body.provider;

    if (!to || !message) {
      return res.status(400).json({
        success: false,
        error: 'Both "to" and "message" are required.',
      });
    }

    const { provider } = getProvider(providerOverride);
    const result = await provider.send({ to, message });
    recordLog({ type: 'SMS', to, message, ...result });

    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      success: false,
      error: err.message || 'Failed to dispatch SMS',
    });
  }
});

router.post('/sms/bulk', apiKeyAuth, async (req, res) => {
  try {
    const recipients = Array.isArray(req.body.recipients) ? req.body.recipients : [];
    const message = String(req.body.message || '').trim();
    const providerOverride = req.body.provider;

    if (recipients.length === 0 || !message) {
      return res.status(400).json({
        success: false,
        error: '"recipients" (non-empty array) and "message" are required.',
      });
    }

    const { provider } = getProvider(providerOverride);
    const results = [];

    for (const rawPhone of recipients) {
      const to = normalizePhone(rawPhone);
      if (!to) continue;
      try {
        const resItem = await provider.send({ to, message });
        recordLog({ type: 'BULK_SMS', to, message, ...resItem });
        results.push(resItem);
      } catch (innerErr) {
        results.push({ success: false, to, error: innerErr.message });
      }
    }

    return res.json({
      success: true,
      total: results.length,
      results,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/otp/send', apiKeyAuth, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const email = String(req.body.email || '').trim().toLowerCase();
    const appName = String(req.body.appName || 'FreshTokry').trim();
    const providerOverride = req.body.provider;
    const otpKey = phone || email;

    if (!otpKey) {
      return res.status(400).json({ success: false, error: '"phone" or "email" is required.' });
    }

    const { code, expiresAt } = generateOtp(otpKey);
    const message = `${appName}: Your verification code is ${code}. Valid for 5 minutes.`;

    const withTimeout = (promise, ms, label) =>
      Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms)),
      ]);

    const { name, provider } = getProvider(providerOverride);
    const smsPromise = phone
      ? withTimeout(provider.send({ to: phone, message }), 15000, 'SMS Gateway')
      : Promise.resolve({ success: false, skipped: true });
    const emailPromise = email
      ? withTimeout(sendOtpEmail({ to: email, code, appName, phone }), 10000, 'Email SMTP')
      : Promise.resolve({ sent: false, reason: 'No email provided' });

    const [smsSettled, emailSettled] = await Promise.allSettled([smsPromise, emailPromise]);

    let smsResult = { success: false };
    let smsError = null;
    if (smsSettled.status === 'fulfilled') {
      smsResult = smsSettled.value;
      if (phone) recordLog({ type: 'OTP', to: phone, email: email || undefined, message, ...smsResult });
    } else {
      smsError = smsSettled.reason?.message || 'SMS failed';
      if (phone) recordLog({ type: 'OTP_SMS_FAIL', to: phone, email: email || undefined, error: smsError });
    }

    let emailResult = { sent: false };
    let emailError = null;
    if (emailSettled.status === 'fulfilled') {
      emailResult = emailSettled.value;
      if (email) recordLog({ type: 'OTP_EMAIL', to: email, phone, ...emailResult });
    } else {
      emailError = emailSettled.reason?.message || 'Email failed';
      if (email) recordLog({ type: 'OTP_EMAIL_FAIL', to: email, phone, error: emailError });
    }

    if (!smsResult.success && !emailResult.sent) {
      return res.status(502).json({
        success: false,
        error: emailError || smsError || 'OTP dispatch failed on both SMS and Email.',
      });
    }

    return res.json({
      ...smsResult,
      success: true,
      smsSent: Boolean(smsResult.success),
      emailSent: Boolean(emailResult.sent),
      emailVia: emailResult.via || null,
      emailReason: emailResult.reason || emailError || null,
      smsSent: Boolean(smsResult.success),
      provider: name,
      expiresAt,
      ...(name === 'mock' ? { devOtp: code } : {}),
    });
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message });
  }
});

router.post('/otp/verify', apiKeyAuth, (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  const otpKey = phone || email;

  if (!otpKey || !code) {
    return res.status(400).json({
      success: false,
      error: 'Both ("phone" or "email") and "code" are required.',
    });
  }

  const verification = verifyOtp(otpKey, code);
  if (!verification.valid) {
    return res.status(400).json({ success: false, error: verification.reason });
  }

  return res.json({ success: true, verified: true, phone: phone || undefined, email: email || undefined });
});

router.get('/sms/logs', apiKeyAuth, (_req, res) => {
  res.json({ success: true, logs: smsLogs });
});

module.exports = { router, smsLogs };
