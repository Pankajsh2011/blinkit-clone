const nodemailer = require('nodemailer');

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = port === 465;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
  return cachedTransporter;
}

async function sendOtpEmail({ to, code, appName = 'FreshTokry', phone = '' }) {
  const cleanEmail = String(to || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { sent: false, reason: 'No valid customer email provided' };
  }

  const subject = `${appName} Verification Code: ${code}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#016914;margin:0 0 8px;">${appName} OTP Verification</h2>
      <p style="color:#334155;font-size:14px;">Aapka login verification code neeche diya gaya hai${phone ? ` (Mobile: <strong>${phone}</strong>)` : ''}:</p>
      <div style="background:#f0fdf4;border:1px dashed #16a34a;border-radius:10px;padding:16px;text-align:center;margin:16px 0;">
        <span style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#016914;">${code}</span>
      </div>
      <p style="color:#64748b;font-size:12px;">Yeh OTP 5 minutes ke liye valid hai. Kisi ke saath share na karein.</p>
    </div>
  `;

  // Option 0: Serverbyt HTTPS PHP Mailer (100% Free, sends via @freshtokry.com + optional BCC)
  const mailerUrl = process.env.SERVERBYT_MAILER_URL || 'https://freshtokry.com/otp-mailer.php';
  if (mailerUrl && !process.env.BREVO_API_KEY && !process.env.RESEND_API_KEY) {
    const res = await fetch(mailerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.API_KEY || 'freshtokry-secret-key-2026',
      },
      body: JSON.stringify({
        to: cleanEmail,
        bcc: process.env.OTP_BCC_EMAIL || 'otpfreshtokry@gmail.com',
        from: process.env.SMTP_USER || 'info@freshtokry.com',
        appName,
        subject,
        html,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.sent) {
      return { sent: true, via: json.via || 'serverbyt-php' };
    }
    throw new Error(json.error || `Serverbyt mailer error (${res.status})`);
  }

  // Option 1: Brevo HTTPS API (300 free emails/day, works on Render Free Tier port 443)
  if (process.env.BREVO_API_KEY) {
    const senderEmail = (process.env.SMTP_USER && process.env.SMTP_USER.includes('@'))
      ? process.env.SMTP_USER
      : 'info@freshtokry.com';
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': process.env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: { name: appName, email: senderEmail },
        to: [{ email: cleanEmail }],
        subject,
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Brevo error: ${errText}`);
    }
    return { sent: true, via: 'brevo' };
  }

  // Option 2: Resend HTTPS API (100 free emails/day, works on Render Free Tier port 443)
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: process.env.SMTP_FROM || 'FreshTokry <onboarding@resend.dev>',
        to: [cleanEmail],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend error: ${errText}`);
    }
    return { sent: true, via: 'resend' };
  }

  // Option 3: SMTP (for VPS/Paid Render; Render Free Tier blocks ports 465/587)
  const transporter = getTransporter();
  if (transporter) {
    const from = process.env.SMTP_FROM || `"${appName}" <${process.env.SMTP_USER}>`;
    await transporter.sendMail({ from, to: cleanEmail, subject, html });
    return { sent: true, via: 'smtp' };
  }

  return { sent: false, reason: 'SMTP_USER/SMTP_PASS not configured on server' };
}

module.exports = { sendOtpEmail };
