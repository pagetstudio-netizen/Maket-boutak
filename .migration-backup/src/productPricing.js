export function calculateProductPrice(basePrice, discountType, discountValue) {
  const price = Number(basePrice);
  const value = Number(discountValue);
  if (!Number.isInteger(price) || price <= 0) {
    return { valid: false, error: 'Saisissez un prix normal entier supérieur à 0 FCFA.' };
  }
  if (!Number.isInteger(value) || value <= 0) {
    return { valid: false, error: 'Saisissez une réduction entière supérieure à 0.' };
  }
  if (discountType === 'percent' && value >= 100) {
    return { valid: false, error: 'La réduction doit être comprise entre 1 et 99 % pour conserver un prix supérieur à zéro.' };
  }
  if (discountType === 'fixed' && value >= price) {
    return { valid: false, error: 'La réduction en montant doit rester inférieure au prix normal.' };
  }
  const discountAmount = discountType === 'fixed' ? value : Math.round(price * value / 100);
  if (discountAmount <= 0) {
    return { valid: false, error: 'La réduction doit diminuer le prix d’au moins 1 FCFA.' };
  }
  const finalPrice = price - discountAmount;
  if (finalPrice <= 0) {
    return { valid: false, error: 'Le prix après réduction doit rester supérieur à 0 FCFA.' };
  }
  return { valid: true, basePrice: price, discountAmount, finalPrice };
}

export function hasProductDiscount(product) {
  if (!product) return false;
  const price = Number(product.price);
  const oldPrice = Number(product.oldPrice);
  const value = Number(product.promoValue ?? product.promo);
  return Number.isFinite(price)
    && price > 0
    && Number.isFinite(oldPrice)
    && oldPrice > price
    && Number.isFinite(value)
    && value > 0;
}

export function productDiscountValue(product) {
  if (!hasProductDiscount(product)) return 0;
  if (product.promoType === 'fixed') {
    return Number(product.promoValue) || Number(product.oldPrice) - Number(product.price);
  }
  return Number(product.promoValue ?? product.promo) || 0;
}

export function productDiscountLabel(product) {
  const value = productDiscountValue(product);
  if (!value) return '';
  if (product.promoType === 'fixed') {
    return `-${Math.round(value).toLocaleString('fr-FR')} FCFA`;
  }
  return `-${value}%`;
}
