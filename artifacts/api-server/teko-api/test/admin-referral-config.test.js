'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const updatedAt = '2026-12-16T10:00:00.000Z';
const initial = {
  configurationVersion: 1,
  rewardCoins: 75,
  conversionCoins: 75,
  conversionXof: 105,
};

function createHarness() {
  const calls = [];
  const permissions = [];
  let stored = null;
  const query = async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql.includes('SELECT setting_value, updated_at, updated_by_name')) {
      return {
        rows: stored ? [{
          setting_value: stored,
          updated_at: updatedAt,
          updated_by_name: 'Admin TEKO',
        }] : [],
      };
    }
    if (sql.includes("INSERT INTO teko_runtime_settings") && sql.includes('RETURNING setting_value')) {
      stored = JSON.parse(params[0]);
      return {
        rows: [{
          setting_value: stored,
          updated_at: updatedAt,
          updated_by_name: params[2],
        }],
      };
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
    ensureAdmin(_user, permission) {
      permissions.push(permission);
    },
    async readJson(req) { return req.body; },
    fail(status, code, message) { return Object.assign(new Error(message), { status, code }); },
    sendJson(res, status, body) {
      res.statusCode = status;
      res.body = body;
      return body;
    },
  });
  return {
    calls,
    permissions,
    async run(method, body) {
      const route = '/v1/admin/referral-config';
      const req = { method, body };
      const res = {};
      await handler(req, res, new URL(`https://api.pagetstudio-back.top${route}`), route, admin);
      return res;
    },
    get stored() { return stored; },
  };
}

test('admin reads default referral settings before the first edit', async () => {
  const harness = createHarness();
  const response = await harness.run('GET');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { config: initial, updatedAt: null, updatedByName: null });
  assert.deepEqual(harness.permissions, ['admins.manage']);
});

test('admin updates referral amounts, increments the version, and records an audit event', async () => {
  const harness = createHarness();
  const response = await harness.run('PUT', {
    config: { rewardCoins: 120, conversionCoins: 80, conversionXof: 200 },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    config: { configurationVersion: 2, rewardCoins: 120, conversionCoins: 80, conversionXof: 200 },
    updatedAt,
    updatedByName: 'Admin TEKO',
  });
  assert.deepEqual(harness.stored, response.body.config);
  const audit = harness.calls.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  assert.ok(audit);
  assert.equal(audit.params[7], 'admin.referral_config_updated');
  assert.deepEqual(JSON.parse(audit.params[10]).changedFields, ['rewardCoins', 'conversionCoins', 'conversionXof']);
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
  assert.deepEqual(harness.permissions, ['admins.manage']);
});

test('invalid referral amounts are rejected and the database transaction is rolled back', async () => {
  const harness = createHarness();
  await assert.rejects(harness.run('PUT', {
    config: { rewardCoins: 0, conversionCoins: 75, conversionXof: 105 },
  }), { status: 400, code: 'INVALID_REFERRAL_CONFIG' });
  assert.equal(harness.stored, null);
  assert.ok(harness.calls.some(({ sql }) => sql === 'ROLLBACK'));
  assert.equal(harness.calls.some(({ sql }) => sql.includes('INSERT INTO teko_audit_events')), false);
});
