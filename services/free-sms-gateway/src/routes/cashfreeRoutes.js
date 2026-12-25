const express = require('express');

const router = express.Router();

const API_VERSION = '2023-08-01';

function getCashfreeConfig() {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  const envOverride = (process.env.CASHFREE_ENV || '').trim().toLowerCase();
  const isSandbox = envOverride === 'sandbox' || envOverride === 'test' || secretKey.includes('_test_');
  const baseUrl = isSandbox ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
  const mode = isSandbox ? 'sandbox' : 'production';
  return { appId, secretKey, baseUrl, mode };
}

router.get('/cashfree/health', (_req, res) => {
  const { appId, secretKey, mode } = getCashfreeConfig();
  res.json({
    success: true,
    configured: Boolean(appId && secretKey),
    mode,
  });
});

router.post('/cashfree/create-order', async (req, res) => {
  try {
    const { appId, secretKey, baseUrl, mode } = getCashfreeConfig();
    if (!appId || !secretKey) {
      return res.status(503).json({
        success: false,
        code: 'CASHFREE_NOT_CONFIGURED',
        error: 'Cashfree API keys are not configured on server (CASHFREE_APP_ID / CASHFREE_SECRET_KEY).',
      });
    }

    const {
      order_id,
      order_amount,
      order_currency = 'INR',
      customer_details = {},
      order_meta = {},
      order_note = 'FreshTokry Order',
    } = req.body || {};

    const amountNum = Number(order_amount);
    if (!order_id || !Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ success: false, error: 'Valid order_id and positive order_amount are required.' });
    }

    const cleanPhone = String(customer_details.customer_phone || '9999999999').replace(/[^0-9]/g, '').slice(-10) || '9999999999';
    const cleanCustId = String(customer_details.customer_id || `cust_${cleanPhone}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);

    const payload = {
      order_id: String(order_id).slice(0, 45),
      order_amount: Number(amountNum.toFixed(2)),
      order_currency,
      customer_details: {
        customer_id: cleanCustId,
        customer_phone: cleanPhone,
        ...(customer_details.customer_email ? { customer_email: String(customer_details.customer_email).trim() } : {}),
        ...(customer_details.customer_name ? { customer_name: String(customer_details.customer_name).trim().slice(0, 80) } : {}),
      },
      order_meta: {
        ...(order_meta.return_url ? { return_url: order_meta.return_url } : {}),
      },
      order_note: String(order_note).slice(0, 200),
    };

    const cfRes = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': API_VERSION,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify(payload),
    });

    const data = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok) {
      return res.status(cfRes.status).json({
        success: false,
        error: data.message || data.error || 'Cashfree order creation failed.',
        details: data,
      });
    }

    return res.json({
      success: true,
      cf_order_id: data.cf_order_id,
      order_id: data.order_id,
      payment_session_id: data.payment_session_id,
      order_status: data.order_status,
      mode,
    });
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message });
  }
});

router.get('/cashfree/order-status/:orderId', async (req, res) => {
  try {
    const { appId, secretKey, baseUrl } = getCashfreeConfig();
    if (!appId || !secretKey) {
      return res.status(503).json({
        success: false,
        code: 'CASHFREE_NOT_CONFIGURED',
        error: 'Cashfree API keys are not configured on server.',
      });
    }

    const orderId = encodeURIComponent(String(req.params.orderId || '').trim());
    const cfRes = await fetch(`${baseUrl}/orders/${orderId}`, {
      method: 'GET',
      headers: {
        'x-api-version': API_VERSION,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
    });
    const data = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok) {
      return res.status(cfRes.status).json({
        success: false,
        error: data.message || 'Failed to fetch Cashfree order status.',
      });
    }

    let bankReference = null;
    if (data.order_status === 'PAID') {
      try {
        const payRes = await fetch(`${baseUrl}/orders/${orderId}/payments`, {
          method: 'GET',
          headers: {
            'x-api-version': API_VERSION,
            'x-client-id': appId,
            'x-client-secret': secretKey,
          },
        });
        const payments = await payRes.json().catch(() => []);
        if (Array.isArray(payments)) {
          const okPay = payments.find((p) => p.payment_status === 'SUCCESS') || payments[0];
          if (okPay) bankReference = okPay.bank_reference || okPay.cf_payment_id || null;
        }
      } catch (_) {}
    }

    return res.json({
      success: true,
      order_id: data.order_id,
      cf_order_id: data.cf_order_id,
      order_status: data.order_status,
      paid: data.order_status === 'PAID',
      order_amount: data.order_amount,
      bank_reference: bankReference,
    });
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message });
  }
});

module.exports = { router };
