'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULT_LOYALTY_WHEEL_CONFIG,
  grantLoyaltySpinForOrder,
  normalizeLoyaltyWheelConfig,
  pickWeightedSegment,
} = require('../teko-loyalty-wheel');

test('normalizeLoyaltyWheelConfig validates segments and rejects invalid weights or duplicates', () => {
  const valid = normalizeLoyaltyWheelConfig(DEFAULT_LOYALTY_WHEEL_CONFIG, { nextVersion: 3 });
  assert.equal(valid.configurationVersion, 3);
  assert.equal(valid.enabled, true);
  assert.equal(valid.segments.length, 6);

  assert.throws(
    () => normalizeLoyaltyWheelConfig({ enabled: true, segments: [{ id: 'a', label: '+10', coins: 10, weight: 10 }] }),
    /entre 2 et 12/,
  );
  assert.throws(
    () => normalizeLoyaltyWheelConfig({
      enabled: true,
      segments: [
        { id: 'dup', label: '+10', coins: 10, weight: 10, color: '#19352B', textColor: '#FFFFFF' },
        { id: 'dup', label: '+20', coins: 20, weight: 10, color: '#B9F36A', textColor: '#19352B' },
      ],
    }),
    /en double/,
  );
  assert.throws(
    () => normalizeLoyaltyWheelConfig({
      enabled: true,
      segments: [
        { id: 'a', label: '+10', coins: 0, weight: 10, color: '#19352B', textColor: '#FFFFFF' },
        { id: 'b', label: '+20', coins: 20, weight: 10, color: '#B9F36A', textColor: '#19352B' },
      ],
    }),
    /entier positif/,
  );
});

test('pickWeightedSegment respects segment weights deterministically', () => {
  const segments = DEFAULT_LOYALTY_WHEEL_CONFIG.segments;
  // Total weight = 30 + 28 + 20 + 12 + 7 + 3 = 100
  const first = pickWeightedSegment(segments, () => 0);
  assert.equal(first.segmentIndex, 0);
  assert.equal(first.segment.coins, 10);

  const second = pickWeightedSegment(segments, () => 30);
  assert.equal(second.segmentIndex, 1);
  assert.equal(second.segment.coins, 25);

  const jackpot = pickWeightedSegment(segments, () => 99);
  assert.equal(jackpot.segmentIndex, 5);
  assert.equal(jackpot.segment.coins, 150);
});

test('grantLoyaltySpinForOrder enforces one spin per order via ON CONFLICT (order_id) DO NOTHING', async () => {
  const seenOrders = new Set();
  const fakeClient = {
    async query(sql, params) {
      assert.match(sql, /ON CONFLICT \(order_id\) DO NOTHING/);
      const [id, userId, orderId, orderReference] = params;
      if (seenOrders.has(orderId)) return { rows: [] };
      seenOrders.add(orderId);
      return { rows: [{ id, user_id: userId, order_id: orderId, order_reference: orderReference, status: 'available' }] };
    },
  };

  const first = await grantLoyaltySpinForOrder(fakeClient, {
    userId: 'user-1',
    orderId: 'order-123',
    orderReference: 'CMD-204',
  });
  assert.equal(first.order_id, 'order-123');
  assert.equal(first.status, 'available');

  const duplicate = await grantLoyaltySpinForOrder(fakeClient, {
    userId: 'user-1',
    orderId: 'order-123',
    orderReference: 'CMD-204',
  });
  assert.equal(duplicate, null);
});
