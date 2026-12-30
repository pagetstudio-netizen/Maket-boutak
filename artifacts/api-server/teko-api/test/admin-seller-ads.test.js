'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const updatedAt = '2026-12-17T10:00:00.000Z';

function createHarness({ targetType = 'product' } = {}) {
  const calls = [];
  const permissions = [];
  let stored = null;
  let transactionSnapshot = null;
  const query = async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql === 'BEGIN') {
      transactionSnapshot = stored ? JSON.parse(JSON.stringify(stored)) : null;
      return { rows: [], rowCount: 1 };
    }
    if (sql === 'ROLLBACK') {
      stored = transactionSnapshot;
      return { rows: [], rowCount: 1 };
    }
    if (sql === 'COMMIT') {
      transactionSnapshot = null;
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SELECT setting_value, updated_at, updated_by_name')) {
      return {
        rows: stored ? [{ setting_value: stored, updated_at: updatedAt, updated_by_name: 'Admin TEKO' }] : [],
      };
    }
    if (sql.includes("VALUES ('seller_ads_config', $1::jsonb, now()") && sql.includes('RETURNING setting_value')) {
      stored = JSON.parse(params[0]);
      return { rows: [{ setting_value: stored, updated_at: updatedAt, updated_by_name: params[2] }] };
    }
    if (sql.includes("VALUES ('seller_ads_config', $1::jsonb)") && !sql.includes('RETURNING setting_value')) {
      if (!stored) stored = JSON.parse(params[0]);
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SELECT count(*)::int AS total') && sql.includes('FROM teko_ads a')) {
      return { rows: [{ total: 1 }] };
    }
    if (sql.includes('FROM teko_ads a') && sql.includes('ORDER BY CASE WHEN')) {
      return {
        rows: [{
          id: 'ad-1', owner_id: 'seller-1', owner_name: 'Vendeur TEKO', owner_email: 'seller@example.test',
          shop_id: 'shop-1', shop_name: 'Boutique TEKO',
          product_id: targetType === 'shop' ? null : 'product-1',
          product_name: targetType === 'shop' ? 'Boutique entière' : 'Produit',
          target_type: targetType,
          status: 'pending_payment', data: { days: 7, price: 4000, paymentStatus: 'pending_manual_review' },
          starts_at: null, ends_at: null, created_at: updatedAt, updated_at: updatedAt,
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
    ensureAdmin(_user, permission) { permissions.push(permission); },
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
    get stored() { return stored; },
    async run(method, route, body) {
      const req = { method, body };
      const res = {};
      const url = new URL(`https://api.pagetstudio-back.top${route}`);
      await handler(req, res, url, url.pathname, admin);
      return res;
    },
  };
}

test('admin can read pricing and pending campaigns from the real API data', async () => {
  const harness = createHarness();
  const pricing = await harness.run('GET', '/v1/admin/seller-ads/pricing');
  assert.equal(pricing.statusCode, 200);
  assert.deepEqual(pricing.body.config.plans.map((plan) => plan.priceXof), [2000, 4000, 7000]);

  const ads = await harness.run('GET', '/v1/admin/seller-ads?status=pending_payment');
  assert.equal(ads.statusCode, 200);
  assert.equal(ads.body.items[0].ownerName, 'Vendeur TEKO');
  assert.equal(ads.body.items[0].targetType, 'product');
  assert.equal(ads.body.items[0].priceXof, 4000);
  assert.equal(ads.body.items[0].durationDays, 7);
  assert.deepEqual(harness.permissions, ['finance.read', 'finance.read']);
});

test('admin can review complete-shop campaigns without a product row', async () => {
  const harness = createHarness({ targetType: 'shop' });
  const ads = await harness.run('GET', '/v1/admin/seller-ads?status=pending_payment');
  assert.equal(ads.statusCode, 200);
  assert.equal(ads.body.items[0].targetType, 'shop');
  assert.equal(ads.body.items[0].productId, null);
  assert.equal(ads.body.items[0].productName, 'Boutique entière');
  assert.ok(harness.calls.some(({ sql }) => sql.includes('LEFT JOIN teko_products')));
});

test('admin price updates are versioned, audited, and stored in runtime settings', async () => {
  const harness = createHarness();
  const response = await harness.run('PUT', '/v1/admin/seller-ads/pricing', {
    config: {
      plans: [
        { days: 3, priceXof: 3000 },
        { days: 7, priceXof: 6000 },
        { days: 14, priceXof: 10000 },
      ],
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.config.configurationVersion, 2);
  assert.deepEqual(response.body.config.plans.map((plan) => plan.priceXof), [3000, 6000, 10000]);
  assert.deepEqual(harness.stored, response.body.config);
  assert.ok(harness.calls.some(({ sql }) => sql.includes('INSERT INTO teko_audit_events')));
  assert.ok(harness.calls.some(({ sql }) => sql.includes('INSERT INTO teko_telegram_outbox')));
  assert.ok(harness.calls.some(({ sql }) => sql === 'COMMIT'));
  assert.deepEqual(harness.permissions, ['finance.manage']);
});

test('invalid seller ad prices roll back without changing the stored setting', async () => {
  const harness = createHarness();
  await assert.rejects(harness.run('PUT', '/v1/admin/seller-ads/pricing', {
    config: {
      plans: [
        { days: 3, priceXof: 3000 },
        { days: 7, priceXof: 0 },
        { days: 14, priceXof: 10000 },
      ],
    },
  }), { status: 400, code: 'INVALID_SELLER_ADS_CONFIG' });
  assert.equal(harness.stored, null);
  assert.ok(harness.calls.some(({ sql }) => sql === 'ROLLBACK'));
});
