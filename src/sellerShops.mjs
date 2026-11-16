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
