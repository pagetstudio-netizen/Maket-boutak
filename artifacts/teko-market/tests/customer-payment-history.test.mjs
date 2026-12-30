import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  customerPaymentMatches,
  getCustomerPaymentAmount,
  getCustomerPaymentEntries,
  getCustomerPaymentReference,
  getCustomerPaymentStatus,
  getCustomerRefundStatusMessage,
} from '../src/customerPaymentHistory.mjs';

test('payment references use API-issued TEKO codes and never expose database IDs', () => {
  assert.equal(
    getCustomerPaymentReference({ paymentReference: 'TEKO-PAY-20261221-ABCDE' }),
    'TEKO-PAY-20261221-ABCDE',
  );
  assert.equal(
    getCustomerPaymentReference({ id: 'internal-order-uuid' }),
    'Référence paiement indisponible',
  );
});

test('customer payment statuses distinguish pending, paid, verify, failed and refunded', () => {
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'pending' }), 'En attente');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'success' }), 'Payé');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'unverified' }), 'À vérifier');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'declined' }), 'Échoué');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'refunded' }), 'Remboursé');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'pending', refundStatus: 'manual_pending' }), 'Remboursement en attente');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'paid', refundStatus: 'payout_pending' }), 'Remboursement en attente');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'paid', refundStatus: 'pending_review' }), 'Remboursement en attente');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'refunded', refundStatus: 'completed' }), 'Remboursé');
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'not_due', refundStatus: 'not_required' }), 'Non dû');
});

test('refund explanations distinguish pending payout, review, completion, and unpaid cash orders', () => {
  assert.match(getCustomerRefundStatusMessage({ refundStatus: 'manual_pending' }), /vérifie le paiement encaissé/);
  assert.match(getCustomerRefundStatusMessage({ refundStatus: 'payout_pending' }), /transfert de remboursement est en cours/);
  assert.match(getCustomerRefundStatusMessage({ refundStatus: 'pending_review' }), /avant toute nouvelle action/);
  assert.match(getCustomerRefundStatusMessage({ refundStatus: 'completed' }), /remboursement a été confirmé/);
  assert.match(getCustomerRefundStatusMessage({ refundStatus: 'not_required' }), /Aucun remboursement n’est dû/);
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

test('payment history includes unpaid attempts without duplicating attempts linked to orders', () => {
  const entries = getCustomerPaymentEntries(
    [{ id: 'order-1', buyerId: 'buyer-1', orderReference: 'CMD-1', createdAt: '2026-01-03T00:00:00Z' }],
    'buyer-1',
    [
      { id: 'attempt-ordered', buyerId: 'buyer-1', orderId: 'order-1', createdAt: '2026-01-03T00:00:00Z' },
      { id: 'attempt-pending', buyerId: 'buyer-1', paymentStatus: 'pending', createdAt: '2026-01-02T00:00:00Z' },
      { id: 'attempt-other', buyerId: 'buyer-2', paymentStatus: 'failed', createdAt: '2026-01-04T00:00:00Z' },
    ],
  );
  assert.deepEqual(entries.map((entry) => entry.id), ['order-1', 'attempt-pending']);
  assert.equal(getCustomerPaymentStatus({ paymentStatus: 'paid', fulfillmentStatus: 'stock_unavailable' }), 'À vérifier');
  assert.match(
    getCustomerRefundStatusMessage({ paymentStatus: 'paid', fulfillmentStatus: 'stock_unavailable' }),
    /aucun remboursement automatique n’a été lancé/,
  );
});

test('payment history matches raw API buyer IDs with the app identity prefix', () => {
  const entries = getCustomerPaymentEntries(
    [],
    'id:buyer-1',
    [
      { id: 'failed-own', buyerId: 'buyer-1', paymentStatus: 'failed' },
      { id: 'failed-other', buyerId: 'buyer-2', paymentStatus: 'failed' },
      { id: 'failed-prefixed', buyerId: 'id:buyer-1', paymentStatus: 'failed' },
    ],
  );
  assert.deepEqual(entries.map((entry) => entry.id), ['failed-own', 'failed-prefixed']);
  assert.equal(getCustomerPaymentStatus(entries[0]), 'Échoué');
});

test('payment search matches references and amount uses the full order total', () => {
  const order = {
    id: 'internal-order-uuid',
    orderReference: 'TEKO-CMD-20261221-ABCDE',
    paymentReference: 'TEKO-PAY-20261221-FGHIJ',
    transactionReference: 'TEKO-TXN-20261221-KLMNO',
    total: 2530,
    paymentStatus: 'pending',
    pay: 'mixx',
  };
  assert.equal(customerPaymentMatches(order, 'Tout', 'teko-pay-20261221-fghij'), true);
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
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(profile, /id: 'transactions', icon: 'card-outline', label: 'Historique des transactions', onPress: go\('ClientTransactions'\)/);
  assert.match(app, /name="ClientTransactions" component=\{CustomerTransactionsRoute\}/);
  assert.match(helper, /comparableBuyerId\(order\.buyerId\) === normalizedBuyerId/);
  assert.match(screen, /Référence du paiement/);
  assert.match(screen, /Statut du paiement/);
  assert.match(screen, /Montant total/);
  assert.match(screen, /Copier la référence/);
  assert.match(screen, /<ActionFeedbackToast toast=\{copyToast\}/);
  assert.match(screen, /style=\{\[styles\.detailOverlay, StyleSheet\.absoluteFillObject\]\}/);
  assert.doesNotMatch(screen, /showActionFeedback\('Référence copiée'/);
  assert.match(screen, /getCustomerPaymentEntries\(orders, buyerId, paymentAttempts\)/);
  assert.doesNotMatch(await readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8'), /Voir l’historique des transactions/);
  const checkoutResult = await readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8');
  assert.match(checkoutResult, /name: 'Client', params: \{ screen: 'Panier' \}/);
  assert.match(checkoutResult, /checkout-result-continue-cart/);
  assert.match(cart, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /orderReference: row\.order_reference/);
  assert.match(api, /transactionReference: row\.transaction_reference/);
  assert.match(api, /paymentReference: row\.payment_reference/);
  assert.match(api, /async function listPaymentAttempts\(user\)[\s\S]*?WHERE a\.buyer_id = \$1[\s\S]*?LIMIT 200/);
  assert.match(api, /route === '\/v1\/orders' && req\.method === 'GET'[\s\S]*?listPaymentAttempts\(user\)[\s\S]*?paymentAttempts/);
});
