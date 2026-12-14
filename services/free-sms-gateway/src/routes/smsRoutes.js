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
    const email = String(req.body.email || '').trim();
    const appName = String(req.body.appName || 'FreshTokry').trim();
    const providerOverride = req.body.provider;

    if (!phone) {
      return res.status(400).json({ success: false, error: '"phone" is required.' });
    }

    const { code, expiresAt } = generateOtp(phone);
    const message = `${appName}: Your verification code is ${code}. Valid for 5 minutes.`;

    let smsResult = { success: false };
    let smsError = null;
    const { name, provider } = getProvider(providerOverride);
    try {
      smsResult = await provider.send({ to: phone, message });
      recordLog({ type: 'OTP', to: phone, email: email || undefined, message, ...smsResult });
    } catch (err) {
      smsError = err.message;
      recordLog({ type: 'OTP_SMS_FAIL', to: phone, email: email || undefined, error: smsError });
    }

    let emailResult = { sent: false };
    let emailError = null;
    if (email) {
      try {
        emailResult = await sendOtpEmail({ to: email, code, appName, phone });
        recordLog({ type: 'OTP_EMAIL', to: email, phone, ...emailResult });
      } catch (err) {
        emailError = err.message;
        recordLog({ type: 'OTP_EMAIL_FAIL', to: email, phone, error: emailError });
      }
    }

    if (!smsResult.success && !emailResult.sent) {
      return res.status(502).json({
        success: false,
        error: emailError || smsError || 'OTP dispatch failed on both SMS and Email.',
      });
    }

    return res.json({
      success: true,
      ...smsResult,
      emailSent: Boolean(emailResult.sent),
      emailVia: emailResult.via || null,
      emailReason: emailResult.reason || emailError || null,
      smsSent: Boolean(smsResult.success),
      expiresAt,
      ...(name === 'mock' ? { devOtp: code } : {}),
    });
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message });
  }
});

router.post('/otp/verify', apiKeyAuth, (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const code = String(req.body.code || '').trim();

  if (!phone || !code) {
    return res.status(400).json({
      success: false,
      error: 'Both "phone" and "code" are required.',
    });
  }

  const verification = verifyOtp(phone, code);
  if (!verification.valid) {
    return res.status(400).json({ success: false, error: verification.reason });
  }

  return res.json({ success: true, verified: true, phone });
});

router.get('/sms/logs', apiKeyAuth, (_req, res) => {
  res.json({ success: true, logs: smsLogs });
});

module.exports = { router, smsLogs };
