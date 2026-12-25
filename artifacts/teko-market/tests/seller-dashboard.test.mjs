import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createUniqueShopId, getShopProducts, getShopRecords } from '../src/sellerShops.mjs';
import { getSellerDailySales } from '../src/sellerLedger.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const dashboard = read('../src/screens/SellerScreen.js');
const shared = read('../src/screens/SellerShared.js');
const shopForm = read('../src/screens/SellerShopScreen.js');
const sellerManagement = read('../src/screens/SellerManagementScreens.js');
const cart = read('../src/cart.js');
const coupons = read('../src/coupons.js');
const finance = read('../src/screens/SellerFinanceScreens.js');
const support = read('../src/screens/SupportScreen.js');

test('dashboard shows available and TEKO-held funds from the verified seller ledger', () => {
  assert.match(dashboard, /getSellerWalletSummary\(sellerOrders, withdrawals\)/);
  assert.match(dashboard, /wallet\.available/);
  assert.match(dashboard, /wallet\.pending/);
  assert.match(dashboard, /Solde disponible/);
  assert.match(dashboard, /const copyShopShareLink = async/);
  assert.match(dashboard, /getShopShareUrl\(shop\.id\)/);
  assert.match(dashboard, /setBalanceHidden/);
  assert.match(dashboard, /Clipboard\.setStringAsync\(url\)/);
  assert.match(dashboard, /Copier le lien de partage de la boutique/);
});

test('daily sales include only verified orders created today', () => {
  const today = new Date(2026, 10, 17, 12, 0);
  const orders = [
    { createdAt: new Date(2026, 10, 17, 9, 0).toISOString(), paymentStatus: 'paid', sellerAmount: 1200 },
    { createdAt: new Date(2026, 10, 17, 10, 0).toISOString(), paymentStatus: 'success', sellerAmount: 800, receivedConfirmedAt: null },
    { createdAt: new Date(2026, 10, 16, 20, 0).toISOString(), paymentStatus: 'paid', sellerAmount: 700 },
    { createdAt: new Date(2026, 10, 17, 11, 0).toISOString(), paymentStatus: 'unverified', sellerAmount: 500 },
    { createdAt: new Date(2026, 10, 17, 11, 30).toISOString(), paymentStatus: 'paid', status: 'Annulée', sellerAmount: 300 },
  ];
  assert.equal(getSellerDailySales(orders, today), 2000);
});

test('seller dashboard follows reference card layout with French labels and brand icons', () => {
  assert.match(dashboard, /label: 'En attente'.*value: fcfa\(wallet\.pending\).*icon: 'wallet'.*iconColor:/);
  assert.match(dashboard, /const todaySales = getSellerDailySales\(sellerOrders\)/);
  assert.match(dashboard, /label: 'Ventes du jour'.*icon: 'chart-line'/);
  assert.match(dashboard, /label: 'Produits'.*icon: 'cubes'/);
  assert.match(dashboard, /label: 'Commandes'.*icon: 'file-invoice'.*iconColor: '#C69A4E'/);
  assert.match(dashboard, /backgroundColor: colors\.forest/);
  assert.match(dashboard, /Retirer de l’argent/);
  assert.match(dashboard, /vérification KYC est nécessaire pour retirer de l’argent et publier votre boutique/);
  assert.match(dashboard, /\{!hasVerifiedKyc && \(\s*<View style=\{s\.withdrawalKycNotice\}/);
  assert.match(dashboard, /navigation\.navigate\('SellerKyc'\)/);
  assert.match(dashboard, /<Text style=\{s\.withdrawalKycButtonText\}>Vérifier<\/Text>/);
  assert.doesNotMatch(dashboard, /statFoot|fundsNote|foot:/);
  assert.doesNotMatch(dashboard, /En direct/);
  assert.match(dashboard, /EmptyStateIllustration variant="lost" width=\{280\} height=\{204\}/);
  assert.match(dashboard, /Dernière commande/);
  assert.match(shared, /pageRoot: \{ flex: 1, backgroundColor: colors\.white \}/);
  assert.match(shared, /pageBackground = colors\.white/);
  assert.match(shared, /style=\{\{ flex: 1, backgroundColor: pageBackground \}\}/);
});

test('onboarding starts with identity verification, shop creation, and the first product', () => {
  const onboarding = dashboard.match(/const onboardingSteps = \[([\s\S]*?)\n  \];/)?.[1] || '';
  assert.deepEqual(
    [...onboarding.matchAll(/label: '([^']+)'/g)].map((match) => match[1]),
    ['Vérifier votre identité', 'Créer votre boutique', 'Ajouter un premier produit'],
  );
  assert.doesNotMatch(onboarding, /localisation|code de réduction/i);
  assert.equal((onboarding.match(/\{ label:/g) || []).length, 3);
  assert.doesNotMatch(dashboard, /Ajouter une localisation|Créer un code de réduction/);
  assert.match(sellerManagement, /Gérer les lieux de la boutique/);
  assert.match(dashboard, /onboardingSteps\.map\(\(step, index\)/);
  assert.match(dashboard, /Étape \$\{index \+ 1\}/);
  assert.match(dashboard, /stepStatusText/);
  assert.doesNotMatch(dashboard, /onPress=\{\(\) => \{\s*if \(step\.route/);
  assert.match(sellerManagement, /shop\.locations \|\| \[\]\)\.map\(\(location\)/);
  assert.match(sellerManagement, /Demander la certification/);
  assert.match(sellerManagement, /navigation\.navigate\('Certification'\)/);
  assert.match(read('../src/screens/SellerCodesScreen.js'), /code de réduction/);
  assert.match(dashboard, /completedSteps < onboardingSteps\.length/);
});

test('server-backed seller and profile screens no longer claim data is only local', () => {
  const profile = read('../src/screens/InfoScreens.js');
  assert.doesNotMatch(sellerManagement, /Enregistrement local|conservées dans l’application pendant cette session|données de boutique restent locales/);
  assert.doesNotMatch(profile, /disponibles dans cette session et ne sont pas encore synchronisés/);
  assert.doesNotMatch(sellerManagement, /Liens enregistrés\.|Enregistrer les liens|socialFields/);
});

test('seller dashboard omits the two shop-status cards', () => {
  assert.doesNotMatch(dashboard, /Votre boutique est en brouillon|L’approbation KYC par TEKO|Boutique privée|Votre boutique restera privée/);
  assert.doesNotMatch(dashboard, /publishGate|shopVisibilityCard|shopVisibilityBadge/);
  assert.match(dashboard, /completedSteps < onboardingSteps\.length/);
});

test('seller dashboard presents three numbered non-selectable steps with completion status', () => {
  assert.match(dashboard, /stepNumberText/);
  assert.match(dashboard, /stepStatusText/);
  assert.doesNotMatch(dashboard, /<Pressable[\s\S]*?onPress=\{\(\) => \{\s*if \(step\.route/);
});

test('seller header can select or add stores and opens vendor support', () => {
  assert.match(shared, /Choisir une boutique/);
  assert.match(shared, /Ajouter une autre boutique/);
  assert.match(shared, /'Inviter des amis', 'ReferralWallet'/);
  assert.match(finance, /\['Inviter des amis', 'person-add-outline', 'ReferralWallet'\]/);
  assert.match(shared, /navigate\('Support', \{ topic: 'Vendeurs' \}\)/);
  assert.match(shared, /navigate\('Notifications'\)/);
  assert.match(shared, /headset-outline/);
  assert.match(cart, /const selectShop = \(shopId\)/);
  assert.match(support, /Centre d’aide vendeur/);
});

test('another store opens a fresh seven-step shop form and gets a separate identifier', () => {
  assert.match(dashboard, /navigation\.push\('SellerShop', \{ createNew: true \}\)/);
  assert.match(shopForm, /route\?\.params\?\.createNew \? null : sv\.shop/);
  assert.match(shopForm, /reference: shop\?\.reference/);
  assert.match(cart, /tekoApi\('\/v1\/shops'/);
  assert.match(cart, /reference: saved\.reference \|\| saved\.id/);
  assert.match(cart, /shops,\s*activeShopId: draft\.id/);
  const first = createUniqueShopId([], 123456);
  const second = createUniqueShopId([{ id: first }], 123456);
  assert.notEqual(second, first);
});

test('seller products and records are isolated by the selected shop', () => {
  const products = [
    { id: 'a', shopId: 'shop-a' },
    { id: 'b', shopId: 'shop-b' },
    { id: 'legacy', shopId: 'shop-a' },
  ];
  const orders = [{ id: 'code-a', shopId: 'shop-a' }, { id: 'code-b', shopId: 'shop-b' }];
  assert.deepEqual(getShopProducts(products, 'shop-a', 2).map((item) => item.id), ['a', 'legacy']);
  assert.deepEqual(getShopRecords(orders, 'shop-b', 2).map((item) => item.id), ['code-b']);
  assert.match(finance, /allowedProductIds\.has\(String\(item\.p\?\.id\)\)/);
  assert.match(coupons, /coupon\.shopId !== product\.shopId/);
});
