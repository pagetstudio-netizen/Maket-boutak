import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('saved shop logos appear in the seller dashboard, drawer, and shop picker', async () => {
  const shared = await readFile(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');

  assert.match(shared, /function shopLogoUri\(shop\)/);
  assert.match(shared, /logo\?\.uri \|\| logo\?\.image/);
  assert.match(shared, /source=\{\{ uri \}\}/);
  assert.match(shared, /ShopLogo shop=\{shop\} style=\{s\.shopPickerIcon\}/);
  assert.match(shared, /ShopLogo shop=\{shop\} style=\{s\.drawerMark\}/);
  assert.match(shared, /ShopLogo shop=\{item\} style=\{s\.shopOptionIcon\}/);
  assert.match(shared, /shop\?\.logo\?\.icon \|\| 'storefront-outline'/);
});

test('customer-facing shop pages keep rendering uploaded logo images', async () => {
  const [profile, sponsoredShops] = await Promise.all([
    readFile(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/SponsoredShopsSection.js', import.meta.url), 'utf8'),
  ]);

  assert.match(profile, /source=\{\{ uri: logoUri \}\}/);
  assert.match(sponsoredShops, /shopLogo\(shop\)/);
  assert.match(sponsoredShops, /<Image source=\{logo\} style=\{s\.avatarImage\}/);
});
