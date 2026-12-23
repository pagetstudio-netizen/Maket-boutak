import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dashboard = readFileSync(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');

test('balance-card copy button copies the own shop public TEKO link', () => {
  assert.match(dashboard, /Copier le lien de ma boutique/);
  assert.match(dashboard, /onPress=\{copyShopShareLink\}/);
  assert.match(dashboard, /accessibilityLabel=\{`Copier le lien de partage de la boutique \$\{shop\?\.name \|\| ''\}`\}/);
  assert.match(dashboard, /shop\.status !== 'published' \|\| shop\.visibility === 'private'/);
  assert.match(dashboard, /getShopShareUrl\(shop\.id\)/);
  assert.match(dashboard, /Clipboard\.setStringAsync\(url\)/);
  assert.doesNotMatch(dashboard, /Partager ma boutique/);
});
