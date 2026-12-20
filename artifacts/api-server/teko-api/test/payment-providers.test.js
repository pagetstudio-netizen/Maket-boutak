const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizePaymentProviderRoutes,
  normalizeStoredRoutes,
} = require('../teko-payment-providers');
const { CALLBACK_PATH } = require('../teko-gomboplus');
const { CALLBACK_PATH: FEEXPAY_CALLBACK_PATH } = require('../teko-feexpay');

const paymentConfig = {
  countries: [{
    code: 'TG',
    name: 'Togo',
    status: 'active',
    operators: [{
      id: 'mixx',
      name: 'Mixx by Yas',
      status: 'active',
      acceptsPayment: true,
      acceptsWithdrawal: true,
    }],
  }],
};
const readyEnv = {
  GOMBO_PUBLIC_KEY: 'gombo_test_public',
  GOMBO_PRIVATE_KEY: 'gombo_test_private',
  GOMBO_WEBHOOK_SECRET: 'test-webhook-secret',
  GOMBO_CALLBACK_URL: `https://teko.example.com${CALLBACK_PATH}`,
};
const feexReadyEnv = {
  FEEXPAY_API_KEY: 'test_key_teko_example',
  FEEXPAY_SHOP_ID: 'shop-test',
  FEEXPAY_MODE: 'sandbox',
  FEEXPAY_WEBHOOK_SECRET: 'test-feexpay-webhook-secret',
  FEEXPAY_CALLBACK_URL: `https://teko.example.com${FEEXPAY_CALLBACK_PATH}`,
};

test('provider routes remain manual by default and preserve a saved route if secrets are removed', () => {
  const manual = normalizePaymentProviderRoutes({ routes: [] }, paymentConfig, { env: {} });
  assert.deepEqual(manual.routes, []);
  const saved = normalizeStoredRoutes({
    routes: [{ countryCode: 'TG', operatorId: 'mixx', flow: 'payment', providerId: 'gomboplus' }],
  }, { env: {} });
  assert.equal(saved.routes[0].providerId, 'gomboplus');
  assert.throws(
    () => normalizePaymentProviderRoutes({ routes: saved.routes }, paymentConfig, { env: {} }),
    /cannot be selected until its server credentials are configured/,
  );
});

test('provider route validation checks supported operator mapping and active flow', () => {
  const result = normalizePaymentProviderRoutes({
    routes: [{ countryCode: 'TG', operatorId: 'mixx', flow: 'payment', providerId: 'gomboplus' }],
  }, paymentConfig, { env: readyEnv });
  assert.equal(result.routes[0].providerId, 'gomboplus');
  assert.throws(
    () => normalizePaymentProviderRoutes({
      routes: [{ countryCode: 'TG', operatorId: 'unsupported', flow: 'payment', providerId: 'gomboplus' }],
    }, paymentConfig, { env: readyEnv }),
    /does not support operator unsupported/,
  );
});

test('FeexPay routes accept only supported Togo operators and require complete server readiness', () => {
  const result = normalizePaymentProviderRoutes({
    routes: [{ countryCode: 'TG', operatorId: 'mixx', flow: 'payment', providerId: 'feexpay' }],
  }, paymentConfig, { env: feexReadyEnv });
  assert.equal(result.routes[0].providerId, 'feexpay');
  assert.throws(
    () => normalizePaymentProviderRoutes({
      routes: [{ countryCode: 'TG', operatorId: 'mixx', flow: 'payment', providerId: 'feexpay' }],
    }, paymentConfig, { env: {} }),
    /cannot be selected until its server credentials are configured/,
  );
  assert.throws(
    () => normalizePaymentProviderRoutes({
      routes: [{ countryCode: 'TG', operatorId: 'unsupported', flow: 'payment', providerId: 'feexpay' }],
    }, paymentConfig, { env: feexReadyEnv }),
    /does not support the unsupported operator in Togo/,
  );
});
