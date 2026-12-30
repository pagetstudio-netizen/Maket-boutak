import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { prioritizeProducts } from '../src/productPriority.mjs';

test('sponsored products rank first, then certified shops, while preserving the normal sort within each group', () => {
  const products = [
    { id: 'regular', shopId: 'regular-shop', rating: 5 },
    { id: 'certified-low', shopId: 'certified-shop', rating: 3 },
    { id: 'sponsored', shopId: 'regular-shop', rating: 1, sponsored: true },
    { id: 'certified-high', shopId: 'certified-shop', rating: 4 },
  ];
  const shops = [
    { id: 'regular-shop', cert: false },
    { id: 'certified-shop', cert: true },
  ];

  assert.deepEqual(
    prioritizeProducts(products, shops, (a, b) => b.rating - a.rating).map(({ id }) => id),
    ['sponsored', 'certified-high', 'certified-low', 'regular'],
  );
});

test('home, market, and category keep paid products above organic discovery results', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const market = readFileSync(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8');
  const category = readFileSync(new URL('../src/screens/CategoryScreen.js', import.meta.url), 'utf8');
  assert.match(home, /<SponsoredProductsSection products=\{sponsoredProductBatches\[0\] \|\| \[\]\} \/>[\s\S]*?<H t="Produits populaires"/);
  assert.match(home, /prioritizeProducts\(/);
  assert.match(market, /<SponsoredProductsSection products=\{visibleSponsoredProducts\} \/>[\s\S]*?<View style=\{s\.productsHeading\}/);
  assert.match(market, /regularVisibleProducts = prioritizeProducts/);
  assert.match(category, /list = prioritizeProducts\(/);
});
