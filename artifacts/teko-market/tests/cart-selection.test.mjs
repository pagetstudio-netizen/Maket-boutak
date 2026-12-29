import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterCartItemsByLineKeys, removeOrderedCartQuantities } from '../src/cartSelection.mjs';
import { cartLineKey } from '../src/productVariants.mjs';

const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const checkoutSource = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');

const item = (id, quantity, variantKey = '') => ({
  p: { id, price: 100 },
  q: quantity,
  variantKey,
});

test('checkout includes only the cart lines selected by the customer', () => {
  const cart = [item('product-a', 2), item('product-a', 1, 'blue'), item('product-b', 3)];
  const selectedLineKeys = [
    cartLineKey('product-a', ''),
    cartLineKey('product-b', ''),
  ];

  assert.deepEqual(
    filterCartItemsByLineKeys(cart, selectedLineKeys),
    [cart[0], cart[2]],
  );
});

test('successful partial checkout removes purchased quantities and preserves other cart lines', () => {
  const cart = [item('product-a', 4), item('product-a', 2, 'blue'), item('product-b', 3)];
  const ordered = [item('product-a', 2), item('product-b', 3)];

  assert.deepEqual(
    removeOrderedCartQuantities(cart, ordered),
    [item('product-a', 2), item('product-a', 2, 'blue')],
  );
});

test('checkout without an explicit selection keeps the existing full-cart behavior', () => {
  const cart = [item('product-a', 1), item('product-b', 2)];

  assert.equal(filterCartItemsByLineKeys(cart), cart);
});

test('cart selection reaches Checkout and only purchased lines are removed after success', () => {
  assert.match(checkoutSource, /filterCartItemsByLineKeys\(cartItems, selectedCartLineKeys\)/);
  assert.match(checkoutSource, /selectedCartLineKeys,/);
  assert.match(cartSource, /filterCartItemsByLineKeys\(items, info\.selectedCartLineKeys\)/);
  assert.match(cartSource, /items: itemsToOrder\.map/);
  assert.match(cartSource, /removeOrderedCartQuantities\(current, itemsToOrder\)/);
});
