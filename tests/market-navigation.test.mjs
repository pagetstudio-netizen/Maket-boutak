import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterMarketShops, getMarketShops } from '../src/marketShops.mjs';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const homeSource = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const marketScreen = readFileSync(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8');

test('Market is the discovery tab and Cart remains a separate stack destination', () => {
  assert.match(appSource, /name="Market" component=\{MarketScreen\}/);
  assert.match(appSource, /initialRouteName="Market"/);
  assert.match(appSource, /name="Cart" component=\{CartScreen\}/);
  assert.match(homeSource, /navigate\('Cart'\)/);
  assert.match(productSource, /navigation\.navigate\('Cart'\)/);
  assert.doesNotMatch(appSource, /Tab\.Screen name="Panier"/);
});

test('market catalog includes demo shops and only public session shops', () => {
  const shops = getMarketShops({
    demoSellers: [{ id: 's1', name: 'Akossiwa', cert: true }],
    demoProducts: [{ seller: 's1', cat: 'Mode' }],
    sessionShops: [
      { id: 'public', name: 'Visible', status: 'published', categories: ['Mode'] },
      { id: 'private', name: 'Private', status: 'published', visibility: 'private' },
      { id: 'draft', name: 'Draft', status: 'draft' },
    ],
  });
  assert.deepEqual(shops.map((shop) => shop.id), ['public', 's1']);
  assert.deepEqual(shops.find((shop) => shop.id === 's1').categories, ['Mode']);
  assert.deepEqual(filterMarketShops(shops, { query: 'akossiwa' }).map((shop) => shop.id), ['s1']);
  assert.deepEqual(filterMarketShops(shops, { category: 'Mode' }).map((shop) => shop.id), ['public', 's1']);
  assert.deepEqual(filterMarketShops(shops, { query: 'invisible' }), []);
});

test('Market renders only shop entries, category/search filters, and cert indicator conditionally', () => {
  assert.match(marketScreen, /MaterialIcons name="verified"/);
  assert.match(marketScreen, /shop\.cert === true/);
  assert.match(marketScreen, /getMarketShops/);
  assert.match(marketScreen, /filterMarketShops/);
  assert.match(marketScreen, /stickyHeaderIndices=\{\[1\]\}/);
  assert.match(marketScreen, /navigation\.navigate\('SellerProfile', \{ id: shop\.id \}\)/);
  assert.doesNotMatch(marketScreen, /PCard|ProductCard|navigation\.navigate\('Product'/);
});
