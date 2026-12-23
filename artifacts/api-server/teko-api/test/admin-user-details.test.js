const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const userId = 'user-123';
const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const updatedAt = '2026-12-22T12:00:00.000Z';

function createDetailRow(overrides = {}) {
  return {
    id: userId,
    full_name: 'Client TEKO',
    email: 'client@gmail.com',
    phone: '+22890123456',
    role: 'Client',
    invite_code: 'TEKO1234',
    referred_by: null,
    provider: 'email',
    gender: 'female',
    birth_date: '1995-01-15',
    disabled_at: null,
    created_at: updatedAt,
    updated_at: updatedAt,
    current_location_latitude: null,
    current_location_longitude: null,
    current_location_accuracy_m: null,
    current_location_city: null,
    current_location_region: null,
    current_location_country: null,
    current_location_consent_at: null,
    current_location_updated_at: null,
    kyc_status: 'unverified',
    shop_count: 0,
    product_count: 0,
    order_count: 2,
    seller_order_count: 3,
    password_hash: 'must-not-be-returned',
    google_sub: 'must-not-be-returned',
    ...overrides,
  };
}

function createHarness({
  accountRole = 'Client',
  hashPassword = async (value) => `hashed:${value}`,
  securityAccess = false,
  detailRow = createDetailRow(),
} = {}) {
  const calls = [];
  const permissions = [];
  let connectCount = 0;
  let current = { id: userId, role: accountRole, full_name: 'Client TEKO', email: 'client@gmail.com', phone: '+22890123456' };
  let detail = { ...detailRow, role: accountRole };
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT id, role, full_name, email, phone FROM teko_users')) {
        return { rows: current ? [current] : [], rowCount: current ? 1 : 0 };
      }
      if (sql.includes('SELECT id, role FROM teko_users')) {
        return { rows: current ? [{ id: current.id, role: current.role }] : [], rowCount: current ? 1 : 0 };
      }
      if (sql.includes('UPDATE teko_users') && sql.includes('SET full_name')) {
        current = { ...current, full_name: params[1], email: params[2], phone: params[3] };
        detail = createDetailRow({
          ...detail,
          full_name: current.full_name,
          email: current.email,
          phone: current.phone,
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.startsWith('UPDATE teko_users SET password_hash')) {
        return { rows: [{ updated_at: updatedAt }], rowCount: 1 };
      }
      if (sql.startsWith('DELETE FROM teko_sessions')) {
        return { rows: [{ id: 'session-1' }, { id: 'session-2' }], rowCount: 2 };
      }
      if (sql.includes('FROM teko_users u') && sql.includes('AS kyc_status')) {
        return { rows: [detail], rowCount: 1 };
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
      async query(sql, params = []) {
        calls.push({ sql, params });
        if (sql.includes('FROM teko_users u') && sql.includes('AS kyc_status')) {
          return { rows: [detail], rowCount: 1 };
        }
        throw new Error(`Unexpected pool query: ${sql}`);
      },
    },
    ensureAdmin(_user, permission) {
      permissions.push(permission);
    },
    hasAdminPermission(_user, permission) {
      return securityAccess && permission === 'security.read';
    },
    async readJson(req) {
      return req.body;
    },
    hashPassword,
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
    async run(method, path, body = {}) {
      const req = { method, body };
      const res = {};
      await handler(req, res, new URL(`https://api.pagetstudio-back.top${path}`), path, admin);
      return res;
    },
  };
}

test('account detail returns safe profile fields and never returns credentials', async () => {
  const harness = createHarness();
  const response = await harness.run('GET', `/v1/admin/users/${userId}`);

  assert.equal(harness.permissions[0], 'users.read');
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.account.email, 'client@gmail.com');
  assert.equal(response.body.account.orderCount, 2);
  assert.equal(response.body.account.sellerOrderCount, 3);
  assert.equal(Object.hasOwn(response.body.account, 'passwordHash'), false);
  assert.equal(Object.hasOwn(response.body.account, 'googleSub'), false);
  assert.equal(Object.hasOwn(response.body.account, 'profile'), false);
  assert.equal(response.body.account.currentLocation, null);
  const detailQuery = harness.calls.find(({ sql }) => sql.includes('AS kyc_status'));
  assert.doesNotMatch(detailQuery.sql, /u\.current_location_latitude/);
});

test('account detail returns the latest position only to administrators with security permission', async () => {
  const harness = createHarness({
    securityAccess: true,
    detailRow: createDetailRow({
    current_location_latitude: 6.1725,
    current_location_longitude: 1.2314,
    current_location_accuracy_m: 25,
    current_location_city: 'Lomé',
    current_location_region: 'Maritime',
    current_location_country: 'Togo',
    current_location_consent_at: '2026-12-20T09:00:00.000Z',
    current_location_updated_at: updatedAt,
    }),
  });
  const response = await harness.run('GET', `/v1/admin/users/${userId}`);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.account.currentLocation, {
    latitude: 6.1725,
    longitude: 1.2314,
    accuracyMeters: 25,
    city: 'Lomé',
    region: 'Maritime',
    country: 'Togo',
    consentAt: '2026-12-20T09:00:00.000Z',
    updatedAt,
  });
  const detailQuery = harness.calls.find(({ sql }) => sql.includes('AS kyc_status'));
  assert.match(detailQuery.sql, /u\.current_location_latitude/);
});

test('profile updates normalize email, revoke sessions on email change, and audit field names only', async () => {
  const harness = createHarness();
  const response = await harness.run('PATCH', `/v1/admin/users/${userId}`, {
    name: ' Client Nouveau ',
    email: 'New.Client@GMAIL.com',
    phone: '+228 90 11 22 33',
  });

  assert.equal(harness.permissions[0], 'users.manage');
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.account.name, 'Client Nouveau');
  assert.equal(response.body.account.email, 'new.client@gmail.com');
  assert.equal(harness.calls.some(({ sql }) => sql.startsWith('DELETE FROM teko_sessions WHERE user_id = $1')), true);
  const audit = harness.calls.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  assert.ok(audit);
  assert.equal(audit.params[7], 'user_profile_updated');
  assert.deepEqual(JSON.parse(audit.params[10]), {
    changedFields: ['name', 'email', 'phone'],
    sessionsRevoked: 2,
  });
  assert.equal(audit.params[10].includes('new.client@gmail.com'), false);
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
});

test('profile update rejects unsupported email domains before opening a transaction', async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.run('PATCH', `/v1/admin/users/${userId}`, {
      name: 'Client',
      email: 'client@yahoo.com',
      phone: null,
    }),
    { status: 400, code: 'UNSUPPORTED_EMAIL_DOMAIN' },
  );
  assert.equal(harness.connectCount, 0);
});

test('profile update rejects malformed phone values before opening a transaction', async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.run('PATCH', `/v1/admin/users/${userId}`, {
      name: 'Client',
      email: 'client@gmail.com',
      phone: 'Call-me-12345678',
    }),
    { status: 400, code: 'INVALID_USER_PHONE' },
  );
  assert.equal(harness.connectCount, 0);
});

test('admin password reset hashes the password, revokes sessions, and never audits the plaintext', async () => {
  const harness = createHarness();
  const response = await harness.run('POST', `/v1/admin/users/${userId}/password-reset`, {
    newPassword: 'A-new-strong-password',
  });

  assert.equal(harness.permissions[0], 'users.manage');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { id: userId, sessionsRevoked: 2, updatedAt });
  const update = harness.calls.find(({ sql }) => sql.startsWith('UPDATE teko_users SET password_hash'));
  assert.deepEqual(update.params, [userId, 'hashed:A-new-strong-password']);
  const audit = harness.calls.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  assert.ok(audit);
  assert.equal(audit.params[7], 'user_password_reset');
  assert.deepEqual(JSON.parse(audit.params[10]), { sessionsRevoked: 2 });
  assert.equal(audit.params[10].includes('A-new-strong-password'), false);
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
});

test('admin accounts cannot be edited or have their password reset through customer routes', async () => {
  const profile = createHarness({ accountRole: 'Admin' });
  await assert.rejects(profile.run('PATCH', `/v1/admin/users/${userId}`, {
    name: 'Admin',
    email: 'admin@gmail.com',
    phone: null,
  }), { status: 403, code: 'ADMIN_ACCOUNT_PROTECTED' });
  assert.equal(profile.calls.some(({ sql }) => sql.includes('UPDATE teko_users') && sql.includes('SET full_name')), false);

  const password = createHarness({ accountRole: 'Admin' });
  await assert.rejects(password.run('POST', `/v1/admin/users/${userId}/password-reset`, {
    newPassword: 'A-new-strong-password',
  }), { status: 403, code: 'ADMIN_ACCOUNT_PROTECTED' });
  assert.equal(password.calls.some(({ sql }) => sql.startsWith('UPDATE teko_users SET password_hash')), false);
});
