import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { orderHomeCategories } from '../src/homeCategoryOrder.mjs';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const homeSource = readFileSync(path.join(appRoot, 'src/screens/HomeScreen.js'), 'utf8');
const discoverySource = readFileSync(path.join(appRoot, 'src/marketDiscoveryCategories.js'), 'utf8');
const catalogSource = readFileSync(path.join(appRoot, 'src/demo.js'), 'utf8');
const imageMap = readFileSync(path.join(appRoot, 'src/homeCategoryImages.js'), 'utf8');
const oldIconMap = readFileSync(path.join(appRoot, 'src/icons.js'), 'utf8');
const startupImages = readFileSync(path.join(appRoot, 'src/startupImages.js'), 'utf8');

test('each available Market photo has its own home category and original categories keep their icons', () => {
  const imageRequires = [...discoverySource.matchAll(/require\('([^']+)'\)/g)];
  const labels = [...discoverySource.matchAll(/label: '([^']+)'/g)].map(([, label]) => label);
  assert.equal(imageRequires.length, 15);
  assert.equal(new Set(labels).size, labels.length);
  for (const [, relativePath] of imageRequires) {
    assert.ok(existsSync(path.resolve(appRoot, 'src', relativePath)), `Missing category image ${relativePath}`);
  }

  const providedCategoryImages = [...imageMap.matchAll(/^\s*([^:\n]+): require\('([^']+)'\)/gm)];
  assert.deepEqual(providedCategoryImages.map(([, name]) => name.trim()), ['Alimentation', 'Beauté', 'Immobilier', 'Pagnes', "'Produits digitaux'"]);
  for (const [, , relativePath] of providedCategoryImages) {
    assert.ok(existsSync(path.resolve(appRoot, 'src', relativePath)), `Missing provided category image ${relativePath}`);
  }

  assert.match(homeSource, /const homeCategories = orderHomeCategories\(\[/);
  assert.match(homeSource, /orderHomeCategories\(\[/);
  assert.match(homeSource, /categories\.filter\(\(category\) => !\[/);
  for (const category of ['Mode', 'Électronique', 'Maison', 'Maisons & villas', 'Terrains & parcelles']) {
    assert.ok(homeSource.includes(`'${category}'`), `Expected ${category} to be hidden from the home category tiles`);
  }
  for (const category of ['Électronique', 'Maison', 'Immobilier', 'Maisons & villas', 'Terrains & parcelles']) {
    assert.ok(catalogSource.includes(`name: '${category}'`), `Expected ${category} to remain in the marketplace catalog`);
  }
  assert.match(homeSource, /discoveryCategories\.map/);
  assert.match(homeSource, /homeCategoryImages\[category\.name\]/);
  assert.match(homeSource, /const categoryPhoto = c\.image/);
  assert.match(homeSource, /homeCategories\.length \* categoryItemWidth/);
  assert.match(homeSource, /discoveryCategory: category\.discoveryCategory/);
  assert.match(homeSource, /marketCategoryTile/);
  assert.match(homeSource, /marketCategoryPhoto/);
  assert.match(homeSource, /icons\[c\.name\]/);
  assert.match(homeSource, /borderRadius: 26/);
  assert.match(oldIconMap, /assets\/icons\/mode\.png/);
  assert.match(oldIconMap, /assets\/icons\/terrains-parcelles\.png/);
  assert.match(oldIconMap, /Keep these original category icons unchanged/);
  assert.match(startupImages, /discoveryCategories\.map\(\(category\) => category\.image\)/);
  assert.match(startupImages, /\.\.\.Object\.values\(homeCategoryImages\)/);
});

test('home category order puts requested discovery tiles first and selected categories last', () => {
  const categories = [
    { name: 'Pagnes' },
    { name: 'Produits digitaux' },
    { name: 'Audio' },
    { name: 'Immobilier' },
    { name: 'Mode homme' },
    { name: 'Jeux vidéo' },
    { name: 'Alimentation' },
    { name: 'Mobiles & gadgets' },
    { name: 'Beauté' },
  ];

  const ordered = orderHomeCategories(categories);
  assert.deepEqual(
    ordered.slice(0, 4).map((category) => category.name),
    ['Audio', 'Jeux vidéo', 'Mode homme', 'Mobiles & gadgets'],
  );
  assert.deepEqual(
    ordered.slice(-2).map((category) => category.name),
    ['Immobilier', 'Produits digitaux'],
  );
  assert.deepEqual(
    ordered.slice(4, -2).map((category) => category.name),
    ['Pagnes', 'Alimentation', 'Beauté'],
  );
});
