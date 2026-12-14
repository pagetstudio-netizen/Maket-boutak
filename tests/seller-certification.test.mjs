import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canPrepareShopCertification } from '../src/sellerCertification.mjs';

test('certification request requires a shop, three products, and approved KYC', () => {
  const shop = { id: 'shop-1' };
  assert.equal(canPrepareShopCertification({ shop, productCount: 3, hasVerifiedKyc: true }), true);
  assert.equal(canPrepareShopCertification({ shop, productCount: 2, hasVerifiedKyc: true }), false);
  assert.equal(canPrepareShopCertification({ shop, productCount: 3, hasVerifiedKyc: false }), false);
  assert.equal(canPrepareShopCertification({ productCount: 3, hasVerifiedKyc: true }), false);
  assert.equal(canPrepareShopCertification({
    shop,
    productCount: 3,
    hasVerifiedKyc: true,
    hasPreparedRequest: true,
  }), false);
});

test('certification screen stores a preparation without payment or false approval', async () => {
  const [screens, shopScreen, shopDetails, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);

  assert.match(shopScreen, /t="Demander la certification".*navigation\.navigate\('Certification'\)/);
  assert.match(screens, /status: 'prepared_locally'/);
  assert.match(screens, /disabled={!canPrepare}/);
  assert.match(screens, /Elle est enregistrée sur votre boutique, mais n’a pas été transmise à TEKO pour examen/);
  assert.match(screens, /La préparation sera enregistrée sur votre boutique, mais ne sera pas transmise à TEKO pour examen/);
  assert.match(screens, /Le tarif et les modalités de paiement seront définis ultérieurement/);
  assert.match(screens, /Le tarif et les modalités de paiement seront définis ultérieurement/);
  assert.doesNotMatch(screens, /Payer 5 000 FCFA|5 000 FCFA \/ mois|subscribeCert|cancelCert/);
  assert.doesNotMatch(cart, /const subscribeCert|const cancelCert|subscribeCert, cancelCert/);
  assert.match(cart, /canPrepareShopCertification\(\{/);
  assert.match(cart, /La boutique doit avoir au moins trois produits et une approbation KYC réelle/);
  assert.match(shopDetails, /navigation\.navigate\('SellerLocations'\)/);
});

test('seller menus omit the removed shortcuts while preserving Settings', async () => {
  const [shared, finance, settings] = await Promise.all([
    readFile(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
  ]);
  assert.doesNotMatch(shared, /'Localisations'|'Tous les outils'/);
  assert.doesNotMatch(finance, /Localisations de la boutique/);
  assert.doesNotMatch(settings, /Tous les outils vendeur/);
  assert.match(shared, /'Paramètres', 'Settings'/);
});
