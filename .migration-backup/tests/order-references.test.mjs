import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  getOrderReference,
  getPaymentReference,
  getRefundReference,
  getTransactionReference,
} from '../src/orderReferences.mjs';

test('order, transaction, payment, and refund references preserve their typed date formats', () => {
  assert.equal(getOrderReference({ orderReference: 'TEKO-CMD-20261215-A8F42' }), 'TEKO-CMD-20261215-A8F42');
  assert.equal(getTransactionReference({ transaction_reference: 'TEKO-TXN-20261215-B7K91' }), 'TEKO-TXN-20261215-B7K91');
  assert.equal(getPaymentReference({ paymentReference: 'TEKO-PAY-20261215-C5M82' }), 'TEKO-PAY-20261215-C5M82');
  assert.equal(getRefundReference({ refundReference: 'TEKO-REF-20261215-D3P61' }), 'TEKO-REF-20261215-D3P61');
});

test('legacy records get stable references from their persisted order id and date', () => {
  const order = { id: 'order-1007', createdAt: '2026-12-15T13:45:00.000Z' };
  const first = getOrderReference(order);
  assert.match(first, /^TEKO-CMD-20261215-[A-Z0-9]{5}$/);
  assert.equal(getOrderReference(order), first);
  assert.match(getTransactionReference(order), /^TEKO-TXN-20261215-[A-Z0-9]{5}$/);
  assert.match(getPaymentReference(order), /^TEKO-PAY-20261215-[A-Z0-9]{5}$/);
});

test('formatted references are used in customer and seller order and payment screens', async () => {
  const [orders, transactions, seller, tracking, checkout, sellerDashboard, sellerAnalytics, api] = await Promise.all([
    readFile(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/ClientTransactionsScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/TrackingScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerAnalyticsScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../server/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(orders, /getOrderReference\(order\)/);
  assert.match(orders, /getTransactionReference\(order\)/);
  assert.match(orders, /getPaymentReference\(order\)/);
  assert.match(orders, /getRefundReference\(order\)/);
  assert.match(transactions, /getCustomerPaymentReference\(order\)/);
  assert.match(transactions, /getCustomerTransactionReference\(selectedPayment\)/);
  assert.match(transactions, /getCustomerRefundReference\(selectedPayment\)/);
  assert.match(transactions, /getOrderReference\(selectedPayment\)/);
  assert.match(seller, /getTransactionReference\(data\)/);
  assert.match(seller, /getPaymentReference\(selectedTransaction\)/);
  assert.match(seller, /getOrderReference\(selectedOrder\)/);
  assert.match(seller, /getRefundReference\(selectedOrder\)/);
  assert.match(tracking, /getOrderReference\(order\)/);
  assert.match(checkout, /getOrderReference\(done\)/);
  assert.match(checkout, /getTransactionReference\(done\)/);
  assert.match(checkout, /getPaymentReference\(done\)/);
  assert.match(sellerDashboard, /getOrderReference\(order\)/);
  assert.match(sellerAnalytics, /getOrderReference\(order\)/);
  assert.match(api, /orderReference: row\.order_reference/);
  assert.match(api, /transactionReference: row\.transaction_reference/);
  assert.match(api, /refundReference: row\.refund_reference/);
  assert.match(api, /nextTekoReference\(client, 'CMD', createdAt\)/);
  assert.match(api, /nextTekoReference\(client, 'TXN', createdAt\)/);
  assert.match(api, /nextTekoReference\(client, 'PAY', createdAt\)/);
  assert.match(api, /orderReference: result\.rows\[0\]\.order_reference/);
});

test('schema migration backfills every reference type and enforces uniqueness', async () => {
  const schema = await readFile(new URL('../server/teko-api-schema.sql', import.meta.url), 'utf8');
  const migration = await readFile(new URL('../server/teko-api-migrate.js', import.meta.url), 'utf8');
  assert.match(schema, /ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS order_reference/);
  assert.match(schema, /ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS transaction_reference/);
  assert.match(schema, /ALTER TABLE teko_orders ADD COLUMN IF NOT EXISTS refund_reference/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS teko_reference_counters/);
  assert.match(schema, /TEKO-CMD-/);
  assert.match(schema, /TEKO-TXN-/);
  assert.match(schema, /TEKO-PAY-/);
  assert.match(schema, /TEKO-REF-/);
  assert.match(schema, /CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_order_reference_uq/);
  assert.match(schema, /CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_transaction_reference_uq/);
  assert.match(schema, /CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_payment_reference_uq/);
  assert.match(schema, /CREATE UNIQUE INDEX IF NOT EXISTS teko_orders_refund_reference_uq/);
  assert.match(migration, /MIGRATION_VERSION = 6/);
});
