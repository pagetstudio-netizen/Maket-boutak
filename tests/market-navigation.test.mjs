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

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const homeSource = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const marketScreen = readFileSync(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8');
const categoryScreen = readFileSync(new URL('../src/screens/CategoryScreen.js', import.meta.url), 'utf8');
const sellerProfileScreen = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const accountAvatarButton = readFileSync(new URL('../src/components/AccountAvatarButton.js', import.meta.url), 'utf8');
const shopBanner = readFileSync(new URL('../src/components/ShopBanner.js', import.meta.url), 'utf8');

test('Market is the discovery tab and Cart remains a separate stack destination', () => {
  assert.match(appSource, /name="Market" component=\{MarketScreen\}/);
  assert.match(appSource, /initialRouteName="Market"/);
  assert.match(appSource, /name="Cart" component=\{CartScreen\}/);
  assert.match(homeSource, /navigate\('Cart'\)/);
  assert.match(productSource, /navigation\.navigate\('Cart'\)/);
  assert.doesNotMatch(appSource, /Tab\.Screen name="Panier"/);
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

test('Market uses a white surface, clear search, pinned filters, and a responsive two-column shop grid', () => {
  assert.match(marketScreen, /MaterialIcons name="verified"/);
  assert.match(marketScreen, /shop\.cert === true/);
  assert.match(marketScreen, /<ShopBanner/);
  assert.match(marketScreen, /shopNameRow/);
  assert.match(marketScreen, /verified/);
  const nameRowStart = marketScreen.indexOf('<View style={s.shopNameRow}>');
  const nameRowEnd = marketScreen.indexOf('</View>', nameRowStart);
  const nameRow = marketScreen.slice(nameRowStart, nameRowEnd);
  assert.ok(nameRow.indexOf('<Text') < nameRow.indexOf('MaterialIcons'));
  const nameRowStyle = marketScreen.match(/shopNameRow: \{([^}]+)\}/)?.[1] || '';
  const shopNameStyle = marketScreen.match(/shopName: \{([^}]+)\}/)?.[1] || '';
  assert.doesNotMatch(nameRowStyle, /justifyContent/);
  assert.match(shopNameStyle, /flexShrink: 1/);
  assert.doesNotMatch(shopNameStyle, /flex: 1/);
  assert.match(marketScreen, /getMarketShops/);
  assert.match(marketScreen, /filterMarketShops/);
  assert.match(marketScreen, /getSponsoredShopCards/);
  assert.match(marketScreen, /<SponsoredShopsSection/);
  const sponsoredSectionPositions = [...marketScreen.matchAll(/<SponsoredShopsSection/g)].map((match) => match.index);
  assert.equal(sponsoredSectionPositions.length, 2);
  assert.match(marketScreen, /chunkSponsoredItems\(sponsoredShops\)/);
  assert.match(marketScreen, /getMarketSponsoredSections\(regularShops, sponsoredShopBatches\.slice\(1\)\)/);
  assert.match(marketScreen, /shops=\{sponsoredShopBatches\[0\] \|\| \[\]\}/);
  assert.match(marketScreen, /splitMarketShopsBySponsored/);
  assert.match(marketScreen, /Boutiques populaires/);
  assert.match(marketScreen, /stickyHeaderIndices=\{\[0\]\}/);
  assert.match(marketScreen, /<View style=\{s\.sticky\} key="controls">[\s\S]*?Rechercher[\s\S]*?<ScrollView horizontal[\s\S]*?categoryRow/);
  assert.match(marketScreen, /shopGrid: \{ flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(marketScreen, /width: \(width - 44\) \/ 2/);
  assert.match(marketScreen, /root: \{ flex: 1, backgroundColor: '#FFFFFF' \}/);
  assert.match(marketScreen, /backgroundColor: '#F3F4F3'/);
  assert.match(marketScreen, /categoryChip:.*backgroundColor: '#F0F1F0'/);
  assert.doesNotMatch(marketScreen, /teko-logo\.png|teko-auth-logo\.png|AccountAvatarButton/);
  assert.match(marketScreen, /logoUri=\{logo\}/);
  assert.match(shopBanner, /showLogo = true/);
  assert.match(marketScreen, /searchActionText: \{ color: '#35413A'/);
  assert.doesNotMatch(marketScreen, /searchAction:.*backgroundColor/);
  assert.match(marketScreen, /categoryChipActive: \{ backgroundColor: '#D9DDDA' \}/);
  assert.match(marketScreen, /categoryTextActive: \{ color: '#35413A'/);
  assert.match(marketScreen, /navigation\.navigate\('SellerProfile', \{ id: shop\.id \}\)/);
  assert.doesNotMatch(marketScreen, /ImageBackground|heroTitle|heroDescription|heroFoot|footerNote|SÉLECTION TEKO/);
  assert.doesNotMatch(marketScreen, /PCard|ProductCard|navigation\.navigate\('Product'/);
});

test('the account avatar remains on Home and category search, not shop pages', () => {
  assert.match(homeSource, /<AccountAvatarButton user=\{user\} onPress=\{goToAccount\} style=\{s\.avatar\} showEmojiAvatar \/>/);
  assert.match(categoryScreen, /<AccountAvatarButton user=\{user\} onPress=\{openAccount\} \/>/);
  assert.doesNotMatch(sellerProfileScreen, /AccountAvatarButton/);
  assert.match(sellerProfileScreen, /avatarRing/);
  assert.doesNotMatch(sellerProfileScreen, /<ShopBanner/);
  assert.doesNotMatch(marketScreen, /AccountAvatarButton/);
  assert.match(accountAvatarButton, /Ionicons name="person-outline" size=\{22\}/);
  assert.match(accountAvatarButton, /showEmojiAvatar\s*\?\s*<Text style=\{s\.avatarEmoji\}>🧑🏽<\/Text>/);
  assert.match(accountAvatarButton, /borderRadius: 16/);
  assert.match(accountAvatarButton, /backgroundColor: colors\.softGreen/);
  assert.match(marketScreen, /<ShopBanner/);
  assert.match(shopBanner, /LinearGradient/);
});
