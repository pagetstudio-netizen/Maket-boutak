import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const entry = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
const fallback = readFileSync(new URL('../components/ErrorFallback.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('root error boundary reports render failures to the existing diagnostics endpoint', () => {
  assert.match(entry, /reportClientRenderError/);
  assert.match(entry, /<ErrorBoundary onError=\{reportClientRenderError\}>/);
});

test('referral and loyalty render errors are reported with their screen names', () => {
  assert.match(app, /function ReferralWalletRoute\(props\)[\s\S]*?reportClientRenderError\(error, stack, 'referral-wallet'\)/);
  assert.match(app, /function LoyaltyWheelRoute\(props\)[\s\S]*?reportClientRenderError\(error, stack, 'loyalty-wheel'\)/);
  assert.match(app, /name="ReferralWallet" component=\{CustomerReferralWalletRoute\}/);
  assert.match(app, /name="LoyaltyWheel" component=\{CustomerLoyaltyWheelRoute\}/);
  assert.doesNotMatch(app, /LoyaltyWheelRoute \{\.\.\.props\} isTabScreen/);
});

test('recovery screen is French and retries without reloading the whole app', () => {
  assert.match(fallback, /Une erreur est survenue/);
  assert.match(fallback, /Réessayer/);
  assert.match(fallback, /const handleRetry = \(\) => resetError\(\)/);
  assert.doesNotMatch(fallback, /reloadAppAsync|Please reload the app|Try Again/);
});
