import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');

test('Google sign-in uses the verified provider flow instead of local demo accounts', () => {
  assert.match(auth, /Google\.useIdTokenAuthRequest/);
  assert.match(cart, /tekoApi\('\/v1\/auth\/google'/);
  assert.doesNotMatch(auth, /LOCAL_GOOGLE_ACCOUNTS\.map/);
  assert.doesNotMatch(cart, /demo@|TEST_SELLER_ACCOUNT/);
});

test('seller approval status comes from the API shop record', () => {
  assert.match(cart, /sv\.shop\?\.kycStatus === 'approved'/);
  assert.doesNotMatch(cart, /const hasVerifiedKyc = false/);
});
