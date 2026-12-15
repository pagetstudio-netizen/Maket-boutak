import assert from 'node:assert/strict';
import test from 'node:test';
import { getSellerWalletSummary, paymentLabel } from '../src/sellerLedger.mjs';

test('unverified order amounts never appear as paid or withdrawable funds', () => {
  const summary = getSellerWalletSummary([
    { id: 'TK1001', status: 'Confirmée', paymentStatus: 'unverified', sellerAmount: 12000 },
  ]);
  assert.equal(summary.paid, 0);
  assert.equal(summary.pending, 0);
  assert.equal(summary.available, 0);
  assert.equal(paymentLabel({ paymentStatus: 'unverified' }), 'Paiement non vérifié');
});

test('verified payment remains pending until the buyer explicitly confirms receipt', () => {
  const orders = [
    { id: 'TK1002', status: 'Livrée', paymentStatus: 'paid', sellerAmount: 9000 },
  ];
  const summary = getSellerWalletSummary(orders);
  assert.equal(summary.paid, 9000);
  assert.equal(summary.pending, 9000);
  assert.equal(summary.available, 0);
  assert.equal(paymentLabel(orders[0]), 'En attente de confirmation du client');
});

test('explicit receipt confirmation makes a verified payment available', () => {
  const order = {
    id: 'TK1003',
    paymentStatus: 'paid',
    sellerAmount: 15000,
    receivedConfirmedAt: '2026-11-16T10:00:00.000Z',
  };
  const summary = getSellerWalletSummary([order]);
  assert.equal(summary.pending, 0);
  assert.equal(summary.available, 15000);
  assert.match(paymentLabel(order), /Disponible après réception confirmée/);
});

test('pending and completed withdrawals are deducted from the available balance', () => {
  const order = { id: 'TK1004', paymentStatus: 'paid', sellerAmount: 20000, buyerConfirmedReceipt: true };
  const summary = getSellerWalletSummary([order], [
    { amount: 5000, status: 'requested' },
    { amount: 3000, status: 'paid' },
  ]);
  assert.equal(summary.reserved, 5000);
  assert.equal(summary.withdrawn, 3000);
  assert.equal(summary.available, 12000);
});

test('cancelled orders do not increase the seller balance', () => {
  const summary = getSellerWalletSummary([
    { id: 'TK1005', status: 'Annulée', paymentStatus: 'paid', sellerAmount: 7000, buyerConfirmedReceipt: true },
  ]);
  assert.equal(summary.paid, 0);
  assert.equal(summary.available, 0);
});
