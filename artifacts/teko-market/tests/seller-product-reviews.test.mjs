import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  canConfirmReceipt,
  getBuyerIdentity,
  getEligibleReviewOrder,
  getReceiptPendingOrder,
} from '../src/productReviews.mjs';

const buyerId = 'id:buyer-1';
const order = (overrides = {}) => ({
  id: 'TK1001',
  buyerId,
  status: 'Livrée',
  paymentStatus: 'paid',
  receivedConfirmedAt: '2026-11-16T10:00:00.000Z',
  items: [{ p: { id: 'product-1' }, q: 1 }],
  ...overrides,
});

test('buyer identity remains tied to a stable account id', () => {
  assert.equal(getBuyerIdentity({ id: 'buyer-1', phone: '90000000' }), buyerId);
  assert.equal(getBuyerIdentity({ phone: '90000000' }), 'phone:90000000');
  assert.equal(getBuyerIdentity({ email: 'TEST@example.com' }), 'email:test@example.com');
  assert.equal(getBuyerIdentity(null), null);
});

test('only a paid, delivered order with confirmed receipt can be reviewed', () => {
  assert.equal(getEligibleReviewOrder({
    orders: [order()],
    buyerId,
    productId: 'product-1',
  })?.id, 'TK1001');

  for (const invalidOrder of [
    order({ buyerId: 'id:another-buyer' }),
    order({ paymentStatus: 'unverified' }),
    order({ status: 'En préparation' }),
    order({ receivedConfirmedAt: null }),
    order({ status: 'Commande annulée' }),
  ]) {
    assert.equal(getEligibleReviewOrder({
      orders: [invalidOrder],
      buyerId,
      productId: 'product-1',
    }), null);
  }

  assert.equal(getEligibleReviewOrder({
    orders: [order()],
    buyerId,
    productId: 'different-product',
  }), null);
});

test('a purchase can receive only one review per product and order', () => {
  const existing = [{ orderId: 'TK1001', productId: 'product-1' }];
  assert.equal(getEligibleReviewOrder({
    orders: [order()],
    productReviews: existing,
    buyerId,
    productId: 'product-1',
  }), null);
});

test('receipt confirmation is only offered to the buyer of a paid delivered order', () => {
  assert.equal(canConfirmReceipt(order({ receivedConfirmedAt: null }), buyerId), true);
  assert.equal(canConfirmReceipt(order({ buyerId: 'id:another-buyer', receivedConfirmedAt: null }), buyerId), false);
  assert.equal(canConfirmReceipt(order({ paymentStatus: 'unverified', receivedConfirmedAt: null }), buyerId), false);
  assert.equal(canConfirmReceipt(order({ status: 'En préparation', receivedConfirmedAt: null }), buyerId), false);
});

test('a delivered paid order without receipt confirmation is sent to the order confirmation screen', () => {
  assert.equal(getReceiptPendingOrder({
    orders: [order({ receivedConfirmedAt: null })],
    buyerId,
    productId: 'product-1',
  })?.id, 'TK1001');
});

test('product detail and order screens show only verified-purchase review paths', async () => {
  const [productScreen, ordersScreen, cart, api] = await Promise.all([
    readFile(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(productScreen, /getEligibleReviewOrder/);
  assert.match(productScreen, /Aucun avis pour le moment/);
  assert.match(productScreen, /Pour donner votre avis ou publier un commentaire sur ce produit, vous devez l’acheter puis confirmer que vous l’avez bien reçu/);
  assert.doesNotMatch(productScreen, /p\.reviews\.map/);
  assert.match(ordersScreen, /Confirmer la réception/);
  assert.match(ordersScreen, /getBuyerIdentity/);
  assert.match(cart, /addProductReview/);
  assert.match(cart, /canConfirmReceipt/);
  const createOrderBlock = cart.slice(cart.indexOf('const placeOrder'), cart.indexOf('const submitOrderReport'));
  assert.match(createOrderBlock, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /'Commande reçue', 'pending'/);
});
