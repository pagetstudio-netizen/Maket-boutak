import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LOCAL_GOOGLE_ACCOUNTS, TEST_SELLER_ACCOUNT } from '../src/testAccounts.mjs';

const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');

test('the local Google picker includes a preconfigured seller test account', () => {
  assert.ok(LOCAL_GOOGLE_ACCOUNTS.some((account) => account.email === TEST_SELLER_ACCOUNT.email));
  assert.equal(TEST_SELLER_ACCOUNT.role, 'Vendeur');
  assert.match(auth, /LOCAL_GOOGLE_ACCOUNTS\.map/);
  assert.match(auth, /role: accountRole/);
  assert.match(auth, /role: account\.role \|\| role/);
  assert.match(auth, /Accès vendeur · compte de test/);
  assert.match(cart, /TEST_SELLER_ACCOUNT,/);
});

test('the test seller can access the seller workspace without simulated KYC approval', () => {
  assert.equal(TEST_SELLER_ACCOUNT.provider, 'google');
  assert.match(cart, /const hasVerifiedKyc = false/);
});
