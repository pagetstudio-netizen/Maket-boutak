const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  CALLBACK_PATH,
  createDeposit,
  getGomboPlusReadiness,
  gomboOperatorId,
  gomboPhoneNumber,
  normalizeCallbackEvent,
  normalizeProviderStatus,
  verifyCallbackSignature,
} = require('../teko-gomboplus');

const env = {
  GOMBO_PUBLIC_KEY: 'public-test-key',
  GOMBO_PRIVATE_KEY: 'private-test-key',
  GOMBO_WEBHOOK_SECRET: 'webhook-test-secret',
  GOMBO_CALLBACK_URL: `https://teko.example.com${CALLBACK_PATH}`,
};

function signature(rawBody, timestamp, secret) {
  return `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex')}`;
}

test('GumboPlus readiness requires server keys, webhook secret, and a public HTTPS callback path', () => {
  assert.equal(getGomboPlusReadiness(env).ready, true);
  assert.equal(getGomboPlusReadiness({ ...env, GOMBO_CALLBACK_URL: 'http://teko.example.com/callback' }).ready, false);
  assert.equal(getGomboPlusReadiness({ ...env, GOMBO_PRIVATE_KEY: '' }).configured, false);
});

test('signed callback accepts current and rotating next signatures only within the timestamp window', () => {
  const rawBody = Buffer.from('{"transaction_reference":"PAY-1","status_message":"COMPLETED"}');
  const timestamp = '1795432531';
  const nowSeconds = Number(timestamp);
  const current = {
    'x-gomboplus-timestamp': timestamp,
    'x-gomboplus-signature': signature(rawBody, timestamp, env.GOMBO_WEBHOOK_SECRET),
  };
  assert.equal(verifyCallbackSignature(rawBody, current, { env, nowSeconds }), true);
  assert.equal(verifyCallbackSignature(rawBody, current, { env, nowSeconds: nowSeconds + 301 }), false);
  const nextEnv = { ...env, GOMBO_WEBHOOK_SECRET_NEXT: 'webhook-next-secret' };
  const nextHeaders = {
    'x-gomboplus-timestamp': timestamp,
    'x-gomboplus-signature-next': signature(rawBody, timestamp, nextEnv.GOMBO_WEBHOOK_SECRET_NEXT),
  };
  assert.equal(verifyCallbackSignature(rawBody, nextHeaders, { env: nextEnv, nowSeconds }), true);
});

test('provider status and callback fields normalize to the supported local states', () => {
  assert.equal(normalizeProviderStatus('APPROVED'), 'completed');
  assert.equal(normalizeProviderStatus('REJECTED'), 'failed');
  assert.equal(normalizeProviderStatus('PROCESSING'), 'pending');
  assert.deepEqual(normalizeCallbackEvent({
    transaction_reference: 'PAY-1',
    transaction_type: 'CASHIN',
    status_message: 'COMPLETED',
    amount: '5000.00',
    currency: 'XOF',
  }), {
    transactionReference: 'PAY-1',
    type: 'CASHIN',
    status: 'completed',
    statusMessage: 'COMPLETED',
    failureCode: null,
    errorMessage: null,
    providerTransactionId: null,
    amount: 5000,
    currency: 'XOF',
  });
  assert.throws(() => normalizeCallbackEvent({
    transaction_reference: 'PAY-1',
    transaction_type: 'OTHER',
    status_message: 'COMPLETED',
  }), { status: 400 });
});

test('TEKO Mixx routes use GumboPlus Yas while Moov remains Moov', () => {
  assert.equal(gomboOperatorId('mixx'), 'yas');
  assert.equal(gomboOperatorId('moov'), 'moov');
  assert.throws(() => gomboOperatorId('unsupported'), { failureCode: 'UNSUPPORTED_OPERATOR' });
});

test('GumboPlus phone numbers are sent as international digits only', () => {
  assert.equal(gomboPhoneNumber('+228 90 00 00 00'), '22890000000');
  assert.throws(() => gomboPhoneNumber('not-a-number'), { failureCode: 'INVALID_PHONE_NUMBER' });
});

test('deposit requests use the server credentials and the exact TEKO reference', async () => {
  const originalFetch = globalThis.fetch;
  let call;
  globalThis.fetch = async (url, options) => {
    call = { url, options };
    return new Response(JSON.stringify({
      status: 'success',
      content: { transaction_reference: 'PAY-1', status: 'pending', amount: '5000.00' },
    }), { status: 202, headers: { 'content-type': 'application/json' } });
  };
  try {
    const result = await createDeposit({
      amount: 5000,
      country: 'TG',
      operator: 'mixx',
      number: '+228 90 00 00 00',
      transactionReference: 'PAY-1',
      env,
    });
    assert.equal(call.url, 'https://api.gomboplus.com/api/mobile-services/mobile-deposit/');
    assert.equal(call.options.headers['X-Private-Key'], env.GOMBO_PRIVATE_KEY);
    assert.equal(JSON.parse(call.options.body).transaction_ref, 'PAY-1');
    assert.equal(JSON.parse(call.options.body).operator, 'yas');
    assert.equal(JSON.parse(call.options.body).number, '22890000000');
    assert.equal(JSON.parse(call.options.body).callback_url, env.GOMBO_CALLBACK_URL);
    assert.equal(result.status, 'pending');
    assert.equal(result.requestBody.transaction_ref, 'PAY-1');
    assert.equal(result.responseBody.content.transaction_reference, 'PAY-1');
    assert.equal(result.httpStatus, 202);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
