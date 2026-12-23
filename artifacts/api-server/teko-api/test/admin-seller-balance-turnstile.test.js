'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminRouteHandler } = require('../teko-admin-routes');

test('seller balance credits and debits require a verified Turnstile token before opening a transaction', async () => {
  const databaseConnections = [];
  const checkedTokens = [];
  const handler = createAdminRouteHandler({
    pool: {
      async connect() {
        databaseConnections.push(true);
        throw new Error('Database must not be touched after a failed challenge.');
      },
    },
    ensureAdmin() {},
    async readJson(req) { return req.body; },
    fail(status, code, message) { return Object.assign(new Error(message), { status, code }); },
    sendJson(res, status, body) { res.statusCode = status; res.body = body; return body; },
    async verifyAdminTurnstile(token, action) {
      checkedTokens.push({ token, action });
      throw Object.assign(new Error('Challenge failed.'), { status: 403, code: 'TURNSTILE_INVALID' });
    },
  });
  const route = '/v1/admin/finance/sellers/seller-123/adjustments';

  await assert.rejects(
    handler(
      { method: 'POST', body: { shopId: 'shop-123', amountXof: 5000, reason: 'Correction validée', turnstileToken: 'bad-token' } },
      {},
      new URL(`https://api.pagetstudio-back.top${route}`),
      route,
      { id: 'admin-1', full_name: 'Admin TEKO' },
    ),
    { status: 403, code: 'TURNSTILE_INVALID' },
  );
  assert.deepEqual(checkedTokens, [{ token: 'bad-token', action: 'admin_wallet_adjustment' }]);
  assert.deepEqual(databaseConnections, []);
});
