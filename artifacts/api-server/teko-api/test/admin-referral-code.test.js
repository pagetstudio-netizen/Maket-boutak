const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const route = '/v1/admin/users/user-123/referral-code';
const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const updatedAt = '2026-12-16T10:00:00.000Z';

function createHarness({ account = { id: 'user-123', role: 'Client', invite_code: 'OLD123' }, duplicate = false } = {}) {
  const calls = [];
  const permissions = [];
  let connectCount = 0;
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT id, role, invite_code FROM teko_users')) {
        return { rows: account ? [account] : [], rowCount: account ? 1 : 0 };
      }
      if (sql.startsWith('UPDATE teko_users SET invite_code')) {
        if (duplicate) throw Object.assign(new Error('unique violation'), { code: '23505' });
        return {
          rows: [{ id: 'user-123', invite_code: params[1], updated_at: updatedAt }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const handler = createAdminRouteHandler({
    pool: {
      async connect() {
        connectCount += 1;
        return client;
      },
      async query() {
        throw new Error('Unexpected pool query');
      },
    },
    ensureAdmin(_user, permission) {
      permissions.push(permission);
    },
    async readJson(req) {
      return req.body;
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
  return {
    calls,
    permissions,
    get connectCount() {
      return connectCount;
    },
    async run(body) {
      const req = { method: 'PATCH', body };
      const res = {};
      await handler(req, res, new URL(`https://api.pagetstudio-back.top${route}`), route, admin);
      return res;
    },
  };
}

test('admin can set a normalized referral code and the change is audited', async () => {
  const harness = createHarness();
  const response = await harness.run({ code: ' promo 24 ', note: 'Correction demandée' });

  assert.equal(harness.permissions[0], 'users.manage');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { id: 'user-123', inviteCode: 'PROMO24', updatedAt });
  const update = harness.calls.find(({ sql }) => sql.startsWith('UPDATE teko_users SET invite_code'));
  assert.deepEqual(update.params, ['user-123', 'PROMO24']);
  const audit = harness.calls.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  assert.ok(audit);
  assert.equal(audit.params[7], 'user_referral_code_updated');
  assert.deepEqual(JSON.parse(audit.params[10]), {
    previousCode: 'OLD123',
    inviteCode: 'PROMO24',
    note: 'Correction demandée',
  });
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
});

test('rejects invalid codes before opening a database transaction', async () => {
  const harness = createHarness();
  await assert.rejects(harness.run({ code: 'a!', note: 'Motif valable' }), {
    status: 400,
    code: 'INVALID_REFERRAL_CODE',
  });
  assert.equal(harness.connectCount, 0);
});

test('protects admin accounts and reports duplicate codes without committing', async () => {
  const protectedAccount = createHarness({ account: { id: 'user-123', role: 'Admin', invite_code: 'ADMIN1' } });
  await assert.rejects(protectedAccount.run({ code: 'NEW123', note: 'Motif valable' }), {
    status: 403,
    code: 'ADMIN_ACCOUNT_PROTECTED',
  });
  assert.ok(protectedAccount.calls.some(({ sql }) => sql === 'ROLLBACK'));
  assert.equal(protectedAccount.calls.some(({ sql }) => sql.startsWith('UPDATE teko_users SET invite_code')), false);

  const duplicate = createHarness({ duplicate: true });
  await assert.rejects(duplicate.run({ code: 'TAKEN1', note: 'Motif valable' }), {
    status: 409,
    code: 'REFERRAL_CODE_IN_USE',
  });
  assert.ok(duplicate.calls.some(({ sql }) => sql === 'ROLLBACK'));
  assert.equal(duplicate.calls.some(({ sql }) => sql === 'COMMIT'), false);
});

test('admin user list returns the current referral code for the account row', async () => {
  let listQueryCount = 0;
  const handler = createAdminRouteHandler({
    pool: {
      async query(sql) {
        if (sql.includes('count(*)::int AS total')) return { rows: [{ total: 1 }] };
        listQueryCount += 1;
        return {
          rows: [{
            id: 'user-123',
            full_name: 'Client TEKO',
            email: 'client@example.test',
            phone: null,
            role: 'Client',
            invite_code: 'WELCOME1',
            disabled_at: null,
            created_at: updatedAt,
            kyc_status: 'unverified',
            shop_count: 0,
            order_count: 0,
          }],
        };
      },
    },
    ensureAdmin() {},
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
  const response = {};
  await handler({ method: 'GET' }, response, new URL('https://api.pagetstudio-back.top/v1/admin/users'), '/v1/admin/users', admin);
  assert.equal(listQueryCount, 1);
  assert.equal(response.body.items[0].inviteCode, 'WELCOME1');
});
