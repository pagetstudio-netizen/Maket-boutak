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

export function getHomePopularProducts(popularCandidates = [], recentlyViewedProducts = [], seenIds = new Set(), limit = Infinity) {
  const popularSeenIds = new Set(seenIds);
  for (const product of recentlyViewedProducts) {
    if (product?.id != null) popularSeenIds.delete(String(product.id));
  }
  const selected = takeUniqueProducts(
    [...recentlyViewedProducts, ...popularCandidates],
    popularSeenIds,
    limit,
  );
  for (const product of selected) seenIds.add(String(product.id));
  return selected;
}

export function takeUniqueShopCards(shopCards = [], seenShopIds = new Set(), seenProductIds = new Set()) {
  const selected = [];
  for (const card of Array.isArray(shopCards) ? shopCards : []) {
    const shopId = card?.shopId ?? card?.shop?.id;
    if (shopId == null) continue;
    const id = String(shopId);
    if (seenShopIds.has(id)) continue;
    seenShopIds.add(id);
    selected.push({
      ...card,
      products: takeUniqueProducts(card.products, seenProductIds),
    });
  }
  return selected;
}

export function hasUnshownProducts(products = [], displayedIds = new Set()) {
  return products.some((product) => (
    product?.id != null && !displayedIds.has(String(product.id))
  ));
}
