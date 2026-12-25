import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const checkout = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('order confirmation has a branded summary with its reference, items, date, payment choice, and total', () => {
  assert.match(checkout, /Merci pour votre commande/);
  assert.match(checkout, /RÉFÉRENCE DE COMMANDE/);
  assert.match(checkout, /successItemRow/);
  assert.match(checkout, /successMetaLabel\}>Date/);
  assert.match(checkout, /Moyen choisi/);
  assert.match(checkout, /Total de la commande/);
});

test('new orders keep payment pending until a manual verification is supplied', () => {
  assert.match(cart, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /'Commande reçue', 'pending'/);
  assert.match(checkout, /Paiement en attente de vérification/);
  assert.match(checkout, /paymentPhone: pay === 'cash' \? '' : num\.trim\(\)/);
  assert.doesNotMatch(checkout, /le paiement réel n’est pas encore traité dans l’application/);
});

test('confirmation offers order history and preserves conditional delivery tracking', () => {
  assert.match(checkout, /Voir mes commandes/);
  assert.match(checkout, /done\.deliveryRequired && done\.courierToken/);
  assert.match(checkout, /Suivre la livraison/);
});

test('checkout confirmation keeps the chosen payment label without an undefined variable', () => {
  assert.doesNotMatch(checkout, /\bpays\.find/);
  assert.match(checkout, /const selectedPaymentName = paymentOptions\.find\(\(option\) => option\.key === pay\)\?\.name \|\| 'Non précisé'/);
  assert.match(checkout, /done\.paymentName[\s\S]*?paymentOptions\.find\(\(option\) => option\.key === done\.pay\)/);
  assert.equal((checkout.match(/paymentName: selectedPaymentName/g) || []).length, 3);
});
