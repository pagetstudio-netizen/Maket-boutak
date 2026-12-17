import { getBuyerIdentity } from './productReviews.mjs';

function sellerRecipients(order, fallbackShopId) {
  const recipients = new Map();
  for (const item of order?.items || []) {
    const product = item?.p || item?.product || item;
    const shopId = String(
      product?.shopId || (product?.seller === 'me' ? fallbackShopId : product?.seller) || '',
    ).trim();
    if (!shopId) continue;
    recipients.set(shopId, true);
  }
  return [...recipients.keys()];
}

export function createOrderNotificationEvents(order = {}, { fallbackShopId } = {}) {
  const orderId = String(order.id || '—');
  const events = [{
    type: 'order_received',
    category: 'order',
    recipientRole: 'Client',
    recipientId: order.buyerId ? String(order.buyerId) : undefined,
    title: 'Commande reçue',
    body: `La commande ${orderId} est enregistrée. Le paiement reste à vérifier avant la livraison.`,
    icon: 'receipt-outline',
  }];

  for (const shopId of sellerRecipients(order, fallbackShopId)) {
    events.push({
      type: 'seller_order_received',
      category: 'order',
      recipientRole: 'Vendeur',
      shopId,
      title: 'Nouvelle commande',
      body: `La commande ${orderId} concerne votre boutique. Le paiement est en attente de vérification.`,
      icon: 'receipt-outline',
    });
  }
  return events;
}

export function createReceiptNotificationEvents(order = {}, { fallbackShopId } = {}) {
  const orderId = String(order.id || '—');
  return sellerRecipients(order, fallbackShopId).map((shopId) => ({
    type: 'buyer_confirmed_receipt',
    category: 'order',
    recipientRole: 'Vendeur',
    shopId,
    title: 'Réception confirmée',
    body: `Le client a confirmé la réception de la commande ${orderId}. Les fonds deviennent disponibles selon le suivi TEKO.`,
    icon: 'checkmark-circle-outline',
  }));
}

export function createOrderStatusNotificationEvent(order = {}) {
  const status = String(order.status || 'Commande mise à jour');
  const isCancelled = status.toLocaleLowerCase('fr').includes('annul');
  return {
    type: isCancelled ? 'order_cancelled_by_seller' : 'order_status_updated',
    category: 'order',
    recipientRole: 'Client',
    recipientId: order.buyerId ? String(order.buyerId) : undefined,
    title: isCancelled ? 'Commande annulée par le vendeur' : `Commande ${status.toLocaleLowerCase('fr')}`,
    body: isCancelled
      ? order.refundStatus === 'not_required'
        ? `Commande ${order.id} annulée. Motif : ${order.cancellationReason || 'non renseigné'}. Aucun remboursement n’est dû pour le paiement à la livraison non encaissé.`
        : `Commande ${order.id} annulée. Motif : ${order.cancellationReason || 'non renseigné'}. Tout remboursement éventuel reste à traiter manuellement par TEKO.`
      : `La commande ${order.id} est maintenant au statut « ${status} ».`,
    icon: isCancelled ? 'close-circle-outline' : 'receipt-outline',
  };
}

export function createSellerReviewNotification({ kind, status, shopId, campaignId } = {}) {
  const decision = String(status || '').toLowerCase();
  const isKyc = kind === 'kyc';
  if (!isKyc && kind !== 'ad') return null;
  if (!['approved', 'rejected'].includes(decision)) return null;

  if (isKyc) {
    return {
      type: `seller_kyc_${decision}`,
      category: 'seller',
      recipientRole: 'Vendeur',
      shopId: shopId ? String(shopId) : undefined,
      title: decision === 'approved' ? 'Vérification KYC approuvée' : 'Vérification KYC refusée',
      body: decision === 'approved'
        ? 'L’équipe TEKO a approuvé la vérification de votre identité.'
        : 'L’équipe TEKO a refusé la vérification de votre identité. Consultez les détails dans votre espace vendeur.',
      icon: decision === 'approved' ? 'shield-checkmark-outline' : 'alert-circle-outline',
    };
  }

  return {
    type: 'seller_ad_rejected',
    category: 'seller',
    recipientRole: 'Vendeur',
    shopId: shopId ? String(shopId) : undefined,
    campaignId: campaignId ? String(campaignId) : undefined,
    title: 'Publicité refusée',
    body: 'L’équipe TEKO a refusé cette campagne publicitaire. Consultez son statut dans votre espace vendeur.',
    icon: 'megaphone-outline',
  };
}

export function createAdExpiryNotification(campaign = {}) {
  return {
    type: 'seller_ad_expired',
    category: 'seller',
    recipientRole: 'Vendeur',
    shopId: campaign.shopId ? String(campaign.shopId) : undefined,
    campaignId: String(campaign.id || campaign.productId || ''),
    title: 'Publicité terminée',
    body: `La campagne pour « ${campaign.name || 'votre produit'} » est arrivée à son terme.`,
    icon: 'megaphone-outline',
  };
}

export function isNotificationVisibleToUser(notification, user, activeShopId) {
  const data = notification?.data && typeof notification.data === 'object' ? notification.data : {};
  const recipientRole = notification?.recipientRole || notification?.recipient_role
    || data.recipientRole || data.recipient_role;
  const recipientId = notification?.recipientId || notification?.recipient_id
    || data.recipientId || data.recipient_id;
  const shopId = notification?.shopId || notification?.shop_id || data.shopId || data.shop_id;
  if (!recipientRole) return !shopId || String(shopId) === String(activeShopId || '');
  if (!user || recipientRole !== user.role) return false;
  if (recipientId && String(recipientId) !== String(getBuyerIdentity(user) || '')) return false;
  if (shopId && String(shopId) !== String(activeShopId || '')) return false;
  return true;
}
