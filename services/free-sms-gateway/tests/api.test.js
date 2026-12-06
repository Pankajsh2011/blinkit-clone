const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/server');

let server;
let baseUrl;

test.before(async () => {
  process.env.SMS_PROVIDER = 'mock';
  process.env.API_KEY = 'test-secret';
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('GET /api/health returns service status', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.activeProvider, 'mock');
});

test('POST /api/sms/send rejects missing API key and sends with valid key', async () => {
  const unauth = await fetch(`${baseUrl}/api/sms/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: '+919876543210', message: 'Hi' }),
  });
  assert.equal(unauth.status, 401);

  const ok = await fetch(`${baseUrl}/api/sms/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': 'test-secret',
    },
    body: JSON.stringify({ to: '+919876543210', message: 'Welcome to Global HR!' }),
  });
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.equal(data.success, true);
  assert.equal(data.provider, 'mock');
});

test('OTP send and verify flow works end-to-end', async () => {
  const sendRes = await fetch(`${baseUrl}/api/otp/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': 'test-secret',
    },
    body: JSON.stringify({ phone: '+919876543210', appName: 'Global HR' }),
  });
  assert.equal(sendRes.status, 200);
  const sendData = await sendRes.json();
  assert.match(sendData.devOtp, /^\d{6}$/);

  const verifyRes = await fetch(`${baseUrl}/api/otp/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': 'test-secret',
    },
    body: JSON.stringify({ phone: '+919876543210', code: sendData.devOtp }),
  });
  assert.equal(verifyRes.status, 200);
  const verifyData = await verifyRes.json();
  assert.equal(verifyData.verified, true);
});
