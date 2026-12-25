'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const {
  canAccessConversation,
  computeOfferExpiry,
  isOfferActionable,
  isOfferUsableForCheckout,
  normalizeOfferOriginalPrice,
  validateMessageBody,
  validateProposedPrice,
  validateReportPayload,
} = require('../teko-negotiation');
const apiSource = fs.readFileSync(require.resolve('../teko-api-server.js'), 'utf8');

test('validateProposedPrice enforces positive integer lower than original price', () => {
  assert.equal(validateProposedPrice(15000, 18000), 15000);
  assert.throws(() => validateProposedPrice(0, 18000), /supérieur à 0/);
  assert.throws(() => validateProposedPrice(18000, 18000), /inférieur au prix initial/);
  assert.throws(() => validateProposedPrice(20000, 18000), /inférieur au prix initial/);
});

test('numeric decimal product prices are normalized before saving integer offer prices', () => {
  assert.equal(normalizeOfferOriginalPrice('3150.00'), 3150);
  assert.equal(normalizeOfferOriginalPrice('3150.50'), 3151);
  assert.equal(validateProposedPrice(3000, '3150.00'), 3000);
  assert.throws(() => normalizeOfferOriginalPrice('0.00'), /prix du produit est invalide/);
  assert.throws(() => normalizeOfferOriginalPrice('not-a-price'), /prix du produit est invalide/);
});

test('offer insert binds the normalized original price instead of PostgreSQL numeric text', () => {
  assert.match(apiSource, /const originalPrice = normalizeOfferOriginalPrice\(conv\.product_price\)/);
  assert.match(apiSource, /proposerRole, originalPrice, proposedPrice, expiresAt/);
  assert.doesNotMatch(apiSource, /proposerRole, conv\.product_price, proposedPrice/);
});

test('canAccessConversation restricts access strictly to buyer and seller', () => {
  const conv = { buyer_id: 'buyer-1', seller_id: 'seller-1' };
  assert.equal(canAccessConversation(conv, 'buyer-1'), true);
  assert.equal(canAccessConversation(conv, 'seller-1'), true);
  assert.equal(canAccessConversation(conv, 'other-user'), false);
});

test('offer lifecycle guards prevent expired, foreign, or already-used offers', () => {
  const now = new Date('2026-12-21T10:00:00.000Z');
  const future = computeOfferExpiry(now, 24);
  const past = '2026-12-20T09:00:00.000Z';

  assert.equal(isOfferActionable({ status: 'pending', expires_at: future }, now), true);
  assert.equal(isOfferActionable({ status: 'pending', expires_at: past }, now), false);
  assert.equal(isOfferActionable({ status: 'accepted', expires_at: future }, now), false);

  const validAccepted = {
    status: 'accepted',
    buyer_id: 'buyer-1',
    product_id: 'prod-1',
    order_id: null,
    expires_at: future,
  };
  assert.equal(isOfferUsableForCheckout(validAccepted, { buyerId: 'buyer-1', productId: 'prod-1', now }), true);
  assert.equal(isOfferUsableForCheckout(validAccepted, { buyerId: 'buyer-2', productId: 'prod-1', now }), false);
  assert.equal(isOfferUsableForCheckout({ ...validAccepted, order_id: 'ord-1' }, { buyerId: 'buyer-1', productId: 'prod-1', now }), false);
  assert.equal(isOfferUsableForCheckout({ ...validAccepted, expires_at: past }, { buyerId: 'buyer-1', productId: 'prod-1', now }), false);
});

test('validateMessageBody and validateReportPayload sanitize and reject empty input', () => {
  assert.equal(validateMessageBody('  Bonjour  '), 'Bonjour');
  assert.throws(() => validateMessageBody('   '), /Écrivez un message/);

  const report = validateReportPayload({ reason: 'Spam ou messages abusifs', details: '  test  ' });
  assert.equal(report.reason, 'Spam ou messages abusifs');
  assert.equal(report.details, 'test');
  assert.throws(() => validateReportPayload({ reason: '' }), /motif/);
});
