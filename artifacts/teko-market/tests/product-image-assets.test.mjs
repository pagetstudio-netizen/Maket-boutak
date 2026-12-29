import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const demo = readFileSync(join(root, 'src/demo.js'), 'utf8');

test('sample product photos are bundled locally instead of depending on broken remote links', () => {
  assert.doesNotMatch(demo, /lomeplus\.com\/articles\//);
  const imageFiles = [...demo.matchAll(/require\('\.\.\/assets\/products\/([^']+)'/g)]
    .map((match) => match[1]);
  assert.equal(imageFiles.length, 12);
  for (const file of imageFiles) {
    assert.ok(existsSync(join(root, 'assets/products', file)), `missing product image: ${file}`);
  }
});

test('sample products keep their assigned local photo as the main image and gallery', () => {
  assert.match(demo, /const productImagesByCategory = \{/);
  assert.match(demo, /const image = gallery\.length \? gallery\[categoryIndex % gallery\.length\] : undefined/);
  assert.match(demo, /gallery: image \? \[image\] : \[\]/);
});

test('product cards keep the product photo inside the card and use portrait cover photography in Market', () => {
  const ui = readFileSync(join(root, 'src/ui.js'), 'utf8');
  assert.match(ui, /const image = p\.images\?\.\[0\] \|\| p\.image \|\| p\.gallery\?\.\[0\]/);
  assert.match(ui, /<View style=\{\[u\.imageFrame, showShopIdentity && u\.marketImageFrame, \{ aspectRatio: showShopIdentity \? 0\.75 : imageAspectRatio \}\]\}>/);
  assert.match(ui, /card: \{ backgroundColor: colors\.white, borderRadius: 10/);
  assert.match(ui, /marketImageFrame: \{ borderRadius: 9, backgroundColor: colors\.surface \}/);
  assert.match(ui, /resizeMode=\{showShopIdentity \? 'cover' : 'contain'\}/);
  assert.match(ui, /img: \{ width: '100%', height: '100%', borderRadius: 8, overflow: 'hidden'/);
});
