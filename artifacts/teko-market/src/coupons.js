export function isCouponEligibleForProduct(coupon, product) {
  if (!coupon || coupon.status !== 'active' || !product) return false;
  if (coupon.seller && coupon.seller !== product.seller) return false;
  if (coupon.shopId && coupon.shopId !== product.shopId) return false;
  if (coupon.scope === 'products') return (coupon.productIds || []).includes(product.id);
  return coupon.scope === 'shop';
}

export function eligibleCouponsForProduct(codes = [], product) {
  return (codes || []).filter((coupon) => isCouponEligibleForProduct(coupon, product));
}

export function eligibleCouponsForItems(codes = [], items = []) {
  return (codes || []).filter((coupon) =>
    (items || []).some(({ p }) => isCouponEligibleForProduct(coupon, p)),
  );
}

export function discountForCoupon(coupon, items = []) {
  if (!coupon) return 0;
  const eligibleSubtotal = (items || []).reduce((sum, { p, q }) => (
    isCouponEligibleForProduct(coupon, p) ? sum + (Number(p.price) || 0) * (Number(q) || 1) : sum
  ), 0);
  if (!eligibleSubtotal) return 0;
  const amount = coupon.type === 'fixed'
    ? Number(coupon.value) || 0
    : Math.round(eligibleSubtotal * (Number(coupon.pct ?? coupon.value) || 0) / 100);
  return Math.min(eligibleSubtotal, Math.max(0, amount));
}

export function couponLabel(coupon) {
  return coupon?.type === 'fixed'
    ? `${Number(coupon.value) || 0} FCFA`
    : `${Number(coupon.pct ?? coupon.value) || 0} %`;
}
