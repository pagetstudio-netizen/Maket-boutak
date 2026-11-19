import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');

const expectedLinks = [
  ['grid-outline', 'Tableau de bord', 'Vendeur'],
  ['receipt-outline', 'Commandes', 'SellerTransactions'],
  ['wallet-outline', 'Historique des transactions', 'SellerWallet'],
  ['storefront-outline', 'Ma boutique', 'SellerShop'],
  ['location-outline', 'Localisations', 'SellerLocations'],
  ['options-outline', 'Compléter ma boutique', 'SellerShopDetails'],
  ['cube-outline', 'Mes produits', 'SellerProducts'],
  ['images-outline', 'Stockage et médias', 'SellerStorage'],
  ['stats-chart-outline', 'Statistiques', 'SellerAnalytics'],
  ['pricetag-outline', 'Codes de réduction', 'SellerCodes'],
  ['person-add-outline', 'Inviter des amis', 'Invite'],
  ['megaphone-outline', 'TEKO Ads', 'SellerAds'],
  ['star-outline', 'Avis clients', 'SellerReviews'],
  ['shield-checkmark-outline', 'Vérification d’identité', 'SellerKyc'],
  ['headset-outline', 'Centre d’aide vendeur', 'Support'],
  ['settings-outline', 'Paramètres', 'Settings'],
  ['person-outline', 'Informations personnelles', 'SellerPersonalInfo'],
  ['apps-outline', 'Tous les outils', 'SellerTools'],
];

test('seller menu preserves every navigation button and destination in the same order', () => {
  const menuDeclaration = source.match(/const drawerLinks = \[([\s\S]*?)\n\];/)?.[1] || '';
  const links = [...menuDeclaration.matchAll(/\['([^']+)', '([^']+)', '([^']+)'\]/g)]
    .map((match) => [match[1], match[2], match[3]]);
  assert.deepEqual(links, expectedLinks);
  assert.match(source, /if \(route === 'Support'\) navigation\?\.navigate\(route, \{ topic: 'Vendeurs' \}\)/);
  assert.match(source, /else navigation\?\.navigate\(route\)/);
});

test('seller menu groups existing links and keeps responsive drawer sizing and real icons', () => {
  assert.match(source, /const drawerSections = \[/);
  assert.match(source, /drawerLinks\.slice\(0, 8\)/);
  assert.match(source, /drawerLinks\.slice\(8, 13\)/);
  assert.match(source, /drawerLinks\.slice\(13\)/);
  assert.match(source, /Math\.min\(width \* 0\.72, 420\)/);
  assert.match(source, /import \{ Ionicons \} from '@expo\/vector-icons'/);
  assert.match(source, /source=\{require\('\.\.\/\.\.\/assets\/teko-logo\.png'\)\}/);
  assert.match(source, /selected && s\.drawerItemSelected/);
  assert.match(source, /drawerOverlay:.*rgba\(18,24,21,0\.38\)/);
  assert.match(source, /drawerItemSelected: \{ backgroundColor: '#EAF4ED' \}/);
  assert.match(source, /drawerItem: \{ minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'transparent' \}/);
  assert.match(source, /android_ripple=\{\{ color: selected \? '#D5EADC' : '#EEF1EF' \}\}/);
});
