const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SHARE_CONFIG,
  buildAndroidAssetLinks,
  buildAppleAppSiteAssociation,
  handleShareHttpRequest,
  invalidateShareConfigCache,
  publicShopFromRow,
  renderSharePage,
  validateShareConfig,
} = require('../teko-share');

test('share configuration accepts store links and normalizes Android fingerprints', () => {
  const config = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    enabled: true,
    googlePlayUrl: 'https://play.google.com/store/apps/details?id=tg.teko.app',
    appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789',
    androidSha256CertFingerprint: 'ab'.repeat(32),
    iosTeamId: 'ABCDEFGHIJ',
  });
  assert.equal(config.androidSha256CertFingerprint, 'AB:'.repeat(31) + 'AB');
  assert.equal(config.shareDomain, 'share.myteko.africa');
});

test('legacy share.myteko.me configuration is normalized to the official .africa domain', () => {
  const config = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    enabled: true,
    shareDomain: 'share.myteko.me',
    googlePlayUrl: 'https://play.google.com/store/apps/details?id=tg.teko.app',
    appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789',
    androidSha256CertFingerprint: 'ab'.repeat(32),
    iosTeamId: 'ABCDEFGHIJ',
  });
  assert.equal(config.shareDomain, 'share.myteko.africa');
});

test('share configuration rejects non-store links and incomplete enabled setup', () => {
  assert.throws(() => validateShareConfig({ googlePlayUrl: 'https://evil.example/store' }), { code: 'INVALID_GOOGLE_PLAY_URL' });
  assert.throws(() => validateShareConfig({ ...DEFAULT_SHARE_CONFIG, enabled: true }), { code: 'SHARE_SETUP_INCOMPLETE' });
});

test('Android App Links and iOS Universal Links use configured app identities', () => {
  const config = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    androidSha256CertFingerprint: 'CD'.repeat(32),
    iosTeamId: 'ABCDEFGHIJ',
  });
  assert.deepEqual(buildAndroidAssetLinks(config)[0], {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'tg.teko.app',
      sha256_cert_fingerprints: [`CD:${'CD:'.repeat(30)}CD`],
    },
  });
  assert.equal(buildAppleAppSiteAssociation(config).applinks.details[0].appID, 'ABCDEFGHIJ.tg.teko.app');
  assert.deepEqual(buildAppleAppSiteAssociation(config).applinks.details[0].components, [
    { '/': '/boutique/*', comment: 'Ouvrir une boutique TEKO partagée' },
  ]);
});

test('public share payload excludes private fields and rejects unsafe image URLs', () => {
  const shop = publicShopFromRow({
    id: 'shop-123',
    name: 'Boutique Démo',
    city: 'Lomé',
    data: {
      description: 'Description publique',
      logo: { uri: 'javascript:alert(1)' },
      banner: 'https://cdn.example.test/banner.jpg',
      phone: '+22800000000',
      ownerEmail: 'private@example.test',
    },
  });
  assert.equal(shop.logoUrl, '');
  assert.equal(shop.imageUrl, 'https://cdn.example.test/banner.jpg');
  assert.equal('phone' in shop, false);
  assert.equal('ownerEmail' in shop, false);
});

test('share page includes accessible shop details, store routes, and re-open guidance', () => {
  const config = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    googlePlayUrl: 'https://play.google.com/store/apps/details?id=tg.teko.app',
    appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789',
  });
  const html = renderSharePage({
    id: 'shop-123',
    name: 'Boutique & <TEKO>',
    description: 'Produits de qualité',
    city: 'Lomé',
    logoUrl: '',
    imageUrl: '',
    certified: true,
  }, config);
  assert.match(html, /Boutique &amp; &lt;TEKO&gt;/);
  assert.match(html, /teko:\/\/boutique\/shop-123\?source=share/);
  assert.match(html, /installer\/android\/shop-123/);
  assert.match(html, /installer\/ios\/shop-123/);
  assert.match(html, /ouvrez de nouveau le lien/);
});

test('share hostname serves only published public shops and increments landing clicks', async () => {
  invalidateShareConfigCache();
  const configured = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    enabled: true,
    googlePlayUrl: 'https://play.google.com/store/apps/details?id=tg.teko.app',
    appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789',
    androidSha256CertFingerprint: '12'.repeat(32),
    iosTeamId: 'ABCDEFGHIJ',
  });
  const queries = [];
  const pool = {
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SELECT setting_value')) return { rowCount: 1, rows: [{ setting_value: configured }] };
      if (sql.includes('SELECT id, name, city, data')) {
        assert.match(sql, /status = 'published' AND visibility = 'public'/);
        return {
          rowCount: 1,
          rows: [{
            id: 'shop-123',
            name: 'Boutique & TEKO',
            city: 'Lomé',
            data: { description: 'Sélection locale', logo: 'https://cdn.example.test/logo.jpg' },
          }],
        };
      }
      if (sql.includes('INSERT INTO teko_share_stats_daily')) return { rowCount: 1, rows: [] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  const response = {
    headers: {},
    statusCode: 0,
    body: '',
    writeHead(status, headers) {
      this.statusCode = status;
      this.headers = headers;
    },
    end(body = '') {
      this.body = body;
    },
  };
  const handled = await handleShareHttpRequest(
    pool,
    { method: 'GET', headers: { 'user-agent': 'TEKO Mobile' } },
    response,
    new URL('https://share.myteko.africa/boutique/shop-123?source=share'),
    'share.myteko.africa',
  );
  assert.equal(handled, true);
  assert.equal(response.statusCode, 200);
  assert.match(response.body, /Boutique &amp; TEKO/);
  assert.equal(queries.some(({ sql }) => sql.includes('INSERT INTO teko_share_stats_daily')), true);
  assert.equal(queries.at(-1).params[0], 'shop-123');
});

test('share hostname does not serve a shop that is not public', async () => {
  invalidateShareConfigCache();
  const configured = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    enabled: true,
    googlePlayUrl: 'https://play.google.com/store/apps/details?id=tg.teko.app',
    appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789',
    androidSha256CertFingerprint: '34'.repeat(32),
    iosTeamId: 'ABCDEFGHIJ',
  });
  const pool = {
    async query(sql) {
      if (sql.includes('SELECT setting_value')) return { rowCount: 1, rows: [{ setting_value: configured }] };
      if (sql.includes('SELECT id, name, city, data')) return { rowCount: 0, rows: [] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  const response = {
    statusCode: 0,
    body: '',
    writeHead(status) { this.statusCode = status; },
    end(body = '') { this.body = body; },
  };
  await handleShareHttpRequest(
    pool,
    { method: 'GET', headers: { 'user-agent': 'TEKO Mobile' } },
    response,
    new URL('https://share.myteko.africa/boutique/private-shop'),
    'share.myteko.africa',
  );
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.includes('private-shop'), false);
});
