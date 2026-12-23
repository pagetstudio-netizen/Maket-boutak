import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cart = readFileSync(new URL('../src/screens/CartScreen.js', import.meta.url), 'utf8');

test('cart uses a compact product card and keeps quantity, removal, subtotal and checkout actions', () => {
  assert.match(cart, /ico: \{ width: 52, height: 52/);
  assert.match(cart, /uri=\{p\.image \|\| p\.gallery\?\.\[0\] \|\| p\.images\?\.\[0\]\}/);
  assert.match(cart, /stepper:/);
  assert.match(cart, /confirmRemove\(p, variantKey, variant\)/);
  assert.match(cart, /setQty\(p\.id, 1, variantKey\)/);
  assert.match(cart, /cartLineKey\(item\.p\.id, item\.variantKey \|\| item\.variant\?\.key\)/);
  assert.match(cart, /Text style=\{s\.totalLabel\}>Sous-total/);
  assert.match(cart, /navigation\.navigate\('Checkout'\)/);
  assert.match(cart, /Continuer vers la commande.*numberOfLines=\{1\}/);
  assert.match(cart, /h1: \{ fontSize: 28/);
  assert.match(cart, /header: \{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 17 \}/);
  assert.match(cart, /<SafeAreaView edges=\{\['top'\]\}/);
  assert.match(cart, /paddingBottom: 6 \+ insets\.bottom/);
});
