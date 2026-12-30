const paymentProviderPattern = /\bfeexpay\b|\bgombo(?:\s*(?:\+|plus))|\bgumbo(?:\s*(?:\+|plus))/gi;

export function hidePaymentProviderNames(value) {
  if (typeof value !== 'string') return value;
  return value.replace(paymentProviderPattern, 'la plateforme de paiement');
}
