const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  assertAmountLimits,
  findUsablePaymentOperator,
  getDefaultPaymentConfig,
  normalizePaymentConfig,
  publicPaymentConfig,
} = require('../teko-payment-config');

test('default configuration preserves current Togo payment methods and fees', () => {
  const config = getDefaultPaymentConfig();
  assert.equal(config.protectionFeePercent, 3);
  assert.equal(config.sellerWithdrawalFeePercent, 4);
  assert.equal(config.sellerCollectionFeePercent, 0);
  assert.deepEqual(config.countries[0].operators.map(({ id }) => id), ['mixx', 'moov']);
  assert.equal(config.countries[0].operators[0].minPaymentXof, null);
  assert.equal(config.countries[0].operators[0].maxPaymentXof, 1000000);
  assert.equal(config.countries[0].operators[1].maxPaymentXof, 1000000);
  assert.equal(config.countries[0].operators[0].minWithdrawalXof, 500);
  assert.equal(config.countries[0].operators[0].maxWithdrawalXof, 1000000);
});

test('public configuration hides inactive and setup choices but retains maintenance notices', () => {
  const config = getDefaultPaymentConfig();
  config.countries[0].operators[0].status = 'maintenance';
  config.countries[0].operators[1].status = 'inactive';
  const result = publicPaymentConfig(config);
  assert.deepEqual(result.countries[0].operators.map(({ id, status }) => ({ id, status })), [
    { id: 'mixx', status: 'maintenance' },
  ]);
  assert.deepEqual(publicPaymentConfig({ ...config, countries: [{ ...config.countries[0], status: 'setup' }] }).countries, []);
});

test('active operator lookup rejects maintenance and disabled operators', () => {
  const config = getDefaultPaymentConfig();
  config.countries[0].operators[0].status = 'maintenance';
  assert.throws(
    () => findUsablePaymentOperator(config, 'TG', 'mixx', 'payment'),
    { code: 'PAYMENT_OPERATOR_MAINTENANCE', status: 503 },
  );
  assert.throws(
    () => findUsablePaymentOperator(config, 'TG', 'missing', 'payment'),
    { code: 'PAYMENT_OPERATOR_UNAVAILABLE', status: 400 },
  );
});

test('per-operator limits are enforced for configured flows only', () => {
  const operator = {
    minPaymentXof: 1000,
    maxPaymentXof: 50000,
    minWithdrawalXof: null,
    maxWithdrawalXof: 500000,
  };
  assert.doesNotThrow(() => assertAmountLimits(1000, operator, 'payment'));
  assert.throws(() => assertAmountLimits(999, operator, 'payment'), { code: 'PAYMENT_AMOUNT_BELOW_MINIMUM' });
  assert.throws(() => assertAmountLimits(50001, operator, 'payment'), { code: 'PAYMENT_AMOUNT_ABOVE_MAXIMUM' });
  assert.doesNotThrow(() => assertAmountLimits(1, operator, 'withdrawal'));
});

test('the default payment maximum is enforced while the administrator can set a custom minimum', () => {
  const operator = getDefaultPaymentConfig().countries[0].operators[0];
  operator.minPaymentXof = 2000;
  assert.doesNotThrow(() => assertAmountLimits(2000, operator, 'payment'));
  assert.throws(() => assertAmountLimits(1999, operator, 'payment'), { code: 'PAYMENT_AMOUNT_BELOW_MINIMUM' });
  assert.doesNotThrow(() => assertAmountLimits(1000000, operator, 'payment'));
  assert.throws(() => assertAmountLimits(1000001, operator, 'payment'), { code: 'PAYMENT_AMOUNT_ABOVE_MAXIMUM' });
});

test('payment configuration rejects duplicate IDs, invalid limits, and unsupported active currencies', () => {
  const config = getDefaultPaymentConfig();
  const duplicate = structuredClone(config);
  duplicate.countries[0].operators[1].id = duplicate.countries[0].operators[0].id;
  assert.throws(() => normalizePaymentConfig(duplicate), { code: 'INVALID_PAYMENT_CONFIG' });

  const invalidLimit = structuredClone(config);
  invalidLimit.countries[0].operators[0].minPaymentXof = 4000;
  invalidLimit.countries[0].operators[0].maxPaymentXof = 3000;
  assert.throws(() => normalizePaymentConfig(invalidLimit), /minimum payment cannot exceed its maximum/i);

  const unsupportedCurrency = structuredClone(config);
  unsupportedCurrency.countries[0].currency = 'GHS';
  assert.throws(() => normalizePaymentConfig(unsupportedCurrency), /cannot be activated/i);
});

test('a country without operators can be saved in setup while preserving an active XOF marketplace', () => {
  const config = getDefaultPaymentConfig();
  config.countries.push({
    code: 'GH',
    name: 'Ghana',
    currency: 'GHS',
    status: 'setup',
    cashOnDeliveryEnabled: false,
    operators: [],
  });
  const normalized = normalizePaymentConfig(config, { nextVersion: 2 });
  assert.equal(normalized.configurationVersion, 2);
  assert.equal(normalized.countries[1].operators.length, 0);
  assert.equal(publicPaymentConfig(normalized).countries.some(({ code }) => code === 'GH'), false);
});

test('admin limits are per operator and later additive migrations preserve existing payment defaults', () => {
  const adminPage = fs.readFileSync(
    path.join(__dirname, '../../../teko-admin/src/components/PaymentSettingsPage.tsx'),
    'utf8',
  );
  const schema = fs.readFileSync(path.join(__dirname, '../teko-api-schema.sql'), 'utf8');
  const migrationRunner = fs.readFileSync(path.join(__dirname, '../teko-api-migrate.js'), 'utf8');
  assert.match(adminPage, /operator-payment-min/);
  assert.match(adminPage, /operator-payment-max/);
  assert.match(adminPage, /operator-withdrawal-min/);
  assert.match(adminPage, /operator-withdrawal-max/);
  assert.match(adminPage, /const limitTemplate = country\.operators\.find/);
  assert.match(adminPage, /maxPaymentXof: limitTemplate\.maxPaymentXof/);
  assert.match(schema, /maxPaymentXof":1000000/);
  assert.match(schema, /WHERE version = 17/);
  assert.match(schema, /ADD COLUMN IF NOT EXISTS date_of_birth date/);
  assert.match(migrationRunner, /const MIGRATION_VERSION = 28/);
});
