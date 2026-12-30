import { getPaymentReference, getTransactionReference } from './orderReferences.mjs';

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

export function getCustomerPaymentStatus(order = {}) {
  const status = String(order.paymentStatus || order.payment?.status || '').toLowerCase();
  if (order.fulfillmentStatus === 'stock_unavailable') return 'À vérifier';
  if (refundedPaymentStatuses.has(status) || order.refundStatus === 'completed') return 'Remboursé';
  if (['manual_pending', 'payout_pending', 'pending_review'].includes(order.refundStatus)) return 'Remboursement en attente';
  if (order.refundStatus === 'not_required' || status === 'not_due') return 'Non dû';
  if (failedPaymentStatuses.has(status)) return 'Échoué';
  if (pendingPaymentStatuses.has(status)) return 'En attente';
  if (paidPaymentStatuses.has(status)) return 'Payé';
  return 'À vérifier';
}

export function getCustomerRefundStatusMessage(order = {}) {
  if (order.fulfillmentStatus === 'stock_unavailable') {
    return 'Le paiement est confirmé, mais le stock demandé n’est plus disponible. TEKO doit examiner la suite de la transaction; aucun remboursement automatique n’a été lancé.';
  }
  if (order.refundStatus === 'completed' || refundedPaymentStatuses.has(String(order.paymentStatus || '').toLowerCase())) {
    return 'Le remboursement a été confirmé.';
  }
  if (order.refundStatus === 'payout_pending') {
    return 'Le transfert de remboursement est en cours. TEKO vous informera dès sa confirmation.';
  }
  if (order.refundStatus === 'pending_review') {
    return 'Le fournisseur n’a pas encore confirmé le transfert. TEKO vérifie la transaction avant toute nouvelle action.';
  }
  if (order.refundStatus === 'manual_pending') {
    return 'TEKO vérifie le paiement encaissé avant de rembourser le client sur le numéro utilisé.';
  }
  if (order.refundStatus === 'not_required' || String(order.paymentStatus || '').toLowerCase() === 'not_due') {
    return 'Aucun remboursement n’est dû pour le paiement à la livraison non encaissé.';
  }
  return 'Le statut du paiement reste à vérifier par TEKO.';
}

export function customerPaymentMatches(order, filter = 'Tout', query = '') {
  if (filter !== 'Tout' && getCustomerPaymentStatus(order) !== filter) return false;
  const normalizedQuery = String(query || '').trim().toLocaleLowerCase('fr');
  if (!normalizedQuery) return true;
  const values = [
    getCustomerPaymentReference(order),
    getCustomerTransactionReference(order),
    order.refundReference,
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

function comparableBuyerId(value) {
  const identity = String(value || '').trim();
  return identity.startsWith('id:') ? identity.slice(3).trim() : identity;
}

export function getCustomerPaymentEntries(orders = [], buyerId, paymentAttempts = []) {
  const normalizedBuyerId = comparableBuyerId(buyerId);
  if (!normalizedBuyerId) return [];
  const orderList = Array.isArray(orders) ? orders : [];
  const orderIds = new Set(orderList.map((order) => String(order.id || '')));
  return [...orderList, ...(Array.isArray(paymentAttempts) ? paymentAttempts : [])]
    .filter((order) => comparableBuyerId(order.buyerId) === normalizedBuyerId)
    .filter((entry) => !entry.orderId || !orderIds.has(String(entry.orderId)))
    .sort((a, b) => paymentTimestamp(b) - paymentTimestamp(a));
}
