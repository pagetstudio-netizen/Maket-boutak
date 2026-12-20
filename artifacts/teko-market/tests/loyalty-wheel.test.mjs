import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTargetWheelRotation,
  DEFAULT_LOYALTY_WHEEL_SEGMENTS,
  estimateTekoCoinsXof,
} from '../src/loyaltyWheel.mjs';
import { getReferralWalletSummary } from '../src/referrals.mjs';

test('estimateTekoCoinsXof computes F CFA equivalent from active conversion rate', () => {
  assert.equal(estimateTekoCoinsXof(75, 75, 105), 105);
  assert.equal(estimateTekoCoinsXof(185, 75, 105), 259);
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
