import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getOrderReference, getTransactionReference } from '../src/orderReferences.mjs';

test('order and transaction screens use API-issued references, not database IDs', () => {
  assert.equal(
    getOrderReference({ orderReference: 'TEKO-CMD-20261221-ABCDE' }),
    'TEKO-CMD-20261221-ABCDE',
  );
  assert.equal(
    getTransactionReference({ transactionReference: 'TEKO-TXN-20261221-FGHIJ' }),
    'TEKO-TXN-20261221-FGHIJ',
  );
  assert.equal(getOrderReference({ id: 'internal-order-uuid' }), 'Référence commande indisponible');
  assert.equal(
    getTransactionReference({ id: 'internal-transaction-uuid' }),
    'Référence transaction indisponible',
  );
});

test('formatted references are used in customer and seller order and payment screens', async () => {
  const [orders, transactions, seller, sellerOrderDetail, tracking, checkoutResult, sellerDashboard, sellerAnalytics] = await Promise.all([
    readFile(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/ClientTransactionsScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerOrderDetailView.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/TrackingScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerAnalyticsScreen.js', import.meta.url), 'utf8'),
  ]);
  assert.match(orders, /getOrderReference\(order\)/);
  assert.match(transactions, /getCustomerPaymentReference\(order\)/);
  assert.match(transactions, /getOrderReference\(selectedPayment\)/);
  assert.match(seller, /getTransactionReference\(data\)/);
  assert.match(seller, /getOrderReference\(order\)/);
  assert.match(sellerOrderDetail, /order\.orderReference/);
  assert.doesNotMatch(sellerOrderDetail, /order\.id/);
  assert.match(tracking, /getOrderReference\(order\)/);
  assert.match(checkoutResult, /getOrderReference\(done\)/);
  assert.match(checkoutResult, /getPaymentReference\(done\)/);
  assert.match(sellerDashboard, /getOrderReference\(order\)/);
  assert.match(sellerAnalytics, /getOrderReference\(order\)/);
});
