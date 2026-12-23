'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'auditor' };
const target = { id: 'user-123', role: 'Client' };
const updatedAt = '2026-12-17T09:00:00.000Z';

function createHarness({
  missingAccount = false,
  account = target,
  currentBalance = '250',
  verifyAdminTurnstile = async () => ({ enabled: false }),
} = {}) {
  const calls = [];
  const permissions = [];
  const turnstileChecks = [];
  const query = async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql.includes('SELECT count(*)::int AS total FROM teko_users u')) {
      return { rows: [{ total: 1 }], rowCount: 1 };
    }
    if (sql.includes('LEFT JOIN LATERAL')) {
      return {
        rows: [{
          id: 'user-123',
          full_name: 'Client TEKO',
          email: 'client@example.test',
          role: 'Client',
          created_at: updatedAt,
          coins_balance: '250',
          xof_balance: '105',
        }],
        rowCount: 1,
      };
    }
    if (sql.includes('SELECT id, role FROM teko_users WHERE id = $1 FOR UPDATE')) {
      return { rows: missingAccount ? [] : [account], rowCount: missingAccount ? 0 : 1 };
    }
    if (sql.includes('AS current_balance')) {
      return { rows: [{ current_balance: currentBalance }], rowCount: 1 };
    }
    if (sql.includes('RETURNING created_at')) {
      return { rows: [{ created_at: updatedAt }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  };
  const handler = createAdminRouteHandler({
    pool: {
      query,
      async connect() {
        return { query, release() {} };
      },
    },
    ensureAdmin(_user, permission) { permissions.push(permission); },
    async readJson(req) { return req.body; },
    fail(status, code, message) { return Object.assign(new Error(message), { status, code }); },
    sendJson(res, status, body) {
      res.statusCode = status;
      res.body = body;
      return body;
    },
    async verifyAdminTurnstile(token, action) {
      turnstileChecks.push({ token, action });
      return verifyAdminTurnstile(token, action);
    },
  });
  return { handler, calls, permissions, turnstileChecks };
}

test('all admin roles can list customer and seller referral wallet balances', async () => {
  const harness = createHarness();
  const response = {};
  const url = new URL('https://api.pagetstudio-back.top/v1/admin/referral-wallets?search=client&page=1&pageSize=25');
  await harness.handler({ method: 'GET' }, response, url, '/v1/admin/referral-wallets', admin);

  assert.deepEqual(harness.permissions, ['referral_wallets.manage']);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.items[0], {
    id: 'user-123',
    name: 'Client TEKO',
    email: 'client@example.test',
    role: 'Client',
    coinsBalance: 250,
    xofBalance: 105,
    createdAt: updatedAt,
  });
  assert.equal(response.body.total, 1);
});

test('setting the coin wallet appends a ledger entry and an administrator audit record', async () => {
  const harness = createHarness();
  const response = {};
  const route = '/v1/admin/users/user-123/referral-wallet';
  await harness.handler(
    { method: 'PATCH', body: { walletType: 'coins', newBalance: 300, note: 'Correction support validée', turnstileToken: 'one-time-token' } },
    response,
    new URL(`https://api.pagetstudio-back.top${route}`),
    route,
    admin,
  );

  assert.deepEqual(harness.permissions, ['referral_wallets.manage']);
  assert.deepEqual(harness.turnstileChecks, [{ token: 'one-time-token', action: 'admin_wallet_adjustment' }]);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    userId: 'user-123',
    walletType: 'coins',
    previousBalance: 250,
    newBalance: 300,
    delta: 50,
    changed: true,
    transactionId: response.body.transactionId,
    updatedAt,
  });
  const ledger = harness.calls.find(({ sql }) => sql.includes("VALUES ($1, $2, 'admin_adjustment'"));
  assert.ok(ledger);
  assert.equal(ledger.params[2], 50);
  assert.equal(ledger.params[3], 0);
  assert.deepEqual(JSON.parse(ledger.params[4]), {
    walletType: 'coins',
    previousBalance: 250,
    newBalance: 300,
    delta: 50,
    note: 'Correction support validée',
    adjustedBy: admin.id,
  });
  const audit = harness.calls.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  assert.ok(audit);
  assert.equal(audit.params[7], 'admin.referral_wallet_adjusted');
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
});

test('setting the commission wallet records a negative adjustment without deleting history', async () => {
  const harness = createHarness({ currentBalance: '105.00' });
  const response = {};
  const route = '/v1/admin/users/user-123/referral-wallet';
  await harness.handler(
    { method: 'PATCH', body: { walletType: 'xof', newBalance: 75, note: 'Ajustement après vérification' } },
    response,
    new URL(`https://api.pagetstudio-back.top${route}`),
    route,
    admin,
  );

  assert.equal(response.body.previousBalance, 105);
  assert.equal(response.body.newBalance, 75);
  assert.equal(response.body.delta, -30);
  const ledger = harness.calls.find(({ sql }) => sql.includes("VALUES ($1, $2, 'admin_adjustment'"));
  assert.equal(ledger.params[2], 0);
  assert.equal(ledger.params[3], -30);
});

test('wallet adjustments reject invalid amounts, missing accounts, and administrator accounts', async () => {
  const invalid = createHarness();
  await assert.rejects(
    invalid.handler(
      { method: 'PATCH', body: { walletType: 'coins', newBalance: -10, note: 'Correction invalide' } },
      {},
      new URL('https://api.pagetstudio-back.top/v1/admin/users/user-123/referral-wallet'),
      '/v1/admin/users/user-123/referral-wallet',
      admin,
    ),
    { status: 400, code: 'INVALID_REFERRAL_BALANCE' },
  );
  assert.equal(invalid.calls.length, 0);

  const missing = createHarness({ missingAccount: true });
  await assert.rejects(
    missing.handler(
      { method: 'PATCH', body: { walletType: 'coins', newBalance: 25, note: 'Correction validée' } },
      {},
      new URL('https://api.pagetstudio-back.top/v1/admin/users/absent/referral-wallet'),
      '/v1/admin/users/absent/referral-wallet',
      admin,
    ),
    { status: 404, code: 'USER_NOT_FOUND' },
  );

  const protectedAccount = createHarness({ account: { id: 'admin-user', role: 'Admin' } });
  await assert.rejects(
    protectedAccount.handler(
      { method: 'PATCH', body: { walletType: 'coins', newBalance: 25, note: 'Correction validée' } },
      {},
      new URL('https://api.pagetstudio-back.top/v1/admin/users/admin-user/referral-wallet'),
      '/v1/admin/users/admin-user/referral-wallet',
      admin,
    ),
    { status: 403, code: 'REFERRAL_WALLET_ACCOUNT_NOT_SUPPORTED' },
  );
});

test('an unchanged target balance creates no adjustment transaction', async () => {
  const harness = createHarness({ currentBalance: '250' });
  const response = {};
  const route = '/v1/admin/users/user-123/referral-wallet';
  await harness.handler(
    { method: 'PATCH', body: { walletType: 'coins', newBalance: 250, note: 'Contrôle de solde validé' } },
    response,
    new URL(`https://api.pagetstudio-back.top${route}`),
    route,
    admin,
  );
  assert.equal(response.body.changed, false);
  assert.equal(response.body.transactionId, null);
  assert.equal(harness.calls.some(({ sql }) => sql.includes("VALUES ($1, $2, 'admin_adjustment'")), false);
  assert.equal(harness.calls.some(({ sql }) => sql.includes('INSERT INTO teko_audit_events')), false);
});

test('wallet adjustments stop before database writes when Turnstile rejects the token', async () => {
  const harness = createHarness({
    verifyAdminTurnstile: async () => {
      throw Object.assign(new Error('Challenge failed.'), { status: 403, code: 'TURNSTILE_INVALID' });
    },
  });
  const route = '/v1/admin/users/user-123/referral-wallet';

  await assert.rejects(
    harness.handler(
      { method: 'PATCH', body: { walletType: 'coins', newBalance: 300, note: 'Correction support validée', turnstileToken: 'bad-token' } },
      {},
      new URL(`https://api.pagetstudio-back.top${route}`),
      route,
      admin,
    ),
    { status: 403, code: 'TURNSTILE_INVALID' },
  );
  assert.equal(harness.calls.some(({ sql }) => sql.includes('INSERT INTO teko_referral_transactions')), false);
});
