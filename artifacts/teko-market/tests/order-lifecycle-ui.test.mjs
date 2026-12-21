import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [cart, checkout, seller, orders, tracking, payments, api] = await Promise.all([
  readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/TrackingScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/ClientTransactionsScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
]);

test('checkout creates a received order and leaves payment pending for manual verification', () => {
  assert.match(cart, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /'Commande reçue', 'pending'/);
  assert.match(checkout, /paymentPhone: pay === 'cash' \? '' : num\.trim\(\)/);
  assert.match(checkout, /TEKO vérifie les règlements manuellement\. Aucun paiement ni remboursement automatique n’est activé pour ce moyen\./);
});

test('seller can accept, progress, or cancel an order with a required reason', () => {
  assert.match(seller, /transitionSellerOrder\(selectedOrder\.id\)/);
  assert.match(seller, /getSellerOrderActionLabel\(selectedOrder\.status\)/);
  assert.match(seller, /Annuler la commande/);
  assert.match(seller, /Motif obligatoire/);
  assert.match(seller, /cancelSellerOrder\(cancelOrder\.id, cancelReason\)/);
});

test('buyer sees cancellation reasons and payout progress; receipt requires delivery and verified payment', () => {
  assert.match(orders, /Le vendeur a annulé votre commande/);
  assert.match(orders, /order\.cancellationReason/);
  assert.match(orders, /tone === 'delivered' && isVerifiedPayment\(order\) && !hasBuyerConfirmedReceipt\(order\)/);
  assert.match(orders, /getCustomerRefundStatusMessage\(order\)/);
  assert.match(payments, /selectedPayment\.cancellationReason/);
  assert.match(payments, /getCustomerRefundStatusMessage\(selectedPayment\)/);
  assert.match(api, /Payout client à traiter/);
});

test('tracking timeline uses the same four statuses as the seller controls', () => {
  assert.match(tracking, /'Commande reçue',\s*'En préparation',\s*'En livraison',\s*'Livrée'/);
  assert.match(tracking, /getCustomerPaymentStatus\(order\)/);
});
