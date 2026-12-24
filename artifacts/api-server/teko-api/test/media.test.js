const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_KYC_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_SHOP_LOGO_BYTES,
  imageSignatureMatches,
  normalizeImageMimeType,
  productDataWithMedia,
  publicMediaUrl,
  validateProductMediaIds,
} = require('../teko-media');

test('public product image limits are enforced before files reach the database', () => {
  assert.equal(MAX_PRODUCT_IMAGE_BYTES, 5 * 1024 * 1024);
  assert.equal(MAX_SHOP_LOGO_BYTES, 1 * 1024 * 1024);
  assert.equal(MAX_KYC_UPLOAD_BYTES, 3 * 1024 * 1024);
});

test('image media types are normalized and checked against file signatures', () => {
  assert.equal(normalizeImageMimeType('Image/WEBP; charset=binary'), 'image/webp');
  assert.equal(imageSignatureMatches(Buffer.from([0xff, 0xd8, 0xff, 0]), 'image/jpeg'), true);
  assert.equal(imageSignatureMatches(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png'), true);
  assert.equal(imageSignatureMatches(Buffer.from('RIFF0000WEBP'), 'image/webp'), true);
  assert.equal(imageSignatureMatches(Buffer.from('not-an-image'), 'image/jpeg'), false);
});

test('product image URLs use HTTPS and reject unsafe storage paths', () => {
  const prior = process.env.MEDIA_PUBLIC_BASE_URL;
  delete process.env.MEDIA_PUBLIC_BASE_URL;
  try {
    assert.equal(
      publicMediaUrl('2026/12/123e4567-e89b-12d3-a456-426614174000.webp'),
      'https://api.pagetstudio-back.top/media/2026/12/123e4567-e89b-12d3-a456-426614174000.webp',
    );
    assert.throws(() => publicMediaUrl('../private/secret.jpg'), { code: 'INVALID_STORAGE_KEY' });
    process.env.MEDIA_PUBLIC_BASE_URL = 'http://api.example.test';
    assert.throws(() => publicMediaUrl('2026/12/123e4567-e89b-12d3-a456-426614174000.webp'), {
      code: 'MEDIA_PUBLIC_URL_NOT_CONFIGURED',
    });
  } finally {
    if (prior === undefined) delete process.env.MEDIA_PUBLIC_BASE_URL;
    else process.env.MEDIA_PUBLIC_BASE_URL = prior;
  }
});

test('product asset references are unique and limited to three images', () => {
  const ids = [
    'media-123e4567-e89b-12d3-a456-426614174000',
    'media-123e4567-e89b-12d3-a456-426614174001',
  ];
  assert.deepEqual(validateProductMediaIds(ids), ids);
  assert.throws(() => validateProductMediaIds([ids[0], ids[0]]), { code: 'INVALID_PRODUCT_MEDIA' });
  assert.throws(() => validateProductMediaIds([]), { code: 'PRODUCT_MEDIA_REQUIRED' });
  assert.throws(() => validateProductMediaIds([ids[0]], { min: 2, max: 3 }), { code: 'PRODUCT_MEDIA_REQUIRED' });
  const fourIds = Array.from({ length: 4 }, (_, index) => `media-asset-${String(index).padStart(16, '0')}`);
  assert.throws(() => validateProductMediaIds(fourIds), { code: 'PRODUCT_MEDIA_LIMIT' });
});

test('persisted product media uses server URLs and asset IDs instead of device file paths', () => {
  const media = {
    ids: ['media-123e4567-e89b-12d3-a456-426614174000'],
    urls: ['https://api.pagetstudio-back.top/media/2026/12/123e4567-e89b-12d3-a456-426614174000.jpg'],
    mimeTypes: ['image/jpeg'],
  };
  assert.deepEqual(
    productDataWithMedia({ image: 'file:///private/device/photo.jpg' }, media),
    {
      image: media.urls[0],
      images: media.urls,
      gallery: media.urls,
      mediaAssetIds: media.ids,
      imageMimeTypes: media.mimeTypes,
    },
  );
});
