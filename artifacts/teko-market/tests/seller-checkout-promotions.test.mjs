import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const checkoutSource = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const cartScreenSource = readFileSync(new URL('../src/screens/CartScreen.js', import.meta.url), 'utf8');
const sellerCodesSource = readFileSync(new URL('../src/screens/SellerCodesScreen.js', import.meta.url), 'utf8');
const couponSource = readFileSync(new URL('../src/coupons.js', import.meta.url), 'utf8');
const paymentConfigSource = readFileSync(new URL('../../api-server/teko-api/teko-payment-config.js', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('checkout only exposes the code field when an active code applies to the basket', () => {
  assert.match(checkoutSource, /eligibleCouponsForItems\(sv\.sellerCodes, items\)/);
  assert.match(checkoutSource, /availableCodes\.length > 0/);
  assert.match(checkoutSource, /<Modal visible=\{show && availableCodes\.length > 0\}/);
  assert.match(checkoutSource, /placeholder="Saisir un code actif"/);
  assert.match(checkoutSource, /onPress=\{\(\) => setShow\(true\)\}/);
  assert.doesNotMatch(checkoutSource, /Essayez TEKO10|TEKO10/);
});

test('only active seller codes for the current product can be displayed and applied', () => {
  assert.match(couponSource, /coupon\.status !== 'active'/);
  assert.match(couponSource, /coupon\.scope === 'products'/);
  assert.match(productSource, /eligibleCouponsForProduct\(sv\.sellerCodes, p\)/);
  assert.match(productSource, /screen: 'Panier',\s*params: \{ promoCode: productCoupon\.code, openPromo: true \}/);
  assert.doesNotMatch(productSource, /navigation\.navigate\('Checkout'/);
  assert.match(cartScreenSource, /promoCode: productPromoCode, openPromo: true/);
  assert.match(sellerCodesSource, /status: coupon\.status === 'active' \? 'draft' : 'active'/);
});

test('seller discount codes show persisted usage, paid-order, and confirmed-discount statistics', () => {
  assert.match(sellerCodesSource, /coupon\.stats\?\.uses/);
  assert.match(sellerCodesSource, /coupon\.stats\?\.paidUses/);
  assert.match(sellerCodesSource, /coupon\.stats\?\.discountTotalXof/);
  assert.match(sellerCodesSource, /Commandes payées/);
  assert.match(sellerCodesSource, /Remises confirmées/);
  assert.match(apiSource, /promoCodeId,\s*promoShopId/);
});

test('seller discount codes are active immediately and do not require TEKO review', () => {
  assert.match(sellerCodesSource, /totals\.paused \+= coupon\.status === 'active' \? 0 : 1/);
  assert.match(sellerCodesSource, /sans attendre une validation de TEKO/);
  assert.match(sellerCodesSource, /Réactivables directement par vous/);
  assert.doesNotMatch(sellerCodesSource, /À valider|Examen de TEKO en cours|pending_review/);
  assert.match(apiSource, /const initialStatus = body\.status === 'draft' \? 'draft' : 'active'/);
  assert.match(apiSource, /const status = body\.status === 'active'[\s\S]*?row\.status === 'draft' \? 'draft' : 'active'/);
});

test('payment options come from the remote operator configuration', () => {
  assert.match(checkoutSource, /activeOperators\.map\(\(operator\)/);
  assert.match(checkoutSource, /operator\.name/);
  assert.match(paymentConfigSource, /name: 'Mixx by Yas'/);
  assert.match(paymentConfigSource, /name: 'Moov Money'/);
  assert.doesNotMatch(checkoutSource, /T-Money/);
});

test('checkout shows configured payment methods as selectable radio rows', () => {
  assert.match(checkoutSource, /<Text style=\{s\.sectionTitle\}>Paiement<\/Text>/);
  assert.match(checkoutSource, /accessibilityLabel="Afficher tous les moyens de paiement disponibles"/);
  assert.match(checkoutSource, /paymentOptions\.map\(\(option\) =>/);
  assert.match(checkoutSource, /accessibilityRole="radio"/);
  assert.match(checkoutSource, /onPress=\{\(\) => selectPaymentOption\(option\)\}/);
  assert.match(checkoutSource, /const selectPaymentOption = \(option\) => \{[\s\S]*const selectedKey = normalizePaymentOptionKey\(option\.key\);[\s\S]*setPay\(selectedKey\);[\s\S]*setOperatorModalVisible\(false\);/);
  assert.match(checkoutSource, /option\.logo/);
  assert.match(checkoutSource, /activeOperators\.map\(\(operator\)/);
});
