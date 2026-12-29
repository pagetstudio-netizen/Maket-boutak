import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const screens = [
  'CartScreen',
  'CategoryScreen',
  'CheckoutScreen',
  'OrdersScreen',
  'ProductScreen',
  'SellerCodesScreen',
  'SellerFinanceScreens',
  'SellerProductScreens',
  'SellerProfileScreen',
  'SellerScreen',
  'SellerScreens',
  'SellerStorageScreen',
  'SupportScreen',
  'TrackingScreen',
];

test('both supplied empty-state illustrations are bundled as image assets', () => {
  assert.match(ui, /emptyStateArt = \{\s*default: require\('\.\.\/assets\/empty-states\/default\.png'\),\s*lost: require\('\.\.\/assets\/empty-states\/lost\.png'\)/);
  assert.equal(existsSync(new URL('../assets/empty-states/default.png', import.meta.url)), true);
  assert.equal(existsSync(new URL('../assets/empty-states/lost.png', import.meta.url)), true);
});

test('the reusable empty state renders one selected illustration at a time', () => {
  assert.match(ui, /source=\{emptyStateArt\[variant\] \|\| emptyStateArt\.default\}/);
  assert.equal((ui.match(/source=\{emptyStateArt\[variant\]/g) || []).length, 1);
});

test('empty screens use the supplied illustrations without showing both variants together', () => {
  for (const screen of screens) {
    const content = readFileSync(new URL(`../src/screens/${screen}.js`, import.meta.url), 'utf8');
    if (screen === 'CartScreen') {
      assert.match(content, /Ionicons name="cart-outline"/, 'CartScreen should use the reference cart icon');
      continue;
    }
    assert.match(content, /EmptyStateIllustration/, `${screen} should use the shared empty illustration`);
  }
});

test('favorites stays a compact wishlist and always renders catalog recommendations', () => {
  const content = readFileSync(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
  assert.match(content, /testID="favorites-recommendations"/);
  assert.match(content, /catalogProducts[\s\S]*favoriteIds\.has\(String\(product\.id\)\)/);
  assert.match(content, /FavoritesScreen[\s\S]*Articles \(\{list\.length\}\)/);
  for (const control of ['favorites-sort', 'favorites-category-filter', 'favorites-state-filter', 'favorites-filter']) {
    assert.match(content, new RegExp(`testID="${control}"`));
  }
  assert.match(content, /favorites-promo-shortcut/);
  assert.match(content, /hasProductDiscount\(product\)/);
  assert.match(content, /stock > 0 && stock <= 5/);
  assert.doesNotMatch(content, /Planches|Boards/);
  assert.doesNotMatch(content, /De retour en stock/);
});
