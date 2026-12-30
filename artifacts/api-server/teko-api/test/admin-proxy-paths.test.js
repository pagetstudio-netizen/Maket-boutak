const test = require('node:test');
const assert = require('node:assert/strict');
const { mapAdminProxyRoute } = require('../teko-admin-proxy-paths');

test('KYC list route reaches the seller KYC endpoint', () => {
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/kyc'),
    '/v1/admin/seller-kyc',
  );
});

test('KYC review and private-file routes reach the seller KYC endpoints', () => {
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/kyc/submission-123'),
    '/v1/admin/seller-kyc/submission-123',
  );
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/kyc/submission-123/review'),
    '/v1/admin/seller-kyc/submission-123/review',
  );
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/kyc/submission-123/files/documentFront'),
    '/v1/admin/seller-kyc/submission-123/files/documentFront',
  );
});

test('other admin proxy routes keep their existing upstream path', () => {
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/reports'),
    '/v1/admin/reports',
  );
});

test('shop detail and product removal routes reach the protected admin API paths', () => {
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/shops/shop-123'),
    '/v1/admin/shops/shop-123',
  );
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/products/product-123/remove'),
    '/v1/admin/products/product-123/remove',
  );
});

test('transaction list, details, and provider reconciliation stay inside the admin API', () => {
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/transactions'),
    '/v1/admin/transactions',
  );
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/transactions/payment-123'),
    '/v1/admin/transactions/payment-123',
  );
  assert.equal(
    mapAdminProxyRoute('/api/admin-proxy/transactions/withdrawal-123/verify'),
    '/v1/admin/transactions/withdrawal-123/verify',
  );
});
