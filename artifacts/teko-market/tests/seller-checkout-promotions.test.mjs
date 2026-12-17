import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const checkoutSource = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const sellerCodesSource = readFileSync(new URL('../src/screens/SellerCodesScreen.js', import.meta.url), 'utf8');
const couponSource = readFileSync(new URL('../src/coupons.js', import.meta.url), 'utf8');
const paymentConfigSource = readFileSync(new URL('../../api-server/teko-api/teko-payment-config.js', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('checkout discount dialog stays closed until an eligible-code button is tapped', () => {
  assert.match(checkoutSource, /useState\(false\).*setCerr/);
  assert.match(checkoutSource, /availableCodes\.length > 0/);
  assert.match(checkoutSource, /onPress=\{\(\) => setShow\(true\)\}/);
  assert.doesNotMatch(checkoutSource, /Essayez TEKO10|TEKO10/);
});

test('only active seller codes for the current product can be displayed and applied', () => {
  assert.match(couponSource, /coupon\.status !== 'active'/);
  assert.match(couponSource, /coupon\.scope === 'products'/);
  assert.match(productSource, /eligibleCouponsForProduct\(sv\.sellerCodes, p\)/);
  assert.match(productSource, /promoCode: productCoupon\.code, openPromo: true/);
  assert.match(sellerCodesSource, /status: coupon\.status === 'active' \? 'draft' : 'active'/);
});

test('seller discount codes show persisted usage, paid-order, and confirmed-discount statistics', () => {
  assert.match(sellerCodesSource, /coupon\.stats\?\.uses/);
  assert.match(sellerCodesSource, /coupon\.stats\?\.paidUses/);
  assert.match(sellerCodesSource, /coupon\.stats\?\.discountTotalXof/);
  assert.match(sellerCodesSource, /Commandes payées/);
  assert.match(sellerCodesSource, /Remises confirmées/);
  assert.match(sellerCodesSource, /coupon\.status === 'pending_review'/);
  assert.match(apiSource, /promoCodeId,\s*promoShopId/);
});

test('payment options come from the remote operator configuration', () => {
  assert.match(checkoutSource, /activeOperators\.map\(\(operator\)/);
  assert.match(checkoutSource, /operator\.name/);
  assert.match(paymentConfigSource, /name: 'Mixx by Yas'/);
  assert.match(paymentConfigSource, /name: 'Moov Money'/);
  assert.doesNotMatch(checkoutSource, /T-Money/);
});

test('checkout payment operator is chosen through the shared popup list', () => {
  assert.match(checkoutSource, /label="Moyen de paiement"/);
  assert.match(checkoutSource, /options=\{paymentOptions\.map\(\(option\) =>/);
  assert.match(checkoutSource, /image: option\.logo/);
  assert.match(checkoutSource, /onChange=\{setPay\}/);
});
