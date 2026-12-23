import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dashboard = readFileSync(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');

test('seller dashboard makes own-shop sharing visible and uses the public TEKO link', () => {
  assert.match(dashboard, /Partager ma boutique/);
  assert.match(dashboard, /accessibilityLabel=\{`Partager la boutique \$\{shop\.name\}`\}/);
  assert.match(dashboard, /shop\.status !== 'published' \|\| shop\.visibility === 'private'/);
  assert.match(dashboard, /getShopShareUrl\(shop\.id\)/);
  assert.match(dashboard, /Share\.share\(\{ title: shop\.name, message \}\)/);
  assert.match(dashboard, /navigator\.clipboard\.writeText\(message\)/);
});
