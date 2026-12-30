'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const {
  adminShopContactSummary,
  sanitizeSellerShopDataPatch,
  sanitizeShopDataForNonAdmin,
  sanitizeStoredShopData,
} = require('../teko-shop-data');

const serverSource = readFileSync(require.resolve('../teko-api-server.js'), 'utf8');
const adminRoutesSource = readFileSync(require.resolve('../teko-admin-routes.js'), 'utf8');

test('seller shop patches keep storefront fields but reject private contacts and trust fields', () => {
  assert.deepEqual(sanitizeSellerShopDataPatch({
    name: 'Boutique Demo',
    description: 'Mode locale',
    city: 'Lomé',
    phone: '+22890000000',
    email: 'boutique@example.test',
    whatsapp: '+22890000000',
    social: { instagram: '@demo' },
    verified: true,
    certified: true,
    isVerified: true,
    featured: true,
    badge: 'verified',
    plan: 'premium',
    rating: 5,
    commissionRate: 0,
    kycStatus: 'approved',
    status: 'published',
    visibility: 'public',
  }), {
    name: 'Boutique Demo',
    description: 'Mode locale',
    city: 'Lomé',
  });
});

test('shop patch sanitizer removes prototype keys at every nested level', () => {
  const submitted = JSON.parse('{"description":"Boutique","social":{"instagram":"@demo","__proto__":{"admin":true}},"constructor":{"prototype":{"role":"Admin"}}}');
  assert.deepEqual(sanitizeSellerShopDataPatch(submitted), {
    description: 'Boutique',
  });
});

test('stored contacts remain available to administrators but are absent from non-admin shop data', () => {
  const stored = {
    description: 'Boutique',
    phone: '+22890000000',
    email: 'boutique@example.test',
    whatsapp: '+22890123456',
    social: {
      facebook: 'https://facebook.com/demo',
      instagram: '@demo',
      tiktok: 'https://tiktok.com/@demo',
      youtube: 'https://youtube.com/@demo',
    },
  };

  assert.deepEqual(sanitizeStoredShopData(stored), stored);
  assert.deepEqual(sanitizeShopDataForNonAdmin(stored), { description: 'Boutique' });
  assert.equal(
    adminShopContactSummary(stored),
    'Téléphone : +22890000000 · E-mail : boutique@example.test · WhatsApp : +22890123456 · Facebook : https://facebook.com/demo · Instagram : @demo · TikTok : https://tiktok.com/@demo · YouTube : https://youtube.com/@demo',
  );
});

test('stored shop output removes previously persisted trust flags', () => {
  assert.deepEqual(sanitizeStoredShopData({
    description: 'Boutique',
    verified: true,
    certified: true,
    isVerified: true,
    featured: true,
    badge: 'official',
    plan: 'premium',
    rating: 5,
    commissionRate: 0,
    cert: true,
    certificationExpiresAt: '2099-01-01',
    kycStatus: 'approved',
  }), { description: 'Boutique' });
});

test('shop create and update routes sanitize seller-controlled data before persistence', () => {
  assert.match(serverSource, /sanitizeSellerShopDataPatch\(sourceData\)/);
  assert.match(serverSource, /sanitizeSellerShopDataPatch\(sourcePatch\)/);
  assert.match(serverSource, /\.\.\.sanitizeStoredShopData\(currentData\)/);
  assert.doesNotMatch(serverSource, /\.\.\.currentData,\s*\.\.\.patch/);
  assert.match(serverSource, /sanitizeShopDataForNonAdmin\(row\.data \|\| \{\}\)/);
});

test('private contact summary is available only through administrator shop records', () => {
  assert.match(adminRoutesSource, /function adminShopRecord\(row\)[\s\S]*contactSummary: adminShopContactSummary\(row\.data\)/);
  assert.match(adminRoutesSource, /if \(req\.method === 'GET' && shopDetailMatch\)[\s\S]*ensureAdmin\(user, 'shops\.read'\)/);
  assert.match(adminRoutesSource, /route === '\/v1\/admin\/shops'\)[\s\S]*ensureAdmin\(user, 'shops\.read'\)/);
  assert.match(serverSource, /sanitizeShopDataForNonAdmin\(row\.data \|\| \{\}\)/);
});

test('shop approval gates use KYC records or the server-controlled account profile', () => {
  assert.match(serverSource, /async function sellerHasApprovedKyc/);
  assert.doesNotMatch(serverSource, /shop_data\?\.kycStatus === 'approved'/);
  assert.doesNotMatch(serverSource, /s\.data->>'kycStatus' = 'approved'/);
});

test('seller can self-publish a draft shop after approved KYC without admin review', () => {
  const patchStart = serverSource.indexOf("if (shopMatch && ['PATCH', 'PUT'].includes(req.method))");
  const patchEnd = serverSource.indexOf("if (shopMatch && req.method === 'DELETE')", patchStart);
  const shopPatchRoute = serverSource.slice(patchStart, patchEnd);
  assert.match(shopPatchRoute, /if \(visibility === 'public'\)/);
  assert.match(shopPatchRoute, /if \(\['paused', 'rejected'\]\.includes\(status\)\)/);
  assert.match(shopPatchRoute, /sellerHasApprovedKyc\(pool, user\.id, user\.profile\)/);
  assert.match(shopPatchRoute, /status = 'published'/);
  assert.match(shopPatchRoute, /row\.admin_private_at != null/);
  assert.match(shopPatchRoute, /SHOP_PRIVATE_BY_ADMIN/);
  assert.doesNotMatch(shopPatchRoute, /SHOP_REVIEW_REQUIRED/);
});

test('manual shop certification is public trust metadata and admin visibility locks can be lifted only by admin', () => {
  assert.match(serverSource, /row\.active_certification === true \|\| row\.admin_certified_at != null/);
  assert.match(adminRoutesSource, /admin_certified_at = NULL/);
  assert.match(adminRoutesSource, /admin_certified_by = NULL/);
  assert.match(adminRoutesSource, /admin_private_at = NULL/);
  assert.match(adminRoutesSource, /admin_private_by = NULL/);
});
