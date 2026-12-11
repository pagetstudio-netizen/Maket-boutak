export function getHomeProductCatalog(demoProducts = [], publicSellerProducts = []) {
  const productsById = new Map();
  for (const product of [...demoProducts, ...publicSellerProducts]) {
    if (product?.id == null) continue;
    productsById.set(String(product.id), product);
  }
  return [...productsById.values()];
}
