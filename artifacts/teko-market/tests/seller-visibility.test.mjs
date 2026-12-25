import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  getPublicSellerProducts,
  getPublicSellerShops,
  isSellerProductPublic,
  isShopPublic,
} from '../src/sellerShops.mjs';
import { getSponsoredShopCards } from '../src/sponsoredShops.mjs';

const categoryScreen = readFileSync(new URL('../src/screens/CategoryScreen.js', import.meta.url), 'utf8');
const productScreen = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const profileScreen = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const sellerScreen = readFileSync(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');
const sellerShopScreen = readFileSync(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
const sellerProductsScreen = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

const publicShop = { id: 'shop-1', name: 'Boutique publique', status: 'published' };
const privateShop = { id: 'shop-2', name: 'Boutique privée', status: 'published', visibility: 'private' };

test('published shops default to public while private and draft shops stay hidden', () => {
  assert.equal(isShopPublic(publicShop), true);
  assert.equal(isShopPublic(privateShop), false);
  assert.equal(isShopPublic({ id: 'shop-3', status: 'draft' }), false);
  assert.deepEqual(getPublicSellerShops([publicShop, privateShop, { id: 'shop-3', status: 'draft' }]), [publicShop]);
});

test('only published products from public shops appear to customers', () => {
  const products = [
    { id: 'public-product', shopId: publicShop.id, status: 'published' },
    { id: 'private-product', shopId: publicShop.id, status: 'private' },
    { id: 'hidden-shop-product', shopId: privateShop.id, status: 'published' },
  ];
  assert.deepEqual(getPublicSellerProducts(products, [publicShop, privateShop]), [products[0]]);
  assert.equal(isSellerProductPublic(products[2], [publicShop, privateShop]), false);
});

test('legacy product without a shop id resolves only when there is one shop', () => {
  const product = { id: 'legacy-product', seller: 'me', status: 'published' };
  assert.equal(isSellerProductPublic(product, [publicShop]), true);
  assert.equal(isSellerProductPublic(product, [publicShop, privateShop]), false);
});

test('private shops and their products are excluded from sponsored cards', () => {
  const cards = getSponsoredShopCards({
    campaigns: [],
    sellerShops: [privateShop],
    currentShop: privateShop,
    sellerProducts: [{ id: 'hidden-product', shopId: privateShop.id, seller: 'me', status: 'published', sponsored: true }],
  });
  assert.deepEqual(cards, []);
});

test('public search and direct product and shop routes apply visibility checks', () => {
  assert.match(categoryScreen, /catalog\.products/);
  assert.match(categoryScreen, /catalog\.shops/);
  assert.match(categoryScreen, /navigation\.navigate\('SellerProfile', \{ id: shop\.id \}\)/);
  assert.match(productScreen, /catalog\.products/);
  assert.match(productScreen, /getPublicSellerProducts/);
  assert.match(profileScreen, /isPrivateShop/);
});

test('seller dashboard hides shop-status cards and KYC still gates publishing', () => {
  assert.doesNotMatch(sellerScreen, /shopIsPublic|shopVisibilityCard|Boutique privée|Boutique publique|publishGate/);
  assert.doesNotMatch(sellerScreen, /toggleShopVisibility|publishShop\(/);
  assert.match(sellerScreen, /navigation\.navigate\('SellerKyc'\)/);
  assert.match(sellerScreen, /\{!hasVerifiedKyc && \(\s*<View style=\{s\.withdrawalKycNotice\}/);
  assert.match(sellerScreen, /retirer de l’argent et publier votre boutique/);
  assert.match(sellerProductsScreen, /shopIsPublic && product\.status === 'published' \? 'Public' : 'Privé'/);
  assert.match(cartSource, /const value = \{[\s\S]*?publishProduct, unpublishProduct/);
  assert.match(sellerProductsScreen, /name=\{product\.status === 'published' \? 'eye-off-outline' : 'eye-outline'\}/);
  assert.match(cartSource, /tekoApi\(`\/v1\/products\/\$\{encodeURIComponent\(id\)\}`/);
  assert.match(apiSource, /p\.status = 'published' AND s\.status = 'published'/);
  assert.match(cartSource, /Votre boutique et ses produits ne sont plus visibles publiquement/);
});

test('seller can self-publish a KYC-approved shop and private-state guidance disappears when public', () => {
  assert.match(sellerShopScreen, /shop && !shopIsPublic && \(/);
  assert.match(sellerShopScreen, /Votre boutique est prête/);
  assert.match(
    sellerShopScreen,
    /Votre boutique est actuellement en mode privé\. Cliquez sur Paramètres pour la rendre publique\./,
  );
  assert.match(sellerShopScreen, /Votre KYC doit être approuvé avant de pouvoir rendre la boutique publique\./);
  assert.match(sellerShopScreen, /shopIsRestricted \|\| \(!shopIsPublic && !hasVerifiedKyc\)/);
  assert.match(sellerShopScreen, /useFocusEffect\(useCallback\(\(\) => \{[\s\S]*?refreshSellerShops\(\)/);
  assert.match(cartSource, /const refreshSellerShops = useCallback\(async \(\) => \{[\s\S]*?tekoApi\('\/v1\/shops'\)/);
  assert.match(cartSource, /patch\?\.visibility === 'public' && !hasVerifiedKyc/);
  assert.match(sellerShopScreen, /updateShop\(\s*\{\s*visibility: shopIsPublic \? 'private' : 'public'\s*\},\s*\{\s*suppressFeedback: true,\s*onError:/);
  assert.match(sellerShopScreen, /suppressFeedback: true/);
  assert.match(cartSource, /if \(!options\?\.suppressFeedback\) \{\s*showActionFeedback\('Boutique non modifiée'/);
  assert.match(sellerShopScreen, /setSettingsError\(failureMessage \|\| 'La visibilité de la boutique n’a pas pu être modifiée/);
  assert.match(sellerProductsScreen, /Rendre \$\{product\.name\} public/);
  assert.match(sellerProductsScreen, /Visibilité des produits/);
  assert.match(cartSource, /\/v1\/products\/\$\{encodeURIComponent\(id\)\}\/visibility/);
  assert.match(apiSource, /const productVisibilityMatch = route\.match/);
  assert.match(apiSource, /shop_status !== 'published'/);
  assert.match(apiSource, /INVALID_PRODUCT_VISIBILITY/);
  assert.match(apiSource, /requestedVisibility = body\.visibility \?\? sourcePatch\.visibility/);
  assert.match(apiSource, /INVALID_SHOP_VISIBILITY/);
  assert.match(apiSource, /if \(visibility === 'public'\) \{[\s\S]*?sellerHasApprovedKyc\(pool, user\.id, user\.profile\)[\s\S]*?status = 'published';/);
  assert.doesNotMatch(apiSource, /TEKO must approve the shop before it can be made public/);
});

test('cart provider exposes a defined action to make a shop private', () => {
  assert.match(cartSource, /const unpublishShop = \(\) => \{\s*return updateShop\(\{ visibility: 'private' \}\);\s*\};/);
  assert.match(cartSource, /deleteShop, publishShop, unpublishShop, selectShop/);
});

test('shop settings replace the extra wizard buttons and explain safe deletion', () => {
  assert.match(sellerShopScreen, /t="Paramètres de la boutique"/);
  assert.doesNotMatch(sellerShopScreen, /Configurer les localisations et les réseaux|Demander la certification/);
  assert.match(sellerShopScreen, /Saisissez le nom exact de/);
  assert.match(sellerShopScreen, /Les commandes et l’historique financier seront conservés/);
  assert.match(apiSource, /if \(shopMatch && req\.method === 'DELETE'\)/);
  assert.match(apiSource, /confirmationName/);
  assert.match(apiSource, /SHOP_HAS_OPEN_ORDERS/);
  assert.match(apiSource, /status = 'deleted'/);
  assert.match(apiSource, /o\.status NOT IN \('Livrée', 'Annulée'\)/);
  assert.match(apiSource, /payment_status IN \('pending', 'pending_manual_review'\)/);
  assert.match(apiSource, /refund_status = 'manual_pending'/);
  assert.match(apiSource, /FOR SHARE/);
  assert.doesNotMatch(apiSource, /DELETE FROM teko_shops/);
});
