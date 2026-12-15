import { hasBuyerConfirmedReceipt, isVerifiedPayment } from './sellerLedger.mjs';

export function getBuyerIdentity(user) {
  if (!user) return null;
  if (user.id != null && String(user.id).trim()) return `id:${String(user.id).trim()}`;
  const phone = String(user.phone || '').trim();
  if (phone) return `phone:${phone}`;
  const email = String(user.email || '').trim().toLowerCase();
  return email ? `email:${email}` : null;
}

export function isDeliveredOrder(order = {}) {
  const status = String(order.status || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return status.includes('livree') && !status.includes('annul');
}

export function canConfirmReceipt(order, buyerId) {
  return Boolean(
    buyerId
    && order?.buyerId === buyerId
    && isVerifiedPayment(order)
    && isDeliveredOrder(order)
    && !hasBuyerConfirmedReceipt(order)
  );
}

export function getEligibleReviewOrder({ orders = [], productReviews = [], buyerId, productId } = {}) {
  if (!buyerId || productId == null) return null;
  return orders.find((order) => {
    if (order.buyerId !== buyerId || !isVerifiedPayment(order) || !isDeliveredOrder(order)) return false;
    if (!hasBuyerConfirmedReceipt(order) || String(order.status || '').toLocaleLowerCase('fr').includes('annul')) return false;
    const purchased = (order.items || []).some(({ p }) => String(p?.id) === String(productId));
    if (!purchased) return false;
    return !productReviews.some((review) => (
      review.orderId === order.id
      && String(review.productId) === String(productId)
    ));
  }) || null;
}

export function getReceiptPendingOrder({ orders = [], buyerId, productId } = {}) {
  if (!buyerId || productId == null) return null;
  return orders.find((order) => (
    order.buyerId === buyerId
    && isVerifiedPayment(order)
    && isDeliveredOrder(order)
    && !hasBuyerConfirmedReceipt(order)
    && (order.items || []).some(({ p }) => String(p?.id) === String(productId))
  )) || null;
}
