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
