import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const checkout = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const result = readFileSync(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('order confirmation has a branded summary with its reference, items, date, payment choice, and total', () => {
  assert.match(result, /successTitle = paymentConfirmed \? 'Paiement réussi !' : 'Commande enregistrée'/);
  assert.match(result, /label="Réf\. commande"/);
  assert.match(result, /successItemRow/);
  assert.match(result, /label="Date"/);
  assert.match(result, /label="Moyen de paiement"/);
  assert.match(result, /receiptAmountValue/);
  assert.match(result, /done\.total/);
});

test('new orders keep payment pending until a manual verification is supplied', () => {
  assert.match(cart, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /'Commande reçue', 'pending'/);
  assert.match(result, /Paiement en attente de vérification/);
  assert.match(checkout, /paymentPhone: pay === 'cash' \? '' : num\.trim\(\)/);
  assert.match(result, /TEKO vérifie les règlements manuellement/);
  assert.doesNotMatch(result, /le paiement réel n’est pas encore traité dans l’application/);
});

test('confirmation offers order history and preserves conditional delivery tracking', () => {
  assert.match(result, /Voir mes commandes/);
  assert.match(result, /done\.deliveryRequired && done\.courierToken/);
  assert.match(result, /Suivre ma commande/);
});

test('checkout confirmation keeps the chosen payment label without an undefined variable', () => {
  assert.doesNotMatch(checkout, /\bpays\.find/);
  assert.match(checkout, /const selectedPaymentName = paymentOptions\.find\(\(option\) => isSelectedPaymentOption\(pay, option\.key\)\)\?\.name \|\| 'Non précisé'/);
  assert.match(checkout, /done\.paymentName[\s\S]*?paymentOptions\.find\(\(option\) => isSelectedPaymentOption\(done\.pay, option\.key\)\)/);
  assert.equal((checkout.match(/paymentName: selectedPaymentName/g) || []).length, 4);
});
