import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  filterMarketShops,
  getMarketSponsoredSections,
  getMarketShops,
  splitMarketShopsBySponsored,
} from '../src/marketShops.mjs';
import { chunkSponsoredItems } from '../src/sponsoredCarousel.mjs';
import { filterMarketProducts } from '../src/marketProducts.mjs';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const homeSource = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const marketScreen = readFileSync(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8');
const discoverySource = readFileSync(new URL('../src/marketDiscoveryCategories.js', import.meta.url), 'utf8');
const sharedUi = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const categoryScreen = readFileSync(new URL('../src/screens/CategoryScreen.js', import.meta.url), 'utf8');
const sellerProfileScreen = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const accountAvatarButton = readFileSync(new URL('../src/components/AccountAvatarButton.js', import.meta.url), 'utf8');
const shopBanner = readFileSync(new URL('../src/components/ShopBanner.js', import.meta.url), 'utf8');

test('Market stays the discovery tab while Accueil is the default client tab', () => {
  assert.match(appSource, /name="Market" component=\{MarketScreen\}/);
  assert.match(appSource, /initialRouteName="Accueil"/);
  assert.match(appSource, /detachInactiveScreens=\{Platform\.OS !== 'web'\}/);
  assert.match(appSource, /name="Panier"[\s\S]*component=\{CustomerCartTab\}/);
  assert.match(appSource, /function CustomerCartTab\(props\)[\s\S]*isTabScreen/);
  assert.match(homeSource, /navigation\.navigate\('Panier'\)/);
  assert.match(productSource, /navigation\.navigate\('Client', \{ screen: 'Panier' \}\)/);
  assert.doesNotMatch(appSource, /name="Fidélité"[\s\S]*component=\{ClientLoyaltyTab\}/);
});

test('market catalog includes demo shops and only public session shops', () => {
  const shops = getMarketShops({
    demoSellers: [{ id: 's1', name: 'Akossiwa', cert: true }],
    demoProducts: [{ seller: 's1', cat: 'Mode' }],
    sessionShops: [
      { id: 'public', name: 'Visible', status: 'published', categories: ['Mode'] },
      { id: 'private', name: 'Private', status: 'published', visibility: 'private' },
      { id: 'draft', name: 'Draft', status: 'draft' },
    ],
  });
  assert.deepEqual(shops.map((shop) => shop.id), ['public', 's1']);
  assert.deepEqual(shops.find((shop) => shop.id === 's1').categories, ['Mode']);
  assert.deepEqual(filterMarketShops(shops, { query: 'akossiwa' }).map((shop) => shop.id), ['s1']);
  assert.deepEqual(filterMarketShops(shops, { category: 'Mode' }).map((shop) => shop.id), ['public', 's1']);
  assert.deepEqual(filterMarketShops(shops, { query: 'invisible' }), []);
});

test('sponsored shops stay in their own section and never repeat in the regular grid', () => {
  const filtered = [
    { id: 'sponsored-shop', name: 'Boutique sponsorisée' },
    { id: 'regular-shop', name: 'Boutique régulière' },
  ];
  const sponsoredCards = [
    { shopId: 'sponsored-shop', shop: { id: 'sponsored-shop' } },
    { shopId: 'filtered-sponsored', shop: { id: 'filtered-sponsored' } },
  ];
  const sections = splitMarketShopsBySponsored(filtered, sponsoredCards);

  assert.deepEqual(sections.sponsored.map((card) => card.shopId), ['sponsored-shop']);
  assert.deepEqual(sections.regular.map((shop) => shop.id), ['regular-shop']);
  assert.deepEqual(
    splitMarketShopsBySponsored([filtered[1]], sponsoredCards).regular.map((shop) => shop.id),
    ['regular-shop'],
  );
});

test('sponsored content is split into short carousels and continues after each two shop rows', () => {
  const items = Array.from({ length: 8 }, (_, index) => ({ id: `ad-${index + 1}` }));
  const batches = chunkSponsoredItems(items);
  const shops = Array.from({ length: 9 }, (_, index) => ({ id: `shop-${index + 1}` }));
  const sections = getMarketSponsoredSections(shops, batches.slice(1));

  assert.deepEqual(batches.map((batch) => batch.map((item) => item.id)), [
    ['ad-1', 'ad-2', 'ad-3'],
    ['ad-4', 'ad-5', 'ad-6'],
    ['ad-7', 'ad-8'],
  ]);
  assert.deepEqual(sections.map((section) => section.type), [
    'regular', 'sponsored', 'regular', 'sponsored', 'regular',
  ]);
  assert.deepEqual(sections[0].items.map((shop) => shop.id), ['shop-1', 'shop-2', 'shop-3', 'shop-4']);
  assert.deepEqual(sections[1].items.map((item) => item.id), ['ad-4', 'ad-5', 'ad-6']);
  assert.deepEqual(sections[3].items.map((item) => item.id), ['ad-7', 'ad-8']);
  assert.deepEqual(sections[4].items.map((shop) => shop.id), ['shop-9']);
});

test('Market filters products and retains its sponsored-shop carousels', () => {
  const products = [
    { id: '1', name: 'Sac en cuir', cat: 'Mode' },
    { id: '2', name: 'Café du Togo', cat: 'Alimentation' },
  ];
  assert.deepEqual(filterMarketProducts(products, { query: 'cuir' }).map((item) => item.id), ['1']);
  assert.deepEqual(filterMarketProducts(products, { category: 'Alimentation' }).map((item) => item.id), ['2']);
  assert.deepEqual(filterMarketProducts(products, { query: 'cafe' }).map((item) => item.id), ['2']);
  assert.deepEqual(
    filterMarketProducts([
      { id: 'mode', cat: 'Mode' },
      { id: 'pagnes', cat: 'Pagnes' },
      { id: 'beauty', cat: 'Beauté' },
    ], { category: ['Mode', 'Pagnes'] }).map((item) => item.id),
    ['mode', 'pagnes'],
  );
  assert.match(marketScreen, /getMarketShops/);
  assert.match(marketScreen, /filterMarketShops/);
  assert.match(marketScreen, /getSponsoredShopCards/);
  assert.match(marketScreen, /<SponsoredShopsSection/);
  const sponsoredSectionPositions = [...marketScreen.matchAll(/<SponsoredShopsSection/g)].map((match) => match.index);
  assert.equal(sponsoredSectionPositions.length, 2);
  assert.match(marketScreen, /chunkSponsoredItems\(sponsoredShops\)/);
  assert.match(marketScreen, /shops=\{sponsoredShopBatches\[0\] \|\| \[\]\}/);
  assert.match(marketScreen, /splitMarketShopsBySponsored/);
  assert.match(marketScreen, /sponsoredShopBatches\.slice\(1\)\.map/);
  assert.match(marketScreen, /filterMarketProducts\(products, \{ query, category: activeProductCategory \}\)/);
  assert.match(marketScreen, /import \{ discoveryCategories \} from '\.\.\/marketDiscoveryCategories'/);
  assert.match(discoverySource, /export const discoveryCategories = \[/);
  assert.match(discoverySource, /label: 'Mode homme'/);
  assert.match(discoverySource, /label: 'Animaux', filter: 'Animaux'/);
  assert.match(homeSource, /discoveryCategory: category\.discoveryCategory/);
  assert.match(marketScreen, /requestedDiscoveryCategory/);
  assert.match(marketScreen, /setActiveDiscoveryCategory\(requestedDiscoveryCategory\)/);
  assert.match(marketScreen, /<ScrollView[\s\S]*?horizontal[\s\S]*?contentContainerStyle=\{s\.discoveryRow\}/);
  assert.doesNotMatch(discoverySource, /label: 'Animaux', filter: 'Tout'/);
  assert.match(marketScreen, /query \|\| activeCategory !== 'Tout' \|\| activeDiscoveryCategory/);
  assert.match(marketScreen, /placeholder="Que cherchez-vous \?"/);
  assert.match(marketScreen, /accessibilityLabel="Rechercher un produit"/);
  assert.match(marketScreen, /const marketLogo = require\('\.\.\/\.\.\/assets\/teko-auth-logo\.png'\)/);
  assert.match(marketScreen, /testID="market-search-header"/);
  assert.match(marketScreen, /accessibilityLabel="Logo TEKO Market"/);
  assert.match(marketScreen, /<StatusBar style="light" \/>/);
  assert.match(marketScreen, /<PCard[\s\S]*?p=\{product\}[\s\S]*?showShopIdentity/);
  assert.match(marketScreen, /marketShopsById\.get\(String\(product\.shopId/);
  assert.match(sharedUi, /showShopIdentity = false/);
  assert.match(sharedUi, /displayShop\?\.cert === true/);
  assert.match(sharedUi, /MaterialIcons name="verified"/);
  assert.match(marketScreen, /Produits à découvrir/);
  assert.match(marketScreen, /stickyHeaderIndices=\{Platform\.OS === 'web' \? undefined : \[0\]\}/);
  assert.match(marketScreen, /<View style=\{s\.sticky\} key="controls">[\s\S]*?Rechercher[\s\S]*?<ScrollView horizontal[\s\S]*?categoryRow/);
  assert.match(marketScreen, /productGrid: \{ flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(marketScreen, /width: \(width - 44\) \/ 2/);
  assert.match(marketScreen, /root: \{ flex: 1, backgroundColor: colors\.black \}/);
  assert.match(marketScreen, /marketSearchHeader:.*backgroundColor: colors\.black/);
  assert.match(marketScreen, /search:.*backgroundColor: colors\.white/);
  assert.match(marketScreen, /searchAction:.*backgroundColor: colors\.black/);
  assert.match(marketScreen, /categoryChip:.*backgroundColor: '#F0F1F0'/);
  assert.doesNotMatch(marketScreen, /AccountAvatarButton|ShopBanner|MaterialIcons|Boutiques populaires|renderShopGrid|searchActionText/);
  assert.match(marketScreen, /categoryChipActive: \{ backgroundColor: '#D9DDDA' \}/);
  assert.match(marketScreen, /categoryTextActive: \{ color: '#35413A'/);
  assert.match(marketScreen, /navigation\.navigate\('SellerProfile', \{ id \}\)/);
  assert.doesNotMatch(marketScreen, /ImageBackground|heroTitle|heroDescription|heroFoot|footerNote|SÉLECTION TEKO/);
});

test('Market keeps native pull-to-refresh but omits the inert web RefreshControl wrapper', () => {
  assert.match(
    marketScreen,
    /refreshControl=\{\s*Platform\.OS === 'web'\s*\?\s*undefined\s*:\s*<RefreshControl[\s\S]*?onRefresh=\{onRefresh\}/,
  );
});

test('the account avatar remains on Home, not catalog search or shop pages', () => {
  assert.match(homeSource, /<AccountAvatarButton user=\{user\} onPress=\{goToAccount\} style=\{s\.avatar\} showEmojiAvatar \/>/);
  assert.doesNotMatch(categoryScreen, /AccountAvatarButton|openAccount/);
  assert.doesNotMatch(sellerProfileScreen, /AccountAvatarButton/);
  assert.match(sellerProfileScreen, /avatarRing/);
  assert.doesNotMatch(sellerProfileScreen, /<ShopBanner/);
  assert.doesNotMatch(marketScreen, /AccountAvatarButton/);
  assert.match(accountAvatarButton, /Ionicons name="person-outline" size=\{22\}/);
  assert.match(accountAvatarButton, /showEmojiAvatar\s*\?\s*<Text style=\{s\.avatarEmoji\}>🧑🏽<\/Text>/);
  assert.match(accountAvatarButton, /borderRadius: 16/);
  assert.match(accountAvatarButton, /backgroundColor: colors\.softGreen/);
  assert.match(shopBanner, /LinearGradient/);
});
