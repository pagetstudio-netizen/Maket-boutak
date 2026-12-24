import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSubmissionId } from '../src/submissionId.mjs';

test('submission identifiers match the API-safe format and are unique', () => {
  const first = createSubmissionId();
  const second = createSubmissionId();
  assert.match(first, /^[A-Za-z0-9_-]{16,120}$/);
  assert.notEqual(first, second);
});

test('login and payment screens share one in-flight submission and keep retry identifiers stable', async () => {
  const [auth, checkout, withdrawal, cart] = await Promise.all([
    readFile(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalModal.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(auth, /if \(submitLockRef\.current\) return/);
  assert.match(auth, /disabled=\{submitting\}/);
  assert.match(cart, /if \(loginPromiseRef\.current\) return loginPromiseRef\.current/);
  assert.match(checkout, /if \(submitLockRef\.current\) return/);
  assert.match(checkout, /clientRequestId: orderRequestRef\.current\.clientRequestId/);
  assert.match(withdrawal, /clientRequestId: requestIdRef\.current\.clientRequestId/);
  assert.match(withdrawal, /disabled=\{submitting \|\|/);
});
