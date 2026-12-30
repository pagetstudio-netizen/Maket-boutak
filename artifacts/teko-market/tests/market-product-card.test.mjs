import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const market = readFileSync(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8');
const sponsored = readFileSync(new URL('../src/components/SponsoredProductsSection.js', import.meta.url), 'utf8');

test('product cards keep product brands separate from the seller shop identity', () => {
  assert.match(ui, /const productBrand = typeof p\.brand === 'string' \? p\.brand\.trim\(\) : ''/);
  assert.match(ui, /const marketIdentityName = productBrand/);
  assert.match(ui, /const marketIdentityKind = 'Marque'/);
  assert.match(ui, /const displayShopName = String\(displayShop\?\.name \|\| p\.shopName \|\| p\.sellerName \|\| ''\)\.trim\(\)/);
  assert.match(ui, /isCertifiedShop && <MaterialIcons name="verified" size=\{13\}/);
  assert.match(ui, /<Text numberOfLines=\{1\} style=\{u\.productShopName\}>\{displayShopName\}<\/Text>/);
  assert.doesNotMatch(ui, /marketIdentityName = [^;]*sellerName|marketIdentityName = [^;]*shopName/);
  assert.match(ui, /const productCategory = \(typeof p\.cat === 'string' && p\.cat\.trim\(\)\)[\s\S]*?p\.category/);
  assert.match(ui, /testID="market-product-category"/);
  assert.match(ui, /<Text style=\{u\.marketCategoryLabel\}>Catégorie<\/Text>/);
  assert.match(ui, /showShopIdentity && !!marketIdentityName/);
  assert.doesNotMatch(ui, /(?:soldCount|salesCount|unitsSold)\s*\|\|\s*\d+/);
  assert.match(ui, /hasProductDiscount\(p\).*productDiscountLabel\(p\)/);
  assert.match(ui, /fcfa\(p\.price\)/);
});

test('Home and Market discovery cards share the reference-style product presentation', () => {
  assert.match(home, /const homeShopsById = new Map\(\(catalog\.shops \|\| \[\]\)\.map/);
  assert.match(home, /<PCard p=\{item\} w=\{160\} showShopIdentity shopIdentity=\{getProductShop\(item\)\} \/>/);
  assert.match(home, /<PCard key=\{p\.id\} p=\{p\} w="48%" showShopIdentity shopIdentity=\{getProductShop\(p\)\} \/>/);
  assert.match(market, /<PCard[\s\S]*?showShopIdentity[\s\S]*?showMarketCardSurface/);
  assert.match(market, /scroll: \{ flex: 1, backgroundColor: colors\.canvas \}/);
  assert.match(ui, /showMarketCardSurface && u\.marketCardSurface/);
  assert.match(ui, /marketCardSurface: \{ backgroundColor: colors\.white, borderWidth: 0\.5, borderColor: `\$\{colors\.line\}80`, borderRadius: 8/);
  assert.match(ui, /marketCard: \{ padding: 0, borderWidth: 0, borderRadius: 7/);
  assert.match(ui, /shadowOpacity: 0\.03, shadowRadius: 4/);
  assert.match(sponsored, /<PCard p=\{item\} w=\{160\} showShopIdentity \/>/);
});

test('favorite actions stay on the card and variant-required add actions open product details', () => {
  assert.match(ui, /!showShopIdentity && \(\s*<Pressable/);
  assert.match(ui, /onPress=\{\(event\) => \{\s*event\.stopPropagation\(\);\s*if \(f\)/);
  assert.match(ui, /const requiresVariant = Array\.isArray\(p\?\.variants\?\.inventory\) && p\.variants\.inventory\.length > 0/);
  assert.match(ui, /if \(requiresVariant\) \{\s*nav\.navigate\('Product', \{ id: p\.id \}\);\s*return;\s*\}\s*add\(p\);/);
  assert.match(ui, /accessibilityLabel=\{requiresVariant \? `Choisir une variante pour \$\{p\.name\}` : 'Ajouter au panier'\}/);
  assert.match(ui, /testID=\{`product-card-add-\$\{p\.id\}`\}/);
  assert.match(ui, /onPress=\{\(\) => nav\.navigate\('Product', \{ id: p\.id \}\)\}/);
});

test('Market add action is an icon-only control with no fabricated sales copy', () => {
  assert.match(ui, /<Ionicons name="cart-outline" size=\{19\} color=\{colors\.forest\} \/>/);
  assert.doesNotMatch(ui, /vendus|ventes|unités vendues/i);
});
