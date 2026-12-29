import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cart = readFileSync(new URL('../src/screens/CartScreen.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('cart shows real eligible recommendations and preserves shopping actions', () => {
  assert.match(cart, /catalog\?\.products/);
  assert.match(cart, /!productIdsInCart\.has\(String\(product\.id\)\)/);
  assert.match(cart, /<PCard key=\{String\(product\.id\)\} p=\{product\} w="48%" \/>/);
  assert.match(cart, /recommendations\.map/);
  assert.match(cart, /hasProductDiscount/);
  assert.match(cart, /recommendationFilter === 'trending'/);
  assert.match(cart, /Vous pourriez le remplir avec/);
  assert.match(cart, /confirmRemove\(p, variantKey, variant\)/);
  assert.match(cart, /setQty\(p\.id, 1, variantKey\)/);
  assert.match(cart, /const cartItemLineKey = \(item\) => cartLineKey\(/);
  assert.match(cart, /const lineKey = cartItemLineKey\(item\)/);
  assert.match(cart, /navigation\.navigate\('Checkout', \{ selectedCartLineKeys: selectedLineKeys \}\)/);
  assert.match(cart, /navigation\.navigate\('DeliveryAddresses'\)/);
  assert.match(cart, /navigation\.navigate\('Category', \{\}\)/);
  assert.match(cart, /<Text style=\{s\.title\}>Panier/);
  assert.match(cart, /items\.length === 0/);
  assert.match(cart, /accessibilityLabel=/);
  assert.match(cart, /accessibilityRole="checkbox"/);
  assert.match(cart, /cart-filter-selected/);
  assert.match(cart, /selectedTotal/);
  assert.match(cart, /selectedCartLineKeys: selectedLineKeys/);
  assert.match(cart, /PAYER \(\{selectedCount\}\)/);
  assert.match(cart, /testID="cart-checkout"/);
  assert.match(cart, /<SafeAreaView edges=\{\['top'\]\}/);
  assert.match(cart, /insets\.bottom \+ 8/);
  assert.match(app, /Stack\.Screen name="Cart" component=\{CartScreen\} options=\{NH\}/);
  assert.match(app, /name="Panier"[\s\S]*component=\{CustomerCartTab\}/);
  assert.match(cart, /isTabScreen \? 8 : Math\.max\(10, insets\.bottom \+ 8\)/);
});
