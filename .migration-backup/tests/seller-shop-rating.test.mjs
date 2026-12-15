import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getShopRatingSummary } from '../src/shopRating.mjs';

test('shop rating averages unique verified product reviews and rounds to one decimal', () => {
  const summary = getShopRatingSummary({
    products: [{ id: 'p1' }, { id: 'p2' }],
    productReviews: [
      { orderId: 'o1', productId: 'p1', rating: 5, verifiedPurchase: true },
      { orderId: 'o2', productId: 'p2', rating: 4, verifiedPurchase: true },
      { orderId: 'o2', productId: 'p2', rating: 1, verifiedPurchase: true },
      { orderId: 'o3', productId: 'p2', rating: 1, verifiedPurchase: true },
      { orderId: 'o4', productId: 'p1', rating: 5, verifiedPurchase: false },
      { orderId: 'o5', productId: 'outside', rating: 5, verifiedPurchase: true },
      { orderId: 'o6', productId: 'p1', rating: 6, verifiedPurchase: true },
    ],
  });

  assert.deepEqual(summary, { rating: 3.3, reviewCount: 3 });
});

test('shops without verified product reviews have no star rating', () => {
  assert.deepEqual(getShopRatingSummary({
    products: [{ id: 'p1' }],
    productReviews: [],
  }), { rating: null, reviewCount: 0 });
});

test('hidden reviews do not contribute to public shop ratings', () => {
  assert.deepEqual(getShopRatingSummary({
    products: [{ id: 'p1' }],
    productReviews: [
      { orderId: 'o1', productId: 'p1', rating: 1, verifiedPurchase: true, isHidden: true },
      { orderId: 'o2', productId: 'p1', rating: 5, verifiedPurchase: true, is_hidden: true },
      { orderId: 'o3', productId: 'p1', rating: 4, verifiedPurchase: true },
    ],
  }), { rating: 4, reviewCount: 1 });
});

test('shop rating UI uses verified product reviews instead of saved shop scores', () => {
  const profile = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
  const product = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const sponsored = readFileSync(new URL('../src/components/SponsoredShopsSection.js', import.meta.url), 'utf8');

  assert.match(profile, /getShopRatingSummary/);
  assert.match(product, /getShopRatingSummary/);
  assert.match(home, /productReviews/);
  assert.match(sponsored, /reviewCount > 0/);
  assert.doesNotMatch(profile, /x\.rating/);
  assert.doesNotMatch(product, /sel\.rating/);
});
