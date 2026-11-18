import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sellerScreens = readFileSync(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8');

test('seller KYC, ads, certification, and reviews use the dashboard brand palette', () => {
  assert.match(sellerScreens, /colors\.forest/);
  assert.match(sellerScreens, /colors\.green/);
  assert.match(sellerScreens, /colors\.softGreen/);
  assert.doesNotMatch(sellerScreens, /#(?:60A5FA|2563EB|1D4ED8|EFF6FF|BFDBFE)\b/i);
});
