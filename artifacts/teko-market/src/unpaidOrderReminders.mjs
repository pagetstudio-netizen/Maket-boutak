export const UNPAID_ORDER_REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function hashAccountId(accountId) {
  let hash = 2166136261;
  for (const character of String(accountId || '')) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function getUnpaidOrderReminderStorageKey(accountId) {
  return `teko.unpaid-order-reminder.v1.${hashAccountId(accountId)}`;
}

export function getUnpaidBuyerOrders(orders, accountId) {
  const buyerId = String(accountId || '');
  return (Array.isArray(orders) ? orders : []).filter((order) => {
    const orderBuyerId = String(order.buyerId || order.buyer_id || order.userId || '');
    if (orderBuyerId && buyerId && orderBuyerId !== buyerId) return false;
    const orderStatus = String(order.status || '');
    if (orderStatus === 'Annulée' || orderStatus === 'Livrée') return false;
    const paymentStatus = String(order.paymentStatus || order.payment?.status || '').toLowerCase();
    return ['pending', 'unpaid', 'created', 'initiated', 'awaiting_payment', 'failed'].includes(paymentStatus);
  });
}

export function isUnpaidOrderReminderDue(lastSentAt, now = Date.now(), cooldownMs = UNPAID_ORDER_REMINDER_COOLDOWN_MS) {
  const lastSent = Number(lastSentAt);
  return !Number.isFinite(lastSent) || now - lastSent >= cooldownMs;
}

export function createUnpaidOrderReminderMessage(orders, clientName) {
  const name = String(clientName || '').trim() || 'client';
  if (orders.length === 1) {
    const order = orders[0];
    const orderRef = order.reference || order.id || '';
    return {
      title: '⏳ Finalisez votre commande sur Teko Market',
      body: `Bonjour ${name}, votre commande${orderRef ? ` ${orderRef}` : ''} est en attente de paiement. Finalisez votre règlement pour valider votre achat ! 💳`,
      data: { route: 'Orders', orderId: order.id },
    };
  }

  return {
    title: `⏳ ${orders.length} commandes en attente de paiement`,
    body: `Bonjour ${name}, vous avez ${orders.length} commandes non finalisées sur Teko Market. Finalisez votre paiement pour confirmer vos achats ! 💳`,
    data: { route: 'Orders' },
  };
}
