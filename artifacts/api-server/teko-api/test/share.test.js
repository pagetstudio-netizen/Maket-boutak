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
    iosAppStoreDeployed: true,
    androidSha256CertFingerprint: 'ab'.repeat(32),
    iosTeamId: 'ABCDEFGHIJ',
  });
  assert.equal(config.androidSha256CertFingerprint, 'AB:'.repeat(31) + 'AB');
  assert.equal(config.iosAppStoreDeployed, true);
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

test('share configuration rejects invalid store links but allows enabling without store setup', () => {
  assert.throws(() => validateShareConfig({ googlePlayUrl: 'https://evil.example/store' }), { code: 'INVALID_GOOGLE_PLAY_URL' });
  const config = validateShareConfig({ ...DEFAULT_SHARE_CONFIG, enabled: true });
  assert.equal(config.enabled, true);
  assert.equal(config.googlePlayUrl, '');
  assert.equal(config.appleAppStoreUrl, '');
  assert.equal(config.iosAppStoreDeployed, false);
  assert.equal(config.androidSha256CertFingerprint, '');
  assert.equal(config.iosTeamId, '');
});

test('iOS cannot be marked as deployed without a configured App Store URL', () => {
  assert.throws(
    () => validateShareConfig({ ...DEFAULT_SHARE_CONFIG, iosAppStoreDeployed: true }),
    { code: 'IOS_APP_STORE_DEPLOYMENT_REQUIRES_URL' },
  );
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
    active_certification: false,
    data: {
      description: 'Description publique',
      logo: { uri: 'javascript:alert(1)' },
      banner: 'https://cdn.example.test/banner.jpg',
      categories: ['Mode', 'Accessoires'],
      theme: { primaryColor: '#153E90' },
      phone: '+22800000000',
      whatsapp: '+22800000001',
      email: 'private@example.test',
      social: { facebook: 'https://facebook.com/demo' },
      ownerEmail: 'private@example.test',
      cert: true,
      certificationExpiresAt: '2099-01-01T00:00:00.000Z',
    },
  });
  assert.equal(shop.logoUrl, '');
  assert.equal(shop.bannerUrl, 'https://cdn.example.test/banner.jpg');
  assert.equal(shop.imageUrl, 'https://cdn.example.test/banner.jpg');
  assert.equal(shop.category, 'Mode · Accessoires');
  assert.equal(shop.themeColor, '#153E90');
  assert.equal('phone' in shop, false);
  assert.equal('whatsapp' in shop, false);
  assert.equal('email' in shop, false);
  assert.equal('social' in shop, false);
  assert.equal('ownerEmail' in shop, false);
  assert.equal(shop.certified, false);
});

test('public share certification comes from an active subscription or manual administrator marker', () => {
  const shop = publicShopFromRow({
    id: 'shop-123',
    name: 'Boutique Démo',
    city: 'Lomé',
    active_certification: true,
    data: { cert: false },
  });
  assert.equal(shop.certified, true);
  const manuallyCertified = publicShopFromRow({
    id: 'shop-456',
    name: 'Boutique Certifiée',
    city: 'Lomé',
    active_certification: false,
    admin_certified_at: '2026-12-30T10:00:00.000Z',
    data: { cert: false },
  });
  assert.equal(manuallyCertified.certified, true);
});

test('share page shows the cover, seller theme, certified badge, store actions, and app deep link', () => {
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
    category: 'Mode · Accessoires',
    logoUrl: 'https://cdn.example.test/shop-logo.png?rev=2&size=large',
    bannerUrl: 'https://cdn.example.test/shop-cover.jpg',
    imageUrl: 'https://cdn.example.test/shop-cover.jpg',
    themeColor: '#153E90',
    certified: true,
  }, config);
  assert.match(html, /Boutique &amp; &lt;TEKO&gt;/);
  assert.match(html, /src="https:\/\/cdn\.example\.test\/shop-logo\.png\?rev=2&amp;size=large" alt="Logo de Boutique &amp; &lt;TEKO&gt;"/);
  assert.match(html, /src="https:\/\/cdn\.example\.test\/shop-cover\.jpg" alt="" fetchpriority="high"/);
  assert.match(html, /teko:\/\/boutique\/shop-123\?source=share/);
  assert.match(html, /Boutique officielle/);
  assert.match(html, /Mode · Accessoires/);
  assert.match(html, /#FAF8F5/);
  assert.match(html, /--shop-brand-color:#153E90/);
  assert.match(html, /background:var\(--shop-brand-color,#153E90\)/);
  assert.match(html, /Ouvrir la boutique dans Teko/);
  assert.match(html, /Télécharger l’application Teko Market/);
  assert.match(html, /Propulsé et popularisé par/);
  assert.match(html, /Teko Market<\/strong>/);
  assert.doesNotMatch(html, /product-card|<img[^>]+product/i);
  assert.match(html, /installer\/android\/shop-123/);
  assert.match(html, /installer\/ios\/shop-123/);
  assert.match(html, /else if\(android\|\|ios\)\{install\.hidden=true\}/);
});

test('share page uses a warm cover fallback and hides the certification badge when absent', () => {
  const html = renderSharePage({
    id: 'shop-123',
    name: 'Atelier Kossi',
    description: 'Une sélection du quartier.',
    city: '',
    category: 'Artisanat',
    logoUrl: '',
    bannerUrl: '',
    imageUrl: '',
    themeColor: '#176E7A',
    certified: false,
  }, DEFAULT_SHARE_CONFIG);
  assert.match(html, /shop-logo-fallback[^>]*>A<\/div>/);
  assert.match(html, /linear-gradient\(135deg,#EAD1B5,#D5B28C\)/);
  assert.match(html, /#176E7A/);
  assert.doesNotMatch(html, /Boutique officielle/);
  assert.doesNotMatch(html, /installer\/(?:android|ios)\//);
});

test('share host serves the packaged TEKO Market app icon', async () => {
  invalidateShareConfigCache();
  const configured = validateShareConfig({ ...DEFAULT_SHARE_CONFIG, enabled: true });
  const pool = {
    async query(sql) {
      assert.match(sql, /teko_runtime_settings/);
      return { rowCount: 1, rows: [{ setting_value: configured }] };
    },
  };
  const response = {
    headers: {},
    statusCode: 0,
    body: null,
    writeHead(status, headers) {
      this.statusCode = status;
      this.headers = headers;
    },
    end(body) {
      this.body = body;
    },
  };
  const handled = await handleShareHttpRequest(
    pool,
    { method: 'GET', headers: {} },
    response,
    new URL('https://share.myteko.africa/teko-market-icon.png'),
    'share.myteko.africa',
  );
  assert.equal(handled, true);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Content-Type'], 'image/png');
  assert.equal(response.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(Buffer.isBuffer(response.body), true);
  assert.deepEqual(response.body.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});

test('share hostname serves only published public shops and increments landing clicks', async () => {
  invalidateShareConfigCache();
  const configured = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    enabled: true,
  });
  const queries = [];
  const pool = {
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SELECT setting_value')) return { rowCount: 1, rows: [{ setting_value: configured }] };
      if (sql.includes('FROM teko_shops s')) {
        assert.match(sql, /s\.status = 'published' AND s\.visibility = 'public'/);
        return {
          rowCount: 1,
          rows: [{
            id: 'shop-123',
            name: 'Boutique & TEKO',
            city: 'Lomé',
            active_certification: false,
            data: { description: 'Sélection locale', logo: 'https://cdn.example.test/logo.jpg', cert: true },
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
  assert.match(response.body, /teko:\/\/boutique\/shop-123\?source=share/);
  assert.doesNotMatch(response.body, /installer\/(?:android|ios)\//);
  assert.equal(queries.some(({ sql }) => sql.includes('INSERT INTO teko_share_stats_daily')), true);
  assert.equal(queries.at(-1).params[0], 'shop-123');
});

test('share hostname does not serve a shop that is not public', async () => {
  invalidateShareConfigCache();
  const configured = validateShareConfig({
    ...DEFAULT_SHARE_CONFIG,
    enabled: true,
  });
  const pool = {
    async query(sql) {
      if (sql.includes('SELECT setting_value')) return { rowCount: 1, rows: [{ setting_value: configured }] };
      if (sql.includes('FROM teko_shops s')) return { rowCount: 0, rows: [] };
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
