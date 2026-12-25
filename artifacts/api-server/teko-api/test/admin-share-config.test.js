const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');
const {
  DEFAULT_SHARE_CONFIG,
  invalidateShareConfigCache,
} = require('../teko-share');

test('admin share config is activatable before store and signing setup', async () => {
  invalidateShareConfigCache();
  const pool = {
    async query(sql) {
      assert.match(sql, /setting_key = 'share_config'/);
      return { rowCount: 1, rows: [{ setting_value: DEFAULT_SHARE_CONFIG }] };
    },
  };
  const handler = createAdminRouteHandler({
    pool,
    ensureAdmin(user, permission) {
      assert.equal(user.admin_role, 'super_admin');
      assert.equal(permission, 'admins.manage');
    },
    readJson: async () => ({}),
    fail(status, code, message) {
      return Object.assign(new Error(message), { status, code });
    },
    sendJson(res, status, body) {
      res.status = status;
      res.body = body;
    },
  });
  const response = {};
  await handler(
    { method: 'GET' },
    response,
    new URL('https://api.example.test/v1/admin/share/config'),
    '/v1/admin/share/config',
    { id: 'admin-1', admin_role: 'super_admin' },
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.ready, true);
  assert.equal(response.body.associations.googlePlay, false);
  assert.equal(response.body.associations.android, false);
  assert.equal(response.body.associations.appStore, false);
  assert.equal(response.body.associations.appStoreDeployed, false);
  assert.equal(response.body.associations.ios, false);
});
