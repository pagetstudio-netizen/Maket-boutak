import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const sellerSharedSource = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');

test('seller pages keep the side drawer without a bottom seller navigation bar', () => {
  const sellerPage = sellerSharedSource.match(
    /export function SellerPage\([\s\S]*?\n}\n\nexport function SellerField/,
  )?.[0];

  assert.ok(sellerPage, 'SellerPage wrapper should be present');
  assert.match(sellerPage, /drawerOpen/);
  assert.match(sellerPage, /drawerPanel/);
  assert.doesNotMatch(sellerPage, /SellerMenu|sellerBottomNav|sellerTabBar/);
});

test('client bottom tabs remain available and unchanged', () => {
  const clientTabs = appSource.match(/function ClientTabs\(\)[\s\S]*?\n}\n\nconst T/)?.[0];

  assert.ok(clientTabs, 'ClientTabs navigator should be present');
  for (const screen of ['Accueil', 'Panier', 'Commandes', 'Profil']) {
    assert.match(clientTabs, new RegExp(`<Tab\\.Screen name="${screen}"`));
  }
  assert.match(clientTabs, /tabBarStyle/);
});
