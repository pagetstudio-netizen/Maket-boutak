function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .trim();
}

export function filterMarketProducts(products = [], { query = '', category = 'Tout' } = {}) {
  const search = normalize(query);
  const categories = Array.isArray(category) ? category : [category];
  return products.filter((product) => {
    const productCategory = product.cat || product.category;
    if (!categories.includes('Tout') && !categories.includes(productCategory)) return false;
    if (!search) return true;
    const searchable = normalize([
      product.name,
      productCategory,
      product.description,
      product.desc,
      product.shopName,
      product.sellerName,
    ].filter(Boolean).join(' '));
    return searchable.includes(search);
  });
}
