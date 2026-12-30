import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  computeTargetWheelRotation,
  DEFAULT_LOYALTY_WHEEL_SEGMENTS,
  estimateTekoCoinsXof,
} from '../src/loyaltyWheel.mjs';
import { getReferralWalletSummary } from '../src/referrals.mjs';

const screenSource = readFileSync(new URL('../src/screens/LoyaltyWheelScreen.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const referralWalletSource = readFileSync(new URL('../src/screens/ReferralWalletScreen.js', import.meta.url), 'utf8');

test('estimateTekoCoinsXof computes F CFA equivalent from active conversion rate', () => {
  assert.equal(estimateTekoCoinsXof(75, 75, 105), 105);
  assert.equal(estimateTekoCoinsXof(185, 75, 105), 259);
  assert.equal(estimateTekoCoinsXof(77, 75, 105), 107);
  assert.equal(estimateTekoCoinsXof(0, 75, 105), 0);
});

test('computeTargetWheelRotation lands chosen segment under top pointer across consecutive spins', () => {
  const count = DEFAULT_LOYALTY_WHEEL_SEGMENTS.length; // 6 -> 60 deg per slice
  const angle1 = computeTargetWheelRotation(0, 2, count, 5);
  assert.equal(angle1 % 360, 240); // 360 - 2*60 = 240 brings segment 2 to 12 o'clock

  const angle2 = computeTargetWheelRotation(angle1, 5, count, 5);
  assert.ok(angle2 > angle1 + 1800);
  assert.equal(angle2 % 360, 60); // 360 - 5*60 = 60 brings segment 5 (+150) to 12 o'clock
});

test('loyalty_wheel transactions credit the shared Teko coins wallet balance', () => {
  const summary = getReferralWalletSummary([
    { id: 'w-1', userId: 'u-1', type: 'loyalty_wheel', coinsDelta: 50, xofDelta: 0 },
    { id: 'w-2', userId: 'u-1', type: 'loyalty_wheel', coinsDelta: 25, xofDelta: 0 },
  ], 'u-1');
  assert.equal(summary.coins, 75);
  assert.equal(summary.commissionXof, 0);
  assert.equal(summary.invitedCount, 0);
});

test('the loyalty wheel uses the real TEKO Market logo at its center', () => {
  assert.match(screenSource, /require\('\.\.\/\.\.\/assets\/teko-logo\.png'\)/);
  assert.match(screenSource, /accessibilityLabel="Logo TEKO Market"/);
  assert.match(screenSource, /r="24" fill="#FFFFFF" stroke="#F2BD53"/);
  assert.match(screenSource, /r="21" fill="#FFFFFF"/);
  assert.doesNotMatch(screenSource, /<SvgText[\s\S]*?>\s*TEKO\s*<\/SvgText>/);
  assert.doesNotMatch(screenSource, /r="21" fill="#E6A93B"/);
});

test('the loyalty wheel stays registered as a stack destination outside the tab bar', () => {
  assert.match(appSource, /name="LoyaltyWheel" component=\{CustomerLoyaltyWheelRoute\}/);
  assert.doesNotMatch(appSource, /Tab\.Screen name="Fidélité"/);
  assert.match(screenSource, /const handleBack = \(\) => goBackOrNavigate\(navigation, 'Client'\)/);
  assert.match(screenSource, /const safeAreaEdges = \['top', 'bottom'\]/);
});

test('the cart context exposes platform refresh to both referral and loyalty screens', () => {
  const contextValue = cartSource.match(/const value = \{([\s\S]*?)\};\s*return/);
  assert.ok(contextValue, 'CartProvider must define its public context value');
  assert.match(contextValue[1], /(?:^|,\s*)refreshPlatformControls(?:,|$)/);
  assert.match(referralWalletSource, /refreshPlatformControls,/);
  assert.match(screenSource, /refreshPlatformControls,/);
});

test('loyalty action sheets keep text readable and scroll within small screens', () => {
  assert.match(screenSource, /maxHeight: '90%'/);
  assert.match(screenSource, /style=\{s\.sheetScroll\}/);
  assert.match(screenSource, /paddingBottom: Math\.max\(14, insets\.bottom \+ 12\)/);
  assert.match(screenSource, /mutedSmall: \{ color: '#43564D', fontSize: 13/);
  assert.match(screenSource, /disabledModalPrimaryText: \{ color: colors\.forest \}/);
});
