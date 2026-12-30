const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const shop = {
  id: 'shop-1',
  name: 'Boutique TEKO',
  owner_id: 'seller-1',
  owner_name: 'Vendeuse TEKO',
  owner_email: 'seller@example.test',
  owner_phone: '+22890000000',
  data: {
    description: 'Produits locaux',
    phone: '+22890000000',
    email: 'boutique@example.test',
    whatsapp: '+22890123456',
    social: { instagram: '@boutique' },
  },
  status: 'published',
  visibility: 'public',
  admin_certified_at: null,
  admin_certified_by_name: null,
  admin_private_at: null,
  admin_private_by_name: null,
  city: 'Lomé',
  kyc_status: 'approved',
  product_count: 3,
  paid_certification_active: true,
  certification_expires_at: '2027-01-15T00:00:00.000Z',
  created_at: '2026-12-25T10:00:00.000Z',
  updated_at: '2026-12-25T10:00:00.000Z',
};
const product = {
  id: 'product-1',
  name: 'Panier de mangues',
  shop_id: 'shop-1',
  owner_id: 'seller-1',
  status: 'published',
};

function createHarness({ sellerVerified = true } = {}) {
  const permissions = [];
  const calls = [];
  const storedShop = structuredClone(shop);
  const storedProduct = structuredClone(product);
  const pushes = [];
  const query = async (sql, params = []) => {
    calls.push({ sql, params });
    if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [], rowCount: 1 };
    if (sql.includes('SELECT count(*)::int AS total FROM teko_shops')) return { rows: [{ total: 1 }], rowCount: 1 };
    if (sql.includes('SELECT s.id, s.status, s.owner_id, u.profile')) {
      return {
        rows: [{
          id: storedShop.id,
          status: storedShop.status,
          owner_id: storedShop.owner_id,
          profile: { kycStatus: sellerVerified ? 'approved' : 'pending' },
          has_approved_kyc: sellerVerified,
        }],
        rowCount: 1,
      };
    }
    if (sql.startsWith('UPDATE teko_shops SET')) {
      const nameIndex = sql.match(/\bname = \$(\d+)/)?.[1];
      if (nameIndex) storedShop.name = params[Number(nameIndex) - 1];
      const descriptionIndex = sql.match(/jsonb_build_object\('description', \$(\d+)\)/)?.[1];
      if (descriptionIndex) storedShop.data.description = params[Number(descriptionIndex) - 1];
      const visibilityIndex = sql.match(/\bvisibility = \$(\d+)/)?.[1];
      if (visibilityIndex) storedShop.visibility = params[Number(visibilityIndex) - 1];
      if (sql.includes('admin_private_at = now()')) {
        storedShop.admin_private_at = '2026-12-30T10:00:00.000Z';
        storedShop.admin_private_by_name = admin.full_name;
      } else if (sql.includes('admin_private_at = NULL')) {
        storedShop.admin_private_at = null;
        storedShop.admin_private_by_name = null;
      }
      if (sql.includes('admin_certified_at = now()')) {
        storedShop.admin_certified_at = '2026-12-30T10:00:00.000Z';
        storedShop.admin_certified_by_name = admin.full_name;
      } else if (sql.includes('admin_certified_at = NULL')) {
        storedShop.admin_certified_at = null;
        storedShop.admin_certified_by_name = null;
      }
      storedShop.updated_at = '2026-12-30T10:00:00.000Z';
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('FROM teko_shops s') && sql.includes('WHERE s.id = $1')) {
      return { rows: [structuredClone(storedShop)], rowCount: 1 };
    }
    if (sql.includes('FROM teko_shops s JOIN teko_users u')) {
      return { rows: [structuredClone(storedShop)], rowCount: 1 };
    }
    if (sql.includes('SELECT id, name, shop_id, owner_id, status') && sql.includes('FROM teko_products')) {
      return { rows: [structuredClone(storedProduct)], rowCount: 1 };
    }
    if (sql.includes("UPDATE teko_products SET status = 'removed'")) {
      storedProduct.status = 'removed';
      return { rows: [{ id: storedProduct.id, status: 'removed', updated_at: '2026-12-30T10:00:00.000Z' }], rowCount: 1 };
    }
    if (sql.startsWith('DELETE FROM teko_cart_items') || sql.startsWith('DELETE FROM teko_favorites')) {
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('INSERT INTO teko_notifications') || sql.includes('INSERT INTO teko_audit_events')) {
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('INSERT INTO teko_telegram_outbox')) {
      return { rows: [{ id: 'outbox-1' }], rowCount: 1 };
    }
    throw new Error(`Unexpected query: ${sql}`);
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
    readJson: async (req) => req.body,
    fail(status, code, message) {
      return Object.assign(new Error(message), { status, code });
    },
    sendJson(res, statusCode, body) {
      res.statusCode = statusCode;
      res.body = body;
      return body;
    },
    dispatchPushNotification(userId, notification) {
      pushes.push({ userId, notification });
    },
  });
  return {
    permissions,
    calls,
    pushes,
    async run(path, method = 'GET', body) {
      const req = { method, body };
      const res = {};
      await handler(req, res, new URL(`https://api.example.test${path}`), path.split('?')[0], admin);
      return res;
    },
  };
}

test('administrator shop list shows owner, private contacts, and separate certification states', async () => {
  const harness = createHarness();
  const response = await harness.run('/v1/admin/shops');

  assert.equal(harness.permissions[0], 'shops.read');
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.items[0].ownerEmail, 'seller@example.test');
  assert.equal(response.body.items[0].description, 'Produits locaux');
  assert.equal(response.body.items[0].contactSummary,
    'Téléphone : +22890000000 · E-mail : boutique@example.test · WhatsApp : +22890123456 · Instagram : @boutique');
  assert.equal(response.body.items[0].adminCertified, false);
  assert.equal(response.body.items[0].paidCertificationActive, true);
  assert.match(harness.calls.find(({ sql }) => sql.includes('SELECT s.id, s.name') && sql.includes('FROM teko_shops s JOIN teko_users u')).sql, /s\.data/);
});

test('administrator can inspect a shop detail with read permission', async () => {
  const harness = createHarness();
  const response = await harness.run('/v1/admin/shops/shop-1');

  assert.deepEqual(harness.permissions, ['shops.read']);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.id, 'shop-1');
  assert.equal(response.body.ownerName, 'Vendeuse TEKO');
  assert.equal(response.body.adminPrivate, false);
});

test('administrator updates profile, locks privacy, and grants manual certification separately', async () => {
  const harness = createHarness();
  const response = await harness.run('/v1/admin/shops/shop-1', 'PATCH', {
    name: 'Boutique des Mangues',
    description: 'Fruits de saison',
    visibility: 'private',
    adminCertified: true,
    note: 'Documents de confiance vérifiés',
  });

  assert.deepEqual(harness.permissions, ['shops.manage']);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.name, 'Boutique des Mangues');
  assert.equal(response.body.description, 'Fruits de saison');
  assert.equal(response.body.visibility, 'private');
  assert.equal(response.body.adminPrivate, true);
  assert.equal(response.body.adminPrivateByName, 'Admin TEKO');
  assert.equal(response.body.adminCertified, true);
  assert.equal(response.body.adminCertifiedByName, 'Admin TEKO');
  assert.equal(response.body.paidCertificationActive, true);
  assert.equal(harness.calls.filter(({ sql }) => sql.includes('INSERT INTO teko_audit_events')).length, 3);
});

test('manual certification requires approved seller verification', async () => {
  const harness = createHarness({ sellerVerified: false });
  await assert.rejects(
    harness.run('/v1/admin/shops/shop-1', 'PATCH', {
      adminCertified: true,
      note: 'Certification approuvée par TEKO',
    }),
    { code: 'KYC_REQUIRED' },
  );
});

test('administrator product removal soft-removes catalog item and clears active cart references', async () => {
  const harness = createHarness();
  const response = await harness.run('/v1/admin/products/product-1/remove', 'POST', {
    note: 'Produit non conforme aux règles',
  });

  assert.deepEqual(harness.permissions, ['products.manage']);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    id: 'product-1',
    status: 'removed',
    updatedAt: '2026-12-30T10:00:00.000Z',
  });
  assert.ok(harness.calls.some(({ sql }) => sql.startsWith('DELETE FROM teko_cart_items')));
  assert.ok(harness.calls.some(({ sql }) => sql.startsWith('DELETE FROM teko_favorites')));
  assert.ok(harness.calls.some(({ sql }) => sql.includes('INSERT INTO teko_notifications')));
  assert.ok(harness.calls.some(({ sql, params }) => sql.includes('INSERT INTO teko_audit_events') && params.includes('product_removed')));
  assert.equal(harness.pushes[0].userId, 'seller-1');
});
