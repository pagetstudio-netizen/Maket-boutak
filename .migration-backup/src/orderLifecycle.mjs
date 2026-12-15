import { isVerifiedPayment } from './sellerLedger.mjs';

export const ORDER_STATUSES = [
  'Commande reçue',
  'En préparation',
  'En livraison',
  'Livrée',
];

function normalizeStatus(status) {
  return String(status || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function statusIndex(status) {
  const value = normalizeStatus(status);
  if (value.includes('annul')) return -1;
  if (value.includes('livree')) return 3;
  if (value.includes('livraison') || value.includes('route') || value.includes('prise en charge')) return 2;
  if (value.includes('prepar')) return 1;
  if (value.includes('commande recue') || value.includes('confirm') || value.includes('enregistr')) return 0;
  return -1;
}

export function getOrderStatusProgress(status) {
  return statusIndex(status);
}

export function getNextSellerOrderStatus(status) {
  const index = statusIndex(status);
  return index >= 0 && index < ORDER_STATUSES.length - 1
    ? ORDER_STATUSES[index + 1]
    : null;
}

export function canSellerCancelOrder(status) {
  const index = statusIndex(status);
  return index >= 0 && index < ORDER_STATUSES.length - 1;
}

export function buildSellerOrderTransitionPatch(order, nextStatus, updatedAt = new Date().toISOString()) {
  if (!order || getNextSellerOrderStatus(order.status) !== nextStatus) return null;
  return {
    status: nextStatus,
    updatedAt,
    statusHistory: [
      ...(Array.isArray(order.statusHistory) ? order.statusHistory : []),
      { status: nextStatus, at: updatedAt },
    ],
  };
}

export function buildSellerCancellationPatch(order, reason, cancelledAt = new Date().toISOString()) {
  const cancellationReason = String(reason || '').trim().slice(0, 500);
  if (!order || !cancellationReason || !canSellerCancelOrder(order.status)) return null;

  const cashNotPaid = String(order.pay || '').toLowerCase() === 'cash' && !isVerifiedPayment(order);
  const refundStatus = cashNotPaid ? 'not_required' : 'manual_pending';
  return {
    status: 'Annulée',
    cancellationReason,
    cancelledBy: 'seller',
    cancelledAt,
    refundStatus,
    paymentStatus: cashNotPaid ? 'not_due' : (order.paymentStatus || 'pending'),
    sellerFundsStatus: 'held',
    updatedAt: cancelledAt,
    statusHistory: [
      ...(Array.isArray(order.statusHistory) ? order.statusHistory : []),
      { status: 'Annulée', at: cancelledAt, reason: cancellationReason },
    ],
  };
}

export function getSellerOrderActionLabel(status) {
  const nextStatus = getNextSellerOrderStatus(status);
  return ({
    'En préparation': 'Accepter la commande',
    'En livraison': 'Passer en livraison',
    Livrée: 'Marquer comme livrée',
  })[nextStatus] || null;
}
