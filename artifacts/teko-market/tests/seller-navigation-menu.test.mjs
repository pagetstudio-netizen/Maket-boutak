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
  ['cube-outline', 'Mes produits', 'SellerProducts'],
  ['chatbubbles-outline', 'Messages & négociations', 'NegotiationsInbox'],
  ['stats-chart-outline', 'Statistiques', 'SellerAnalytics'],
  ['pricetag-outline', 'Codes de réduction', 'SellerCodes'],
  ['person-add-outline', 'Inviter des amis', 'ReferralWallet'],
  ['megaphone-outline', 'TEKO Ads', 'SellerAds'],
  ['star-outline', 'Avis clients', 'SellerReviews'],
  ['ribbon-outline', 'Certification', 'Certification'],
  ['shield-checkmark-outline', 'Vérification d’identité', 'SellerKyc'],
  ['headset-outline', 'Centre d’aide vendeur', 'Support'],
  ['settings-outline', 'Paramètres', 'Settings'],
  ['person-outline', 'Informations personnelles', 'SellerPersonalInfo'],
  ['pricetag-outline', 'Tarifs', 'Tarifs'],
];

test('seller menu preserves every navigation button and destination in the same order', () => {
  const menuDeclaration = source.match(/const drawerLinks = \[([\s\S]*?)\n\];/)?.[1] || '';
  const links = [...menuDeclaration.matchAll(/\['([^']+)', '([^']+)', '([^']+)'\]/g)]
    .map((match) => [match[1], match[2], match[3]]);
  assert.deepEqual(links, expectedLinks);
  assert.match(source, /'Localisations', 'SellerLocations'/);
  assert.match(source, /if \(route === 'Tarifs'\) \{\s*Linking\.openURL\('https:\/\/myteko\.africa\/tarifs\.html'\)/);
  assert.match(source, /if \(route === 'Support'\) navigation\?\.navigate\(route, \{ topic: 'Vendeurs' \}\)/);
  assert.match(source, /else navigation\?\.navigate\(route\)/);
});

test('seller menu groups existing links and keeps responsive drawer sizing and real icons', () => {
  assert.match(source, /const drawerSections = \[/);
  assert.match(source, /drawerLinks\.slice\(0, 6\)/);
  assert.match(source, /drawerLinks\.slice\(6, 11\)/);
  assert.match(source, /drawerLinks\.slice\(11\)/);
  assert.doesNotMatch(source, /'Tous les outils'/);
  assert.match(source, /Math\.min\(width \* 0\.72, 420\)/);
  assert.match(source, /import \{ Ionicons \} from '@expo\/vector-icons'/);
  assert.match(source, /source=\{require\('\.\.\/\.\.\/assets\/teko-logo\.png'\)\}/);
  assert.match(source, /selected && s\.drawerItemSelected/);
  assert.match(source, /drawerOverlay:.*rgba\(18,24,21,0\.38\)/);
  assert.match(source, /drawerItemSelected: \{ backgroundColor: '#EAF4ED' \}/);
  assert.doesNotMatch(source, /drawerTopAccent|#36B56A/);
  assert.match(source, /drawerItem: \{ minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'transparent' \}/);
  assert.match(source, /android_ripple=\{\{ color: selected \? '#D5EADC' : '#EEF1EF' \}\}/);
});
