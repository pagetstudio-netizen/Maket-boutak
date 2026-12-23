import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProductVariantOptions,
  cartLineKey,
  getProductVariantOptions,
} from '../src/productVariants.mjs';

test('seller variant combinations use a stable color and size key', () => {
  assert.deepEqual(buildProductVariantOptions(['Rouge', 'Bleu'], ['S', 'M']).map((variant) => ({
    key: variant.key,
    label: variant.label,
  })), [
    { key: '["Rouge","S"]', label: 'Rouge · S' },
    { key: '["Rouge","M"]', label: 'Rouge · M' },
    { key: '["Bleu","S"]', label: 'Bleu · S' },
    { key: '["Bleu","M"]', label: 'Bleu · M' },
  ]);
});

test('buyer options expose separate available stock for each combination', () => {
  const product = {
    variants: {
      inventory: [
        { key: '["Rouge","M"]', label: 'Rouge · M', stock: 3 },
        { key: '["Bleu","M"]', label: 'Bleu · M', stock: 0 },
      ],
    },
  };
  assert.deepEqual(getProductVariantOptions(product).map(({ label, stock }) => ({ label, stock })), [
    { label: 'Rouge · M', stock: 3 },
    { label: 'Bleu · M', stock: 0 },
  ]);
});

test('cart line identities keep each variant of one product separate', () => {
  assert.notEqual(cartLineKey('product-1', '["Rouge","M"]'), cartLineKey('product-1', '["Bleu","M"]'));
  assert.equal(cartLineKey('product-1', ''), 'product-1::');
});
