import { getRateLimitMessage } from './rateLimitMessage.mjs';

const PAYMENT_SERVICE_UNAVAILABLE = 'Le paiement est temporairement indisponible. Réessayez plus tard.';
const ORDER_UNCONFIRMED = 'La commande n’a pas pu être confirmée. Consultez « Mes commandes » avant de réessayer.';

const CHECKOUT_MESSAGES = {
  PURCHASES_DISABLED: 'Les achats sont temporairement indisponibles. Réessayez plus tard.',
  PAYMENTS_DISABLED: PAYMENT_SERVICE_UNAVAILABLE,
  PAYMENT_COUNTRY_UNAVAILABLE: 'Le paiement n’est pas disponible dans ce pays. Choisissez un autre moyen de paiement.',
  PAYMENT_CURRENCY_UNSUPPORTED: 'Cette devise n’est pas encore prise en charge pour le paiement.',
  CASH_ON_DELIVERY_UNAVAILABLE: 'Le paiement à la livraison n’est pas disponible dans ce pays.',
  DIGITAL_CASH_NOT_ALLOWED: 'Les produits numériques doivent être réglés par paiement électronique.',
  PAYMENT_PHONE_REQUIRED: 'Saisissez le numéro Mobile Money associé au moyen de paiement choisi.',
  INVALID_PAYMENT_PHONE_PREFIX: 'Vérifiez le préfixe du numéro selon l’opérateur Mobile Money choisi.',
  PAYMENT_PROVIDER_NOT_READY: 'Ce moyen de paiement n’est pas disponible pour le moment. Choisissez-en un autre ou réessayez plus tard.',
  INVALID_DELIVERY_COORDINATES: 'La position de livraison n’est pas valide. Vérifiez-la puis réessayez.',
  DELIVERY_ADDRESS_REQUIRED: 'Ajoutez une adresse de livraison pour continuer.',
  PRODUCT_UNAVAILABLE: 'Un produit du panier n’est plus disponible.',
  INSUFFICIENT_STOCK: 'La quantité demandée n’est plus disponible.',
  PRODUCT_VARIANT_REQUIRED: 'Choisissez une variante pour chaque produit concerné.',
  INVALID_PRODUCT_VARIANT: 'Une variante du panier n’est plus disponible. Retournez sur la fiche du produit pour choisir une option.',
  PROMO_CODE_INVALID: 'Le code de réduction n’est plus valide.',
  PROMO_CODE_NOT_APPLICABLE: 'Le code de réduction ne s’applique pas aux articles du panier.',
  NEGOTIATION_OFFER_UNAVAILABLE: 'Cette offre négociée a expiré ou a déjà été utilisée.',
  AUTH_REQUIRED: 'Votre session a expiré. Reconnectez-vous pour enregistrer la commande.',
  PAYMENT_AMOUNT_BELOW_MINIMUM: 'Le montant est inférieur au minimum accepté par ce moyen de paiement.',
  PAYMENT_AMOUNT_ABOVE_MAXIMUM: 'Le montant dépasse le maximum accepté par ce moyen de paiement.',
};

export function getServiceUnavailableMessage(reason, fallback) {
  const cleanReason = String(reason || '')
    .replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, '')
    .replace(/\b(?:HTTP|status|code)\s*[:#]?\s*[45]\d{2}\b/gi, '')
    .replace(/\(\s*[.,;:!?]*\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/^[\s.,:;–—-]+|[\s.,:;–—-]+$/g, '')
    .trim();

  if (!cleanReason || /\b(stack trace|sqlstate|database error|internal server|api not configured|http|status|code)\b/i.test(cleanReason)) {
    return fallback;
  }
  return cleanReason;
}

export function getCheckoutErrorMessage(error = {}) {
  const rateLimitMessage = getRateLimitMessage(error);
  if (rateLimitMessage) return rateLimitMessage;
  if (CHECKOUT_MESSAGES[error?.code]) return CHECKOUT_MESSAGES[error.code];
  if (
    error?.code === 'API_TIMEOUT'
    || error?.code === 'API_NOT_CONFIGURED'
    || Number(error?.status) >= 500
    || Number(error?.status) === 408
    || error?.name === 'TypeError'
    || error?.code === 'NETWORK_ERROR'
  ) {
    return ORDER_UNCONFIRMED;
  }
  return 'La commande n’a pas pu être enregistrée. Vérifiez les informations puis réessayez.';
}
