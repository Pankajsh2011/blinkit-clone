# Free SMS Gateway (Self-Hosted)

A lightweight, zero-cost **SMS & OTP Gateway REST API** built with Node.js and Express. Use it for mobile apps (like **Global HR Solutions**), web apps, and local OTP testing.

## Supported Free Providers

| Provider | `SMS_PROVIDER` | How it works |
|---|---|---|
| **Local Mock** (default) | `mock` | Logs SMS & OTPs in memory + Web Dashboard (zero setup) |
| **Android SIM Gateway** | `android-gateway` | Uses your own Android phone's SIM via the free open-source [Android SMS Gateway](https://github.com/capcom6/android-sms-gateway) app over Wi-Fi |
| **Textbelt** | `textbelt` | Uses Textbelt's free tier (`key=textbelt`, 1 free SMS/day per IP) |

## Quick Start

```bash
cd C:\Users\Dell\free-sms-gateway
copy .env.example .env
npm install
npm start
```

Open **http://localhost:4000** for the built-in **Web Test Dashboard**.

## REST API Endpoints

- `GET /api/health` — Server & active provider status
- `POST /api/sms/send` — Send a single SMS (`{ "to": "+919876543210", "message": "Hello!" }`)
- `POST /api/sms/bulk` — Send to multiple numbers (`{ "recipients": ["..."], "message": "..." }`)
- `POST /api/otp/send` — Generate & send a 6-digit OTP (`{ "phone": "+919876543210", "appName": "Global HR" }`)
- `POST /api/otp/verify` — Verify OTP (`{ "phone": "+919876543210", "code": "123456" }`)
- `GET /api/sms/logs` — View recent dispatched SMS logs

If `API_KEY` is set in `.env`, pass header `x-api-key: <your-key>`.
