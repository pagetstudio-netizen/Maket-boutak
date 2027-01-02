const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsPromises = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const { randomUUID } = require('node:crypto');
const { uploadSellerPublicImage, validateShopLogoAsset, validateShopBannerAsset } = require('../teko-media');

test('shop logo upload stores a public file and records its HTTPS URL and purpose', async () => {
  const uploadRoot = path.join(__dirname, '..', 'public', 'media', `test-shop-logo-${randomUUID()}`);
  const previousStorageDir = process.env.MEDIA_STORAGE_DIR;
  const previousPublicUrl = process.env.MEDIA_PUBLIC_BASE_URL;
  await fsPromises.mkdir(uploadRoot, { recursive: true });
  process.env.MEDIA_STORAGE_DIR = uploadRoot;
  delete process.env.MEDIA_PUBLIC_BASE_URL;

  try {
    let inserted;
    const request = Readable.from([Buffer.from('RIFF0000WEBP')]);
    request.headers = { 'content-type': 'image/webp', 'content-length': '12' };
    const asset = await uploadSellerPublicImage(request, {
      async query(sql, values) {
        assert.match(sql, /INSERT INTO teko_media_assets/);
        inserted = values;
        return { rowCount: 1 };
      },
    }, { ownerId: 'seller-123', shopId: 'shop-456', purpose: 'shop_logo' });

    assert.equal(asset.url, `https://api.pagetstudio-back.top/media/${inserted[3]}`);
    assert.equal(JSON.parse(inserted[8]).purpose, 'shop_logo');
    assert.equal(inserted[1], 'seller-123');
    assert.equal(inserted[2], 'shop-456');
    assert.equal(await fsPromises.readFile(path.join(uploadRoot, ...inserted[3].split('/')), 'utf8'), 'RIFF0000WEBP');
  } finally {
    if (previousStorageDir === undefined) delete process.env.MEDIA_STORAGE_DIR;
    else process.env.MEDIA_STORAGE_DIR = previousStorageDir;
    if (previousPublicUrl === undefined) delete process.env.MEDIA_PUBLIC_BASE_URL;
    else process.env.MEDIA_PUBLIC_BASE_URL = previousPublicUrl;
    await fsPromises.rm(uploadRoot, { recursive: true, force: true });
  }
});

test('shop banner upload stores a public image scoped to the selected shop', async () => {
  const uploadRoot = path.join(__dirname, '..', 'public', 'media', `test-shop-banner-${randomUUID()}`);
  const previousStorageDir = process.env.MEDIA_STORAGE_DIR;
  const previousPublicUrl = process.env.MEDIA_PUBLIC_BASE_URL;
  await fsPromises.mkdir(uploadRoot, { recursive: true });
  process.env.MEDIA_STORAGE_DIR = uploadRoot;
  delete process.env.MEDIA_PUBLIC_BASE_URL;

  try {
    let inserted;
    const request = Readable.from([Buffer.from('RIFF0000WEBP')]);
    request.headers = { 'content-type': 'image/webp', 'content-length': '12' };
    const asset = await uploadSellerPublicImage(request, {
      async query(_sql, values) {
        inserted = values;
        return { rowCount: 1 };
      },
    }, { ownerId: 'seller-123', shopId: 'shop-456', purpose: 'shop_banner' });

    assert.equal(JSON.parse(inserted[8]).purpose, 'shop_banner');
    assert.equal(inserted[1], 'seller-123');
    assert.equal(inserted[2], 'shop-456');
    assert.match(asset.url, /^https:\/\/api\.pagetstudio-back\.top\/media\//);
  } finally {
    if (previousStorageDir === undefined) delete process.env.MEDIA_STORAGE_DIR;
    else process.env.MEDIA_STORAGE_DIR = previousStorageDir;
    if (previousPublicUrl === undefined) delete process.env.MEDIA_PUBLIC_BASE_URL;
    else process.env.MEDIA_PUBLIC_BASE_URL = previousPublicUrl;
    await fsPromises.rm(uploadRoot, { recursive: true, force: true });
  }
});

test('shop banner assets must match the selected seller, shop, asset ID, and URL', async () => {
  const expectedUrl = 'https://api.pagetstudio-back.top/media/2026/12/banner.webp';
  let queryValues;
  const banner = await validateShopBannerAsset({
    async query(_sql, values) {
      queryValues = values;
      return { rows: [{ public_url: expectedUrl, mime_type: 'image/webp' }] };
    },
  }, {
    ownerId: 'seller-123',
    shopId: 'shop-456',
    banner: { uri: expectedUrl, mediaAssetId: 'media-banner-1234567890123456' },
  });

  assert.deepEqual(queryValues, ['media-banner-1234567890123456', 'seller-123', 'shop-456']);
  assert.deepEqual(banner, {
    uri: expectedUrl,
    mediaAssetId: 'media-banner-1234567890123456',
    mimeType: 'image/webp',
  });
  await assert.rejects(
    validateShopBannerAsset({
      async query() { return { rows: [] }; },
    }, {
      ownerId: 'seller-123',
      shopId: 'shop-456',
      banner: { uri: expectedUrl, mediaAssetId: 'media-banner-1234567890123456' },
    }),
    { code: 'INVALID_SHOP_BANNER_ASSET' },
  );
});

test('device-local shop banner paths cannot be saved as public image URLs', async () => {
  const pool = { async query() { assert.fail('A local file path must be rejected before database lookup.'); } };
  await assert.rejects(
    validateShopBannerAsset(pool, {
      ownerId: 'seller-123',
      shopId: 'shop-456',
      banner: { uri: 'file:///data/user/0/teko/banner.png' },
    }),
    { code: 'SHOP_BANNER_UPLOAD_REQUIRED' },
  );
  await assert.rejects(
    validateShopBannerAsset(pool, {
      ownerId: 'seller-123',
      shopId: 'shop-456',
      banner: 'content://media/external/images/123',
    }),
    { code: 'SHOP_BANNER_UPLOAD_REQUIRED' },
  );
});

test('shop logo assets must belong to the signed-in seller and selected shop', async () => {
  const expectedUrl = 'https://api.pagetstudio-back.top/media/2026/12/logo.webp';
  let queryValues;
  const logo = await validateShopLogoAsset({
    async query(_sql, values) {
      queryValues = values;
      return { rows: [{ public_url: expectedUrl, mime_type: 'image/webp' }] };
    },
  }, {
    ownerId: 'seller-123',
    shopId: 'shop-456',
    logo: { icon: 'storefront', uri: expectedUrl, mediaAssetId: 'media-logo-1234567890123456' },
  });

  assert.deepEqual(queryValues, ['media-logo-1234567890123456', 'seller-123', 'shop-456']);
  assert.deepEqual(logo, {
    icon: 'storefront',
    uri: expectedUrl,
    mediaAssetId: 'media-logo-1234567890123456',
    mimeType: 'image/webp',
  });
});

test('shop logo assets reject foreign records and mismatched URLs', async () => {
  const input = {
    ownerId: 'seller-123',
    shopId: 'shop-456',
    logo: {
      uri: 'https://api.pagetstudio-back.top/media/not-the-asset.webp',
      mediaAssetId: 'media-logo-1234567890123456',
    },
  };
  const missingAssetPool = { async query() { return { rows: [] }; } };
  await assert.rejects(
    validateShopLogoAsset(missingAssetPool, input),
    { code: 'INVALID_SHOP_LOGO_ASSET' },
  );

  const wrongUrlPool = {
    async query() {
      return { rows: [{ public_url: 'https://api.pagetstudio-back.top/media/canonical.webp', mime_type: 'image/webp' }] };
    },
  };
  await assert.rejects(
    validateShopLogoAsset(wrongUrlPool, input),
    { code: 'INVALID_SHOP_LOGO_ASSET' },
  );
});

test('device-local shop logo paths cannot be saved as persistent image URLs', async () => {
  const pool = { async query() { assert.fail('A local file path must be rejected before database lookup.'); } };
  await assert.rejects(
    validateShopLogoAsset(pool, {
      ownerId: 'seller-123',
      shopId: 'shop-456',
      logo: { uri: 'file:///data/user/0/teko/logo.png' },
    }),
    { code: 'SHOP_LOGO_UPLOAD_REQUIRED' },
  );
  await assert.rejects(
    validateShopLogoAsset(pool, {
      ownerId: 'seller-123',
      shopId: 'shop-456',
      logo: { uri: 'content://media/external/images/123' },
    }),
    { code: 'SHOP_LOGO_UPLOAD_REQUIRED' },
  );
});

test('legacy HTTPS logo URLs remain readable when no uploaded asset ID is supplied', async () => {
  const legacy = { uri: 'https://images.example.test/legacy-logo.webp' };
  const pool = { async query() { assert.fail('Legacy links do not need an asset lookup.'); } };
  assert.equal(
    await validateShopLogoAsset(pool, { ownerId: 'seller-123', shopId: 'shop-456', logo: legacy }),
    legacy,
  );
});

test('seller media route accepts product images, shop logos, and shop banners and protects saved media', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
  const media = fs.readFileSync(path.join(__dirname, '..', 'teko-media.js'), 'utf8');

  assert.match(server, /!\['product_image', 'shop_logo', 'shop_banner'\]\.includes\(purpose\)/);
  assert.match(server, /uploadSellerPublicImage\(req, pool, \{ ownerId: user\.id, shopId, purpose \}\)/);
  assert.match(server, /validateShopLogoAsset\(pool, \{ ownerId: user\.id, shopId: row\.id, logo: patch\.logo \}\)/);
  assert.match(server, /validateShopBannerAsset\(pool, \{ ownerId: user\.id, shopId: row\.id, banner: patch\.banner \}\)/);
  assert.match(media, /allowedMediaPurposes = \['product_image', 'shop_logo', 'shop_banner', 'seller_kyc_upload'\]/);
  assert.match(media, /s\.data #>> '\{logo,mediaAssetId\}' = teko_media_assets\.id/);
  assert.match(media, /s\.data #>> '\{banner,mediaAssetId\}' = teko_media_assets\.id/);
});
