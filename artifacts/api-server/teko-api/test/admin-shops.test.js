const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };

function createHarness() {
  const permissions = [];
  const calls = [];
  const handler = createAdminRouteHandler({
    pool: {
      async query(sql, params = []) {
        calls.push({ sql, params });
        if (sql.includes('SELECT count(*)::int AS total FROM teko_shops')) {
          return { rows: [{ total: 1 }] };
        }
        if (sql.includes('FROM teko_shops s JOIN teko_users u')) {
          return {
            rows: [{
              id: 'shop-1',
              name: 'Boutique TEKO',
              owner_id: 'seller-1',
              owner_name: 'Vendeuse TEKO',
              owner_email: 'seller@example.test',
              data: {
                phone: '+22890000000',
                email: 'boutique@example.test',
                whatsapp: '+22890123456',
                social: { instagram: '@boutique' },
              },
              status: 'published',
              visibility: 'public',
              city: 'Lomé',
              kyc_status: 'approved',
              product_count: 3,
              created_at: '2026-12-25T10:00:00.000Z',
            }],
          };
        }
        throw new Error(`Unexpected query: ${sql}`);
      },
    },
    ensureAdmin(_user, permission) {
      permissions.push(permission);
    },
    readJson: async (req) => req.body,
    fail(status, code, message) {
      return Object.assign(new Error(message), { status, code });
    },
    sendJson(res, statusCode, body) {
      res.statusCode = statusCode;
      res.body = body;
      return body;
    },
  });
  return {
    permissions,
    calls,
    async run(path) {
      const req = { method: 'GET' };
      const res = {};
      await handler(req, res, new URL(`https://api.example.test${path}`), path.split('?')[0], admin);
      return res;
    },
  };
}

test('administrator shop list shows private contacts to admins with shop read access', async () => {
  const harness = createHarness();
  const response = await harness.run('/v1/admin/shops');

  assert.equal(harness.permissions[0], 'shops.read');
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.items[0].contactSummary,
    'Téléphone : +22890000000 · E-mail : boutique@example.test · WhatsApp : +22890123456 · Instagram : @boutique');
  assert.match(harness.calls.find(({ sql }) => sql.includes('SELECT s.id, s.name') && sql.includes('FROM teko_shops s JOIN teko_users u')).sql, /s\.data/);
});
