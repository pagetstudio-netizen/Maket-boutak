import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { getNextCategoryScrollOffset, isCategoryScrollAtEnd } from '../src/categoryScroll.mjs';

const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const demo = readFileSync(new URL('../src/demo.js', import.meta.url), 'utf8');
const icons = readFileSync(new URL('../src/icons.js', import.meta.url), 'utf8');
const shopForm = readFileSync(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
const productForm = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');

test('customer home search uses the requested prompt', () => {
  assert.match(home, /placeholder="Que cherchez-vous \?"/);
});

test('customer home sizes category tiles for five visible items per row', () => {
  assert.match(home, /const categoryItemWidth = \(width - 32\) \/ 5/);
  assert.match(home, /horizontal/);
  assert.doesNotMatch(home, /categoryItem: \{[^}]*borderRightWidth/);
  assert.doesNotMatch(home, /categoryHeader: \{[^}]*borderBottomWidth/);
});

test('customer home has an accessible button to advance and return through categories', () => {
  assert.match(home, /Afficher la catégorie suivante/);
  assert.match(home, /Revenir aux premières catégories/);
  assert.match(home, /getNextCategoryScrollOffset\(categoryScrollX, categoryItemWidth, categoryMaxScroll\)/);
  assert.match(home, /categoryScrollRef\.current\?\.scrollTo\(\{ x: nextOffset, animated: true \}\)/);
  assert.match(home, /Retour/);
});

test('customer home gives each circular Market photo its own category and keeps icon fallbacks', () => {
  const market = readFileSync(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8');
  const discovery = readFileSync(new URL('../src/marketDiscoveryCategories.js', import.meta.url), 'utf8');
  assert.match(home, /const categoryPhoto = c\.image/);
  assert.match(home, /discoveryCategories\.map/);
  assert.match(home, /const categoryImage = icons\[c\.name\]/);
  assert.match(home, /marketCategoryTile/);
  assert.match(home, /marketCategoryPhoto/);
  assert.match(market, /import \{ discoveryCategories \} from '\.\.\/marketDiscoveryCategories'/);
  assert.match(discovery, /label: 'Divertissement maison'/);
  assert.match(discovery, /label: 'Mobiles & gadgets'/);
  assert.match(discovery, /label: 'Mode femme'/);
  assert.match(discovery, /market-category-personal-care\.webp/);
  assert.match(discovery, /market-category-makeup\.webp/);
  assert.match(discovery, /market-category-shoes\.webp/);
  assert.match(discovery, /market-category-motors\.webp/);
});

test('category advance moves by one icon per press and returns only from the end', () => {
  const itemWidth = 72;
  const maxOffset = itemWidth * 4;
  assert.equal(getNextCategoryScrollOffset(0, itemWidth, maxOffset), itemWidth);
  assert.equal(getNextCategoryScrollOffset(itemWidth, itemWidth, maxOffset), itemWidth * 2);
  assert.equal(getNextCategoryScrollOffset(itemWidth * 2, itemWidth, maxOffset), itemWidth * 3);
  assert.equal(getNextCategoryScrollOffset(itemWidth * 3, itemWidth, maxOffset), maxOffset);
  assert.equal(isCategoryScrollAtEnd(maxOffset, maxOffset, itemWidth), true);
  assert.equal(getNextCategoryScrollOffset(maxOffset, itemWidth, maxOffset), 0);
});

test('homepage keeps a shorter set of new catalogs', () => {
  for (const category of [
    'Immobilier',
    'Maisons & villas',
    'Terrains & parcelles',
    'Produits digitaux',
  ]) {
    assert.ok(demo.includes(`name: '${category}'`), `missing category: ${category}`);
  }
  for (const category of ['Appartements', 'Location immobilière', 'Bureaux & commerces', 'Véhicules', 'Services', 'Agriculture & élevage', 'Bébés & enfants', 'Sports & loisirs', 'Livres & papeterie']) {
    assert.doesNotMatch(demo, new RegExp(`name: '${category}'`), `unexpected extra catalog: ${category}`);
  }
  assert.match(shopForm, /storeCategoryOptions/);
  assert.match(productForm, /selectedShopCategories\.includes\(item\.name\)/);
});

test('new catalog icons use bundled TEKO artwork in the established visual style', () => {
  const root = new URL('../assets/icons/', import.meta.url);
  const newIconFiles = ['produits-digitaux.png', 'immobilier.png', 'terrains-parcelles.png'];
  for (const file of newIconFiles) assert.ok(existsSync(new URL(file, root)), `missing icon: ${file}`);
  assert.match(icons, /'Produits digitaux': require\('\.\.\/assets\/icons\/produits-digitaux\.png'\)/);
  assert.match(icons, /Immobilier: require\('\.\.\/assets\/icons\/immobilier\.png'\)/);
  assert.match(icons, /'Maisons & villas': require\('\.\.\/assets\/icons\/maison\.png'\)/);
  assert.match(icons, /'Terrains & parcelles': require\('\.\.\/assets\/icons\/terrains-parcelles\.png'\)/);
  assert.match(home, /icons\[c\.name\]/);
});
