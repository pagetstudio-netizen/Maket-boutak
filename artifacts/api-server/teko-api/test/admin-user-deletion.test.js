const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const userId = 'user-123';
const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };

function createHarness({ targetRole = 'Client', email = 'client@gmail.com', protectedByAdminRow = false } = {}) {
  const calls = [];
  const permissions = [];
  const current = { id: userId, role: targetRole, email };
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT id, role, email FROM teko_users')) {
        return { rows: [current], rowCount: 1 };
      }
      if (sql.includes('SELECT id, role FROM teko_users')) {
        return { rows: [{ id: userId, role: targetRole }], rowCount: 1 };
      }
      if (sql.includes('FROM teko_admin_accounts WHERE user_id')) {
        return { rows: protectedByAdminRow ? [{ '?column?': 1 }] : [], rowCount: protectedByAdminRow ? 1 : 0 };
      }
      if (sql.includes('FROM teko_media_assets') || sql.includes('FROM teko_seller_kyc_files')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('DELETE FROM teko_orders')) {
        return { rows: [{ id: 'order-1' }], rowCount: 1 };
      }
      if (sql.includes("DELETE FROM teko_referral_transactions")) {
        return { rows: [{ id: 'reward-1' }], rowCount: 1 };
      }
      if (sql.includes('DELETE FROM teko_users WHERE id')) {
        return { rows: [{ id: userId }], rowCount: 1 };
      }
      if (sql.includes('FROM teko_account_deletion_file_queue')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO teko_audit_events')) return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const pool = {
    async connect() { return client; },
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('to_regclass')) return { rows: [{ ready: true }], rowCount: 1 };
      if (sql.includes('count(*)::int AS total')) return { rows: [{ total: 0 }], rowCount: 1 };
      if (sql.includes('SELECT EXISTS')) return { rows: [{ pending: false }], rowCount: 1 };
      throw new Error(`Unexpected pool query: ${sql}`);
    },
  };
  const handler = createAdminRouteHandler({
    pool,
    ensureAdmin(_user, permission) { permissions.push(permission); },
    async readJson(req) { return req.body; },
    fail(status, code, message) { return Object.assign(new Error(message), { status, code }); },
    sendJson(res, status, body) { res.statusCode = status; res.body = body; return body; },
  });
  return {
    calls,
    permissions,
    async run(method, path, body = {}) {
      const req = { method, body };
      const res = {};
      await handler(req, res, new URL(`https://api.pagetstudio-back.top${path}`), path, admin);
      return res;
    },
  };
}

test('permanent deletion requires users.manage, matching email, and removes linked records transactionally', async () => {
  const harness = createHarness();
  const response = await harness.run('POST', `/v1/admin/users/${userId}/permanent-delete`, {
    confirmEmail: 'CLIENT@gmail.com',
  });

  assert.equal(harness.permissions[0], 'users.manage');
  assert.deepEqual(response.body, { deleted: true, cleanupPending: false });
  const orderDelete = harness.calls.findIndex(({ sql }) => sql.includes('DELETE FROM teko_orders'));
  const userDelete = harness.calls.findIndex(({ sql }) => sql.includes('DELETE FROM teko_users WHERE id'));
  assert.ok(orderDelete >= 0 && userDelete > orderDelete);
  assert.equal(harness.calls.some(({ sql }) => sql.includes('DELETE FROM teko_withdrawals')), true);
  assert.equal(harness.calls.some(({ sql }) => sql.includes('DELETE FROM teko_seller_balance_ledger')), true);
  const deletionAudit = harness.calls.find(({ sql, params }) => sql.includes('INSERT INTO teko_audit_events') && params.includes('user_permanently_deleted'));
  assert.ok(deletionAudit);
  assert.equal(deletionAudit.params.includes('client@gmail.com'), false);
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
});

test('permanent deletion rejects a wrong confirmation email before deleting data', async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.run('POST', `/v1/admin/users/${userId}/permanent-delete`, { confirmEmail: 'other@gmail.com' }),
    { status: 409, code: 'CONFIRMATION_EMAIL_MISMATCH' },
  );
  assert.equal(harness.calls.some(({ sql }) => sql.includes('DELETE FROM teko_users WHERE id')), false);
  assert.equal(harness.calls.some(({ sql }) => sql === 'ROLLBACK'), true);
});

test('permanent deletion protects Admin-role accounts and admin-account records', async () => {
  const roleAdmin = createHarness({ targetRole: 'Admin' });
  await assert.rejects(
    roleAdmin.run('POST', `/v1/admin/users/${userId}/permanent-delete`, { confirmEmail: 'client@gmail.com' }),
    { status: 403, code: 'ADMIN_ACCOUNT_PROTECTED' },
  );
  assert.equal(roleAdmin.calls.some(({ sql }) => sql.includes('DELETE FROM teko_users WHERE id')), false);

  const adminRecord = createHarness({ protectedByAdminRow: true });
  await assert.rejects(
    adminRecord.run('POST', `/v1/admin/users/${userId}/permanent-delete`, { confirmEmail: 'client@gmail.com' }),
    { status: 403, code: 'ADMIN_ACCOUNT_PROTECTED' },
  );
  assert.equal(adminRecord.calls.some(({ sql }) => sql.includes('DELETE FROM teko_users WHERE id')), false);
});

test('permanent deletion blocks the current administrator from self-deleting', async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.run('POST', '/v1/admin/users/admin-1/permanent-delete', { confirmEmail: 'admin@gmail.com' }),
    { status: 409, code: 'SELF_DELETE_NOT_ALLOWED' },
  );
  assert.equal(harness.calls.some(({ sql }) => sql.includes('to_regclass')), false);
});

test('suspension also checks the admin-account table, not only the account role field', async () => {
  const harness = createHarness({ protectedByAdminRow: true });
  await assert.rejects(
    harness.run('POST', `/v1/admin/users/${userId}/status`, { status: 'disabled', note: 'Test de protection' }),
    { status: 403, code: 'ADMIN_ACCOUNT_PROTECTED' },
  );
  assert.equal(harness.calls.some(({ sql }) => sql.includes('UPDATE teko_users SET disabled_at')), false);
});
