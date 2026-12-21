const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const referrer = {
  id: 'referrer-1',
  full_name: 'Awa Parrain',
  email: 'awa@example.test',
  role: 'Vendeur',
  invite_code: 'AWA2026',
};

function createHandler({ missingAccount = false } = {}) {
  const queries = [];
  const permissions = [];
  const handler = createAdminRouteHandler({
    pool: {
      async query(sql, params = []) {
        queries.push({ sql, params });
        if (sql.includes('SELECT id, full_name, email, role, invite_code FROM teko_users')) {
          return { rows: missingAccount ? [] : [referrer], rowCount: missingAccount ? 0 : 1 };
        }
        if (sql.includes('AS invited_users')) {
          return {
            rows: [{
              invited_users: 2,
              rewarded_users: 1,
              earned_reward_coins: 75,
              available_coins: 0,
              converted_xof: '105',
              available_xof: '0',
              pending_withdrawal_xof: '105',
              completed_withdrawal_xof: '0',
            }],
            rowCount: 1,
          };
        }
        if (sql.includes('SELECT count(*)::int AS total')) return { rows: [{ total: 2 }], rowCount: 1 };
        if (sql.includes('AS reward_coins')) {
          return {
            rows: [
              {
                id: 'client-1',
                full_name: 'Client invité',
                email: 'client@example.test',
                role: 'Client',
                disabled_at: null,
                created_at: '2026-12-10T10:00:00.000Z',
                reward_coins: 75,
                reward_status: 'available',
                rewarded_at: '2026-12-15T10:00:00.000Z',
                order_id: 'order-1',
              },
              {
                id: 'seller-1',
                full_name: 'Vendeuse invitée',
                email: 'seller@example.test',
                role: 'Vendeur',
                disabled_at: null,
                created_at: '2026-12-11T10:00:00.000Z',
                reward_coins: 0,
                reward_status: null,
                rewarded_at: null,
                order_id: null,
              },
            ],
            rowCount: 2,
          };
        }
        throw new Error(`Unexpected query: ${sql}`);
      },
    },
    ensureAdmin(_user, permission) {
      permissions.push(permission);
    },
    async readJson() {
      return {};
    },
    fail(status, code, message) {
      return Object.assign(new Error(message), { status, code });
    },
    sendJson(res, status, body) {
      res.statusCode = status;
      res.body = body;
      return body;
    },
  });
  return { handler, permissions, queries };
}

test('admin referral view shows client and seller invitees with recorded rewards', async () => {
  const { handler, permissions } = createHandler();
  const response = {};
  const url = new URL('https://api.pagetstudio-back.top/v1/admin/user-referrals?userId=referrer-1&page=1&pageSize=25');
  await handler({ method: 'GET' }, response, url, '/v1/admin/user-referrals', admin);

  assert.deepEqual(permissions, ['finance.read']);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.account.role, 'Vendeur');
  assert.equal(response.body.account.inviteCode, 'AWA2026');
  assert.deepEqual(response.body.summary, {
    invitedUsers: 2,
    rewardedUsers: 1,
    earnedRewardCoins: 75,
    availableCoins: 0,
    convertedXof: 105,
    availableXof: 0,
    pendingWithdrawalXof: 105,
    completedWithdrawalXof: 0,
  });
  assert.deepEqual(response.body.team.items.map((item) => [item.role, item.rewardCoins]), [
    ['Client', 75],
    ['Vendeur', 0],
  ]);
  assert.equal(response.body.team.total, 2);
});

test('referral view validates account IDs and reports missing accounts', async () => {
  const invalid = createHandler();
  const invalidResponse = {};
  await assert.rejects(
    invalid.handler(
      { method: 'GET' },
      invalidResponse,
      new URL('https://api.pagetstudio-back.top/v1/admin/user-referrals?userId=bad%20id'),
      '/v1/admin/user-referrals',
      admin,
    ),
    { status: 400, code: 'INVALID_REFERRAL_ACCOUNT' },
  );
  assert.equal(invalid.queries.length, 0);

  const missing = createHandler({ missingAccount: true });
  await assert.rejects(
    missing.handler(
      { method: 'GET' },
      {},
      new URL('https://api.pagetstudio-back.top/v1/admin/user-referrals?userId=missing'),
      '/v1/admin/user-referrals',
      admin,
    ),
    { status: 404, code: 'USER_NOT_FOUND' },
  );
});
