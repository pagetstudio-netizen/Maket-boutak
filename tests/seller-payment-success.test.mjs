import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const checkout = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');

test('order confirmation has a branded summary with its reference, items, date, payment choice, and total', () => {
  assert.match(checkout, /Merci pour votre commande/);
  assert.match(checkout, /RÉFÉRENCE DE COMMANDE/);
  assert.match(checkout, /successItemRow/);
  assert.match(checkout, /successMetaLabel\}>Date/);
  assert.match(checkout, /Moyen choisi/);
  assert.match(checkout, /Total de la commande/);
});

test('success copy does not claim a real payment was processed', () => {
  assert.match(checkout, /le paiement réel n’est pas encore traité dans l’application/);
  assert.match(checkout, /Aucun montant n’a été prélevé/);
  assert.match(cart, /paymentStatus: 'unverified'/);
});

test('confirmation offers order history and preserves conditional delivery tracking', () => {
  assert.match(checkout, /Voir mes commandes/);
  assert.match(checkout, /done\.deliveryRequired && done\.courierToken/);
  assert.match(checkout, /Suivre la livraison/);
});
