export function createUniqueShopId(shops = [], timestamp = Date.now()) {
  const usedIds = new Set(shops.map((shop) => String(shop?.id || '')).filter(Boolean));
  const base = `shop-${timestamp}`;
  let candidate = base;
  let suffix = 2;
  while (usedIds.has(candidate)) candidate = `${base}-${suffix++}`;
  return candidate;
}

export function getShopRecords(records = [], shopId, shopCount = 1) {
  const selectedId = String(shopId || '');
  if (!selectedId) return [];
  return records.filter((record) => (
    String(record.shopId || '') === selectedId
    || (!record.shopId && shopCount <= 1)
  ));
}

export function getShopProducts(products = [], shopId, shopCount = 1) {
  return getShopRecords(products, shopId, shopCount);
}

export function isShopPublic(shop) {
  return shop?.status === 'published' && shop?.visibility !== 'private';
}

export function getPublicSellerShops(shops = [], currentShop = null) {
  const candidates = [...shops];
  if (currentShop && !candidates.some((shop) => String(shop.id) === String(currentShop.id))) {
    candidates.push(currentShop);
  }
  return candidates.filter(isShopPublic);
}

export function isSellerProductPublic(product, shops = [], currentShop = null) {
  if (product?.status !== 'published') return false;
  const candidates = [...shops];
  if (currentShop && !candidates.some((shop) => String(shop.id) === String(currentShop.id))) {
    candidates.push(currentShop);
  }
  const productShopId = String(product.shopId || '');
  const shop = productShopId
    ? candidates.find((candidate) => String(candidate.id) === productShopId)
    : product.seller === 'me' && candidates.length === 1 ? candidates[0] : null;
  return isShopPublic(shop);
}

export function getPublicSellerProducts(products = [], shops = [], currentShop = null) {
  return products.filter((product) => isSellerProductPublic(product, shops, currentShop));
}
