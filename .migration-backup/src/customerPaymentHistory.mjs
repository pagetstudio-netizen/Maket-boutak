import { getPaymentReference, getRefundReference, getTransactionReference } from './orderReferences.mjs';

const pendingPaymentStatuses = new Set([
  'pending',
  'processing',
  'created',
  'initiated',
  'awaiting_payment',
  'in_progress',
]);
const failedPaymentStatuses = new Set(['failed', 'declined', 'error']);
const refundedPaymentStatuses = new Set(['refunded', 'reversed']);
const paidPaymentStatuses = new Set(['paid', 'confirmed', 'succeeded', 'success', 'captured', 'completed']);

export function getCustomerPaymentReference(order = {}) {
  return getPaymentReference(order);
}

export function getCustomerTransactionReference(order = {}) {
  return getTransactionReference(order);
}

export function getCustomerRefundReference(order = {}) {
  return getRefundReference(order);
}

export function getCustomerPaymentStatus(order = {}) {
  const status = String(order.paymentStatus || order.payment?.status || '').toLowerCase();
  if (refundedPaymentStatuses.has(status)) return 'Remboursé';
  if (order.refundStatus === 'manual_pending') return 'Remboursement en attente';
  if (order.refundStatus === 'not_required' || status === 'not_due') return 'Non dû';
  if (failedPaymentStatuses.has(status)) return 'Échoué';
  if (pendingPaymentStatuses.has(status)) return 'En attente';
  if (paidPaymentStatuses.has(status)) return 'Payé';
  return 'À vérifier';
}

export function customerPaymentMatches(order, filter = 'Tout', query = '') {
  if (filter !== 'Tout' && getCustomerPaymentStatus(order) !== filter) return false;
  const normalizedQuery = String(query || '').trim().toLocaleLowerCase('fr');
  if (!normalizedQuery) return true;
  const values = [
    getCustomerPaymentReference(order),
    getCustomerTransactionReference(order),
    getCustomerRefundReference(order),
    order.id,
    order.status,
    getCustomerPaymentStatus(order),
    order.pay,
    order.payment?.provider,
    order.date,
    order.createdAt,
  ];
  return values.some((value) => String(value || '').toLocaleLowerCase('fr').includes(normalizedQuery));
}

export function getCustomerPaymentAmount(order = {}) {
  const amount = Number(order.total ?? order.subtotal ?? 0);
  return Number.isFinite(amount) ? amount : 0;
}

function paymentTimestamp(order = {}) {
  const timestamp = new Date(order.createdAt || order.date || '').getTime();
  if (Number.isFinite(timestamp)) return timestamp;
  const frenchDate = String(order.date || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!frenchDate) return 0;
  return new Date(Number(frenchDate[3]), Number(frenchDate[2]) - 1, Number(frenchDate[1])).getTime();
}

export function getCustomerPaymentEntries(orders = [], buyerId) {
  if (!buyerId) return [];
  return orders
    .filter((order) => order.buyerId === buyerId)
    .sort((a, b) => paymentTimestamp(b) - paymentTimestamp(a));
}
