'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  customAdminPermissionForRoute,
  hasCustomAdminPermission,
  normalizeCustomAdminPermissions,
} = require('../teko-admin-permissions');

test('custom section rights separate KYC from refunds and imply read when managing', () => {
  const permissions = normalizeCustomAdminPermissions(['kyc.manage', 'refunds.read']);

  assert.deepEqual(permissions, [
    'admin.read',
    'kyc.manage',
    'kyc.read',
    'refunds.read',
  ]);
  assert.equal(hasCustomAdminPermission(permissions, 'kyc.read'), true);
  assert.equal(hasCustomAdminPermission(permissions, 'refunds.manage'), false);
});

test('custom access is resolved from the requested API section and HTTP method', () => {
  assert.equal(customAdminPermissionForRoute('/v1/admin/kyc', 'GET'), 'kyc.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/seller-kyc/submission-1', 'GET', 'kyc.manage'), 'kyc.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/seller-kyc/submission-1/files/documentFront', 'GET', 'kyc.manage'), 'kyc.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/kyc/submission-1', 'POST'), 'kyc.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/shops', 'GET'), 'shops.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/shops/shop-1', 'GET'), 'shops.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/shops/shop-1', 'PATCH'), 'shops.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/products', 'GET'), 'products.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/products/product-1/remove', 'POST'), 'products.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/refunds', 'GET'), 'refunds.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/refunds/order-1/payout', 'POST'), 'refunds.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/transactions', 'GET'), 'finance.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/transactions/payment-1/verify', 'POST'), 'finance.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/dashboard/commission-settings', 'PUT'), 'finance.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/dashboard/reset', 'POST'), 'finance.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/ads/ad-1/activate', 'POST', 'finance.manage'), 'seller_ads.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/users/user-1/referral-wallet', 'PATCH', 'referral_wallets.manage'), 'referral_wallets.manage');
  assert.equal(customAdminPermissionForRoute('/v1/admin/auth/me', 'GET'), 'admin.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/referral-wallets', 'GET', 'referral_wallets.manage'), 'referral_wallets.read');
  assert.equal(customAdminPermissionForRoute('/v1/admin/admins', 'GET'), null);
  assert.equal(customAdminPermissionForRoute('/v1/admin/unmapped-route', 'GET'), null);
  assert.equal(customAdminPermissionForRoute('/v1/admin/audit', 'POST'), null);
});

test('custom permissions reject administrator-management and unknown grants', () => {
  assert.equal(normalizeCustomAdminPermissions(['admins.manage']), null);
  assert.equal(normalizeCustomAdminPermissions(['*']), null);
  assert.equal(normalizeCustomAdminPermissions(['kyc.read', 'unknown.manage']), null);
  assert.equal(normalizeCustomAdminPermissions([]), null);
});
