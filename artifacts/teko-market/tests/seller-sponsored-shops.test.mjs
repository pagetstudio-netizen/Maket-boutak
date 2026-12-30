import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getSponsoredShopCards } from '../src/sponsoredShops.mjs';
import { getSponsoredCarouselNavigation } from '../src/sponsoredCarousel.mjs';

test('sponsored demo products group into a shop card with up to three products', () => {
  const shop = { id: 'shop-a', name: 'Boutique A', cert: true, rating: 4.8 };
  const products = [
    { id: 'p1', seller: 'shop-a', sponsored: true },
    { id: 'p2', seller: 'shop-a' },
    { id: 'p3', seller: 'shop-a' },
    { id: 'p4', seller: 'shop-a' },
    { id: 'p5', seller: 'shop-b', sponsored: true },
  ];

  const cards = getSponsoredShopCards({
    demoProducts: products,
    demoSellers: [shop, { id: 'shop-b', name: 'Boutique B' }],
  });

  assert.equal(cards.length, 2);
  assert.equal(cards[0].shop.name, 'Boutique A');
  assert.equal(cards[0].shop.rating, null);
  assert.equal(cards[0].shop.reviewCount, 0);
  assert.deepEqual(cards[0].products.map((product) => product.id), ['p1', 'p2', 'p3']);
});

test('sponsored shop stars come only from verified ratings on that shop’s products', () => {
  const cards = getSponsoredShopCards({
    demoProducts: [
      { id: 'p1', seller: 'shop-a', sponsored: true },
      { id: 'p2', seller: 'shop-a' },
    ],
    demoSellers: [{ id: 'shop-a', name: 'Boutique A', rating: 4.8 }],
    productReviews: [
      { id: 'r1', orderId: 'o1', productId: 'p1', rating: 5, verifiedPurchase: true },
      { id: 'r2', orderId: 'o2', productId: 'p2', rating: 4, verifiedPurchase: true },
      { id: 'r3', orderId: 'o3', productId: 'p2', rating: 1, verifiedPurchase: false },
      { id: 'r4', orderId: 'o4', productId: 'other', rating: 1, verifiedPurchase: true },
    ],
  });

  assert.equal(cards[0].shop.rating, 4.5);
  assert.equal(cards[0].shop.reviewCount, 2);
});

test('only active campaigns from published seller shops and products are displayed', () => {
  const now = Date.parse('2026-12-04T12:00:00.000Z');
  const cards = getSponsoredShopCards({
    now,
    sellerShops: [
      { id: 'live-shop', name: 'Boutique publique', status: 'published', cert: false },
      { id: 'draft-shop', name: 'Brouillon', status: 'draft' },
    ],
    sellerProducts: [
      { id: 'live-1', shopId: 'live-shop', status: 'published' },
      { id: 'live-2', shopId: 'live-shop', status: 'published' },
      { id: 'live-3', shopId: 'live-shop', status: 'published' },
      { id: 'live-4', shopId: 'live-shop', status: 'published' },
      { id: 'draft-product', shopId: 'draft-shop', status: 'draft' },
    ],
    campaigns: [
      { id: 'shop-campaign', shopId: 'live-shop', targetType: 'shop', status: 'active', startedAt: '2026-12-01T12:00:00.000Z', days: 7 },
      { id: 'live-1', shopId: 'live-shop', targetType: 'product', status: 'active', startedAt: '2026-12-01T12:00:00.000Z', days: 7 },
      { id: 'draft-product', shopId: 'draft-shop', status: 'active', days: 7 },
      { id: 'expired', productId: 'live-2', shopId: 'live-shop', status: 'active', startedAt: '2026-11-01T12:00:00.000Z', days: 2 },
      { id: 'paused', productId: 'live-3', shopId: 'live-shop', status: 'paused', days: 7 },
    ],
  });

  assert.equal(cards.length, 1);
  assert.equal(cards[0].shop.name, 'Boutique publique');
  assert.equal(cards[0].isShopSponsored, true);
  assert.deepEqual(cards[0].products.map((product) => product.id), ['live-1', 'live-2', 'live-3']);
});

test('home renders its sponsored-shop carousel as a distinct section', () => {
  const source = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const section = readFileSync(new URL('../src/components/SponsoredShopsSection.js', import.meta.url), 'utf8');
  const demo = readFileSync(new URL('../src/demo.js', import.meta.url), 'utf8');
  assert.match(source, /<SponsoredShopsSection/);
  assert.match(source, /<SponsoredProductsSection/);
  assert.match(section, /Boutiques sponsorisées/);
  assert.doesNotMatch(section, /Non certifiée|Non certifié|Non vérifié/);
  assert.doesNotMatch(source, /<H t="TEKO Ads"/);
  assert.match(demo, /demoSponsoredProductIds = new Set\(\['1', '8', '20'\]\)/);
  assert.match(section, /onContentSizeChange/);
  assert.match(section, /<ScrollView[\s\S]*?horizontal/);
  assert.match(section, /navigationControl\?\.side === 'left'/);
  assert.match(section, /navigationControl\?\.side === 'right'/);
  const nameRowStart = section.indexOf('<View style={s.nameRow}>');
  const nameRowEnd = section.indexOf('</View>', nameRowStart);
  const nameRow = section.slice(nameRowStart, nameRowEnd);
  assert.ok(nameRow.indexOf('<Text') < nameRow.indexOf('MaterialIcons name="verified"'));
  assert.doesNotMatch(section.match(/nameRow: \{([^}]+)\}/)?.[1] || '', /justifyContent/);
  const shopNameStyle = section.match(/shopName: \{([^}]+)\}/)?.[1] || '';
  assert.match(shopNameStyle, /flexShrink: 1/);
  assert.doesNotMatch(shopNameStyle, /flex: 1/);
});

test('home keeps sponsored shops conditional while tightening category-to-product spacing', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const shops = readFileSync(new URL('../src/components/SponsoredShopsSection.js', import.meta.url), 'utf8');
  const products = readFileSync(new URL('../src/components/SponsoredProductsSection.js', import.meta.url), 'utf8');

  assert.match(home, /categoryHeader: \{[^}]*marginTop: 14,[^}]*marginBottom: 7,[^}]*paddingBottom: 4/);
  assert.match(home, /categoryItem: \{ minHeight: 88/);
  assert.match(home, /hr: \{[^}]*marginTop: 16, marginBottom: 10/);
  assert.match(shops, /if \(!shops\.length\) return null/);
  assert.match(shops, /section: \{ marginTop: 16 \}/);
  assert.match(products, /section: \{ marginTop: 16 \}/);
});

test('sponsored shop arrow advances right until the end, then moves left to go back', () => {
  assert.deepEqual(getSponsoredCarouselNavigation(0, 700, 300), {
    visible: true,
    side: 'right',
    direction: 'forward',
    target: 300,
  });
  assert.deepEqual(getSponsoredCarouselNavigation(700, 700, 300), {
    visible: true,
    side: 'left',
    direction: 'back',
    target: 400,
  });
  assert.deepEqual(getSponsoredCarouselNavigation(400, 700, 300), {
    visible: true,
    side: 'right',
    direction: 'forward',
    target: 700,
  });
  assert.equal(getSponsoredCarouselNavigation(0, 0, 300).visible, false);
});
