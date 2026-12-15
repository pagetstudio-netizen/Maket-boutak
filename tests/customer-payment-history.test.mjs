import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  customerPaymentMatches,
  getCustomerPaymentAmount,
  getCustomerPaymentEntries,
  getCustomerPaymentReference,
  getCustomerRefundReference,
  getCustomerPaymentStatus,
  getCustomerTransactionReference,
} from '../src/customerPaymentHistory.mjs';

test('payment history exposes stable TEKO payment, transaction, and refund references', () => {
  const order = {
    id: 'internal-order-id',
    createdAt: '2026-12-15T10:00:00.000Z',
    paymentReference: 'TEKO-PAY-20261215-C5M82',
    transactionReference: 'TEKO-TXN-20261215-B7K91',
    refundReference: 'TEKO-REF-20261215-D3P61',
  };
  assert.equal(getCustomerPaymentReference(order), 'TEKO-PAY-20261215-C5M82');
  assert.equal(getCustomerTransactionReference(order), 'TEKO-TXN-20261215-B7K91');
  assert.equal(getCustomerRefundReference(order), 'TEKO-REF-20261215-D3P61');
});

test('customer payment statuses distinguish pending, paid, verify, failed and refunded', () => {
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'pending' }), 'En attente');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'success' }), 'Payé');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'unverified' }), 'À vérifier');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'declined' }), 'Échoué');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'refunded' }), 'Remboursé');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'pending', refundStatus: 'manual_pending' }), 'Remboursement en attente');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'not_due', refundStatus: 'not_required' }), 'Non dû');
});

test('payment history includes only the signed-in buyer and sorts newest first', () => {
  const entries = getCustomerPaymentEntries([
    { id: 'own-old', buyerId: 'id:buyer-1', date: '01/02/2026' },
    { id: 'other', buyerId: 'id:buyer-2', date: '03/02/2026' },
    { id: 'own-new', buyerId: 'id:buyer-1', date: '04/02/2026' },
  ], 'id:buyer-1');
  assert.deepEqual(entries.map((entry) => entry.id), ['own-new', 'own-old']);
  assert.deepEqual(getCustomerPaymentEntries([{ id: 'missing-owner' }], null), []);
});

test('payment search matches references and amount uses the full order total', () => {
  const order = {
    id: 'internal-order-id',
    total: 2530,
    paymentStatus: 'pending',
    pay: 'mixx',
    paymentReference: 'TEKO-PAY-20261215-C5M82',
    transactionReference: 'TEKO-TXN-20261215-B7K91',
  };
  assert.equal(customerPaymentMatches(order, 'Tout', 'teko-txn-20261215-b7k91'), true);
  assert.equal(customerPaymentMatches(order, 'En attente', ''), true);
  assert.equal(customerPaymentMatches(order, 'Payé', ''), false);
  assert.equal(getCustomerPaymentAmount(order), 2530);
});

test('client account links to a registered payment history screen', async () => {
  const [profile, screen, app, cart, helper, api] = await Promise.all([
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/ClientTransactionsScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/customerPaymentHistory.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../server/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(profile, /user\?\.role === 'Client' && <Row icon="card-outline" t="Historique des transactions" onPress=\{go\('ClientTransactions'\)\}/);
  assert.match(app, /name="ClientTransactions" component=\{ClientTransactionsScreen\}/);
  assert.match(helper, /order\.buyerId === buyerId/);
  assert.match(screen, /Référence du paiement/);
  assert.match(screen, /Statut du paiement/);
  assert.match(screen, /Montant total/);
  assert.match(screen, /Copier la référence/);
  assert.match(cart, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /paymentReference: row\.payment_reference/);
  assert.match(api, /paymentReference: result\.rows\[0\]\.payment_reference/);
});
