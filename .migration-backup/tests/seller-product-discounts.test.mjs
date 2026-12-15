import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  calculateProductPrice,
  hasProductDiscount,
  productDiscountLabel,
} from '../src/productPricing.js';

const formSource = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const cardSource = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');

test('seller product prices calculate percentage reductions and final prices', () => {
  assert.deepEqual(calculateProductPrice(10000, 'percent', 20), {
    valid: true, basePrice: 10000, discountAmount: 2000, finalPrice: 8000,
  });
});

test('seller product prices calculate fixed-amount reductions and reject free items', () => {
  assert.deepEqual(calculateProductPrice(10000, 'fixed', 2500), {
    valid: true, basePrice: 10000, discountAmount: 2500, finalPrice: 7500,
  });
  assert.equal(calculateProductPrice(10000, 'fixed', 10000).valid, false);
  assert.equal(calculateProductPrice(10000, 'percent', 100).valid, false);
  assert.equal(calculateProductPrice(2, 'percent', 1).valid, false);
});

test('fixed and percentage discounts display in product cards and details', () => {
  const fixed = { price: 7500, oldPrice: 10000, promoType: 'fixed', promoValue: 2500 };
  const percentage = { price: 8000, oldPrice: 10000, promoType: 'percent', promoValue: 20, promo: 20 };
  assert.equal(hasProductDiscount(fixed), true);
  assert.equal(productDiscountLabel(fixed).endsWith('FCFA'), true);
  assert.equal(productDiscountLabel(percentage), '-20%');
  assert.match(productSource, /hasProductDiscount\(p\)/);
  assert.match(cardSource, /productDiscountLabel\(p\)/);
});

test('seller creation and editing persist a reduced price and its original price', () => {
  assert.match(formSource, /Ajouter une réduction/);
  assert.match(formSource, /Pourcentage \(%\)/);
  assert.match(formSource, /Montant \(FCFA\)/);
  assert.match(formSource, /price: finalPrice/);
  assert.match(formSource, /oldPrice: discountEnabled \? parsedPrice : 0/);
  assert.match(formSource, /promoType: discountEnabled \? discountType : null/);
});
