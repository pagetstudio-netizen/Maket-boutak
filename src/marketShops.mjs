import { getPublicSellerShops } from './sellerShops.mjs';

export function normalizeMarketSearch(value) {
  return String(value || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function getMarketShops({ demoSellers = [], demoProducts = [], sessionShops = [], currentShop = null } = {}) {
  const session = getPublicSellerShops(sessionShops, currentShop).map((shop) => ({
    ...shop,
    desc: shop.description || shop.desc || '',
    categories: Array.isArray(shop.categories) && shop.categories.length
      ? shop.categories
      : shop.category ? [shop.category] : [],
    source: 'session',
  }));
  const demo = demoSellers.map((seller) => ({
    ...seller,
    categories: [...new Set(demoProducts
      .filter((product) => String(product.seller) === String(seller.id))
      .map((product) => product.cat)
      .filter(Boolean))],
    source: 'demo',
  }));
  const sessionIds = new Set(session.map((shop) => String(shop.id)));
  return [...session, ...demo.filter((shop) => !sessionIds.has(String(shop.id)))];
}

export function filterMarketShops(shops = [], { query = '', category = 'Tout' } = {}) {
  const normalizedQuery = normalizeMarketSearch(query);
  return shops.filter((shop) => {
    const categories = Array.isArray(shop.categories) ? shop.categories : [];
    if (category !== 'Tout' && !categories.includes(category)) return false;
    if (!normalizedQuery) return true;
    const text = normalizeMarketSearch([
      shop.name, shop.city, shop.desc, shop.description, ...categories,
    ].filter(Boolean).join(' '));
    return text.includes(normalizedQuery);
  });
}
