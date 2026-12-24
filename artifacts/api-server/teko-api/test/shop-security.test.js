'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { sanitizeSellerShopDataPatch, sanitizeStoredShopData } = require('../teko-shop-data');

const serverSource = readFileSync(require.resolve('../teko-api-server.js'), 'utf8');

test('seller shop patches keep editable fields and reject trust and billing fields', () => {
  assert.deepEqual(sanitizeSellerShopDataPatch({
    name: 'Boutique Demo',
    description: 'Mode locale',
    city: 'Lomé',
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
    social: { instagram: '@demo' },
  });
});

test('shop patch sanitizer removes prototype keys at every nested level', () => {
  const submitted = JSON.parse('{"description":"Boutique","social":{"instagram":"@demo","__proto__":{"admin":true}},"constructor":{"prototype":{"role":"Admin"}}}');
  assert.deepEqual(sanitizeSellerShopDataPatch(submitted), {
    description: 'Boutique',
    social: { instagram: '@demo' },
  });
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
  assert.doesNotMatch(shopPatchRoute, /SHOP_REVIEW_REQUIRED/);
});
