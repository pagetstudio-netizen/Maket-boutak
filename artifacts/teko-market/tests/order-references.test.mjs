import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getOrderReference, getTransactionReference } from '../src/orderReferences.mjs';

test('order and transaction references use type prefixes without year segments', () => {
  assert.equal(getOrderReference({ id: 'TK1007' }), 'TKOE-1007');
  assert.equal(getTransactionReference({ id: 'TKT-2026-P9D2' }), 'TKT-P9D2');
  assert.equal(getOrderReference({ id: 'TK2026-ABC123' }), 'TKOE-ABC123');
  assert.equal(getTransactionReference({ paymentReference: 'TekoMarket-TK2026-XY7K' }), 'TKT-XY7K');
});

test('formatted references are used in customer and seller order and payment screens', async () => {
  const [orders, transactions, seller, tracking, checkout, sellerDashboard, sellerAnalytics] = await Promise.all([
    readFile(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/ClientTransactionsScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/TrackingScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerAnalyticsScreen.js', import.meta.url), 'utf8'),
  ]);
  assert.match(orders, /getOrderReference\(order\)/);
  assert.match(transactions, /getCustomerPaymentReference\(order\)/);
  assert.match(transactions, /getOrderReference\(selectedPayment\)/);
  assert.match(seller, /getTransactionReference\(data\)/);
  assert.match(seller, /getOrderReference\(selectedOrder\)/);
  assert.match(tracking, /getOrderReference\(order\)/);
  assert.match(checkout, /Référence de commande.*getOrderReference\(done\)/);
  assert.match(sellerDashboard, /getOrderReference\(order\)/);
  assert.match(sellerAnalytics, /getOrderReference\(order\)/);
});
