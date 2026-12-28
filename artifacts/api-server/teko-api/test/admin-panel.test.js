const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  getConfiguredAdminPanel,
  isAdminPanelPagePath,
  matchesConfiguredAdminRequest,
  resolveAdminAssetPath,
} = require('../teko-admin-panel');

test('requires an HTTPS secret URL without credentials or query data', () => {
  assert.equal(getConfiguredAdminPanel('http://admin.example.test/hidden'), null);
  assert.equal(getConfiguredAdminPanel('https://user:pass@admin.example.test/hidden'), null);
  assert.equal(getConfiguredAdminPanel('https://admin.example.test/hidden?x=1'), null);
  assert.equal(getConfiguredAdminPanel('https://admin.example.test/'), null);
  assert.equal(getConfiguredAdminPanel('https://admin.example.test/login'), null);
});

test('derives a private base path and login route without exposing configuration', () => {
  assert.deepEqual(getConfiguredAdminPanel('https://admin.example.test/a-long-private-route/login'), {
    origin: 'https://admin.example.test',
    host: 'admin.example.test',
    loginPath: '/a-long-private-route/login',
    basePath: '/a-long-private-route',
  });
  assert.deepEqual(getConfiguredAdminPanel('https://admin.example.test/a-long-private-route'), {
    origin: 'https://admin.example.test',
    host: 'admin.example.test',
    loginPath: '/a-long-private-route/login',
    basePath: '/a-long-private-route',
  });
});

test('the new admin host keeps the console off the domain root', () => {
  const panel = getConfiguredAdminPanel('https://back.pagetstudio-back.top/private-test/login');

  assert.equal(panel.origin, 'https://back.pagetstudio-back.top');
  assert.equal(isAdminPanelPagePath('/', panel), false);
  assert.equal(isAdminPanelPagePath('/login', panel), false);
  assert.equal(isAdminPanelPagePath('/private-test/login', panel), true);
  assert.equal(isAdminPanelPagePath('/private-test/not-a-console-page', panel), false);
});

test('serves only the configured host and secret path family', () => {
  const panel = getConfiguredAdminPanel('https://admin.example.test/a-long-private-route/login');
  assert.equal(isAdminPanelPagePath('/a-long-private-route/login', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/finance', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/transactions', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/platform-controls', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/seller-ads', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/sharing', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/payments', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/referral-wallets', panel), true);
  assert.equal(isAdminPanelPagePath('/a-long-private-route/unknown', panel), false);
  assert.equal(isAdminPanelPagePath('/admin', panel), false);
  assert.equal(isAdminPanelPagePath('/admin/login', panel), false);

  const allowed = matchesConfiguredAdminRequest(
    { headers: { host: 'admin.example.test', referer: 'https://admin.example.test/a-long-private-route/login' } },
    panel,
    { requireLoginPath: true },
  );
  const panelAccess = matchesConfiguredAdminRequest(
    {
      headers: {
        host: 'admin.example.test',
        origin: 'https://admin.example.test',
        referer: 'https://admin.example.test/a-long-private-route/finance',
      },
    },
    panel,
    { requirePanelPath: true },
  );
  const wrongHost = matchesConfiguredAdminRequest(
    { headers: { host: 'api.example.test', referer: 'https://admin.example.test/a-long-private-route/login' } },
    panel,
    { requireLoginPath: true },
  );
  const wrongPath = matchesConfiguredAdminRequest(
    { headers: { host: 'admin.example.test', referer: 'https://admin.example.test/admin/login' } },
    panel,
    { requireLoginPath: true },
  );
  assert.equal(allowed, true);
  assert.equal(panelAccess, true);
  assert.equal(wrongHost, false);
  assert.equal(wrongPath, false);
});

test('resolves only built asset files and rejects traversal', () => {
  assert.equal(
    resolveAdminAssetPath('/__teko-admin-assets__/assets/app.js'),
    path.join(__dirname, '..', '.teko-admin-build', 'assets', 'app.js'),
  );
  assert.equal(
    resolveAdminAssetPath('/__teko-admin-assets__/favicon.svg'),
    path.join(__dirname, '..', '.teko-admin-build', 'favicon.svg'),
  );
  assert.equal(resolveAdminAssetPath('/__teko-admin-assets__/index.html'), null);
  assert.equal(resolveAdminAssetPath('/__teko-admin-assets__/assets/%2e%2e/index.html'), null);
});
