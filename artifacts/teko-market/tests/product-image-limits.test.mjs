import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const form = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('seller product form requires two photos and caps selection at three', () => {
  assert.match(form, /const MIN_IMAGES = 2/);
  assert.match(form, /const MAX_IMAGES = 3/);
  assert.match(form, /images\.length >= MIN_IMAGES/);
  assert.match(form, /images\.length <= MAX_IMAGES/);
  assert.match(form, /au moins deux photos du produit, trois au maximum/);
});

test('Plesk API enforces the same photo count when creating and editing products', () => {
  const validations = api.match(/validateProductMediaIds\(data\.mediaAssetIds, \{ min: 2, max: 3 \}\)/g) || [];
  assert.equal(validations.length, 2);
});
