import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const screen = await readFile(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const ui = await readFile(new URL('../src/ui.js', import.meta.url), 'utf8');

test('product details keep the reference layout and its existing purchase actions', () => {
  assert.match(screen, /Text style=\{s\.h\}>Description<\/Text>/);
  assert.match(screen, /Text style=\{s\.h\}>Caractéristiques<\/Text>/);
  assert.match(screen, /p\.description \|\| p\.desc/);
  assert.match(screen, /t="Ajouter"[\s\S]*?icon="cart-outline"[\s\S]*?disabled=\{!canAddProduct\}/);
  assert.match(screen, /t="Commander maintenant"[\s\S]*?numberOfLines=\{1\}[\s\S]*?disabled=\{!canAddProduct\}/);
  assert.match(screen, /Choisissez une variante/);
  assert.match(screen, /getProductVariantOptions\(p\)/);
  assert.match(screen, /purchaseButton: \{ flex: 1\.5/);
  assert.match(ui, /btnVertical: \{ flexDirection: 'column'/);
  assert.match(screen, /navigation\.navigate\('Checkout'\)/);
});

test('product cards and product details show shop delivery zones and entered tariffs', () => {
  assert.match(ui, /getProductDeliveryDisplayInfo\(p, displayShop\)/);
  assert.match(ui, /Zones : \{shopDelivery\.areas\.join\(' · '\)\}/);
  assert.match(ui, /shopDelivery\.rates\.map/);
  assert.match(screen, /getProductDeliveryDisplayInfo\(p, productShop\)/);
  assert.match(screen, /Zones desservies : \{shopDelivery\.areas\.join\(' · '\)\}/);
  assert.match(screen, /Tarifs par zone :/);
  assert.doesNotMatch(screen, /Frais :.*par article/);
});

test('product details keep verified reviews and the seller profile without a map button', () => {
  assert.match(screen, /getEligibleReviewOrder/);
  assert.match(screen, /Avis vérifiés/);
  assert.match(screen, /navigation\.navigate\('SellerProfile', \{ id: sel\.id \}\)/);
  assert.match(screen, /Voir la boutique/);
  assert.doesNotMatch(screen, /Voir la carte|Linking\.openURL/);
});

test('seller certification icon sits beside the shop name in product details', () => {
  const rowStart = screen.indexOf('<View style={s.sellerNameRow}>');
  const rowEnd = screen.indexOf('</View>', rowStart);
  const row = screen.slice(rowStart, rowEnd);
  assert.ok(row.indexOf('<Text') < row.indexOf('MaterialIcons name="verified"'));
  assert.doesNotMatch(screen, /CertBadge/);
});

test('favorite control is a compact round red heart button', () => {
  assert.match(screen, /fav: \{ width: 36, height: 36, borderRadius: 18/);
  assert.match(screen, /color="#E11D48"/);
});
