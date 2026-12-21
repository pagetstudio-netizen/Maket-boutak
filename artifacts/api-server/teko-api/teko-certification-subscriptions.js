const PAYMENT_METHODS = new Set(['mixx', 'moov', 'wallet']);

async function activateCertificationSubscription(client, {
  subscriptionId,
  paymentMethod,
  providerReference,
  confirmedAmountXof,
  actorUserId,
  adminNote,
}) {
  if (!PAYMENT_METHODS.has(paymentMethod)) {
    throw Object.assign(new Error('Unsupported certification payment method.'), { code: 'INVALID_PAYMENT_METHOD' });
  }
  const normalizedProviderReference = String(providerReference || '').trim().slice(0, 160);
  if (!normalizedProviderReference) {
    throw Object.assign(new Error('A confirmed provider reference is required.'), { code: 'PAYMENT_REFERENCE_REQUIRED' });
  }

  const current = await client.query(
    `SELECT id, owner_id, shop_id, amount_xof, status, payment_status, provider_reference
       FROM teko_seller_certification_subscriptions
      WHERE id = $1
      FOR UPDATE`,
    [subscriptionId],
  );
  if (!current.rowCount) {
    throw Object.assign(new Error('Certification subscription not found.'), { code: 'SUBSCRIPTION_NOT_FOUND' });
  }
  const existing = current.rows[0];
  if (Number(confirmedAmountXof) !== Number(existing.amount_xof)) {
    throw Object.assign(new Error('Confirmed payment amount does not match the subscription.'), { code: 'PAYMENT_AMOUNT_MISMATCH' });
  }
  if (!actorUserId) {
    throw Object.assign(new Error('Administrator identity is required to confirm this payment.'), { code: 'ADMIN_ACTOR_REQUIRED' });
  }
  if (existing.status === 'active' && existing.provider_reference === normalizedProviderReference) {
    return existing;
  }
  if (existing.status !== 'pending_payment' || existing.payment_status !== 'pending') {
    throw Object.assign(new Error('Certification subscription is not awaiting payment.'), { code: 'SUBSCRIPTION_NOT_PAYABLE' });
  }

  const activated = await client.query(
    `WITH billing_start AS (
       SELECT GREATEST(
         now(),
         COALESCE(MAX(expires_at) FILTER (WHERE status = 'active' AND expires_at > now()), now())
       ) AS starts_at
         FROM teko_seller_certification_subscriptions
        WHERE shop_id = $1 AND id <> $2
     )
     UPDATE teko_seller_certification_subscriptions AS subscription
        SET status = 'active',
            payment_status = 'paid',
            payment_method = $3,
            provider_reference = $4,
            starts_at = billing_start.starts_at,
            expires_at = billing_start.starts_at + interval '1 month',
            updated_at = now()
       FROM billing_start
      WHERE subscription.id = $2
        AND subscription.status = 'pending_payment'
        AND subscription.payment_status = 'pending'
      RETURNING subscription.*`,
    [existing.shop_id, existing.id, paymentMethod, normalizedProviderReference],
  );
  if (!activated.rowCount) {
    throw Object.assign(new Error('Certification subscription changed before payment confirmation.'), { code: 'SUBSCRIPTION_STATE_CHANGED' });
  }
  const subscription = activated.rows[0];

  await client.query(
    `UPDATE teko_shops
        SET data = COALESCE(data, '{}'::jsonb) || jsonb_build_object(
          'cert', true,
          'certificationExpiresAt', to_jsonb($2::timestamptz),
          'certificationSubscriptionId', $3::text
        ),
            updated_at = now()
      WHERE id = $1 AND owner_id = $4`,
    [subscription.shop_id, subscription.expires_at, subscription.id, subscription.owner_id],
  );
  await client.query(
    `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
     VALUES ($1, $2, 'certification', 'Certification activée', $3, $4::jsonb)`,
    [
      `notification-cert-${subscription.id}`,
      subscription.owner_id,
      'Votre abonnement de certification est actif pour un mois.',
      JSON.stringify({
        type: 'seller_certification_activated',
        recipientRole: 'Vendeur',
        route: 'SellerCertification',
        subscriptionId: subscription.id,
        shopId: subscription.shop_id,
        expiresAt: subscription.expires_at,
        icon: 'ribbon-outline',
      }),
    ],
  );
  await client.query(
    `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
     VALUES ($1, $2, 'certification_payment_confirmed', 'certification_subscription', $3, $4::jsonb)`,
    [
      `audit-cert-${subscription.id}`,
      actorUserId,
      subscription.id,
      JSON.stringify({
        paymentMethod,
        providerReference: normalizedProviderReference,
        amountXof: Number(subscription.amount_xof),
        paymentReference: subscription.payment_reference,
        adminNote: String(adminNote || '').trim().slice(0, 500),
      }),
    ],
  );
  return subscription;
}

module.exports = { activateCertificationSubscription };
