import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getHomePopularProducts, getHomeProductCatalog, hasUnshownProducts, takeUniqueProducts, takeUniqueShopCards } from '../src/homeProducts.mjs';

test('Home catalog includes every demo and public seller product once by ID', () => {
  const catalog = getHomeProductCatalog(
    [
      { id: 'demo-1', name: 'Produit demo' },
      { id: 'shared-id', name: 'Ancien produit' },
    ],
    [
      { id: 'seller-1', name: 'Produit vendeur' },
      { id: 'shared-id', name: 'Produit public vendeur' },
    ],
  );

  assert.deepEqual(catalog.map((product) => product.id), ['demo-1', 'shared-id', 'seller-1']);
  assert.equal(catalog.find((product) => product.id === 'shared-id').name, 'Produit public vendeur');
});

test('Home product sections share a 30-card cap without repeating product IDs', () => {
  const seen = new Set();
  const firstSection = takeUniqueProducts([{ id: '1' }, { id: '2' }], seen, 2);
  const nextSection = takeUniqueProducts([{ id: '2' }, { id: '3' }], seen, 2);
  assert.deepEqual([...firstSection, ...nextSection].map((product) => product.id), ['1', '2', '3']);
});

test('recently viewed products appear in popular without repeating other home products or shops', () => {
  const seenProductIds = new Set();
  const recentlyViewed = takeUniqueProducts([{ id: 'recent' }, { id: 'recent' }], seenProductIds, 8);
  const followed = takeUniqueProducts([{ id: 'followed' }, { id: 'recent' }], seenProductIds, 5);
  const shops = takeUniqueShopCards([
    { shopId: 'shop-a', products: [{ id: 'recent' }, { id: 'followed' }, { id: 'preview' }, { id: 'preview' }] },
    { shopId: 'shop-a', products: [{ id: 'duplicate-shop-product' }] },
    { shopId: 'shop-b', products: [{ id: 'preview' }, { id: 'shop-only' }] },
  ], new Set(), seenProductIds);
  const sponsored = takeUniqueProducts([{ id: 'preview' }, { id: 'sponsored' }], seenProductIds, 6);
  const popular = getHomePopularProducts(
    [{ id: 'recent' }, { id: 'sponsored' }, { id: 'popular' }],
    recentlyViewed,
    seenProductIds,
    8,
  );
  const displayedProductIds = [
    ...followed,
    ...shops.flatMap((shop) => shop.products),
    ...sponsored,
    ...popular,
  ].map((product) => product.id);

  assert.deepEqual(shops.map((shop) => shop.shopId), ['shop-a', 'shop-b']);
  assert.deepEqual(displayedProductIds, ['followed', 'preview', 'shop-only', 'sponsored', 'recent', 'popular']);
  assert.equal(new Set(displayedProductIds).size, displayedProductIds.length);
});

test('Home caps product cards at 30 and only links when products are hidden', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');

  assert.match(home, /getHomeProductCatalog\(catalog\.products \|\| \[\], \[\]\)/);
  assert.match(home, /catalog\.ads \|\| \[\]/);
  assert.match(home, /const MAX_HOME_PRODUCTS = 30/);
  assert.match(home, /takeUniqueProducts/);
  assert.match(home, /const selectedProductIds = new Set\(\);[\s\S]*?const recentlyViewedProducts = takeUniqueProducts[\s\S]*?selectedProductIds/);
  assert.match(home, /takeUniqueShopCards\(/);
  assert.match(home, /MAX_HOME_PRODUCTS - selectedHomeProductCount/);
  assert.match(home, /hasMoreHomeProducts && \(/);
  assert.match(home, /<H t="À découvrir" \/>/);
  assert.doesNotMatch(home, /Autres produits/);
  assert.match(home, /Aller sur l’onglet Market pour voir tous les produits/);
  assert.match(home, /navigation\.navigate\('Market'\)/);
  assert.doesNotMatch(home, /allProducts\.slice/);
  assert.doesNotMatch(home, /newArrivals = .*slice\(0, 8\)/);
});

test('Home removes the recently viewed product list and moves those products into popular', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');

  assert.doesNotMatch(home, /recentlyViewedProducts\.length > 0/);
  assert.doesNotMatch(home, /data=\{recentlyViewedProducts\}/);
  assert.match(home, /getHomePopularProducts\([\s\S]*?recentlyViewedProducts[\s\S]*?selectedProductIds/);
  assert.match(home, /<H t="Produits populaires"/);
});

test('Home gives Market category photos separate tiles and preserves the old icon fallback', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const discovery = readFileSync(new URL('../src/marketDiscoveryCategories.js', import.meta.url), 'utf8');
  assert.match(home, /const categoryPhoto = c\.image/);
  assert.match(home, /discoveryCategories\.map/);
  assert.match(home, /const categoryImage = icons\[c\.name\]/);
  assert.match(home, /marketCategoryTile/);
  assert.match(home, /marketCategoryPhoto/);
  assert.match(discovery, /market-category-personal-care\.webp/);
  assert.match(discovery, /market-category-makeup\.webp/);
  assert.match(discovery, /market-category-shoes\.webp/);
  assert.match(discovery, /market-category-motors\.webp/);
});

test('the Market link is needed only when unique products remain hidden', () => {
  const products = Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1) }));
  const displayed = new Set(products.slice(0, 30).map((product) => product.id));
  assert.equal(hasUnshownProducts(products.slice(0, 30), displayed), false);
  assert.equal(hasUnshownProducts(products, displayed), true);
});
