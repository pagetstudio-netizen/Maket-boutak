const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  CALLBACK_PATH,
  checkPayinStatus,
  checkPayoutStatus,
  createPayin,
  createPayout,
  feexPayNetwork,
  feexPayPhoneNumber,
  getFeexPayReadiness,
  normalizeFeexPayStatus,
  normalizeWebhookEvent,
  verifyWebhookSignature,
} = require('../teko-feexpay');

const env = {
  FEEXPAY_API_KEY: 'test_key_teko_example',
  FEEXPAY_SHOP_ID: 'shop-test',
  FEEXPAY_MODE: 'sandbox',
  FEEXPAY_WEBHOOK_SECRET: 'webhook-test-secret',
  FEEXPAY_CALLBACK_URL: `https://teko.example.com${CALLBACK_PATH}`,
};

function sign(rawBody, timestamp, deliveryId, secret) {
  const signature = crypto.createHmac('sha256', secret)
    .update(`${timestamp}.${deliveryId}.`)
    .update(rawBody)
    .digest('hex');
  return `v1=${signature}`;
}

test('FeexPay readiness requires matching API mode, shop, webhook secret, and HTTPS callback URL', () => {
  assert.deepEqual(getFeexPayReadiness(env), {
    configured: true,
    webhookReady: true,
    callbackReady: true,
    ready: true,
    mode: 'sandbox',
  });
  assert.equal(getFeexPayReadiness({ ...env, FEEXPAY_MODE: 'live' }).configured, false);
  assert.equal(getFeexPayReadiness({ ...env, FEEXPAY_WEBHOOK_SECRET: '' }).ready, false);
  assert.equal(getFeexPayReadiness({ ...env, FEEXPAY_CALLBACK_URL: 'http://teko.example.com/callback' }).callbackReady, false);
  assert.equal(getFeexPayReadiness({ ...env, FEEXPAY_MODE: '' }).mode, 'unconfigured');
});

test('Togo operator and phone mappings match FeexPay network identifiers', () => {
  assert.equal(feexPayNetwork('TG', 'mixx'), 'TOGOCOM TG');
  assert.equal(feexPayNetwork('TG', 'moov'), 'MOOV TG');
  assert.equal(feexPayPhoneNumber('+228 90 00 00 00'), '22890000000');
  assert.equal(feexPayPhoneNumber('90000000'), '22890000000');
  assert.equal(feexPayPhoneNumber('00228 90 00 00 00'), '22890000000');
  assert.throws(() => feexPayNetwork('BJ', 'mixx'), { failureCode: 'UNSUPPORTED_COUNTRY' });
  assert.throws(() => feexPayNetwork('TG', 'unsupported'), { failureCode: 'UNSUPPORTED_OPERATOR' });
  assert.throws(() => feexPayPhoneNumber('not-a-number'), { failureCode: 'INVALID_PHONE_NUMBER' });
});

test('FeexPay API calls use the selected base URL, server Bearer key, and persisted idempotency key', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ reference: `ref-${calls.length}`, status: 'PENDING', amount: 5000 }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const payin = await createPayin({
      amount: 5000,
      countryCode: 'TG',
      operatorId: 'mixx',
      phoneNumber: '90000000',
      callbackInfo: 'teko_PAY-1',
      idempotencyKey: 'payin-idempotency-key',
      env,
    });
    const payout = await createPayout({
      amount: 4500,
      countryCode: 'TG',
      operatorId: 'moov',
      phoneNumber: '+228 90 00 00 00',
      localReference: 'REF-TEKO-123',
      idempotencyKey: 'payout-idempotency-key',
      env,
    });
    assert.equal(calls[0].url, 'https://sandbox-api.feexpay.me/api/transactions/public/requesttopay/togocom_tg');
    assert.equal(calls[0].options.headers.Authorization, `Bearer ${env.FEEXPAY_API_KEY}`);
    assert.equal(calls[0].options.headers['Idempotency-Key'], 'payin-idempotency-key');
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      amount: 5000,
      phoneNumber: '22890000000',
      shop: 'shop-test',
      callback_info: 'teko_PAY-1',
    });
    assert.equal(calls[1].url, 'https://sandbox-api.feexpay.me/api/payouts/public/togo');
    assert.equal(calls[1].options.headers['Idempotency-Key'], 'payout-idempotency-key');
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      amount: 4500,
      phoneNumber: '22890000000',
      shop: 'shop-test',
      network: 'MOOV TG',
      motif: 'TEKOREFTEKO123',
    });
    assert.equal(payin.status, 'pending');
    assert.equal(payin.reference, 'ref-1');
    assert.equal(payin.requestBody.phoneNumber, '22890000000');
    assert.equal(payin.responseBody.reference, 'ref-1');
    assert.equal(payin.httpStatus, 200);
    assert.equal(payout.reference, 'ref-2');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('FeexPay errors preserve the provider response body and HTTP status for admin diagnostics', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    code: 'LIMIT_EXCEEDED',
    message: 'Daily transaction limit reached.',
  }), {
    status: 422,
    headers: { 'content-type': 'application/json' },
  });
  try {
    await assert.rejects(
      createPayin({
        amount: 5000,
        countryCode: 'TG',
        operatorId: 'mixx',
        phoneNumber: '90000000',
        callbackInfo: 'teko_PAY-ERR',
        idempotencyKey: 'payin-error-key',
        env,
      }),
      (error) => {
        assert.equal(error.failureCode, 'LIMIT_EXCEEDED');
        assert.equal(error.httpStatus, 422);
        assert.equal(error.responseBody.message, 'Daily transaction limit reached.');
        assert.equal(error.requestBody.amount, 5000);
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('status checks use provider references and normalize successful outcomes', async () => {
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({ reference: 'provider-ref-1', status: 'SUCCESSFUL', amount: 5000 }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const payin = await checkPayinStatus('provider-ref-1', { env });
    const payout = await checkPayoutStatus('provider-ref-1', { env });
    assert.equal(urls[0], 'https://sandbox-api.feexpay.me/api/transactions/public/single/status/provider-ref-1');
    assert.equal(urls[1], 'https://sandbox-api.feexpay.me/api/payouts/status/public/provider-ref-1');
    assert.equal(payin.status, 'completed');
    assert.equal(payout.status, 'completed');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('FeexPay status mapping treats unknown states as pending', () => {
  assert.equal(normalizeFeexPayStatus('SUCCESSFUL'), 'completed');
  assert.equal(normalizeFeexPayStatus('FAILED'), 'failed');
  assert.equal(normalizeFeexPayStatus('PENDING'), 'pending');
  assert.equal(normalizeFeexPayStatus('provider_new_state'), 'pending');
});

test('FeexPay callbacks require a fresh HMAC signature and a transaction event', () => {
  const rawBody = Buffer.from('{"reference":"provider-ref-1","status":"SUCCESSFUL","amount":5000,"callback_info":"teko_PAY-1"}');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const deliveryId = '9b2f6c1e-4d7a-4b8e-a1c3-5e6f7a8b9c0d';
  const headers = {
    'x-feexpay-timestamp': timestamp,
    'x-feexpay-delivery-id': deliveryId,
    'x-feexpay-event': 'transaction.successful',
    'x-feexpay-signature': sign(rawBody, timestamp, deliveryId, env.FEEXPAY_WEBHOOK_SECRET),
  };
  assert.equal(verifyWebhookSignature(rawBody, headers, { env }), true);
  assert.equal(verifyWebhookSignature(rawBody, { ...headers, 'x-feexpay-signature': 'v1=invalid' }, { env }), false);
  assert.equal(verifyWebhookSignature(rawBody, headers, { env, nowSeconds: Number(timestamp) + 301 }), false);
  assert.deepEqual(normalizeWebhookEvent(JSON.parse(rawBody.toString('utf8')), headers), {
    reference: 'provider-ref-1',
    amount: 5000,
    currency: '',
    status: 'completed',
    event: 'transaction.successful',
    callbackInfo: 'teko_PAY-1',
    providerTransactionId: null,
  });
});
