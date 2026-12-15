export function getHomeProductCatalog(demoProducts = [], publicSellerProducts = []) {
  const productsById = new Map();
  for (const product of [...demoProducts, ...publicSellerProducts]) {
    if (product?.id == null) continue;
    productsById.set(String(product.id), product);
  }
  return [...productsById.values()];
}

export function takeUniqueProducts(products = [], seenIds = new Set(), limit = Infinity) {
  const maxItems = Number.isFinite(Number(limit)) ? Math.max(0, Math.floor(Number(limit))) : Infinity;
  const selected = [];
  for (const product of products) {
    if (selected.length >= maxItems) break;
    if (product?.id == null) continue;
    const id = String(product.id);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    selected.push(product);
  }
  return selected;
}

export function hasUnshownProducts(products = [], displayedIds = new Set()) {
  return products.some((product) => (
    product?.id != null && !displayedIds.has(String(product.id))
  ));
}
