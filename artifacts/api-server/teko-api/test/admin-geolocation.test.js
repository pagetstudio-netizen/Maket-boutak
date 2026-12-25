const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { isTogoRequest } = require('../teko-security');

test('admin geolocation trusts only the configured proxy country header and fails closed', () => {
  const previousTrustedProxyIps = process.env.TRUSTED_PROXY_IPS;
  process.env.TRUSTED_PROXY_IPS = '127.0.0.1';
  const request = (country, remoteAddress = '127.0.0.1') => ({
    headers: country ? { 'cf-ipcountry': country } : {},
    socket: { remoteAddress },
  });

  try {
    assert.equal(isTogoRequest(request('TG')), true);
    assert.equal(isTogoRequest(request('tg')), true);
    assert.equal(isTogoRequest(request('BJ')), false);
    assert.equal(isTogoRequest(request(undefined)), false);
    assert.equal(isTogoRequest(request('TG', '203.0.113.10')), false);
  } finally {
    if (previousTrustedProxyIps === undefined) delete process.env.TRUSTED_PROXY_IPS;
    else process.env.TRUSTED_PROXY_IPS = previousTrustedProxyIps;
  }
});

test('the country gate protects admin pages, assets, and API routes without blocking client routes', async () => {
  const server = await readFile(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
  const assetStart = server.indexOf('async function serveAdminPanelAsset');
  const assetEnd = server.indexOf('async function serveAdminPanelPage', assetStart);
  const pageEnd = server.indexOf('function matchesConfiguredAdminCredentials');
  assert.ok(assetStart >= 0 && assetEnd > assetStart && pageEnd > assetEnd);
  assert.match(server.slice(assetStart, assetEnd), /!isTogoRequest\(req\)/);
  assert.match(server.slice(assetEnd, pageEnd), /if \(!isTogoRequest\(req\)\)/);
  assert.match(
    server,
    /const adminSurfaceRequest = route\.startsWith\('\/v1\/admin\/'\)[\s\S]*?route\.startsWith\(`\$\{adminProxyPrefix\}\/`\);[\s\S]*?if \(adminSurfaceRequest && !isTogoRequest\(req\)\) \{\s*return sendJson\(res, 404, \{ error: 'NOT_FOUND' \}\);/,
  );
  assert.doesNotMatch(server, /route\.startsWith\('\/v1\/'\) && !isTogoRequest\(req\)/);
  assert.match(server, /<p>Une erreur est survenue\.<\/p>/);
});
