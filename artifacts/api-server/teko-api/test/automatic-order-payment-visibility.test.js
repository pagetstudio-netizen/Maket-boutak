'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const server = readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');

function sourceBetween(startMarker, endMarker) {
  const start = server.indexOf(startMarker);
  const end = server.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `expected source section ${startMarker}`);
  return server.slice(start, end);
}

test('buyers can still load their attempts, while sellers cannot access unconfirmed automatic orders', () => {
  const getOrder = sourceBetween('async function getOrderForUser', 'function maskPaymentPhone');
  const listOrders = sourceBetween('async function listOrders', 'function statusIndex');

  for (const source of [getOrder, listOrders]) {
    assert.match(source, /COALESCE\(o\.data->>'providerId', o\.data->>'paymentProviderId', 'manual'\) NOT IN \('gomboplus', 'feexpay'\)/);
    assert.match(source, /o\.payment_status IN \('paid', 'refunded'\)/);
  }
  assert.match(getOrder, /o\.buyer_id = \$2/);
});

test('automatic orders notify sellers only after a transition to confirmed payment', () => {
  const createOrder = sourceBetween("if (route === '/v1/orders' && req.method === 'POST')", 'const orderStatusMatch = route.match');
  const paymentStatus = sourceBetween('async function applyGomboPaymentStatus', 'async function applyGomboWithdrawalStatus');

  assert.match(createOrder, /selectedPaymentProvider === 'manual' && !notifiedSellerProducts\.has/);
  assert.match(createOrder, /if \(selectedPaymentProvider === 'manual'\)\s*\{\s*orderPushRecipients\.set/s);
  assert.match(paymentStatus, /if \(previousStatus !== 'paid' && nextStatus === 'paid'\)/);
  assert.match(paymentStatus, /'seller_order_received'/);
  assert.match(paymentStatus, /dispatchPushNotification\(sellerPush\.userId/);
});

test('automatic payment must be confirmed before creating a delivery tracking session', () => {
  const tracking = sourceBetween("if (req.method === 'POST' && (route === '/api/sessions' || route === '/v1/tracking/sessions'))", 'const trackingSessionMatch = route.match');
  assert.match(tracking, /payment_status/);
  assert.match(tracking, /orderProvider\) && orderResult\.rows\[0\]\.payment_status !== 'paid'/);
  assert.match(tracking, /PAYMENT_NOT_CONFIRMED/);
});
