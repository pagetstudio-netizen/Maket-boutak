import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const product = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const shopProfile = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const shopBanner = readFileSync(new URL('../src/components/ShopBanner.js', import.meta.url), 'utf8');

test('image preview remains available as an explicit opt-in', () => {
  assert.match(ui, /export function ImagePreviewModal/);
  assert.match(ui, /<Modal visible=\{visible\} transparent animationType="fade"/);
  assert.match(ui, /accessibilityLabel="Fermer"/);
  assert.match(ui, /event\.stopPropagation\(\)/);
  assert.match(ui, /Agrandir l’image/);
});

test('product cards navigate to the detail page when their image is tapped', () => {
  assert.match(ui, /nav\.navigate\('Product', \{ id: p\.id \}\)/);
  assert.match(ui, /style=\{\[u\.img, showShopIdentity && u\.marketImg\]\}[\s\S]*?preview=\{false\}[\s\S]*?previewTitle=\{p\.name\}/);
});

test('product gallery previews open from the main image while thumbnails keep selection behavior', () => {
  assert.match(product, /previewTitle=\{p\.name\}/);
  assert.match(product, /preview=\{false\}/);
});

test('shop profile keeps its circular logo and classic details layout without a banner', () => {
  assert.doesNotMatch(shopProfile, /<ShopBanner|getShopBannerUri/);
  assert.match(shopProfile, /<View style=\{s\.identity\}>/);
  assert.match(shopProfile, /avatarRing/);
  assert.match(shopProfile, /source=\{\{ uri: logoUri \}\}/);
  assert.match(shopProfile, /certificationText/);
  assert.match(shopProfile, /Description de la boutique/);
  assert.match(shopProfile, /locationRow/);
  const nameRowStart = shopProfile.indexOf('<View style={s.nameRow}>');
  const nameRowEnd = shopProfile.indexOf('</View>', nameRowStart);
  const nameRow = shopProfile.slice(nameRowStart, nameRowEnd);
  assert.ok(nameRow.indexOf('<Text') < nameRow.indexOf('MaterialIcons name="verified"'));
  assert.doesNotMatch(shopProfile, /Agrandir le logo/);
  assert.doesNotMatch(shopProfile, /AccountAvatarButton|ImagePreviewModal/);
  assert.match(shopBanner, /showLogo = true/);
});
