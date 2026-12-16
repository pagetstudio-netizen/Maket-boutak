const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PLATFORM_SERVICES,
  getDefaultPlatformControls,
  normalizePlatformControls,
  publicPlatformControls,
  readPlatformControls,
  serviceUnavailableError,
} = require('../teko-platform-controls');

test('platform controls default every requested feature to enabled', () => {
  const config = getDefaultPlatformControls();
  assert.deepEqual(Object.keys(config.services), PLATFORM_SERVICES);
  assert.ok(Object.values(config.services).every((service) => service.enabled && service.reason === ''));
});

test('disabling any service requires a clear reason and limits its length', () => {
  const config = getDefaultPlatformControls();
  config.services.purchases = { enabled: false, reason: ' ' };
  assert.throws(() => normalizePlatformControls(config), { code: 'PLATFORM_REASON_REQUIRED' });

  config.services.purchases = { enabled: false, reason: 'Maintenance planifiée' };
  assert.equal(normalizePlatformControls(config).services.purchases.reason, 'Maintenance planifiée');

  config.services.payments = { enabled: false, reason: 'x'.repeat(501) };
  assert.throws(() => normalizePlatformControls(config), { code: 'INVALID_PLATFORM_REASON' });
});

test('public status returns reasons only for disabled features', () => {
  const config = getDefaultPlatformControls();
  config.services.logins = { enabled: false, reason: 'Connexion suspendue pour maintenance.' };
  const result = publicPlatformControls(config);
  assert.equal(result.services.logins.reason, 'Connexion suspendue pour maintenance.');
  assert.equal(result.services.purchases.reason, '');
  assert.equal(result.configurationVersion, 1);
});

test('service guard uses the administrator reason as the API error message', () => {
  const config = getDefaultPlatformControls();
  config.services.registrations = { enabled: false, reason: 'Inscriptions fermées pour vérification.' };
  assert.deepEqual(
    (({ code, message, status }) => ({ code, message, status }))(serviceUnavailableError(config, 'registrations')),
    {
      code: 'REGISTRATIONS_DISABLED',
      message: 'Inscriptions fermées pour vérification.',
      status: 503,
    },
  );
  assert.equal(serviceUnavailableError(config, 'purchases'), null);
});

test('platform settings read defaults and respect the existing Telegram withdrawal switch', async () => {
  const database = {
    async query() {
      return {
        rows: [{
          setting_key: 'withdrawals_enabled',
          setting_value: false,
          updated_at: new Date('2026-12-16T00:00:00Z'),
          updated_by_name: 'Bot Telegram',
        }],
      };
    },
  };
  const controls = await readPlatformControls(database);
  assert.equal(controls.services.sellerWithdrawals.enabled, false);
  assert.match(controls.services.sellerWithdrawals.reason, /suspendus/i);
  assert.equal(controls.services.purchases.enabled, true);
});
