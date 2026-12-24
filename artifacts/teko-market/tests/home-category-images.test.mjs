import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const homeSource = readFileSync(path.join(appRoot, 'src/screens/HomeScreen.js'), 'utf8');
const imageMap = readFileSync(path.join(appRoot, 'src/homeCategoryImages.js'), 'utf8');
const oldIconMap = readFileSync(path.join(appRoot, 'src/icons.js'), 'utf8');
const startupImages = readFileSync(path.join(appRoot, 'src/startupImages.js'), 'utf8');

test('client home uses circular Market photos and retains its original icons for restore', () => {
  const imageRequires = [...imageMap.matchAll(/require\('([^']+)'\)/g)];
  assert.equal(imageRequires.length, 10);
  for (const [, relativePath] of imageRequires) {
    assert.ok(existsSync(path.resolve(appRoot, 'src', relativePath)), `Missing category image ${relativePath}`);
  }

  assert.match(homeSource, /const categoryPhoto = homeCategoryImages\[c\.name\]/);
  assert.match(homeSource, /marketCategoryTile/);
  assert.match(homeSource, /marketCategoryPhoto/);
  assert.match(homeSource, /icons\[c\.name\]/);
  assert.match(homeSource, /borderRadius: 26/);
  assert.match(oldIconMap, /assets\/icons\/mode\.png/);
  assert.match(oldIconMap, /assets\/icons\/terrains-parcelles\.png/);
  assert.match(oldIconMap, /Keep these original category icons unchanged/);
  assert.match(startupImages, /\.\.\.Object\.values\(homeCategoryImages\)/);
});
