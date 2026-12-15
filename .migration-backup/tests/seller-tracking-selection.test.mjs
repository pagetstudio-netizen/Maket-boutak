import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const tracking = readFileSync(new URL('../src/screens/TrackingScreen.js', import.meta.url), 'utf8');
const orders = readFileSync(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8');

test('every active customer order can open tracking by its own order ID', () => {
  assert.match(orders, /tone !== 'delivered' && tone !== 'cancelled'/);
  assert.match(orders, /navigation\.navigate\('Tracking', \{ orderId: selected\.id \}\)/);
});

test('tracking opened without an order asks the customer to select an active order', () => {
  assert.match(tracking, /Choisir une commande/);
  assert.match(tracking, /const selectableOrders = orders\.filter/);
  assert.match(tracking, /navigation\.setParams\(\{ orderId: selected\.id \}\)/);
  assert.match(tracking, /Choisir une autre commande/);
});

test('tracking status is based on the order, uses a light summary card, and avoids fake defaults', () => {
  assert.match(tracking, /function statusPresentation\(status, order = null\)/);
  assert.match(tracking, /Statut non communiqué/);
  assert.match(tracking, /orderCard: \{ backgroundColor: colors\.white/);
  assert.match(tracking, /'Commande reçue',\s*'En préparation',\s*'En livraison',\s*'Livrée'/);
});

test('delivery map and timeline are only shown when the order has delivery settings', () => {
  assert.match(tracking, /\{order\.deliveryRequired \? <>/);
  assert.match(tracking, /Suivi de livraison non configuré/);
});
