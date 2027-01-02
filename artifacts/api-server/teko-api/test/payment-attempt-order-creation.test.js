'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const apiRoot = path.join(__dirname, '..');
const server = readFileSync(path.join(apiRoot, 'teko-api-server.js'), 'utf8');
const schema = readFileSync(path.join(apiRoot, 'teko-api-schema.sql'), 'utf8');
const migration = readFileSync(path.join(apiRoot, 'teko-api-migrate.js'), 'utf8');
const adminRoutes = readFileSync(path.join(apiRoot, 'teko-admin-routes.js'), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `expected source section ${startMarker}`);
  return source.slice(start, end);
}

test('automatic checkout validates stock, then creates a payment attempt without an order or stock debit', () => {
  const checkout = sourceBetween(server, "if (route === '/v1/orders' && req.method === 'POST')", 'const orderStatusMatch = route.match');
  const attemptStart = checkout.indexOf("if (['gomboplus', 'feexpay'].includes(selectedPaymentProvider))");
  const attemptEnd = checkout.indexOf("orderReference = await nextTekoReference(client, 'CMD');", attemptStart);
  assert.ok(attemptStart >= 0 && attemptEnd > attemptStart);
  const attemptBranch = checkout.slice(attemptStart, attemptEnd);

  assert.ok(checkout.indexOf("throw fail(409, 'INSUFFICIENT_STOCK'") < attemptStart);
  assert.match(attemptBranch, /INSERT INTO teko_payment_attempts/);
  assert.doesNotMatch(attemptBranch, /INSERT INTO teko_orders/);
  assert.doesNotMatch(attemptBranch, /INSERT INTO teko_order_items/);
  assert.doesNotMatch(attemptBranch, /SET stock = stock -/);
});

test('the provider confirmation creates an order once and routes depleted stock to manual review', () => {
  const paymentStatus = sourceBetween(server, 'async function applyGomboPaymentAttemptStatus', 'async function submitAutomaticPaymentAttempt');
  const createOrder = sourceBetween(server, 'async function createOrderFromPaymentAttempt', 'async function applyGomboPaymentAttemptStatus');

  assert.match(paymentStatus, /previousStatus !== 'paid' && nextStatus === 'paid'/);
  assert.match(paymentStatus, /createOrderFromPaymentAttempt\(client, attempt\)/);
  assert.match(paymentStatus, /manualReviewRequired: stockReview/);
  assert.match(paymentStatus, /refundStatus = fulfillmentStatus === 'stock_unavailable' \? 'manual_pending'/);
  assert.match(createOrder, /INSUFFICIENT_STOCK/);
  assert.match(createOrder, /INSERT INTO teko_order_items/);
  assert.match(createOrder, /UPDATE teko_products SET stock = stock -/);
});

test('provider callbacks and admin verification can resolve automatic payment attempts', () => {
  assert.match(server, /applyGomboPaymentAttemptStatus\(attempt\.id, \{ \.\.\.event, responseBody: body \}, \{ source: 'callback' \}\)/);
  assert.match(server, /applyGomboPaymentAttemptStatus\(attempt\.id, \{/);
  assert.match(server, /if \(id\.startsWith\('payment-attempt-'\)\)/);
  assert.match(adminRoutes, /'payment-attempt-' \|\| a\.id/);
});

test('payment attempts and provider-status events have additive schema migration 30', () => {
  assert.match(schema, /CREATE TABLE IF NOT EXISTS teko_payment_attempts/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS teko_payment_attempt_events/);
  assert.match(schema, /UNIQUE INDEX IF NOT EXISTS teko_payment_attempts_request_uq/);
  assert.match(schema, /ALTER TABLE teko_payment_attempts ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /const MIGRATION_VERSION = 35/);
});
