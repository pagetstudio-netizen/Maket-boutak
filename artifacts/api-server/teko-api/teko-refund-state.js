function assessRefundPayoutEligibility(order, priorPayout = null, selectedProviderId = 'manual') {
  if (order?.payment_status === 'refunded' || order?.refund_status === 'completed') {
    return { allowed: false, reason: 'completed' };
  }
  if (
    order?.status !== 'Annulée'
    || order?.cancelled_by !== 'seller'
    || order?.payment_status !== 'paid'
    || order?.payment_method === 'cash'
  ) {
    return { allowed: false, reason: 'not_eligible' };
  }
  const manualFallbackVerified = selectedProviderId === 'manual'
    && priorPayout?.providerId === 'gomboplus'
    && priorPayout?.providerStatus === 'failed'
    && Boolean(priorPayout?.lastStatusCheckAt);
  if (
    !['manual_pending', 'pending_review'].includes(order?.refund_status)
    || (order?.refund_status === 'pending_review' && !manualFallbackVerified)
    || (priorPayout && !manualFallbackVerified)
  ) {
    return { allowed: false, reason: 'in_progress' };
  }
  return {
    allowed: true,
    manualFallbackVerified,
  };
}

function refundStatusFromProvider(providerStatus, forcePendingReview = false) {
  if (providerStatus === 'completed') return 'completed';
  if (providerStatus === 'failed' || forcePendingReview) return 'pending_review';
  return 'payout_pending';
}

module.exports = {
  assessRefundPayoutEligibility,
  refundStatusFromProvider,
};
