import assert from 'node:assert/strict';
import test from 'node:test';
import { customerActionRequiresAuth } from '../src/customerAccess.mjs';

test('category exploration, product filters, and assistance stay public', () => {
  for (const action of ['categories', 'filters', 'support']) {
    assert.equal(customerActionRequiresAuth(action, false), false, `${action} should stay public`);
  }
});

test('orders, profile, favorites, cart, and referrals require a signed-in user', () => {
  for (const action of ['orders', 'profile', 'favorites', 'cart', 'referrals']) {
    assert.equal(customerActionRequiresAuth(action, false), true, `${action} should require authentication`);
    assert.equal(customerActionRequiresAuth(action, true), false, `${action} should work after authentication`);
  }
});

test('unknown customer actions fail closed for guests', () => {
  assert.equal(customerActionRequiresAuth('unknown', false), true);
});
