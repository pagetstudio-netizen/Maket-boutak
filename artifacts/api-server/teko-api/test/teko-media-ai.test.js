'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { readSellerProductImagesForAi } = require('../teko-media');

test('loads uploaded product photos only for the matching seller and shop', async (t) => {
  const storageRoot = path.join(__dirname, '..', 'public', 'media', `teko-ai-test-${randomUUID()}`);
  const previousStorageDir = process.env.MEDIA_STORAGE_DIR;
  process.env.MEDIA_STORAGE_DIR = storageRoot;
  t.after(async () => {
    if (previousStorageDir === undefined) delete process.env.MEDIA_STORAGE_DIR;
    else process.env.MEDIA_STORAGE_DIR = previousStorageDir;
    await fs.rm(storageRoot, { recursive: true, force: true });
  });

  const uuid = randomUUID();
  const assetId = `media-${uuid}`;
  const storageKey = `2026/12/${uuid}.png`;
  const filePath = path.join(storageRoot, ...storageKey.split('/'));
  const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, imageBytes);

  const pool = {
    query: async (_sql, args) => {
      assert.deepEqual(args, [[assetId], 'seller-1', 'shop-1']);
      return {
        rowCount: 1,
        rows: [{
          id: assetId,
          storage_key: storageKey,
          mime_type: 'image/png',
          byte_size: imageBytes.length,
        }],
      };
    },
  };
  const images = await readSellerProductImagesForAi(pool, {
    ownerId: 'seller-1',
    shopId: 'shop-1',
    assetIds: [assetId],
  });
  assert.equal(images.length, 1);
  assert.equal(images[0].mimeType, 'image/png');
  assert.equal(Buffer.from(images[0].data, 'base64').toString('hex'), imageBytes.toString('hex'));
});

test('rejects a photo asset that the owner/shop query does not return', async () => {
  await assert.rejects(
    readSellerProductImagesForAi({ query: async () => ({ rowCount: 0, rows: [] }) }, {
      ownerId: 'seller-1',
      shopId: 'shop-1',
      assetIds: ['media-1234567890123456'],
    }),
    { code: 'TEKO_AI_IMAGE_INVALID' },
  );
});
