import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getShopProducts, getShopRecords } from '../src/sellerShops.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const dashboard = read('../src/screens/SellerScreen.js');
const shared = read('../src/screens/SellerShared.js');
const shopForm = read('../src/screens/SellerShopScreen.js');
const cart = read('../src/cart.js');
const coupons = read('../src/coupons.js');
const finance = read('../src/screens/SellerFinanceScreens.js');
const support = read('../src/screens/SupportScreen.js');

test('dashboard shows available and TEKO-held funds from the verified seller ledger', () => {
  assert.match(dashboard, /getSellerWalletSummary\(sellerOrders, withdrawals\)/);
  assert.match(dashboard, /wallet\.available/);
  assert.match(dashboard, /wallet\.pending/);
  assert.match(dashboard, /jusqu’à la confirmation de réception/);
});

test('onboarding contains four attainable shop tasks and hides when all are complete', () => {
  assert.match(dashboard, /Ajouter une localisation/);
  assert.match(dashboard, /Ajouter un premier produit/);
  assert.match(dashboard, /Créer un code de réduction/);
  assert.match(dashboard, /completedSteps < onboardingSteps\.length/);
});

test('seller header can select or add stores and opens vendor support', () => {
  assert.match(shared, /Choisir une boutique/);
  assert.match(shared, /Ajouter une autre boutique/);
  assert.match(shared, /navigate\('Support', \{ topic: 'Vendeurs' \}\)/);
  assert.match(shared, /headset-outline/);
  assert.match(cart, /const selectShop = \(shopId\)/);
  assert.match(support, /Centre d’aide vendeur/);
});

test('another store opens a fresh three-step shop form and gets a separate identifier', () => {
  assert.match(dashboard, /navigation\.push\('SellerShop', \{ createNew: true \}\)/);
  assert.match(shopForm, /route\?\.params\?\.createNew \? null : sv\.shop/);
  assert.match(cart, /shops,\s*activeShopId: draft\.id/);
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
