import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSellerCancellationPatch,
  buildSellerOrderTransitionPatch,
  canSellerCancelOrder,
  getOrderStatusProgress,
  getNextSellerOrderStatus,
  ORDER_STATUSES,
} from '../src/orderLifecycle.mjs';
import { canConfirmReceipt, isDeliveredOrder } from '../src/productReviews.mjs';

test('seller order progression uses the four customer-facing statuses in order', () => {
  assert.deepEqual(ORDER_STATUSES, ['Commande reçue', 'En préparation', 'En livraison', 'Livrée']);
  assert.equal(getNextSellerOrderStatus('Commande reçue'), 'En préparation');
  assert.equal(getNextSellerOrderStatus('En préparation'), 'En livraison');
  assert.equal(getNextSellerOrderStatus('En livraison'), 'Livrée');
  assert.equal(getNextSellerOrderStatus('Livrée'), null);
  assert.equal(getNextSellerOrderStatus('Annulée'), null);
  assert.equal(getOrderStatusProgress('Commande reçue'), 0);
  assert.equal(getOrderStatusProgress('En préparation'), 1);
  assert.equal(getOrderStatusProgress('En livraison'), 2);
  assert.equal(getOrderStatusProgress('Livrée'), 3);
  assert.equal(getOrderStatusProgress('Annulée'), -1);
});

test('seller status transitions append a timestamped history record and reject skipped states', () => {
  const order = {
    status: 'Commande reçue',
    statusHistory: [{ status: 'Commande reçue', at: '2026-12-12T10:00:00.000Z' }],
  };
  const patch = buildSellerOrderTransitionPatch(order, 'En préparation', '2026-12-12T10:10:00.000Z');
  assert.equal(patch.status, 'En préparation');
  assert.equal(patch.statusHistory.length, 2);
  assert.equal(buildSellerOrderTransitionPatch(order, 'Livrée'), null);
});

test('seller cancellation requires a reason and leaves payment refunds for manual handling', () => {
  const order = { id: 'TK1001', status: 'En préparation', paymentStatus: 'pending', pay: 'mixx' };
  assert.equal(buildSellerCancellationPatch(order, '  '), null);
  const patch = buildSellerCancellationPatch(order, 'Rupture de stock', '2026-12-12T10:15:00.000Z');
  assert.equal(patch.status, 'Annulée');
  assert.equal(patch.cancellationReason, 'Rupture de stock');
  assert.equal(patch.cancelledBy, 'seller');
  assert.equal(patch.refundStatus, 'manual_pending');
  assert.equal(patch.paymentStatus, 'pending');
  assert.equal(patch.statusHistory.at(-1).reason, 'Rupture de stock');
});

test('cash orders cancelled before collection do not create a refund obligation', () => {
  const patch = buildSellerCancellationPatch({
    status: 'Commande reçue',
    pay: 'cash',
    paymentStatus: 'pending',
  }, 'Client injoignable');
  assert.equal(patch.refundStatus, 'not_required');
  assert.equal(patch.paymentStatus, 'not_due');
});

test('cancellation is allowed during delivery but not after delivery or cancellation', () => {
  assert.equal(canSellerCancelOrder('En livraison'), true);
  assert.equal(canSellerCancelOrder('Livrée'), false);
  assert.equal(canSellerCancelOrder('Annulée'), false);
});

test('receipt confirmation requires the exact delivered status, not the in-delivery status', () => {
  const base = { buyerId: 'id:buyer-1', paymentStatus: 'paid', receivedConfirmedAt: null };
  assert.equal(isDeliveredOrder({ ...base, status: 'En livraison' }), false);
  assert.equal(isDeliveredOrder({ ...base, status: 'Livrée' }), true);
  assert.equal(canConfirmReceipt({ ...base, status: 'En livraison' }, 'id:buyer-1'), false);
  assert.equal(canConfirmReceipt({ ...base, status: 'Livrée' }, 'id:buyer-1'), true);
});
