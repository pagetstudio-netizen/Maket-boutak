import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getSponsoredProducts } from '../src/sponsoredProducts.mjs';

test('sponsored products include active seller campaigns and exclude unpublished or private items', () => {
  const now = Date.parse('2026-12-11T12:00:00.000Z');
  const sponsored = getSponsoredProducts({
    now,
    demoProducts: [
      { id: 'demo-ad', seller: 's1', sponsored: true },
      { id: 'demo-normal', seller: 's1', sponsored: false },
    ],
    sellerShops: [
      { id: 'public-shop', status: 'published' },
      { id: 'private-shop', status: 'published', visibility: 'private' },
      { id: 'draft-shop', status: 'draft' },
    ],
    sellerProducts: [
      { id: 'live-product', shopId: 'public-shop', status: 'published' },
      { id: 'private-product', shopId: 'private-shop', status: 'published' },
      { id: 'draft-product', shopId: 'draft-shop', status: 'published' },
      { id: 'shop-campaign-product', shopId: 'public-shop', status: 'published' },
      { id: 'unpublished-product', shopId: 'public-shop', status: 'draft' },
    ],
    campaigns: [
      { id: 'live-product', shopId: 'public-shop', status: 'active', startedAt: '2026-12-10T12:00:00.000Z', days: 7 },
      { id: 'shop-campaign', shopId: 'public-shop', targetType: 'shop', status: 'active', days: 7 },
      { id: 'private-product', shopId: 'private-shop', status: 'active', days: 7 },
      { id: 'draft-product', shopId: 'draft-shop', status: 'active', days: 7 },
      { id: 'unpublished-product', shopId: 'public-shop', status: 'active', days: 7 },
      { id: 'expired-product', productId: 'live-product', shopId: 'public-shop', status: 'active', startedAt: '2026-11-01T12:00:00.000Z', days: 1 },
    ],
  });

  assert.deepEqual(sponsored.map((product) => product.id), ['demo-ad', 'live-product']);
  assert.ok(sponsored.every((product) => product.sponsored === true));
});

test('Home displays sponsored product cards as a separate horizontal section before popular products', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const section = readFileSync(new URL('../src/components/SponsoredProductsSection.js', import.meta.url), 'utf8');
  const shopsPosition = home.indexOf('<SponsoredShopsSection');
  const sponsoredProductsPosition = home.indexOf('<SponsoredProductsSection');
  const popularProductsPosition = home.indexOf('<H t="Produits populaires"');

  assert.match(home, /getSponsoredProducts/);
  assert.match(home, /chunkSponsoredItems/);
  assert.match(home, /shops=\{sponsoredShopBatches\[0\] \|\| \[\]\}/);
  assert.match(home, /products=\{sponsoredProductBatches\[0\] \|\| \[\]\}/);
  assert.match(home, /sponsoredShopBatches\.slice\(1\)\.map/);
  assert.match(home, /sponsoredProductBatches\.slice\(1\)\.map/);
  assert.ok(sponsoredProductsPosition > shopsPosition);
  assert.ok(sponsoredProductsPosition < popularProductsPosition);
  assert.match(section, /<FlatList[\s\S]*?horizontal/);
  assert.match(section, /<PCard p=\{item\} w=\{160\} showShopIdentity/);
  assert.match(section, /Produits sponsorisés/);
  assert.doesNotMatch(section, /Boutiques sponsorisées|SponsoredShopCard/);
});
