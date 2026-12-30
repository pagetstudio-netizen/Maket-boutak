export function getProductPromotionPriority(product, shops = []) {
  if (product?.sponsored === true) return 0;
  const shopId = String(product?.shopId || product?.shop?.id || product?.seller || '');
  const shop = shops.find((candidate) => String(candidate?.id || '') === shopId) || product?.shop;
  return shop?.cert === true ? 1 : 2;
}

export function prioritizeProducts(products = [], shops = [], compare = () => 0) {
  return [...products].sort((a, b) => (
    getProductPromotionPriority(a, shops) - getProductPromotionPriority(b, shops)
    || compare(a, b)
  ));
}
