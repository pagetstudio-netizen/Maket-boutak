export function canPublishSellerShop(shop, hasVerifiedKyc) {
  return Boolean(shop?.id && hasVerifiedKyc);
}

export function canPublishSellerProduct(shop, product, hasVerifiedKyc) {
  return Boolean(
    canPublishSellerShop(shop, hasVerifiedKyc)
    && shop.status === 'published'
    && shop.visibility !== 'private'
    && product?.id
    && String(product.shopId || '') === String(shop.id),
  );
}
