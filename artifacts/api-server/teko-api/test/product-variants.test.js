'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildProductVariantOptions,
  getProductVariant,
  normalizeProductVariantInventory,
} = require('../teko-product-variants');

test('builds stable color and size combinations with normalized labels', () => {
  assert.deepEqual(buildProductVariantOptions(['Rouge', 'Bleu'], ['S', 'M']), [
    { key: '["Rouge","S"]', color: 'Rouge', size: 'S', label: 'Rouge · S' },
    { key: '["Rouge","M"]', color: 'Rouge', size: 'M', label: 'Rouge · M' },
    { key: '["Bleu","S"]', color: 'Bleu', size: 'S', label: 'Bleu · S' },
    { key: '["Bleu","M"]', color: 'Bleu', size: 'M', label: 'Bleu · M' },
  ]);
});

test('normalizes each variant stock and derives total product stock', () => {
  const options = buildProductVariantOptions(['Rouge', 'Bleu'], ['S']);
  const result = normalizeProductVariantInventory({
    name: 'T-shirt',
    variants: {
      colors: ['Rouge', 'Bleu'],
      sizes: ['S'],
      inventory: options.map((option, index) => ({ ...option, stock: index + 2 })),
    },
  }, 999);

  assert.equal(result.ok, true);
  assert.equal(result.stock, 5);
  assert.deepEqual(result.data.variants.inventory.map((variant) => variant.stock), [2, 3]);
  assert.equal(getProductVariant(result.data, options[1].key).label, 'Bleu · S');
});

test('rejects missing, duplicate, negative, and excessive variant stock entries', () => {
  const [red, blue] = buildProductVariantOptions(['Rouge', 'Bleu']);
  const base = { colors: ['Rouge', 'Bleu'], sizes: [], inventory: [] };

  assert.equal(normalizeProductVariantInventory({ variants: base }, 5).code, 'INVALID_PRODUCT_VARIANTS');
  assert.equal(normalizeProductVariantInventory({
    variants: { ...base, inventory: [{ ...red, stock: 1 }, { ...red, stock: 2 }] },
  }, 5).code, 'INVALID_PRODUCT_VARIANTS');
  assert.equal(normalizeProductVariantInventory({
    variants: { ...base, inventory: [{ ...red, stock: -1 }, { ...blue, stock: 2 }] },
  }, 5).code, 'INVALID_PRODUCT_VARIANTS');
  const tooManyColors = Array.from({ length: 101 }, (_, index) => `Couleur ${index}`);
  assert.equal(normalizeProductVariantInventory({ variants: { colors: tooManyColors } }, 1).code, 'INVALID_PRODUCT_VARIANTS');
  assert.equal(normalizeProductVariantInventory({
    variants: { colors: ['Rouge'], inventory: [{ ...red, stock: 2147483648 }] },
  }, 1).code, 'INVALID_PRODUCT_VARIANTS');
});

test('keeps the legacy single-stock behavior when there are no variants', () => {
  const result = normalizeProductVariantInventory({ variants: { colors: [], sizes: [] } }, 17);
  assert.equal(result.ok, true);
  assert.equal(result.stock, 17);
  assert.deepEqual(result.data.variants.inventory, []);
});
