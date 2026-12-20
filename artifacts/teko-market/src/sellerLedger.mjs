export function isVerifiedPayment(order = {}) {
  const status = String(order.paymentStatus || order.payment?.status || '').toLowerCase();
  return ['paid', 'confirmed', 'succeeded', 'success', 'captured'].includes(status);
}

export function hasBuyerConfirmedReceipt(order = {}) {
  return Boolean(
    order.receivedConfirmedAt
    || order.buyerReceivedAt
    || order.customerReceivedAt
    || order.receiptConfirmedAt
    || order.buyerConfirmedReceipt === true,
  );
}

export function sellerNetAmount(order = {}) {
  const explicitNet = order.sellerNetAmount == null ? NaN : Number(order.sellerNetAmount);
  if (Number.isFinite(explicitNet) && explicitNet >= 0) return explicitNet;
  const gross = Number(order.sellerAmount);
  if (!Number.isFinite(gross) || gross <= 0) return 0;
  const collectionFeePercent = Number(order.sellerCollectionFeePercent);
  const rate = Number.isFinite(collectionFeePercent) ? Math.min(100, Math.max(0, collectionFeePercent)) : 0;
  return Math.max(0, gross - Math.round(gross * rate / 100));
}

function orderCreatedAt(order) {
  const source = order?.createdAt || order?.date;
  if (!source) return null;
  const parsed = new Date(source);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  const frenchDate = String(source).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!frenchDate) return null;
  return new Date(Number(frenchDate[3]), Number(frenchDate[2]) - 1, Number(frenchDate[1]));
}

export function getSellerDailySales(orders = [], now = new Date()) {
  return orders
    .filter((order) => {
      if (!isVerifiedPayment(order) || String(order.status || '').toLowerCase().includes('annul')) return false;
      const createdAt = orderCreatedAt(order);
      return createdAt
        && createdAt.getFullYear() === now.getFullYear()
        && createdAt.getMonth() === now.getMonth()
        && createdAt.getDate() === now.getDate();
    })
    .reduce((sum, order) => sum + sellerNetAmount(order), 0);
}

export function getSellerWalletSummary(orders = [], withdrawals = []) {
  const paid = orders.filter((order) => (
    isVerifiedPayment(order)
    && !String(order.status || '').toLowerCase().includes('annul')
  ));
  const pendingOrders = paid.filter((order) => !hasBuyerConfirmedReceipt(order));
  const releasedOrders = paid.filter(hasBuyerConfirmedReceipt);
  const inFlight = withdrawals
    .filter((item) => ['requested', 'pending', 'pending_review', 'processing', 'approved'].includes(String(item.status || '').toLowerCase()))
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const withdrawn = withdrawals
    .filter((item) => ['paid', 'completed'].includes(String(item.status || '').toLowerCase()))
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const availableGross = releasedOrders.reduce((sum, order) => sum + sellerNetAmount(order), 0);
  return {
    paid: paid.reduce((sum, order) => sum + sellerNetAmount(order), 0),
    pending: pendingOrders.reduce((sum, order) => sum + sellerNetAmount(order), 0),
    released: availableGross,
    reserved: inFlight,
    withdrawn,
    available: Math.max(0, availableGross - inFlight - withdrawn),
    paidCount: paid.length,
    pendingCount: pendingOrders.length,
    withdrawalCount: withdrawals.length,
  };
}

export function paymentLabel(order = {}) {
  const paymentStatus = String(order.paymentStatus || order.payment?.status || '').toLowerCase();
  if (['refunded', 'reversed'].includes(paymentStatus)) return 'Paiement remboursé';
  if (['manual_pending', 'payout_pending', 'pending_review'].includes(order.refundStatus)) return 'Remboursement en cours de traitement par TEKO';
  if (order.refundStatus === 'not_required' || paymentStatus === 'not_due') return 'Aucun paiement à rembourser';
  if (String(order.status || '').toLowerCase().includes('annul')) return 'Commande annulée · paiement à vérifier';
  if (['pending', 'processing', 'created', 'initiated', 'awaiting_payment', 'in_progress'].includes(paymentStatus)) return 'Paiement en attente de vérification manuelle';
  if (!isVerifiedPayment(order)) return 'Paiement non vérifié';
  return hasBuyerConfirmedReceipt(order)
    ? 'Disponible après réception confirmée'
    : 'En attente de confirmation du client';
}

export function withdrawalLabel(status) {
  return ({
    requested: 'Demande en attente de traitement',
    pending: 'En attente de traitement',
    processing: 'Traitement en cours',
    approved: 'Demande approuvée',
    paid: 'Retrait effectué',
    completed: 'Retrait effectué',
    rejected: 'Demande refusée',
  })[String(status || '').toLowerCase()] || 'Statut inconnu';
}
