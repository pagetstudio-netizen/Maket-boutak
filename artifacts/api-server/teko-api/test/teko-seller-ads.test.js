'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {
  getDefaultSellerAdsConfig,
  normalizeSellerAdsConfig,
  normalizeSellerAdTarget,
  resolveSellerAdQuote,
} = require('../teko-seller-ads');

test('seller ad prices default to the existing three campaign durations', () => {
  assert.deepEqual(getDefaultSellerAdsConfig(), {
    configurationVersion: 1,
    plans: [
      { days: 3, priceXof: 2000 },
      { days: 7, priceXof: 4000 },
      { days: 14, priceXof: 7000 },
    ],
  });
});

test('admin pricing accepts only positive prices for each supported duration', () => {
  assert.deepEqual(normalizeSellerAdsConfig({
    plans: [
      { days: 14, priceXof: 13000 },
      { days: 3, priceXof: 2500 },
      { days: 7, priceXof: 5500 },
    ],
  }, { nextVersion: 4 }), {
    configurationVersion: 4,
    plans: [
      { days: 3, priceXof: 2500 },
      { days: 7, priceXof: 5500 },
      { days: 14, priceXof: 13000 },
    ],
  });

  assert.throws(() => normalizeSellerAdsConfig({
    plans: [{ days: 3, priceXof: 0 }, { days: 7, priceXof: 4000 }, { days: 14, priceXof: 7000 }],
  }), { status: 400, code: 'INVALID_SELLER_ADS_CONFIG' });
  assert.throws(() => normalizeSellerAdsConfig({
    plans: [{ days: 3, priceXof: 2000 }, { days: 7, priceXof: 4000 }],
  }), { status: 400, code: 'INVALID_SELLER_ADS_CONFIG' });
});

test('seller quote is taken from the current administrator price and rejects stale amounts', () => {
  const config = getDefaultSellerAdsConfig();
  assert.deepEqual(resolveSellerAdQuote(config, 7, 4000), { days: 7, priceXof: 4000 });
  assert.throws(() => resolveSellerAdQuote(config, 7, 4100), {
    status: 409,
    code: 'AD_PRICE_CHANGED',
  });
  assert.throws(() => resolveSellerAdQuote(config, 5, 4000), {
    status: 400,
    code: 'INVALID_AD_CAMPAIGN',
  });
});

test('seller advertising target distinguishes product campaigns from complete shop campaigns', () => {
  assert.deepEqual(normalizeSellerAdTarget({ productId: 'product-1', shopId: 'shop-1' }), {
    targetType: 'product',
    productId: 'product-1',
    shopId: 'shop-1',
  });
  assert.deepEqual(normalizeSellerAdTarget({ targetType: 'shop', shopId: 'shop-1' }), {
    targetType: 'shop',
    productId: null,
    shopId: 'shop-1',
  });
  assert.throws(() => normalizeSellerAdTarget({ targetType: 'shop' }), { code: 'INVALID_AD_CAMPAIGN' });
  assert.throws(() => normalizeSellerAdTarget({ targetType: 'product' }), { code: 'INVALID_AD_CAMPAIGN' });
  assert.throws(() => normalizeSellerAdTarget({ targetType: 'category', productId: 'product-1' }), { code: 'INVALID_AD_CAMPAIGN' });
});

test('seller ads validate three public shop products and persist shop campaigns without a product foreign key', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
  const schema = fs.readFileSync(path.join(__dirname, '..', 'teko-api-schema.sql'), 'utf8');
  const routeStart = server.indexOf("if (route === '/v1/seller/ads' && req.method === 'POST')");
  const routeEnd = server.indexOf('const sellerAdStop = route.match', routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = server.slice(routeStart, routeEnd);
  assert.match(route, /s\.owner_id = \$2 AND s\.status = 'published' AND s\.visibility <> 'private'/);
  assert.match(route, /published_product_count\) < 3/);
  assert.match(route, /INSERT INTO teko_ads \(id, shop_id, owner_id, product_id, status, data\)/);
  assert.match(route, /targetType,\s*name: campaignName/);
  assert.match(schema, /ALTER TABLE teko_ads ALTER COLUMN product_id DROP NOT NULL/);
});
