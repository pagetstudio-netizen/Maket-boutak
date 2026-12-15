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

export function splitMarketShopsBySponsored(filteredShops = [], sponsoredCards = []) {
  const sponsoredIds = new Set(
    sponsoredCards
      .map((card) => String(card.shopId || card.shop?.id || ''))
      .filter(Boolean),
  );
  const visibleIds = new Set(filteredShops.map((shop) => String(shop.id)));

  return {
    sponsored: sponsoredCards.filter((card) => (
      visibleIds.has(String(card.shopId || card.shop?.id || ''))
    )),
    regular: filteredShops.filter((shop) => !sponsoredIds.has(String(shop.id))),
  };
}

export function getMarketSponsoredSections(regularShops = [], sponsoredBatches = [], shopsPerGroup = 4) {
  const groupSize = Math.max(1, Math.floor(Number(shopsPerGroup)) || 4);
  const sections = [];
  let sponsoredIndex = 0;

  for (let start = 0; start < regularShops.length; start += groupSize) {
    sections.push({ type: 'regular', items: regularShops.slice(start, start + groupSize) });
    if (sponsoredIndex < sponsoredBatches.length) {
      sections.push({ type: 'sponsored', items: sponsoredBatches[sponsoredIndex] });
      sponsoredIndex += 1;
    }
  }

  while (sponsoredIndex < sponsoredBatches.length) {
    sections.push({ type: 'sponsored', items: sponsoredBatches[sponsoredIndex] });
    sponsoredIndex += 1;
  }

  return sections;
}
