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
