const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assessRefundPayoutEligibility,
  refundStatusFromProvider,
} = require('../teko-refund-state');

const sellerCancelledPaidOrder = {
  status: 'Annulée',
  cancelled_by: 'seller',
  payment_status: 'paid',
  payment_method: 'mixx',
  refund_status: 'manual_pending',
};

test('refund payout is limited to seller-cancelled, paid electronic orders', () => {
  assert.deepEqual(assessRefundPayoutEligibility(sellerCancelledPaidOrder), {
    allowed: true,
    manualFallbackVerified: false,
  });
  assert.equal(assessRefundPayoutEligibility({ ...sellerCancelledPaidOrder, cancelled_by: 'buyer' }).reason, 'not_eligible');
  assert.equal(assessRefundPayoutEligibility({ ...sellerCancelledPaidOrder, payment_status: 'pending' }).reason, 'not_eligible');
  assert.equal(assessRefundPayoutEligibility({ ...sellerCancelledPaidOrder, payment_method: 'cash' }).reason, 'not_eligible');
});

test('another payout is blocked until the failed automatic payout is checked and the route is manual', () => {
  const uncertainAttempt = { providerId: 'gomboplus', providerStatus: 'unknown' };
  assert.equal(
    assessRefundPayoutEligibility(
      { ...sellerCancelledPaidOrder, refund_status: 'pending_review' },
      uncertainAttempt,
    ).reason,
    'in_progress',
  );
  const confirmedFailure = { providerId: 'gomboplus', providerStatus: 'failed' };
  assert.deepEqual(
    assessRefundPayoutEligibility(
      { ...sellerCancelledPaidOrder, refund_status: 'pending_review' },
      { ...confirmedFailure, lastStatusCheckAt: '2026-12-20T18:00:00.000Z' },
      'gomboplus',
    ),
    { allowed: false, reason: 'in_progress' },
  );
  assert.equal(
    assessRefundPayoutEligibility(
      { ...sellerCancelledPaidOrder, refund_status: 'pending_review' },
      confirmedFailure,
      'manual',
    ).reason,
    'in_progress',
  );
  assert.deepEqual(
    assessRefundPayoutEligibility(
      { ...sellerCancelledPaidOrder, refund_status: 'pending_review' },
      { ...confirmedFailure, lastStatusCheckAt: '2026-12-20T18:00:00.000Z' },
      'manual',
    ),
    { allowed: true, manualFallbackVerified: true },
  );
});

test('provider outcomes never mark a refund complete until the payout is confirmed', () => {
  assert.equal(refundStatusFromProvider('pending'), 'payout_pending');
  assert.equal(refundStatusFromProvider('unknown'), 'payout_pending');
  assert.equal(refundStatusFromProvider('failed'), 'pending_review');
  assert.equal(refundStatusFromProvider('pending', true), 'pending_review');
  assert.equal(refundStatusFromProvider('completed'), 'completed');
});
