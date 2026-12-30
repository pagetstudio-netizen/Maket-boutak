const { randomUUID } = require('node:crypto');
const { adminListOptions, pagedResponse, writeAdminAudit } = require('./teko-admin-utils');
const { normalizeCustomAdminPermissions } = require('./teko-admin-permissions');
const {
  getClientContext,
  normalizeIp,
  redactAdminPath,
  sanitizeSecurityEventData,
  recordSecurityEvent,
} = require('./teko-security');
const { invalidateShareConfigCache, loadShareConfig, validateShareConfig } = require('./teko-share');
const {
  getAdminUpdatePolicy,
  getAppUpdateStats,
  loadAppUpdateConfig,
  invalidateAppUpdateConfigCache,
  normalizeAppUpdateConfig,
} = require('./teko-app-updates');
const {
  homeBannerFromRow,
  listHomeBanners,
  normalizeHomeBannerInput,
} = require('./teko-home-banners');
const {
  activateDueIdentitySchedule,
  getVisualIdentityAdminData,
  isIconId,
  loadIdentityConfig,
  normalizeTheme,
  saveIdentityConfig,
  writeIdentityHistory,
} = require('./teko-visual-identity');
const { normalizePaymentConfig, readPaymentConfig } = require('./teko-payment-config');
const {
  findPaymentProvider,
  normalizePaymentProviderRoutes,
  providerCatalog,
  readPaymentProviderConfig,
} = require('./teko-payment-providers');
const {
  normalizePlatformControls,
  persistPlatformControls,
  readPlatformControls,
} = require('./teko-platform-controls');
const {
  DEFAULT_SUPPORT_CONTACT,
  normalizeSupportContact,
  readSupportContact,
} = require('./teko-support-contact');
const {
  DEFAULT_REFERRAL_CONFIG,
  normalizeReferralConfig,
  readReferralConfig,
} = require('./teko-referral-config');
const {
  DEFAULT_LOYALTY_WHEEL_CONFIG,
  LOYALTY_WHEEL_SETTING_KEY,
  normalizeLoyaltyWheelConfig,
  readLoyaltyWheelConfig,
} = require('./teko-loyalty-wheel');
const { getDefaultSellerAdsConfig, normalizeSellerAdsConfig, readSellerAdsConfig } = require('./teko-seller-ads');
const {
  countPushBroadcastAudience,
  enqueuePushBroadcast,
  startPushBroadcast,
  cancelPushBroadcast,
} = require('./teko-api-push');
const { validateAccountEmail } = require('./teko-account-email');
const { purgeAccountDeletionFileQueue, queueAccountFilesForDeletion } = require('./teko-account-deletion');
const { normalizeAdminNotificationPopupInput } = require('./teko-admin-notification-popup');
const { adminShopContactSummary } = require('./teko-shop-data');
const { loadPlatformBalances } = require('./teko-platform-balances');
const { sanitizeProviderPayload } = require('./teko-provider-diagnostics');

const NATIVE_SHARE_DOMAIN = 'share.myteko.africa';
const DASHBOARD_ANALYTICS_SETTING_KEY = 'dashboard_analytics';
const ADMIN_SHOP_DETAIL_QUERY = `
  SELECT s.id, s.name, s.owner_id, s.data, s.status, s.visibility,
         COALESCE(s.city, '') AS city, s.admin_certified_at,
         cert_admin.full_name AS admin_certified_by_name,
         s.admin_private_at, private_admin.full_name AS admin_private_by_name,
         u.full_name AS owner_name, u.email AS owner_email, COALESCE(u.phone, '') AS owner_phone,
         COALESCE((SELECT k.status FROM teko_seller_kyc_submissions k
                    WHERE k.owner_id = s.owner_id ORDER BY k.created_at DESC LIMIT 1),
                  u.profile->>'kycStatus', 'unverified') AS kyc_status,
         (SELECT count(*)::int FROM teko_products p
           WHERE p.shop_id = s.id AND p.status <> 'removed') AS product_count,
         EXISTS (
           SELECT 1 FROM teko_seller_certification_subscriptions c
            WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
         ) AS paid_certification_active,
         (SELECT max(c.expires_at) FROM teko_seller_certification_subscriptions c
           WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()) AS certification_expires_at,
         s.created_at, s.updated_at
    FROM teko_shops s
    JOIN teko_users u ON u.id = s.owner_id
    LEFT JOIN teko_users cert_admin ON cert_admin.id = s.admin_certified_by
    LEFT JOIN teko_users private_admin ON private_admin.id = s.admin_private_by
   WHERE s.id = $1`;

function adminShopRecord(row) {
  return {
    id: row.id,
    name: row.name,
    description: String(row.data?.description || ''),
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    ownerPhone: row.owner_phone || '',
    status: row.status,
    visibility: row.visibility,
    adminPrivate: row.admin_private_at != null,
    adminPrivateAt: row.admin_private_at || null,
    adminPrivateByName: row.admin_private_by_name || null,
    city: row.city || '',
    kycStatus: row.kyc_status || 'unverified',
    productCount: Number(row.product_count) || 0,
    contactSummary: adminShopContactSummary(row.data),
    adminCertified: row.admin_certified_at != null,
    adminCertifiedAt: row.admin_certified_at || null,
    adminCertifiedByName: row.admin_certified_by_name || null,
    paidCertificationActive: row.paid_certification_active === true,
    certificationExpiresAt: row.certification_expires_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function dashboardDateInput(value, fieldName, fail) {
  if (!value) return null;
  const date = String(value);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw fail(400, 'INVALID_DATE_RANGE', `Enter a valid ${fieldName} date.`);
  }
  return date;
}

function dashboardSettingsFromValue(value) {
  const config = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const percentage = (candidate) => {
    const parsed = Number(candidate);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : 0;
  };
  const resetAt = typeof config.resetAt === 'string' && Number.isFinite(new Date(config.resetAt).getTime())
    ? config.resetAt
    : null;
  return {
    paymentProviderFeePercent: percentage(config.paymentProviderFeePercent),
    withdrawalProviderFeePercent: percentage(config.withdrawalProviderFeePercent),
    resetAt,
  };
}

function isShareActivationReady(associations) {
  return associations.domainMatchesApp
    && associations.androidAppIdMatches
    && associations.iosAppIdMatches;
}

function adminTransactionSource() {
  return `(
    SELECT 'payment'::text AS type, 'order_payin'::text AS source_type,
           'payment-' || o.id AS id,
           o.payment_reference AS local_reference, o.order_reference AS related_reference,
           COALESCE(o.data->>'paymentProviderId', o.data->>'providerId', 'manual') AS provider_id,
           COALESCE(o.provider_payment_reference, o.data->>'providerReference') AS provider_reference,
           o.data->>'providerTransactionId' AS provider_transaction_id,
           o.data->>'providerStatus' AS provider_status,
           o.payment_status AS local_status,
           COALESCE(o.payment_method, '') AS operator_id,
           COALESCE(o.data->>'paymentCountryCode', 'TG') AS country_code,
           o.total AS amount_xof,
           CASE WHEN length(COALESCE(o.payment_phone, '')) >= 4
                THEN left(o.payment_phone, 2) || repeat('*', greatest(length(o.payment_phone) - 4, 1)) || right(o.payment_phone, 2)
                ELSE '****' END AS masked_phone,
           COALESCE(o.data->>'providerError', o.data->'providerDiagnostics'->>'errorMessage') AS last_error,
           COALESCE(o.data->>'providerFailureCode', o.data->'providerDiagnostics'->>'failureCode') AS last_error_code,
           COALESCE(o.data->>'providerLastCheckedAt', o.data->'providerDiagnostics'->>'checkedAt') AS last_checked_at,
           o.created_at, o.updated_at
      FROM teko_orders o
     WHERE COALESCE(o.data->>'paymentProviderId', o.data->>'providerId') IS NOT NULL
    UNION ALL
    SELECT 'payment'::text, 'payment_attempt_payin'::text,
           'payment-attempt-' || a.id,
           a.payment_reference,
           COALESCE(o.order_reference, a.transaction_reference),
           COALESCE(a.data->>'paymentProviderId', a.data->>'providerId', 'manual'),
           COALESCE(a.provider_payment_reference, a.data->>'providerReference'),
           a.data->>'providerTransactionId',
           a.data->>'providerStatus',
           a.payment_status,
           COALESCE(a.payment_method, ''),
           COALESCE(a.data->>'paymentCountryCode', 'TG'),
           a.total,
           CASE WHEN length(COALESCE(a.payment_phone, '')) >= 4
                THEN left(a.payment_phone, 2) || repeat('*', greatest(length(a.payment_phone) - 4, 1)) || right(a.payment_phone, 2)
                ELSE '****' END,
           COALESCE(a.data->>'providerError', a.data->'providerDiagnostics'->>'errorMessage'),
           COALESCE(a.data->>'providerFailureCode', a.data->'providerDiagnostics'->>'failureCode'),
           COALESCE(a.data->>'providerLastCheckedAt', a.data->'providerDiagnostics'->>'checkedAt'),
           a.created_at, a.updated_at
      FROM teko_payment_attempts a
      LEFT JOIN teko_orders o ON o.id = a.order_id
     WHERE a.order_id IS NULL
       AND COALESCE(a.data->>'paymentProviderId', a.data->>'providerId') IS NOT NULL
    UNION ALL
    SELECT 'withdrawal'::text, 'seller_payout'::text,
           'withdrawal-' || w.id,
           COALESCE(w.data->>'transactionReference', w.id),
           s.name,
           COALESCE(w.data->>'providerId', 'manual'),
           w.data->>'providerReference',
           w.data->>'providerTransactionId',
           w.data->>'providerStatus',
           w.status,
           COALESCE(w.operator_id_snapshot, a.operator_id, ''),
           COALESCE(w.data->>'countryCode', 'TG'),
           w.payout_amount,
           CASE WHEN length(COALESCE(w.phone_snapshot, a.phone, '')) >= 4
                THEN left(COALESCE(w.phone_snapshot, a.phone), 2)
                  || repeat('*', greatest(length(COALESCE(w.phone_snapshot, a.phone)) - 4, 1))
                  || right(COALESCE(w.phone_snapshot, a.phone), 2)
                ELSE '****' END,
           COALESCE(w.data->>'providerError', w.data->'providerDiagnostics'->>'errorMessage'),
           COALESCE(w.data->>'providerFailureCode', w.data->'providerDiagnostics'->>'failureCode'),
           COALESCE(w.data->>'providerLastCheckedAt', w.data->'providerDiagnostics'->>'checkedAt'),
           w.created_at, w.updated_at
      FROM teko_withdrawals w
      LEFT JOIN teko_shops s ON s.id = w.shop_id
      LEFT JOIN teko_withdrawal_accounts a ON a.id = w.account_id
     WHERE w.data->>'providerId' IS NOT NULL
    UNION ALL
    SELECT 'withdrawal'::text, 'refund_payout'::text,
           'refund-' || o.id,
           COALESCE(o.data->'refundPayout'->>'requestReference', o.refund_reference, o.payment_reference),
           o.order_reference,
           COALESCE(o.data->'refundPayout'->>'providerId', 'manual'),
           COALESCE(o.provider_refund_reference, o.data->'refundPayout'->>'providerReference'),
           o.data->'refundPayout'->>'providerTransactionId',
           o.data->'refundPayout'->>'providerStatus',
           COALESCE(o.data->'refundPayout'->>'refundStatus', o.refund_status, 'manual_pending'),
           COALESCE(o.payment_method, ''),
           COALESCE(o.data->>'paymentCountryCode', 'TG'),
           o.total,
           CASE WHEN length(COALESCE(o.payment_phone, '')) >= 4
                THEN left(o.payment_phone, 2) || repeat('*', greatest(length(o.payment_phone) - 4, 1)) || right(o.payment_phone, 2)
                ELSE '****' END,
           COALESCE(o.data->'refundPayout'->>'providerError', o.data->'refundPayout'->>'lastError'),
           COALESCE(o.data->'refundPayout'->>'failureCode', o.data->'refundPayout'->'providerDiagnostics'->>'failureCode'),
           COALESCE(o.data->'refundPayout'->>'lastStatusCheckAt', o.data->'refundPayout'->'providerDiagnostics'->>'checkedAt'),
           o.created_at, o.updated_at
      FROM teko_orders o
     WHERE o.data->'refundPayout' IS NOT NULL
  ) admin_tx`;
}

function adminTransactionFromRow(row) {
  return {
    id: row.id,
    type: row.type,
    sourceType: row.source_type,
    localReference: row.local_reference || row.id,
    relatedReference: row.related_reference || null,
    providerId: row.provider_id || 'manual',
    providerReference: row.provider_reference || null,
    providerTransactionId: row.provider_transaction_id || null,
    providerStatus: row.provider_status || null,
    localStatus: row.local_status || 'pending',
    operatorId: row.operator_id || '',
    countryCode: row.country_code || 'TG',
    amountXof: Number(row.amount_xof) || 0,
    maskedPhone: row.masked_phone || '****',
    lastError: row.last_error || null,
    lastErrorCode: row.last_error_code || null,
    lastCheckedAt: row.last_checked_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function providerDataSummary(data, sourceType) {
  const value = sourceType === 'refund_payout' ? (data?.refundPayout || {}) : (data || {});
  const diagnostics = value.providerDiagnostics && typeof value.providerDiagnostics === 'object'
    ? value.providerDiagnostics
    : {};
  return sanitizeProviderPayload({
    providerId: value.providerId || data?.providerId || null,
    providerStatus: value.providerStatus || null,
    providerReference: value.providerReference || null,
    providerTransactionId: value.providerTransactionId || null,
    providerRequestReference: value.providerRequestReference || value.requestReference || null,
    providerLastCheckedAt: value.providerLastCheckedAt || value.lastStatusCheckAt || diagnostics.checkedAt || null,
    providerError: value.providerError || value.lastError || diagnostics.errorMessage || null,
    failureCode: value.providerFailureCode || value.failureCode || diagnostics.failureCode || null,
    httpStatus: diagnostics.httpStatus || null,
    providerMode: value.providerMode || null,
    providerShopId: value.providerShopId || null,
  });
}

async function readAdminUserDetail(queryable, userId, { includeLocation = false } = {}) {
  const locationColumns = includeLocation
    ? `u.current_location_latitude, u.current_location_longitude, u.current_location_accuracy_m,
       u.current_location_city, u.current_location_region, u.current_location_country,
       u.current_location_consent_at, u.current_location_updated_at`
    : `NULL::double precision AS current_location_latitude,
       NULL::double precision AS current_location_longitude,
       NULL::double precision AS current_location_accuracy_m,
       NULL::text AS current_location_city,
       NULL::text AS current_location_region,
       NULL::text AS current_location_country,
       NULL::timestamptz AS current_location_consent_at,
       NULL::timestamptz AS current_location_updated_at`;
  const result = await queryable.query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.invite_code, u.referred_by,
            u.provider, u.profile->>'gender' AS gender, u.profile->>'birthDate' AS birth_date,
            ${locationColumns},
            u.disabled_at, u.created_at, u.updated_at,
            COALESCE((SELECT k.status FROM teko_seller_kyc_submissions k
                       WHERE k.owner_id = u.id ORDER BY k.created_at DESC LIMIT 1),
                     u.profile->>'kycStatus', 'unverified') AS kyc_status,
            (SELECT count(*)::int FROM teko_shops s WHERE s.owner_id = u.id) AS shop_count,
            (SELECT count(*)::int FROM teko_products p
               JOIN teko_shops s ON s.id = p.shop_id WHERE s.owner_id = u.id) AS product_count,
            (SELECT count(*)::int FROM teko_orders o WHERE o.buyer_id = u.id) AS order_count,
            (SELECT count(DISTINCT oi.order_id)::int FROM teko_order_items oi WHERE oi.seller_id = u.id) AS seller_order_count
       FROM teko_users u
      WHERE u.id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const hasCurrentLocation = row.current_location_latitude != null
    && row.current_location_longitude != null
    && Number.isFinite(Number(row.current_location_latitude))
    && Number.isFinite(Number(row.current_location_longitude));
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    phone: row.phone || null,
    role: row.role,
    status: row.disabled_at ? 'disabled' : 'active',
    inviteCode: row.invite_code || null,
    referredById: row.referred_by || null,
    provider: row.provider || 'email',
    gender: row.gender || null,
    birthDate: row.birth_date || null,
    kycStatus: row.kyc_status || 'unverified',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    shopCount: Number(row.shop_count) || 0,
    productCount: Number(row.product_count) || 0,
    orderCount: Number(row.order_count) || 0,
    sellerOrderCount: Number(row.seller_order_count) || 0,
    currentLocation: hasCurrentLocation ? {
      latitude: Number(row.current_location_latitude),
      longitude: Number(row.current_location_longitude),
      accuracyMeters: row.current_location_accuracy_m == null ? null : Number(row.current_location_accuracy_m),
      city: row.current_location_city || null,
      region: row.current_location_region || null,
      country: row.current_location_country || null,
      consentAt: row.current_location_consent_at || null,
      updatedAt: row.current_location_updated_at || null,
    } : null,
  };
}

function createAdminRouteHandler({
  pool,
  ensureAdmin,
  hasAdminPermission = () => false,
  readJson,
  fail,
  sendJson,
  hashPassword,
  dispatchPushNotification,
  verifyProviderTransaction,
  checkAdminRefundPayout,
  uploadAppUpdateBanner,
  uploadHomeBannerImage,
  uploadAppIconAsset,
  verifyAdminTurnstile,
}) {
  const maskPhone = (value) => {
    const phone = String(value || '');
    if (phone.length < 4) return '****';
    return `${phone.slice(0, 2)}${'*'.repeat(Math.max(1, phone.length - 4))}${phone.slice(-2)}`;
  };

  const persistSellerNotification = async (client, notification) => {
    const data = { ...notification.data, recipientRole: 'Vendeur' };
    await client.query(
      `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        `notification-${randomUUID()}`,
        notification.userId,
        notification.category || 'seller',
        notification.title,
        notification.body,
        JSON.stringify(data),
      ],
    );
    return { ...notification, data };
  };

  async function auditRows(limit, offset = 0) {
    const result = await pool.query(
      `SELECT a.id, COALESCE(a.actor_name_snapshot, u.full_name) AS actor_name, u.email AS actor_email,
              a.ip_address, a.city, a.country, a.user_agent,
              a.event_type, a.entity_type, a.entity_id, a.data, a.created_at
         FROM teko_audit_events a LEFT JOIN teko_users u ON u.id = a.actor_user_id
        ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return result.rows;
  }

  async function listOrders(url, user, req, res, { refundsOnly = false } = {}) {
    ensureAdmin(user, refundsOnly ? 'finance.read' : 'orders.read');
    const options = adminListOptions(url);
    const params = [];
    let where = 'WHERE true';
    let providerSettings = null;
    if (refundsOnly) {
      const refundStatus = options.status || 'pending';
      if (!['all', 'pending', 'manual_pending', 'payout_pending', 'pending_review', 'completed', 'not_required'].includes(refundStatus)) {
        throw fail(400, 'INVALID_REFUND_STATUS', 'Choose a supported refund status.');
      }
      if (refundStatus === 'pending') {
        where += ` AND o.refund_status IN ('manual_pending', 'payout_pending', 'pending_review')`;
      } else if (refundStatus !== 'all') {
        params.push(refundStatus);
        where += ` AND o.refund_status = $${params.length}`;
      }
      providerSettings = await readPaymentProviderConfig(pool);
    }
    if (options.search) {
      params.push(`%${options.search}%`);
      where += ` AND (o.id ILIKE $${params.length} OR o.order_reference ILIKE $${params.length} OR o.transaction_reference ILIKE $${params.length} OR o.payment_reference ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
    }
    if (!refundsOnly && options.status && options.status !== 'all') {
      params.push(options.status);
      where += ` AND o.status = $${params.length}`;
    }
    if (options.paymentStatus && options.paymentStatus !== 'all') {
      params.push(options.paymentStatus);
      where += ` AND o.payment_status = $${params.length}`;
    }
    const count = await pool.query(
      `SELECT count(*)::int AS total FROM teko_orders o JOIN teko_users u ON u.id = o.buyer_id ${where}`,
      params,
    );
    const rows = await pool.query(
      `SELECT o.id, o.order_reference, o.transaction_reference, o.payment_reference, o.refund_reference,
              u.full_name AS buyer_name, u.email AS buyer_email,
              COALESCE((SELECT string_agg(COALESCE(i.item_snapshot->>'name', i.product_id) || ' × ' || i.quantity, ', ')
                          FROM teko_order_items i WHERE i.order_id = o.id), '') AS item_summary,
               o.status, o.payment_status, o.refund_status, o.payment_method, o.payment_phone,
               o.provider_payment_reference, o.provider_refund_reference,
               o.cancellation_reason, o.data, o.total, o.created_at
         FROM teko_orders o JOIN teko_users u ON u.id = o.buyer_id ${where}
        ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, options.pageSize, (options.page - 1) * options.pageSize],
    );
    const providerNames = new Map((providerSettings?.config.providers || providerCatalog()).map((provider) => [provider.id, provider.name]));
    const items = rows.rows.map((row) => {
      const data = row.data || {};
      const refundPayout = data.refundPayout || {};
      const paymentProviderId = data.paymentProviderId || data.providerId || 'manual';
      const countryCode = data.paymentCountryCode || 'TG';
      const payoutProviderId = refundsOnly
        ? findPaymentProvider(providerSettings.config, countryCode, row.payment_method, 'withdrawal')
        : 'manual';
      const refundPayoutFailureVerified = ['gomboplus', 'feexpay'].includes(refundPayout.providerId)
        && refundPayout.providerStatus === 'failed'
        && Boolean(refundPayout.lastStatusCheckAt);
      const refundActionAvailable = row.status === 'Annulée'
        && row.payment_status === 'paid'
        && (
          (row.refund_status === 'manual_pending' && !refundPayout.providerId)
          || (
            row.refund_status === 'pending_review'
            && payoutProviderId === 'manual'
            && refundPayoutFailureVerified
          )
        );
      return {
        id: row.id, orderReference: row.order_reference, transactionReference: row.transaction_reference,
        paymentReference: row.payment_reference, refundReference: row.refund_reference,
        buyerName: row.buyer_name, buyerEmail: row.buyer_email, itemSummary: row.item_summary,
        status: row.status, paymentStatus: row.payment_status, refundStatus: row.refund_status,
        paymentMethod: row.payment_method, paymentPhone: refundsOnly ? row.payment_phone : null,
        paymentProviderId,
        paymentProviderName: providerNames.get(paymentProviderId) || paymentProviderId,
        paymentProviderReference: row.provider_payment_reference || data.providerReference || null,
        paymentProviderStatus: data.providerStatus || null,
        payoutProviderId,
        refundPayoutProviderId: refundPayout.providerId || null,
        refundPayoutProviderStatus: refundPayout.providerStatus || null,
        refundPayoutFailureVerified,
        refundPayoutReference: refundPayout.requestReference || row.refund_reference || null,
        refundProviderReference: row.provider_refund_reference || refundPayout.providerReference || null,
        cancellationReason: row.cancellation_reason || null,
        refundActionAvailable,
        totalXof: Number(row.total), createdAt: row.created_at,
      };
    });
    return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
  }

  async function assertHomeBannerImage(client, imageAssetId) {
    const asset = await client.query(
      `SELECT id, public_url
         FROM teko_media_assets
        WHERE id = $1 AND is_private = false
          AND data->>'purpose' = 'home_promotion_banner'
        FOR UPDATE`,
      [imageAssetId],
    );
    if (!asset.rowCount || !asset.rows[0].public_url) {
      throw fail(400, 'INVALID_BANNER_IMAGE', 'The uploaded promotion image is unavailable.');
    }
    return asset.rows[0];
  }

  async function assertHomeBannerTarget(client, banner) {
    if (banner.actionType === 'product') {
      const target = await client.query(
        `SELECT 1
           FROM teko_products p
           JOIN teko_shops s ON s.id = p.shop_id
          WHERE p.id = $1 AND p.status = 'published'
            AND s.status = 'published' AND s.visibility <> 'private'
          LIMIT 1`,
        [banner.actionTarget],
      );
      if (!target.rowCount) throw fail(400, 'BANNER_PRODUCT_NOT_FOUND', 'Choose a published product in a public shop.');
    } else if (banner.actionType === 'shop') {
      const target = await client.query(
        `SELECT 1 FROM teko_shops
          WHERE id = $1 AND status = 'published' AND visibility <> 'private'
          LIMIT 1`,
        [banner.actionTarget],
      );
      if (!target.rowCount) throw fail(400, 'BANNER_SHOP_NOT_FOUND', 'Choose a published public shop.');
    } else if (banner.actionType === 'category') {
      const target = await client.query(
        `SELECT 1 FROM teko_products p
           JOIN teko_shops s ON s.id = p.shop_id
          WHERE p.category = $1 AND p.status = 'published'
            AND s.status = 'published' AND s.visibility <> 'private'
          LIMIT 1`,
        [banner.actionTarget],
      );
      if (!target.rowCount) throw fail(400, 'BANNER_CATEGORY_NOT_FOUND', 'Choose a category that has published products.');
    }
  }

  async function readHomeBanner(id) {
    const result = await pool.query(
      `SELECT b.id, b.title, b.description, b.image_asset_id, m.public_url AS image_url,
              b.sort_order, b.is_active, b.starts_at, b.ends_at, b.clickable,
              b.action_type, b.action_target, b.published_at, b.created_at, b.updated_at
         FROM teko_home_banners b
         JOIN teko_media_assets m ON m.id = b.image_asset_id
        WHERE b.id = $1`,
      [id],
    );
    return result.rows[0] || null;
  }

  async function ensureIconSupportedOnEnabledPlatforms(iconId, platformAndroid, platformIos) {
    if (iconId === 'classic-green') return;
    const support = await pool.query(
      `SELECT
         count(*) FILTER (
           WHERE platform = 'android' AND supported_app_icon_ids @> ARRAY[$1::text]
             AND last_seen_at >= now() - interval '365 days'
         )::int AS android,
         count(*) FILTER (
           WHERE platform = 'ios' AND supported_app_icon_ids @> ARRAY[$1::text]
             AND last_seen_at >= now() - interval '365 days'
         )::int AS ios
       FROM teko_device_installations`,
      [iconId],
    );
    const row = support.rows[0] || {};
    if (platformAndroid && Number(row.android) < 1) {
      throw fail(409, 'ICON_ANDROID_BUILD_REQUIRED', 'Aucun appareil Android rapporté ne contient cette icône. Intégrez-la dans un build Android avant de l’activer.');
    }
    if (platformIos && Number(row.ios) < 1) {
      throw fail(409, 'ICON_IOS_BUILD_REQUIRED', 'Aucun appareil iOS rapporté ne contient cette icône. Intégrez-la dans un build iOS avant de l’activer.');
    }
  }

  return async function handleAdminRoute(req, res, url, route, user) {
    if (req.method === 'GET' && route === '/v1/admin/support/contact') {
      ensureAdmin(user, 'admins.manage');
      return sendJson(res, 200, await readSupportContact(pool));
    }

    if (req.method === 'PUT' && route === '/v1/admin/support/contact') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      let saved;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ('support_contact', $1::jsonb)
           ON CONFLICT (setting_key) DO NOTHING`,
          [JSON.stringify(DEFAULT_SUPPORT_CONTACT)],
        );
        const previous = await readSupportContact(client, { forUpdate: true });
        const contact = normalizeSupportContact(body.contact || body, {
          nextVersion: previous.contact.configurationVersion + 1,
        });
        const result = await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('support_contact', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name
           RETURNING setting_value, updated_at, updated_by_name`,
          [JSON.stringify(contact), user.id, user.full_name],
        );
        saved = {
          contact: normalizeSupportContact(result.rows[0].setting_value),
          updatedAt: result.rows[0].updated_at,
          updatedByName: result.rows[0].updated_by_name,
        };
        await writeAdminAudit(client, user.id, 'admin.support_contact_updated', 'support_contact', 'support_contact', {
          configurationVersion: contact.configurationVersion,
          changedFields: Object.keys(contact).filter((key) => key !== 'configurationVersion'
            && contact[key] !== previous.contact[key]),
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, saved);
    }

    if (req.method === 'GET' && route === '/v1/admin/referral-config') {
      ensureAdmin(user, 'admins.manage');
      return sendJson(res, 200, await readReferralConfig(pool));
    }

    if (req.method === 'GET' && route === '/v1/admin/loyalty/wheel') {
      ensureAdmin(user, 'admins.manage');
      return sendJson(res, 200, await readLoyaltyWheelConfig(pool));
    }

    if (req.method === 'GET' && route === '/v1/admin/negotiations/moderation-logs') {
      ensureAdmin(user, 'reports.read');
      const result = await pool.query(
        `SELECT l.id, l.conversation_id, l.sender_id, l.sender_role, l.detected_types,
                l.warning_level, l.attempt_number, l.blocked_content, l.created_at,
                u.full_name AS sender_name, u.email AS sender_email,
                COALESCE(p.name, l.product_name, '') AS product_name,
                COALESCE(s.name, l.shop_name, '') AS shop_name,
                (SELECT COUNT(*)::int FROM teko_negotiation_moderation_logs x WHERE x.sender_id = l.sender_id) AS total_user_attempts
           FROM teko_negotiation_moderation_logs l
           JOIN teko_users u ON u.id = l.sender_id
           LEFT JOIN teko_negotiation_conversations c ON c.id = l.conversation_id
           LEFT JOIN teko_products p ON p.id = COALESCE(l.product_id, c.product_id)
           LEFT JOIN teko_shops s ON s.id = COALESCE(l.shop_id, c.shop_id)
          ORDER BY l.created_at DESC
          LIMIT 100`,
      );
      return sendJson(res, 200, {
        items: result.rows.map((row) => ({
          id: row.id,
          conversationId: row.conversation_id || '',
          senderId: row.sender_id,
          senderName: row.sender_name,
          senderEmail: row.sender_email || '',
          senderRole: row.sender_role,
          productName: row.product_name || 'Produit supprimé',
          shopName: row.shop_name || 'Boutique',
          detectedTypes: Array.isArray(row.detected_types) ? row.detected_types : [],
          warningLevel: row.warning_level,
          attemptNumber: Number(row.attempt_number) || 1,
          totalUserAttempts: Number(row.total_user_attempts) || 1,
          blockedContent: row.blocked_content,
          createdAt: row.created_at,
        })),
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/negotiations') {
      ensureAdmin(user, 'reports.read');
      const result = await pool.query(
        `SELECT c.id, c.product_id, c.shop_id, c.buyer_id, c.seller_id, c.status,
                c.last_message_at, c.created_at,
                p.name AS product_name,
                s.name AS shop_name,
                buyer.full_name AS buyer_name,
                seller.full_name AS seller_name,
                (SELECT COUNT(*)::int FROM teko_negotiation_messages m WHERE m.conversation_id = c.id) AS message_count,
                (SELECT COUNT(*)::int FROM teko_conversation_reports r WHERE r.conversation_id = c.id) AS report_count
           FROM teko_negotiation_conversations c
           JOIN teko_products p ON p.id = c.product_id
           JOIN teko_shops s ON s.id = c.shop_id
           JOIN teko_users buyer ON buyer.id = c.buyer_id
           JOIN teko_users seller ON seller.id = c.seller_id
          ORDER BY c.last_message_at DESC
          LIMIT 100`,
      );
      return sendJson(res, 200, {
        items: result.rows.map((row) => ({
          id: row.id,
          productId: row.product_id,
          productName: row.product_name,
          shopId: row.shop_id,
          shopName: row.shop_name,
          buyerName: row.buyer_name,
          sellerName: row.seller_name,
          status: row.status,
          messageCount: Number(row.message_count) || 0,
          reportCount: Number(row.report_count) || 0,
          lastMessageAt: row.last_message_at,
          createdAt: row.created_at,
        })),
      });
    }

    const adminNegDeleteMatch = route.match(/^\/v1\/admin\/negotiations\/([^/]+)$/);
    if (req.method === 'DELETE' && adminNegDeleteMatch) {
      ensureAdmin(user, 'reports.manage');
      const conversationId = decodeURIComponent(adminNegDeleteMatch[1]);
      const client = await pool.connect();
      let messagesDeleted = 0;
      try {
        await client.query('BEGIN');
        const exists = await client.query(
          `SELECT id, product_id, shop_id, buyer_id, seller_id
             FROM teko_negotiation_conversations
            WHERE id = $1
            FOR UPDATE`,
          [conversationId],
        );
        if (!exists.rowCount) {
          throw Object.assign(new Error('Discussion introuvable.'), { status: 404, code: 'CONVERSATION_NOT_FOUND' });
        }
        const msgCount = await client.query(
          `SELECT COUNT(*)::int AS count FROM teko_negotiation_messages WHERE conversation_id = $1`,
          [conversationId],
        );
        messagesDeleted = Number(msgCount.rows[0]?.count) || 0;
        await client.query(`DELETE FROM teko_negotiation_conversations WHERE id = $1`, [conversationId]);
        await writeAdminAudit(
          client,
          user.id,
          'admin.negotiation_closed_and_purged',
          'negotiation_conversation',
          conversationId,
          { conversationId, messagesDeleted },
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, { ok: true, conversationId, purged: true, messagesDeleted });
    }

    if (req.method === 'PUT' && route === '/v1/admin/loyalty/wheel') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      let saved;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ($1, $2::jsonb)
           ON CONFLICT (setting_key) DO NOTHING`,
          [LOYALTY_WHEEL_SETTING_KEY, JSON.stringify(DEFAULT_LOYALTY_WHEEL_CONFIG)],
        );
        const previous = await readLoyaltyWheelConfig(client, { forUpdate: true });
        const config = normalizeLoyaltyWheelConfig(body.config || body, {
          nextVersion: previous.config.configurationVersion + 1,
        });
        const result = await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ($1, $2::jsonb, now(), $3, $4)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name
           RETURNING setting_value, updated_at, updated_by_name`,
          [LOYALTY_WHEEL_SETTING_KEY, JSON.stringify(config), user.id, user.full_name],
        );
        saved = {
          config: normalizeLoyaltyWheelConfig(result.rows[0].setting_value),
          updatedAt: result.rows[0].updated_at,
          updatedByName: result.rows[0].updated_by_name,
        };
        await writeAdminAudit(
          client,
          user.id,
          'admin.loyalty_wheel_updated',
          LOYALTY_WHEEL_SETTING_KEY,
          LOYALTY_WHEEL_SETTING_KEY,
          { previous: previous.config, next: saved.config },
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, saved);
    }

    if (req.method === 'PUT' && route === '/v1/admin/referral-config') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      let saved;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ('referral_program', $1::jsonb)
           ON CONFLICT (setting_key) DO NOTHING`,
          [JSON.stringify(DEFAULT_REFERRAL_CONFIG)],
        );
        const previous = await readReferralConfig(client, { forUpdate: true });
        const config = normalizeReferralConfig(body.config || body, {
          nextVersion: previous.config.configurationVersion + 1,
        });
        const result = await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('referral_program', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name
           RETURNING setting_value, updated_at, updated_by_name`,
          [JSON.stringify(config), user.id, user.full_name],
        );
        saved = {
          config: normalizeReferralConfig(result.rows[0].setting_value),
          updatedAt: result.rows[0].updated_at,
          updatedByName: result.rows[0].updated_by_name,
        };
        await writeAdminAudit(
          client,
          user.id,
          'admin.referral_config_updated',
          'referral_program',
          'referral_program',
          {
            configurationVersion: config.configurationVersion,
            changedFields: ['rewardCoins', 'conversionCoins', 'conversionXof']
              .filter((key) => config[key] !== previous.config[key]),
          },
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, saved);
    }

    if (req.method === 'GET' && route === '/v1/admin/platform-controls') {
      ensureAdmin(user, 'admins.manage');
      return sendJson(res, 200, await readPlatformControls(pool));
    }

    if (req.method === 'PUT' && route === '/v1/admin/platform-controls') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const previous = await readPlatformControls(client, { forUpdate: true });
        const next = normalizePlatformControls(body, {
          nextVersion: previous.configurationVersion + 1,
        });
        const saved = await persistPlatformControls(client, next, {
          updatedByUserId: user.id,
          updatedByName: user.full_name,
        });
        await writeAdminAudit(client, user.id, 'platform_controls_updated', 'platform_controls', 'platform_controls', {
          previous: previous.services,
          next: saved.services,
          configurationVersion: saved.configurationVersion,
        });
        await client.query('COMMIT');
        return sendJson(res, 200, saved);
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/visual-identity') {
      ensureAdmin(user, 'admins.manage');
      try {
        return sendJson(res, 200, await getVisualIdentityAdminData(pool));
      } catch (error) {
        if (error?.code === '42P01') {
          throw fail(503, 'VISUAL_IDENTITY_MIGRATION_REQUIRED', 'Run the additive Plesk API migration before managing app identity.');
        }
        throw error;
      }
    }

    if (req.method === 'PUT' && route === '/v1/admin/visual-identity') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const current = await activateDueIdentitySchedule(pool);
      const action = String(body.action || '');
      const platformAndroid = typeof body.platformAndroid === 'boolean' ? body.platformAndroid : current.platformAndroid;
      const platformIos = typeof body.platformIos === 'boolean' ? body.platformIos : current.platformIos;
      let next = {
        ...current,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
        platformAndroid,
        platformIos,
        configurationVersion: current.configurationVersion + 1,
        theme: Object.prototype.hasOwnProperty.call(body, 'theme') ? normalizeTheme(body.theme) : current.theme,
      };
      let eventType = 'settings_updated';
      let historyData = { enabled: next.enabled, platformAndroid, platformIos };
      if (action === 'apply') {
        if (!next.enabled) throw fail(409, 'VISUAL_IDENTITY_DISABLED', 'Activez la gestion des icônes avant d’appliquer une variante.');
        const iconId = String(body.iconId || '');
        if (!isIconId(iconId)) throw fail(400, 'INVALID_ICON_ID', 'Choose one of the registered TEKO icon variants.');
        await ensureIconSupportedOnEnabledPlatforms(iconId, platformAndroid, platformIos);
        next = {
          ...next,
          previousIconId: current.currentIconId,
          currentIconId: iconId,
          activationDate: new Date().toISOString(),
          scheduledActivation: null,
        };
        eventType = iconId === 'classic-green' ? 'restored' : 'applied';
        historyData = { ...historyData, iconId };
      } else if (action === 'schedule') {
        if (!next.enabled) throw fail(409, 'VISUAL_IDENTITY_DISABLED', 'Activez la gestion des icônes avant de programmer une variante.');
        const iconId = String(body.iconId || '');
        const activation = new Date(body.activateAt);
        if (!isIconId(iconId) || !Number.isFinite(activation.getTime()) || activation.getTime() <= Date.now()) {
          throw fail(400, 'INVALID_ICON_SCHEDULE', 'Choose a supported icon and a future activation time.');
        }
        await ensureIconSupportedOnEnabledPlatforms(iconId, platformAndroid, platformIos);
        next = { ...next, scheduledActivation: { iconId, at: activation.toISOString() } };
        eventType = 'scheduled';
        historyData = { ...historyData, iconId, activateAt: activation.toISOString() };
      } else if (action === 'restore') {
        next = {
          ...next,
          previousIconId: current.currentIconId,
          currentIconId: 'classic-green',
          activationDate: new Date().toISOString(),
          scheduledActivation: null,
        };
        eventType = 'restored';
        historyData = { ...historyData, iconId: 'classic-green' };
      } else if (action === 'settings') {
        if (body.scheduledActivation === null) next.scheduledActivation = null;
      } else {
        throw fail(400, 'INVALID_VISUAL_IDENTITY_ACTION', 'Choose apply, schedule, restore, or settings.');
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await saveIdentityConfig(client, next, {
          userId: user.id,
          userName: user.full_name,
          eventType,
          previousIconId: current.currentIconId,
          data: historyData,
        });
        await writeAdminAudit(client, user.id, `admin.visual_identity_${eventType}`, 'visual_identity',
          String(next.configurationVersion), historyData);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, await getVisualIdentityAdminData(pool));
    }

    const iconImageMatch = route.match(/^\/v1\/admin\/visual-identity\/icons\/(classic-green|black|white|special|promotional)\/image$/);
    if (req.method === 'POST' && iconImageMatch) {
      ensureAdmin(user, 'admins.manage');
      if (typeof uploadAppIconAsset !== 'function') {
        throw fail(503, 'APP_ICON_STORAGE_UNAVAILABLE', 'TEKO icon storage is unavailable.');
      }
      const iconId = iconImageMatch[1];
      const uploaded = await uploadAppIconAsset(req, pool, { ownerId: user.id, iconId });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const catalog = await client.query(
          `UPDATE teko_app_icon_catalog
              SET preview_asset_id = $2, uploaded_by_user_id = $3, updated_at = now()
            WHERE id = $1
            RETURNING label`,
          [iconId, uploaded.id, user.id],
        );
        if (!catalog.rowCount) throw fail(404, 'APP_ICON_NOT_FOUND', 'The selected icon variant does not exist.');
        const config = await loadIdentityConfig(pool);
        await writeIdentityHistory(client, config, {
          eventType: 'asset_uploaded',
          actorUserId: user.id,
          actorName: user.full_name,
          data: { iconId, imageAssetId: uploaded.id, nativeStatus: 'awaiting_build' },
        });
        await writeAdminAudit(client, user.id, 'admin.visual_identity_asset_uploaded', 'app_icon', iconId, {
          imageAssetId: uploaded.id,
          mimeType: uploaded.mimeType,
          byteSize: uploaded.byteSize,
          nativeStatus: 'awaiting_build',
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 201, await getVisualIdentityAdminData(pool));
    }

    if (req.method === 'GET' && route === '/v1/admin/home-banners') {
      ensureAdmin(user, 'admins.manage');
      return sendJson(res, 200, await listHomeBanners(pool));
    }

    if (req.method === 'POST' && route === '/v1/admin/home-banners/import-official') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const imageAssets = body?.imageAssets || {};
      const officialBanners = [
        {
          key: 'mode',
          id: 'banner-teko-official-mode-v1',
          title: 'Mode & Pagnes',
          description: "Jusqu’à -30 % · Voir la collection",
          actionType: 'category',
          actionTarget: 'Mode',
        },
        {
          key: 'electronics',
          id: 'banner-teko-official-electronics-v1',
          title: 'Électronique',
          description: 'Livraison en 24 h à Lomé · Découvrir',
          actionType: 'category',
          actionTarget: 'Électronique',
        },
        {
          key: 'certified',
          id: 'banner-teko-official-certified-v1',
          title: 'Vendeurs certifiés',
          description: 'Achetez en toute confiance · Explorer',
          actionType: 'page',
          actionTarget: 'Market',
        },
      ];
      if (officialBanners.some((banner) => !/^media-[A-Za-z0-9-]{16,100}$/.test(String(imageAssets[banner.key] || '')))) {
        throw fail(400, 'INVALID_OFFICIAL_BANNER_IMAGES', 'Upload the three official TEKO banner images first.');
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('teko-home-banners-official-v1')::bigint)");
        const existing = await client.query('SELECT count(*)::int AS count FROM teko_home_banners');
        if (Number(existing.rows[0]?.count || 0) > 0) {
          throw fail(409, 'BANNERS_ALREADY_CONFIGURED', 'The carousel already has banners. Edit or reorder the existing items instead.');
        }

        for (const [sortOrder, item] of officialBanners.entries()) {
          const imageAssetId = String(imageAssets[item.key]);
          await assertHomeBannerImage(client, imageAssetId);
          const banner = normalizeHomeBannerInput({
            title: item.title,
            description: item.description,
            imageAssetId,
            sortOrder,
            isActive: true,
            startsAt: null,
            endsAt: null,
            clickable: true,
            actionType: item.actionType,
            actionTarget: item.actionTarget,
          });
          await assertHomeBannerTarget(client, banner);
          await client.query(
            `INSERT INTO teko_home_banners
               (id, title, description, image_asset_id, sort_order, is_active, starts_at, ends_at,
                clickable, action_type, action_target, created_by, published_at)
             VALUES ($1, $2, $3, $4, $5, true, NULL, NULL, true, $6, $7, $8, now())`,
            [item.id, banner.title, banner.description, banner.imageAssetId, sortOrder,
              banner.actionType, banner.actionTarget, user.id],
          );
        }
        await writeAdminAudit(client, user.id, 'admin.home_banners_official_imported', 'home_banner', 'teko-official-banners-v1', {
          count: officialBanners.length,
          ids: officialBanners.map((item) => item.id),
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 201, await listHomeBanners(pool));
    }

    if (req.method === 'POST' && route === '/v1/admin/home-banners/image') {
      ensureAdmin(user, 'admins.manage');
      if (typeof uploadHomeBannerImage !== 'function') {
        throw fail(503, 'HOME_BANNER_STORAGE_UNAVAILABLE', 'Promotion image storage is unavailable.');
      }
      const asset = await uploadHomeBannerImage(req, pool, { ownerId: user.id });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAdminAudit(client, user.id, 'admin.home_banner_image_uploaded', 'media_asset', asset.id, {
          mimeType: asset.mimeType,
          byteSize: asset.byteSize,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 201, { asset });
    }

    if (req.method === 'POST' && route === '/v1/admin/home-banners') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const banner = normalizeHomeBannerInput(body);
      const id = `banner-${randomUUID()}`;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await assertHomeBannerImage(client, banner.imageAssetId);
        await assertHomeBannerTarget(client, banner);
        await client.query(
          `INSERT INTO teko_home_banners
             (id, title, description, image_asset_id, sort_order, is_active, starts_at, ends_at,
              clickable, action_type, action_target, created_by, published_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
                   CASE WHEN $6::boolean THEN COALESCE($7::timestamptz, now()) ELSE NULL END)`,
          [
            id, banner.title, banner.description, banner.imageAssetId, banner.sortOrder,
            banner.isActive, banner.startsAt, banner.endsAt, banner.clickable,
            banner.actionType, banner.actionTarget, user.id,
          ],
        );
        await writeAdminAudit(client, user.id, 'admin.home_banner_created', 'home_banner', id, {
          title: banner.title,
          active: banner.isActive,
          actionType: banner.actionType,
          sortOrder: banner.sortOrder,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      const row = await readHomeBanner(id);
      return sendJson(res, 201, { item: homeBannerFromRow(row) });
    }

    if (req.method === 'PUT' && route === '/v1/admin/home-banners/order') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const ids = Array.isArray(body.ids) ? body.ids.map((id) => String(id)) : [];
      if (!ids.length || ids.length > 200 || new Set(ids).size !== ids.length
        || ids.some((id) => !/^banner-[A-Za-z0-9-]{16,100}$/.test(id))) {
        throw fail(400, 'INVALID_BANNER_ORDER', 'Provide the full, unique list of banner IDs in display order.');
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          'SELECT id FROM teko_home_banners ORDER BY sort_order, created_at FOR UPDATE',
        );
        if (current.rowCount !== ids.length || current.rows.some((row) => !ids.includes(row.id))) {
          throw fail(409, 'BANNER_ORDER_CHANGED', 'The banner list changed. Refresh it before reordering.');
        }
        for (const [sortOrder, id] of ids.entries()) {
          await client.query(
            'UPDATE teko_home_banners SET sort_order = $2, updated_at = now() WHERE id = $1',
            [id, sortOrder],
          );
        }
        await writeAdminAudit(client, user.id, 'admin.home_banners_reordered', 'home_banner', 'home_banner_order', {
          count: ids.length,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, await listHomeBanners(pool));
    }

    const homeBannerMatch = route.match(/^\/v1\/admin\/home-banners\/(banner-[A-Za-z0-9-]{16,100})$/);
    if (homeBannerMatch && req.method === 'PUT') {
      ensureAdmin(user, 'admins.manage');
      const id = homeBannerMatch[1];
      const body = await readJson(req);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const currentResult = await client.query(
          `SELECT b.id, b.title, b.description, b.image_asset_id, m.public_url AS image_url,
                  b.sort_order, b.is_active, b.starts_at, b.ends_at, b.clickable,
                  b.action_type, b.action_target, b.published_at, b.created_at, b.updated_at
             FROM teko_home_banners b
             JOIN teko_media_assets m ON m.id = b.image_asset_id
            WHERE b.id = $1 FOR UPDATE OF b`,
          [id],
        );
        if (!currentResult.rowCount) throw fail(404, 'HOME_BANNER_NOT_FOUND', 'This banner no longer exists.');
        const current = homeBannerFromRow(currentResult.rows[0]);
        const banner = normalizeHomeBannerInput(body, current);
        await assertHomeBannerImage(client, banner.imageAssetId);
        if (banner.actionType !== current.actionType || banner.actionTarget !== current.actionTarget) {
          await assertHomeBannerTarget(client, banner);
        }
        await client.query(
          `UPDATE teko_home_banners
              SET title = $2, description = $3, image_asset_id = $4, sort_order = $5,
                  is_active = $6, starts_at = $7, ends_at = $8, clickable = $9,
                  action_type = $10, action_target = $11,
                  published_at = CASE
                    WHEN $6::boolean THEN COALESCE(published_at, $7::timestamptz, now())
                    ELSE published_at
                  END,
                  updated_at = now()
            WHERE id = $1`,
          [
            id, banner.title, banner.description, banner.imageAssetId, banner.sortOrder,
            banner.isActive, banner.startsAt, banner.endsAt, banner.clickable,
            banner.actionType, banner.actionTarget,
          ],
        );
        await writeAdminAudit(client, user.id, 'admin.home_banner_updated', 'home_banner', id, {
          title: banner.title,
          active: banner.isActive,
          actionType: banner.actionType,
          sortOrder: banner.sortOrder,
          imageReplaced: current.imageAssetId !== banner.imageAssetId,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      const row = await readHomeBanner(id);
      return sendJson(res, 200, { item: homeBannerFromRow(row) });
    }

    if (homeBannerMatch && req.method === 'DELETE') {
      ensureAdmin(user, 'admins.manage');
      const id = homeBannerMatch[1];
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const deleted = await client.query(
          'DELETE FROM teko_home_banners WHERE id = $1 RETURNING id, title, image_asset_id',
          [id],
        );
        if (!deleted.rowCount) throw fail(404, 'HOME_BANNER_NOT_FOUND', 'This banner no longer exists.');
        await writeAdminAudit(client, user.id, 'admin.home_banner_deleted', 'home_banner', id, {
          title: deleted.rows[0].title,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && route === '/v1/admin/app-updates/policy') {
      ensureAdmin(user, 'admins.manage');
      return sendJson(res, 200, await getAdminUpdatePolicy(pool));
    }

    if (req.method === 'PUT' && route === '/v1/admin/app-updates/policy') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const config = normalizeAppUpdateConfig(body.config || body);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('app_update_policy', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name`,
          [JSON.stringify(config), user.id, user.full_name],
        );
        await writeAdminAudit(client, user.id, 'admin.app_update_policy_updated', 'app_update_policy', 'app_update_policy', {
          android: {
            mode: config.android.mode,
            currentVersion: config.android.currentVersion,
            currentBuild: config.android.currentBuild,
            minimumVersion: config.android.minimumVersion,
            minimumBuild: config.android.minimumBuild,
          },
          ios: {
            mode: config.ios.mode,
            currentVersion: config.ios.currentVersion,
            currentBuild: config.ios.currentBuild,
            minimumVersion: config.ios.minimumVersion,
            minimumBuild: config.ios.minimumBuild,
          },
        });
        await client.query('COMMIT');
        invalidateAppUpdateConfigCache();
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, await getAdminUpdatePolicy(pool));
    }

    if (req.method === 'GET' && route === '/v1/admin/app-updates/stats') {
      ensureAdmin(user, 'admins.manage');
      const period = String(url.searchParams.get('period') || '30d');
      try {
        return sendJson(res, 200, await getAppUpdateStats(pool, period));
      } catch (error) {
        if (error?.code === '42P01') {
          return sendJson(res, 503, {
            error: 'APP_UPDATE_MIGRATION_REQUIRED',
            message: 'Run the additive TEKO API schema migration before using update statistics.',
          });
        }
        throw error;
      }
    }

    if (req.method === 'POST' && route === '/v1/admin/app-updates/banner') {
      ensureAdmin(user, 'admins.manage');
      if (typeof uploadAppUpdateBanner !== 'function') {
        throw fail(503, 'APP_UPDATE_BANNER_STORAGE_UNAVAILABLE', 'Update banner storage is unavailable.');
      }
      const asset = await uploadAppUpdateBanner(req, pool, { ownerId: user.id });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAdminAudit(client, user.id, 'admin.app_update_banner_uploaded', 'media_asset', asset.id, {
          mimeType: asset.mimeType,
          byteSize: asset.byteSize,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 201, { asset });
    }

    if (req.method === 'GET' && route === '/v1/admin/payments/config') {
      ensureAdmin(user, 'finance.read');
      return sendJson(res, 200, await readPaymentConfig(pool));
    }

    if (req.method === 'GET' && route === '/v1/admin/payment-providers/config') {
      ensureAdmin(user, 'finance.read');
      return sendJson(res, 200, await readPaymentProviderConfig(pool));
    }

    if (req.method === 'PUT' && route === '/v1/admin/payment-providers/config') {
      ensureAdmin(user, 'finance.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      let saved;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ('payment_provider_config', '{"configurationVersion":1,"routes":[]}'::jsonb)
           ON CONFLICT (setting_key) DO NOTHING`,
        );
        const currentRow = await client.query(
          `SELECT setting_value, updated_at, updated_by_name
             FROM teko_runtime_settings
            WHERE setting_key = 'payment_provider_config'
            FOR UPDATE`,
        );
        const paymentSettings = await readPaymentConfig(client, { forUpdate: true });
        const currentConfig = currentRow.rows[0]?.setting_value || {};
        const config = normalizePaymentProviderRoutes(
          { routes: body.routes || [] },
          paymentSettings.config,
          { nextVersion: (Number(currentConfig.configurationVersion) || 1) + 1 },
        );
        const result = await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('payment_provider_config', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name
           RETURNING updated_at, updated_by_name`,
          [JSON.stringify(config), user.id, user.full_name],
        );
        await writeAdminAudit(
          client, user.id, 'admin.payment_provider_routes_updated',
          'payment_provider_config', 'payment_provider_config',
          {
            configurationVersion: config.configurationVersion,
            routes: config.routes,
          },
        );
        await client.query('COMMIT');
        saved = {
          ...(await readPaymentProviderConfig(pool)),
          updatedAt: result.rows[0]?.updated_at || null,
          updatedByName: result.rows[0]?.updated_by_name || null,
        };
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, saved);
    }

    if (req.method === 'GET' && route === '/v1/admin/payment-providers/transactions') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const requestedType = String(url.searchParams.get('type') || 'all');
      if (!['all', 'payment', 'withdrawal'].includes(requestedType)) {
        throw fail(400, 'INVALID_PROVIDER_TRANSACTION_TYPE', 'Choose a supported transaction type.');
      }
      const requestedStatus = options.status || 'all';
      if (!['all', 'pending', 'pending_review', 'completed', 'failed'].includes(requestedStatus)) {
        throw fail(400, 'INVALID_PROVIDER_TRANSACTION_STATUS', 'Choose a supported transaction status.');
      }
      const filters = [];
      const values = [];
      if (requestedType !== 'all') {
        values.push(requestedType);
        filters.push(`provider_tx.type = $${values.length}`);
      }
      if (requestedStatus !== 'all') {
        if (requestedStatus === 'pending') {
          filters.push(`(
            provider_tx.local_status IN ('pending', 'requested', 'processing')
            OR provider_tx.provider_status IN ('pending', 'unknown', 'submitting')
          )`);
        } else {
          values.push(requestedStatus);
          filters.push(`(provider_tx.local_status = $${values.length} OR provider_tx.provider_status = $${values.length})`);
        }
      }
      if (options.search) {
        values.push(`%${options.search}%`);
        filters.push(`(
          provider_tx.id ILIKE $${values.length}
          OR provider_tx.local_reference ILIKE $${values.length}
          OR COALESCE(provider_tx.related_reference, '') ILIKE $${values.length}
          OR COALESCE(provider_tx.provider_reference, '') ILIKE $${values.length}
          OR COALESCE(provider_tx.provider_transaction_id, '') ILIKE $${values.length}
          OR COALESCE(provider_tx.masked_phone, '') ILIKE $${values.length}
          OR provider_tx.operator_id ILIKE $${values.length}
        )`);
      }
      const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
      const source = `(
        SELECT 'payment'::text AS type, 'payment-' || o.id AS id,
               o.payment_reference AS local_reference, o.order_reference AS related_reference,
               o.data->>'providerId' AS provider_id,
               COALESCE(o.provider_payment_reference, o.data->>'providerReference') AS provider_reference,
               o.data->>'providerTransactionId' AS provider_transaction_id,
               o.data->>'providerStatus' AS provider_status,
               o.payment_status AS local_status,
               COALESCE(o.payment_method, '') AS operator_id,
               COALESCE(o.data->>'paymentCountryCode', 'TG') AS country_code,
               o.total AS amount_xof,
               CASE WHEN length(COALESCE(o.payment_phone, '')) >= 4
                    THEN left(o.payment_phone, 2) || repeat('*', greatest(length(o.payment_phone) - 4, 1)) || right(o.payment_phone, 2)
                    ELSE '****' END AS masked_phone,
               o.data->>'providerError' AS last_error, o.created_at, o.updated_at
          FROM teko_orders o
         WHERE o.data->>'providerId' IS NOT NULL
        UNION ALL
         SELECT 'payment'::text AS type, 'payment-attempt-' || a.id AS id,
                a.payment_reference AS local_reference,
                COALESCE(o.order_reference, a.transaction_reference) AS related_reference,
                a.data->>'providerId' AS provider_id,
                COALESCE(a.provider_payment_reference, a.data->>'providerReference') AS provider_reference,
                a.data->>'providerTransactionId' AS provider_transaction_id,
                a.data->>'providerStatus' AS provider_status,
                a.payment_status AS local_status,
                COALESCE(a.payment_method, '') AS operator_id,
                COALESCE(a.data->>'paymentCountryCode', 'TG') AS country_code,
                a.total AS amount_xof,
                CASE WHEN length(COALESCE(a.payment_phone, '')) >= 4
                     THEN left(a.payment_phone, 2) || repeat('*', greatest(length(a.payment_phone) - 4, 1)) || right(a.payment_phone, 2)
                     ELSE '****' END AS masked_phone,
                a.data->>'providerError' AS last_error, a.created_at, a.updated_at
           FROM teko_payment_attempts a
           LEFT JOIN teko_orders o ON o.id = a.order_id
          WHERE a.data->>'providerId' IS NOT NULL
         UNION ALL
        SELECT 'withdrawal'::text AS type, 'withdrawal-' || w.id AS id,
               COALESCE(w.data->>'transactionReference', w.id) AS local_reference,
                s.name AS related_reference,
               w.data->>'providerId' AS provider_id,
               w.data->>'providerReference' AS provider_reference,
               w.data->>'providerTransactionId' AS provider_transaction_id,
               w.data->>'providerStatus' AS provider_status,
               w.status AS local_status,
               COALESCE(w.operator_id_snapshot, a.operator_id, '') AS operator_id,
               COALESCE(w.data->>'countryCode', 'TG') AS country_code,
               w.payout_amount AS amount_xof,
               CASE WHEN length(COALESCE(w.phone_snapshot, a.phone, '')) >= 4
                    THEN left(COALESCE(w.phone_snapshot, a.phone), 2)
                      || repeat('*', greatest(length(COALESCE(w.phone_snapshot, a.phone)) - 4, 1))
                      || right(COALESCE(w.phone_snapshot, a.phone), 2)
                    ELSE '****' END AS masked_phone,
               w.data->>'providerError' AS last_error, w.created_at, w.updated_at
          FROM teko_withdrawals w
            LEFT JOIN teko_shops s ON s.id = w.shop_id
          LEFT JOIN teko_withdrawal_accounts a ON a.id = w.account_id
         WHERE w.data->>'providerId' IS NOT NULL
      ) provider_tx`;
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM ${source} ${where}`,
        values,
      );
      const rows = await pool.query(
        `SELECT * FROM ${source} ${where}
          ORDER BY created_at DESC, id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id,
        type: row.type,
        sourceType: row.id.startsWith('payment-attempt-')
          ? 'payment_attempt_payin'
          : row.type === 'payment' ? 'order_payin' : 'seller_payout',
        localReference: row.local_reference || row.id,
        relatedReference: row.related_reference || null,
        providerId: row.provider_id || 'manual',
        providerReference: row.provider_reference || null,
        providerTransactionId: row.provider_transaction_id || null,
        providerStatus: row.provider_status || null,
        localStatus: row.local_status || 'pending',
        operatorId: row.operator_id || '',
        countryCode: row.country_code || 'TG',
        amountXof: Number(row.amount_xof) || 0,
        maskedPhone: row.masked_phone || '****',
        lastError: row.last_error || null,
        lastErrorCode: null,
        lastCheckedAt: null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const providerTransactionVerifyMatch = route.match(/^\/v1\/admin\/payment-providers\/transactions\/([A-Za-z0-9_-]{1,220})\/verify$/);
    if (req.method === 'POST' && providerTransactionVerifyMatch) {
      ensureAdmin(user, 'finance.manage');
      if (typeof verifyProviderTransaction !== 'function') {
        throw fail(503, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'Provider status checks are not available.');
      }
      const result = await verifyProviderTransaction(providerTransactionVerifyMatch[1], user);
      return sendJson(res, 200, result);
    }

    if (req.method === 'GET' && route === '/v1/admin/transactions') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const kind = String(url.searchParams.get('kind') || 'all');
      if (!['all', 'payin', 'payout'].includes(kind)) {
        throw fail(400, 'INVALID_TRANSACTION_KIND', 'Choose payin, payout, or all transactions.');
      }
      const filters = [];
      const values = [];
      if (kind === 'payin') filters.push(`admin_tx.type = 'payment'`);
      if (kind === 'payout') filters.push(`admin_tx.type = 'withdrawal'`);
      const status = options.status || 'all';
      if (!['all', 'pending', 'pending_review', 'completed', 'failed'].includes(status)) {
        throw fail(400, 'INVALID_PROVIDER_TRANSACTION_STATUS', 'Choose a supported transaction status.');
      }
      if (status === 'pending') {
        filters.push(`(admin_tx.local_status IN ('pending', 'requested', 'processing', 'payout_pending') OR admin_tx.provider_status IN ('pending', 'unknown', 'submitting'))`);
      } else if (status === 'pending_review') {
        filters.push(`(admin_tx.local_status = 'pending_review' OR admin_tx.provider_status = 'pending_review')`);
      } else if (status === 'completed') {
        filters.push(`(admin_tx.local_status IN ('completed', 'paid', 'refunded') OR admin_tx.provider_status = 'completed')`);
      } else if (status === 'failed') {
        filters.push(`(admin_tx.local_status IN ('failed', 'rejected') OR admin_tx.provider_status = 'failed')`);
      }
      if (options.search) {
        values.push(`%${options.search}%`);
        filters.push(`(
          admin_tx.id ILIKE $${values.length}
          OR admin_tx.local_reference ILIKE $${values.length}
          OR COALESCE(admin_tx.related_reference, '') ILIKE $${values.length}
          OR COALESCE(admin_tx.provider_reference, '') ILIKE $${values.length}
          OR COALESCE(admin_tx.provider_transaction_id, '') ILIKE $${values.length}
          OR COALESCE(admin_tx.masked_phone, '') ILIKE $${values.length}
          OR COALESCE(admin_tx.last_error, '') ILIKE $${values.length}
          OR COALESCE(admin_tx.last_error_code, '') ILIKE $${values.length}
          OR admin_tx.operator_id ILIKE $${values.length}
        )`);
      }
      const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
      const source = adminTransactionSource();
      const count = await pool.query(`SELECT count(*)::int AS total FROM ${source} ${where}`, values);
      const rows = await pool.query(
        `SELECT * FROM ${source} ${where}
          ORDER BY created_at DESC, id DESC
          LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.pageSize, (options.page - 1) * options.pageSize],
      );
      return sendJson(res, 200, pagedResponse(
        rows.rows.map(adminTransactionFromRow),
        count.rows[0]?.total,
        options,
      ));
    }

    const adminTransactionMatch = route.match(/^\/v1\/admin\/transactions\/([A-Za-z0-9_-]{1,100})$/);
    if (req.method === 'GET' && adminTransactionMatch) {
      ensureAdmin(user, 'finance.read');
      const transactionId = adminTransactionMatch[1];
      const result = await pool.query(
        `SELECT * FROM ${adminTransactionSource()} WHERE id = $1 LIMIT 1`,
        [transactionId],
      );
      if (!result.rowCount) throw fail(404, 'TRANSACTION_NOT_FOUND', 'Transaction not found.');
      const transaction = adminTransactionFromRow(result.rows[0]);
      let data = {};
      let events = [];
      if (transaction.sourceType === 'payment_attempt_payin') {
        const entityId = transactionId.slice('payment-attempt-'.length);
        const record = await pool.query('SELECT data FROM teko_payment_attempts WHERE id = $1', [entityId]);
        data = record.rows[0]?.data || {};
        const history = await pool.query(
          `SELECT event_type, previous_status, next_status, note, provider_reference, created_at
             FROM teko_payment_attempt_events
            WHERE payment_attempt_id = $1
            ORDER BY created_at DESC LIMIT 100`,
          [entityId],
        );
        events = history.rows;
      } else if (transaction.sourceType === 'order_payin' || transaction.sourceType === 'refund_payout') {
        const entityId = transactionId.slice(transaction.sourceType === 'refund_payout' ? 'refund-'.length : 'payment-'.length);
        const record = await pool.query('SELECT data FROM teko_orders WHERE id = $1', [entityId]);
        data = record.rows[0]?.data || {};
        const history = await pool.query(
          `SELECT event_type, previous_status, next_status, note, provider_reference, created_at
             FROM teko_payment_events
            WHERE order_id = $1
            ORDER BY created_at DESC LIMIT 100`,
          [entityId],
        );
        events = history.rows;
        if (transaction.sourceType === 'refund_payout') {
          const audit = await pool.query(
            `SELECT event_type, data->>'previousStatus' AS previous_status,
                    data->>'nextStatus' AS next_status, data->>'note' AS note,
                    COALESCE(data->>'providerReference', data->>'transferReference') AS provider_reference,
                    created_at
               FROM teko_audit_events
              WHERE entity_type = 'order' AND entity_id = $1
                AND (event_type ILIKE '%refund%' OR event_type ILIKE '%payout%')
              ORDER BY created_at DESC LIMIT 100`,
            [entityId],
          );
          events = [...events, ...audit.rows]
            .sort((left, right) => new Date(right.created_at) - new Date(left.created_at))
            .slice(0, 100);
        }
      } else {
        const entityId = transactionId.slice('withdrawal-'.length);
        const record = await pool.query('SELECT data FROM teko_withdrawals WHERE id = $1', [entityId]);
        data = record.rows[0]?.data || {};
        const history = await pool.query(
          `SELECT event_type, data->>'previousStatus' AS previous_status,
                  data->>'nextStatus' AS next_status, data->>'note' AS note,
                  COALESCE(data->>'providerReference', data->>'transferReference') AS provider_reference,
                  created_at
             FROM teko_audit_events
            WHERE entity_type = 'withdrawal' AND entity_id = $1
            ORDER BY created_at DESC LIMIT 100`,
          [entityId],
        );
        events = history.rows;
      }
      const payout = transaction.sourceType === 'refund_payout' ? (data.refundPayout || {}) : data;
      const diagnostics = payout.providerDiagnostics && typeof payout.providerDiagnostics === 'object'
        ? payout.providerDiagnostics
        : {};
      let manualFallbackAvailable = false;
      if (
        transaction.sourceType === 'refund_payout'
        && payout.providerId === 'gomboplus'
        && payout.providerStatus === 'failed'
        && payout.lastStatusCheckAt
      ) {
        const providerConfig = await readPaymentProviderConfig(pool);
        manualFallbackAvailable = findPaymentProvider(
          providerConfig.config,
          transaction.countryCode,
          transaction.operatorId,
          'withdrawal',
        ) === 'manual';
      }
      return sendJson(res, 200, {
        transaction,
        requestBody: diagnostics.requestBody && typeof diagnostics.requestBody === 'object'
          ? sanitizeProviderPayload(diagnostics.requestBody)
          : null,
        responseBody: diagnostics.responseBody && typeof diagnostics.responseBody === 'object'
          ? sanitizeProviderPayload(diagnostics.responseBody)
          : null,
        providerData: providerDataSummary(data, transaction.sourceType),
        manualFallbackAvailable,
        events: events.map((event) => ({
          eventType: event.event_type,
          previousStatus: event.previous_status || null,
          nextStatus: event.next_status || null,
          note: event.note || null,
          providerReference: event.provider_reference || null,
          createdAt: event.created_at,
        })),
      });
    }

    const adminTransactionVerifyMatch = route.match(/^\/v1\/admin\/transactions\/([A-Za-z0-9_-]{1,100})\/verify$/);
    if (req.method === 'POST' && adminTransactionVerifyMatch) {
      ensureAdmin(user, 'finance.manage');
      const transactionId = adminTransactionVerifyMatch[1];
      if (transactionId.startsWith('refund-')) {
        if (typeof checkAdminRefundPayout !== 'function') {
          throw fail(503, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'Refund provider checks are not available.');
        }
        await checkAdminRefundPayout(transactionId.slice('refund-'.length), user, req);
      } else {
        if (typeof verifyProviderTransaction !== 'function') {
          throw fail(503, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'Provider status checks are not available.');
        }
        await verifyProviderTransaction(transactionId, user);
      }
      const refreshed = await pool.query(
        `SELECT * FROM ${adminTransactionSource()} WHERE id = $1 LIMIT 1`,
        [transactionId],
      );
      if (!refreshed.rowCount) throw fail(404, 'TRANSACTION_NOT_FOUND', 'Transaction not found after provider verification.');
      return sendJson(res, 200, {
        transaction: adminTransactionFromRow(refreshed.rows[0]),
        checkedAt: new Date().toISOString(),
        message: 'Le statut a été vérifié auprès du prestataire et synchronisé avec TEKO.',
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/seller-ads/pricing') {
      ensureAdmin(user, 'finance.read');
      return sendJson(res, 200, await readSellerAdsConfig(pool));
    }

    if (req.method === 'PUT' && route === '/v1/admin/seller-ads/pricing') {
      ensureAdmin(user, 'finance.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      let saved;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ('seller_ads_config', $1::jsonb)
           ON CONFLICT (setting_key) DO NOTHING`,
          [JSON.stringify(getDefaultSellerAdsConfig())],
        );
        const current = await readSellerAdsConfig(client, { forUpdate: true });
        const config = normalizeSellerAdsConfig(body.config || body, {
          nextVersion: current.config.configurationVersion + 1,
        });
        const result = await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('seller_ads_config', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name
           RETURNING setting_value, updated_at, updated_by_name`,
          [JSON.stringify(config), user.id, user.full_name],
        );
        saved = {
          config: normalizeSellerAdsConfig(result.rows[0].setting_value),
          updatedAt: result.rows[0].updated_at,
          updatedByName: result.rows[0].updated_by_name,
        };
        await writeAdminAudit(client, user.id, 'admin.seller_ads_pricing_updated', 'seller_ads_config', 'seller_ads_config', {
          configurationVersion: config.configurationVersion,
          plans: config.plans,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, saved);
    }

    if (req.method === 'GET' && route === '/v1/admin/seller-ads') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const status = options.status || 'pending_payment';
      if (!['all', 'pending_payment', 'pending_review', 'active', 'stopped', 'rejected', 'expired'].includes(status)) {
        throw fail(400, 'INVALID_AD_STATUS', 'Choose a supported advertising request status.');
      }
      const params = [];
      let where = 'WHERE true';
      if (status !== 'all') {
        params.push(status);
        where += ` AND a.status = $${params.length}`;
      }
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (a.id ILIKE $${params.length} OR owner.full_name ILIKE $${params.length}
          OR owner.email ILIKE $${params.length} OR shop.name ILIKE $${params.length}
          OR product.name ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total
           FROM teko_ads a
           JOIN teko_users owner ON owner.id = a.owner_id
           JOIN teko_shops shop ON shop.id = a.shop_id
            LEFT JOIN teko_products product ON product.id = a.product_id
          ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT a.id, a.owner_id, owner.full_name AS owner_name, COALESCE(owner.email, '') AS owner_email,
                 a.shop_id, shop.name AS shop_name, a.product_id,
                 COALESCE(product.name, 'Boutique entière') AS product_name,
                a.data->>'paymentOperator' AS payment_operator, a.data->>'payerPhone' AS payer_phone,
                 COALESCE(a.data->>'targetType', CASE WHEN a.product_id IS NULL THEN 'shop' ELSE 'product' END) AS target_type,
                a.status, a.data, a.starts_at, a.ends_at, a.created_at, a.updated_at
           FROM teko_ads a
           JOIN teko_users owner ON owner.id = a.owner_id
           JOIN teko_shops shop ON shop.id = a.shop_id
            LEFT JOIN teko_products product ON product.id = a.product_id
          ${where}
          ORDER BY CASE WHEN a.status IN ('pending_payment', 'pending_review') THEN 0 ELSE 1 END,
                   a.created_at DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id,
        ownerId: row.owner_id,
        ownerName: row.owner_name,
        ownerEmail: row.owner_email,
        shopId: row.shop_id,
        shopName: row.shop_name,
        productId: row.product_id,
        targetType: row.target_type,
        productName: row.product_name,
        paymentOperator: String(row.payment_operator || ''),
        payerPhone: String(row.payer_phone || ''),
        durationDays: Number(row.data?.days) || 0,
        priceXof: Number(row.data?.price) || 0,
        paymentStatus: String(row.data?.paymentStatus || 'pending_manual_review'),
        reviewNote: String(row.data?.reviewNote || ''),
        status: row.status,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'PUT' && route === '/v1/admin/payments/config') {
      ensureAdmin(user, 'finance.manage');
      const body = await readJson(req);
      const client = await pool.connect();
      let saved;
      try {
        await client.query('BEGIN');
        const current = await readPaymentConfig(client, { forUpdate: true });
        const config = normalizePaymentConfig(body.config || body, {
          nextVersion: current.config.configurationVersion + 1,
        });
        const result = await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('payment_config', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name
           RETURNING setting_value, updated_at, updated_by_name`,
          [JSON.stringify(config), user.id, user.full_name],
        );
        saved = {
          config: normalizePaymentConfig(result.rows[0].setting_value),
          updatedAt: result.rows[0].updated_at,
          updatedByName: result.rows[0].updated_by_name,
        };
        await writeAdminAudit(client, user.id, 'admin.payment_config_updated', 'payment_config', 'payment_config', {
          configurationVersion: config.configurationVersion,
          fees: {
            protectionFeePercent: config.protectionFeePercent,
            sellerWithdrawalFeePercent: config.sellerWithdrawalFeePercent,
            sellerCollectionFeePercent: config.sellerCollectionFeePercent,
          },
          countryCount: config.countries.length,
          operatorCount: config.countries.reduce((sum, country) => sum + country.operators.length, 0),
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, saved);
    }

    if (req.method === 'GET' && route === '/v1/admin/share/config') {
      ensureAdmin(user, 'admins.manage');
      const config = await loadShareConfig(pool);
      const associations = {
        domainMatchesApp: config.shareDomain === NATIVE_SHARE_DOMAIN,
        androidAppIdMatches: config.androidPackageName === 'tg.teko.app',
        iosAppIdMatches: config.iosBundleId === 'tg.teko.app',
        android: Boolean(config.androidPackageName && config.androidSha256CertFingerprint),
        ios: Boolean(config.iosBundleId && config.iosTeamId),
        googlePlay: Boolean(config.googlePlayUrl),
        appStore: Boolean(config.appleAppStoreUrl),
        appStoreDeployed: config.iosAppStoreDeployed === true,
      };
      return sendJson(res, 200, {
        config,
        associations,
        ready: isShareActivationReady(associations),
      });
    }

    if (req.method === 'PUT' && route === '/v1/admin/share/config') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const config = validateShareConfig(body.config || body);
      const updatePolicy = await loadAppUpdateConfig(pool);
      if (updatePolicy.android.mode !== 'disabled' && !config.googlePlayUrl) {
        throw fail(409, 'ANDROID_STORE_URL_IN_USE', 'Disable the Android update rule before removing its Google Play URL.');
      }
      if (updatePolicy.ios.mode !== 'disabled' && !config.appleAppStoreUrl) {
        throw fail(409, 'IOS_STORE_URL_IN_USE', 'Disable the iOS update rule before removing its App Store URL.');
      }
      const associations = {
        domainMatchesApp: config.shareDomain === NATIVE_SHARE_DOMAIN,
        androidAppIdMatches: config.androidPackageName === 'tg.teko.app',
        iosAppIdMatches: config.iosBundleId === 'tg.teko.app',
        android: Boolean(config.androidPackageName && config.androidSha256CertFingerprint),
        ios: Boolean(config.iosBundleId && config.iosTeamId),
        googlePlay: Boolean(config.googlePlayUrl),
        appStore: Boolean(config.appleAppStoreUrl),
        appStoreDeployed: config.iosAppStoreDeployed === true,
      };
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings
             (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
           VALUES ('share_config', $1::jsonb, now(), $2, $3)
           ON CONFLICT (setting_key)
           DO UPDATE SET setting_value = EXCLUDED.setting_value,
                         updated_at = now(),
                         updated_by_user_id = EXCLUDED.updated_by_user_id,
                         updated_by_name = EXCLUDED.updated_by_name`,
          [JSON.stringify(config), user.id, user.full_name],
        );
        await writeAdminAudit(client, user.id, 'admin.share_config_updated', 'share_config', 'share_config', {
          enabled: config.enabled,
          shareDomain: config.shareDomain,
          associations,
          googlePlayConfigured: Boolean(config.googlePlayUrl),
          appStoreConfigured: Boolean(config.appleAppStoreUrl),
          iosAppStoreDeployed: config.iosAppStoreDeployed === true,
        });
        await client.query('COMMIT');
        invalidateShareConfigCache();
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
       return sendJson(res, 200, { config, associations, ready: isShareActivationReady(associations) });
    }

    if (req.method === 'GET' && route === '/v1/admin/share/stats') {
      ensureAdmin(user, 'admins.manage');
      const period = String(url.searchParams.get('period') || '30d');
      const daysByPeriod = { '7d': 7, '30d': 30, '90d': 90 };
      if (period !== 'all' && !daysByPeriod[period]) {
        throw fail(400, 'INVALID_SHARE_STATS_PERIOD', 'Choose 7d, 30d, 90d, or all.');
      }
      const days = daysByPeriod[period] || null;
      const dateFilter = days ? 'WHERE day >= CURRENT_DATE - ($1::int - 1)' : '';
      const params = days ? [days] : [];
      const totalsResult = await pool.query(
        `SELECT COALESCE(sum(links_generated), 0)::int AS links_generated,
                COALESCE(sum(landing_clicks), 0)::int AS landing_clicks,
                COALESCE(sum(app_opens), 0)::int AS app_opens,
                COALESCE(sum(google_play_redirects), 0)::int AS google_play_redirects,
                COALESCE(sum(app_store_redirects), 0)::int AS app_store_redirects
           FROM teko_share_stats_daily ${dateFilter}`,
        params,
      );
      const shopsResult = await pool.query(
        `SELECT stats.shop_id, shop.name AS shop_name, owner.full_name AS owner_name,
                sum(stats.links_generated)::int AS links_generated,
                sum(stats.landing_clicks)::int AS landing_clicks,
                sum(stats.app_opens)::int AS app_opens,
                sum(stats.google_play_redirects)::int AS google_play_redirects,
                sum(stats.app_store_redirects)::int AS app_store_redirects
           FROM teko_share_stats_daily stats
           JOIN teko_shops shop ON shop.id = stats.shop_id
           JOIN teko_users owner ON owner.id = shop.owner_id
           ${days ? 'WHERE stats.day >= CURRENT_DATE - ($1::int - 1)' : ''}
          GROUP BY stats.shop_id, shop.name, owner.full_name
          ORDER BY sum(stats.links_generated) DESC, sum(stats.landing_clicks) DESC
          LIMIT 20`,
        params,
      );
      const seriesResult = await pool.query(
        `SELECT day::text AS day,
                sum(links_generated)::int AS links_generated,
                sum(landing_clicks)::int AS landing_clicks,
                sum(app_opens)::int AS app_opens,
                sum(google_play_redirects)::int AS google_play_redirects,
                sum(app_store_redirects)::int AS app_store_redirects
           FROM teko_share_stats_daily
          WHERE day >= CURRENT_DATE - 29
          GROUP BY day
          ORDER BY day`,
      );
      const totals = totalsResult.rows[0] || {};
      return sendJson(res, 200, {
        period,
        totals: {
          linksGenerated: Number(totals.links_generated || 0),
          clicks: Number(totals.landing_clicks || 0),
          appOpens: Number(totals.app_opens || 0),
          googlePlayRedirects: Number(totals.google_play_redirects || 0),
          appStoreRedirects: Number(totals.app_store_redirects || 0),
        },
        topShops: shopsResult.rows.map((row) => ({
          shopId: row.shop_id,
          shopName: row.shop_name,
          ownerName: row.owner_name,
          linksGenerated: Number(row.links_generated || 0),
          clicks: Number(row.landing_clicks || 0),
          appOpens: Number(row.app_opens || 0),
          googlePlayRedirects: Number(row.google_play_redirects || 0),
          appStoreRedirects: Number(row.app_store_redirects || 0),
        })),
        series: seriesResult.rows.map((row) => ({
          day: row.day,
          linksGenerated: Number(row.links_generated || 0),
          clicks: Number(row.landing_clicks || 0),
          appOpens: Number(row.app_opens || 0),
          googlePlayRedirects: Number(row.google_play_redirects || 0),
          appStoreRedirects: Number(row.app_store_redirects || 0),
        })),
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/security/events') {
      ensureAdmin(user, 'security.read');
      const options = adminListOptions(url);
      const severity = String(url.searchParams.get('severity') || '').trim();
      const eventType = String(url.searchParams.get('type') || '').trim().slice(0, 100);
      if (severity && !['all', 'info', 'low', 'medium', 'high', 'critical'].includes(severity)) {
        throw fail(400, 'INVALID_SECURITY_SEVERITY', 'Choose a supported event severity.');
      }
      const params = [];
      let where = 'WHERE true';
      if (severity && severity !== 'all') {
        params.push(severity);
        where += ` AND e.severity = $${params.length}`;
      }
      if (eventType && eventType !== 'all') {
        params.push(eventType);
        where += ` AND e.event_type = $${params.length}`;
      }
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (e.event_type ILIKE $${params.length} OR e.ip_address ILIKE $${params.length}
          OR e.city ILIKE $${params.length} OR e.country ILIKE $${params.length}
          OR e.path ILIKE $${params.length} OR COALESCE(e.actor_name, actor.full_name, '') ILIKE $${params.length}
          OR COALESCE(target.full_name, '') ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_security_events e
           LEFT JOIN teko_users actor ON actor.id = e.actor_user_id
           LEFT JOIN teko_users target ON target.id = e.target_user_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT e.id, e.event_type, e.severity, e.actor_user_id,
                COALESCE(e.actor_name, actor.full_name) AS actor_name,
                e.target_user_id, target.full_name AS target_name,
                e.ip_address, e.city, e.country, e.method, e.path,
                e.user_agent, e.data, e.occurred_at
           FROM teko_security_events e
           LEFT JOIN teko_users actor ON actor.id = e.actor_user_id
           LEFT JOIN teko_users target ON target.id = e.target_user_id ${where}
          ORDER BY e.occurred_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      return sendJson(res, 200, pagedResponse(rows.rows.map((row) => ({
        id: row.id, eventType: row.event_type, severity: row.severity,
        actorUserId: row.actor_user_id, actorName: row.actor_name,
        targetUserId: row.target_user_id, targetName: row.target_name,
        ipAddress: row.ip_address, city: row.city, country: row.country,
        method: row.method, path: redactAdminPath(row.path), userAgent: row.user_agent,
        data: sanitizeSecurityEventData(row.data), occurredAt: row.occurred_at,
      })), count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/security/devices') {
      ensureAdmin(user, 'security.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (
          d.installation_id ILIKE $${params.length}
          OR COALESCE(d.manufacturer, '') ILIKE $${params.length}
          OR COALESCE(d.brand, '') ILIKE $${params.length}
          OR COALESCE(d.model_name, '') ILIKE $${params.length}
          OR COALESCE(last_event.ip_address, '') ILIKE $${params.length}
          OR EXISTS (
            SELECT 1 FROM teko_device_user_links search_link
            JOIN teko_users search_user ON search_user.id = search_link.user_id
            WHERE search_link.device_id = d.id
              AND (search_user.full_name ILIKE $${params.length}
                   OR search_user.email ILIKE $${params.length})
          )
        )`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total
           FROM teko_device_installations d
           LEFT JOIN LATERAL (
             SELECT ip_address FROM teko_device_events
              WHERE device_id = d.id ORDER BY occurred_at DESC LIMIT 1
           ) last_event ON true
          ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT d.id, right(d.installation_id, 8) AS installation_id_masked,
                d.platform, d.manufacturer, d.brand, d.model_name, d.os_version,
                d.app_version, d.app_build, d.is_physical_device,
                d.integrity_provider, d.integrity_status,
                d.first_seen_at, d.last_seen_at,
                COALESCE(accounts.shared_account_count, 0)::int AS shared_account_count,
                COALESCE(accounts.associated_accounts, '[]'::json) AS associated_accounts,
                GREATEST(COALESCE(accounts.max_user_risk, 0), COALESCE(last_event.risk_score, 0))::int AS risk_score,
                COALESCE(user_risk.risk_level, last_event.risk_level, 'low') AS risk_level,
                last_event.ip_address, last_event.city, last_event.country
           FROM teko_device_installations d
           LEFT JOIN LATERAL (
             SELECT count(DISTINCT link.user_id)::int AS shared_account_count,
                    COALESCE(max(risk.risk_score), 0)::int AS max_user_risk,
                    COALESCE(
                      json_agg(json_build_object(
                        'userId', account.id,
                        'name', account.full_name,
                        'email', account.email,
                        'role', account.role
                      ) ORDER BY link.last_seen_at DESC) FILTER (WHERE account.id IS NOT NULL),
                      '[]'::json
                    ) AS associated_accounts
               FROM teko_device_user_links link
               JOIN teko_users account ON account.id = link.user_id
               LEFT JOIN teko_risk_assessments risk
                 ON risk.entity_type = 'user' AND risk.entity_id = account.id
              WHERE link.device_id = d.id
           ) accounts ON true
           LEFT JOIN LATERAL (
             SELECT ip_address, city, country, risk_score,
                    CASE WHEN risk_score >= 75 THEN 'critical'
                         WHEN risk_score >= 50 THEN 'high'
                         WHEN risk_score >= 25 THEN 'medium'
                         ELSE 'low' END AS risk_level
               FROM teko_device_events
              WHERE device_id = d.id
              ORDER BY occurred_at DESC LIMIT 1
           ) last_event ON true
           LEFT JOIN LATERAL (
             SELECT risk_level FROM teko_risk_assessments
              WHERE entity_type = 'user'
                AND entity_id IN (
                  SELECT user_id FROM teko_device_user_links WHERE device_id = d.id
                )
              ORDER BY risk_score DESC LIMIT 1
           ) user_risk ON true
           ${where}
          ORDER BY d.last_seen_at DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAdminAudit(client, user.id, 'admin.security_devices_viewed', 'security_devices', 'device_list', {
          page: options.page, pageSize: options.pageSize, resultCount: rows.rowCount,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, pagedResponse(rows.rows.map((row) => ({
        id: row.id,
        installationIdMasked: row.installation_id_masked,
        platform: row.platform,
        manufacturer: row.manufacturer,
        brand: row.brand,
        modelName: row.model_name,
        osVersion: row.os_version,
        appVersion: row.app_version,
        appBuild: row.app_build,
        isPhysicalDevice: row.is_physical_device,
        integrityProvider: row.integrity_provider,
        integrityStatus: row.integrity_status,
        firstSeenAt: row.first_seen_at,
        lastSeenAt: row.last_seen_at,
        sharedAccountCount: Number(row.shared_account_count || 0),
        associatedAccounts: row.associated_accounts || [],
        riskScore: Number(row.risk_score || 0),
        riskLevel: row.risk_level || 'low',
        lastIpAddress: row.ip_address,
        city: row.city,
        country: row.country,
      })), count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/security/risks') {
      ensureAdmin(user, 'security.read');
      const options = adminListOptions(url);
      const type = String(url.searchParams.get('type') || 'all').trim();
      if (!['all', 'user', 'order'].includes(type)) {
        throw fail(400, 'INVALID_RISK_ENTITY_TYPE', 'Choose all, user, or order.');
      }
      const params = [];
      let where = 'WHERE true';
      if (type !== 'all') {
        params.push(type);
        where += ` AND risk.entity_type = $${params.length}`;
      }
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (
          COALESCE(account.full_name, buyer.full_name, '') ILIKE $${params.length}
          OR COALESCE(account.email, buyer.email, '') ILIKE $${params.length}
          OR COALESCE(order_row.order_reference, '') ILIKE $${params.length}
          OR risk.entity_id ILIKE $${params.length}
        )`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total
           FROM teko_risk_assessments risk
           LEFT JOIN teko_users account
             ON risk.entity_type = 'user' AND account.id = risk.entity_id
           LEFT JOIN teko_orders order_row
             ON risk.entity_type = 'order' AND order_row.id = risk.entity_id
           LEFT JOIN teko_users buyer ON buyer.id = order_row.buyer_id
          ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT risk.entity_type, risk.entity_id, risk.risk_score, risk.risk_level,
                risk.signals, risk.updated_at,
                COALESCE(account.id, buyer.id) AS user_id,
                COALESCE(account.full_name, buyer.full_name) AS user_name,
                COALESCE(account.email, buyer.email) AS user_email,
                order_row.order_reference, order_row.transaction_reference,
                order_row.payment_status, order_row.total
           FROM teko_risk_assessments risk
           LEFT JOIN teko_users account
             ON risk.entity_type = 'user' AND account.id = risk.entity_id
           LEFT JOIN teko_orders order_row
             ON risk.entity_type = 'order' AND order_row.id = risk.entity_id
           LEFT JOIN teko_users buyer ON buyer.id = order_row.buyer_id
          ${where}
          ORDER BY risk.risk_score DESC, risk.updated_at DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAdminAudit(client, user.id, 'admin.security_risks_viewed', 'risk_assessments', type, {
          page: options.page, pageSize: options.pageSize, resultCount: rows.rowCount,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, pagedResponse(rows.rows.map((row) => ({
        entityType: row.entity_type,
        entityId: row.entity_id,
        entityReference: row.order_reference || row.entity_id,
        userId: row.user_id,
        userName: row.user_name,
        userEmail: row.user_email,
        transactionReference: row.transaction_reference,
        paymentStatus: row.payment_status,
        amountXof: row.total == null ? null : Number(row.total),
        riskScore: Number(row.risk_score || 0),
        riskLevel: row.risk_level,
        signals: row.signals || [],
        updatedAt: row.updated_at,
      })), count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/security/device-events') {
      ensureAdmin(user, 'security.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (
          event.event_type ILIKE $${params.length}
          OR COALESCE(event.ip_address, '') ILIKE $${params.length}
          OR COALESCE(event.city, '') ILIKE $${params.length}
          OR COALESCE(event.country, '') ILIKE $${params.length}
          OR COALESCE(device.model_name, '') ILIKE $${params.length}
          OR COALESCE(account.full_name, '') ILIKE $${params.length}
          OR COALESCE(account.email, '') ILIKE $${params.length}
          OR COALESCE(event.installation_id, device.installation_id, '') ILIKE $${params.length}
        )`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total
           FROM teko_device_events event
           LEFT JOIN teko_device_installations device ON device.id = event.device_id
           LEFT JOIN teko_users account ON account.id = event.user_id
          ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT event.id, event.event_type, event.user_id, account.full_name AS user_name,
                account.email AS user_email, event.device_id,
                right(COALESCE(event.installation_id, device.installation_id, ''), 8) AS installation_id_masked,
                device.platform, device.manufacturer, device.brand, device.model_name,
                device.os_version, device.app_version, event.ip_address, event.city, event.country,
                event.user_agent, event.risk_score, event.risk_signals, event.occurred_at
           FROM teko_device_events event
           LEFT JOIN teko_device_installations device ON device.id = event.device_id
           LEFT JOIN teko_users account ON account.id = event.user_id
          ${where}
          ORDER BY event.occurred_at DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAdminAudit(client, user.id, 'admin.security_device_history_viewed', 'security_device_events', 'device_event_list', {
          page: options.page, pageSize: options.pageSize, resultCount: rows.rowCount,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, pagedResponse(rows.rows.map((row) => ({
        id: row.id,
        eventType: row.event_type,
        userId: row.user_id,
        userName: row.user_name,
        userEmail: row.user_email,
        deviceId: row.device_id,
        installationIdMasked: row.installation_id_masked || null,
        platform: row.platform,
        manufacturer: row.manufacturer,
        brand: row.brand,
        modelName: row.model_name,
        osVersion: row.os_version,
        appVersion: row.app_version,
        ipAddress: row.ip_address,
        city: row.city,
        country: row.country,
        userAgent: row.user_agent,
        riskScore: Number(row.risk_score || 0),
        riskSignals: row.risk_signals || [],
        occurredAt: row.occurred_at,
      })), count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/security/ip-blocks') {
      ensureAdmin(user, 'security.read');
      const options = adminListOptions(url);
      const state = String(url.searchParams.get('state') || 'active');
      if (!['active', 'all', 'unblocked'].includes(state)) throw fail(400, 'INVALID_BLOCK_STATE', 'Choose a supported IP block state.');
      const params = [];
      let where = 'WHERE true';
      if (state === 'active') where += ' AND b.unblocked_at IS NULL';
      if (state === 'unblocked') where += ' AND b.unblocked_at IS NOT NULL';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (b.ip_address ILIKE $${params.length} OR b.reason ILIKE $${params.length}
          OR b.blocked_by_name ILIKE $${params.length} OR COALESCE(b.unblocked_by_name, '') ILIKE $${params.length})`;
      }
      const count = await pool.query(`SELECT count(*)::int AS total FROM teko_admin_ip_blocks b ${where}`, params);
      const rows = await pool.query(
        `SELECT b.id, b.ip_address, b.reason, b.blocked_by_name, b.created_at,
                b.unblocked_by_name, b.unblocked_at, b.unblock_reason
           FROM teko_admin_ip_blocks b ${where}
          ORDER BY b.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      return sendJson(res, 200, pagedResponse(rows.rows.map((row) => ({
        id: row.id, ipAddress: row.ip_address, reason: row.reason,
        blockedByName: row.blocked_by_name, createdAt: row.created_at,
        unblockedByName: row.unblocked_by_name, unblockedAt: row.unblocked_at,
        unblockReason: row.unblock_reason, active: !row.unblocked_at,
      })), count.rows[0]?.total, options));
    }

    if (req.method === 'POST' && route === '/v1/admin/security/ip-blocks') {
      ensureAdmin(user, 'security.manage');
      const body = await readJson(req);
      const ipAddress = normalizeIp(body.ipAddress);
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (!ipAddress) throw fail(400, 'INVALID_IP_ADDRESS', 'Enter a valid IPv4 or IPv6 address.');
      if (reason.length < 5) throw fail(400, 'BLOCK_REASON_REQUIRED', 'Explain why this address must be blocked.');
      if (getClientContext(req).ipAddress === ipAddress) throw fail(409, 'CANNOT_BLOCK_CURRENT_IP', 'You cannot block the address used by your current administrator session.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const existing = await client.query(
          'SELECT id FROM teko_admin_ip_blocks WHERE ip_address = $1 AND unblocked_at IS NULL LIMIT 1 FOR UPDATE',
          [ipAddress],
        );
        if (existing.rowCount) throw fail(409, 'IP_ALREADY_BLOCKED', 'This address is already blocked.');
        const id = `ip-block-${randomUUID()}`;
        await client.query(
          `INSERT INTO teko_admin_ip_blocks (id, ip_address, reason, blocked_by, blocked_by_name)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, ipAddress, reason, user.id, user.full_name],
        );
        await writeAdminAudit(client, user.id, 'security_ip_blocked', 'ip_address', id, { ipAddress, reason });
        await recordSecurityEvent(client, req, {
          eventType: 'admin.ip_blocked',
          severity: 'high',
          actorUserId: user.id,
          actorName: user.full_name,
          data: { ipAddress, reason },
        });
        await client.query('COMMIT');
        return sendJson(res, 201, { id, ipAddress, reason, active: true });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (error.code === '23505') throw fail(409, 'IP_ALREADY_BLOCKED', 'This address is already blocked.');
        throw error;
      } finally {
        client.release();
      }
    }

    const unblockIpMatch = route.match(/^\/v1\/admin\/security\/ip-blocks\/([A-Za-z0-9_-]{1,100})\/unblock$/);
    if (req.method === 'POST' && unblockIpMatch) {
      ensureAdmin(user, 'security.manage');
      const body = await readJson(req);
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (reason.length < 3) throw fail(400, 'UNBLOCK_REASON_REQUIRED', 'Add a reason for unblocking this address.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          'SELECT id, ip_address FROM teko_admin_ip_blocks WHERE id = $1 AND unblocked_at IS NULL FOR UPDATE',
          [unblockIpMatch[1]],
        );
        if (!current.rowCount) throw fail(404, 'ACTIVE_BLOCK_NOT_FOUND', 'The active IP block was not found.');
        await client.query(
          `UPDATE teko_admin_ip_blocks
              SET unblocked_by = $2, unblocked_by_name = $3, unblocked_at = now(), unblock_reason = $4
            WHERE id = $1`,
          [current.rows[0].id, user.id, user.full_name, reason],
        );
        await writeAdminAudit(client, user.id, 'security_ip_unblocked', 'ip_address', current.rows[0].id, {
          ipAddress: current.rows[0].ip_address, reason,
        });
        await recordSecurityEvent(client, req, {
          eventType: 'admin.ip_unblocked',
          severity: 'medium',
          actorUserId: user.id,
          actorName: user.full_name,
          data: { ipAddress: current.rows[0].ip_address, reason },
        });
        await client.query('COMMIT');
        return sendJson(res, 200, { id: current.rows[0].id, ipAddress: current.rows[0].ip_address, active: false });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/admins') {
      ensureAdmin(user, 'admins.manage');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_admin_accounts a JOIN teko_users u ON u.id = a.user_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT u.id, u.full_name, u.email, a.admin_role, a.custom_permissions, a.active, a.created_at
           FROM teko_admin_accounts a JOIN teko_users u ON u.id = a.user_id ${where}
          ORDER BY a.created_at ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        userId: row.id,
        name: row.full_name,
        email: row.email,
        adminRole: row.custom_permissions ? 'custom' : row.admin_role,
        adminPermissions: Array.isArray(row.custom_permissions) ? row.custom_permissions : null,
        active: row.active, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'POST' && route === '/v1/admin/admins') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const email = String(body.email || '').trim().toLowerCase();
      const adminRole = String(body.adminRole || '');
      const customPermissions = adminRole === 'custom'
        ? normalizeCustomAdminPermissions(body.adminPermissions)
        : null;
      const note = String(body.note || '').trim().slice(0, 500);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || !['super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor', 'custom'].includes(adminRole)
        || (adminRole === 'custom' && !customPermissions)
        || note.length < 5) {
        throw fail(400, 'INVALID_ADMIN_ACCOUNT', 'Enter a valid account email, role, permissions and reason of at least five characters.');
      }
      const storedRole = adminRole === 'custom' ? 'operations' : adminRole;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query(
          `SELECT id, full_name, disabled_at FROM teko_users WHERE lower(email) = $1 FOR UPDATE`,
          [email],
        );
        if (!account.rowCount || account.rows[0].disabled_at) throw fail(404, 'ADMIN_USER_NOT_FOUND', 'An active TEKO account with that email was not found.');
        const existing = await client.query('SELECT 1 FROM teko_admin_accounts WHERE user_id = $1', [account.rows[0].id]);
        if (existing.rowCount) throw fail(409, 'ADMIN_ALREADY_EXISTS', 'This account already has administrator access.');
        await client.query(
          `INSERT INTO teko_admin_accounts (user_id, admin_role, custom_permissions, active)
           VALUES ($1, $2, $3::jsonb, true)`,
          [account.rows[0].id, storedRole, customPermissions ? JSON.stringify(customPermissions) : null],
        );
        await client.query(`UPDATE teko_users SET role = 'Admin', updated_at = now() WHERE id = $1`, [account.rows[0].id]);
        await writeAdminAudit(client, user.id, 'administrator_access_granted', 'admin_account', account.rows[0].id, {
          adminRole,
          adminPermissions: customPermissions,
          note,
        });
        await client.query('COMMIT');
        return sendJson(res, 200, { ok: true, id: account.rows[0].id, status: adminRole });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const adminRoleMatch = route.match(/^\/v1\/admin\/admins\/([A-Za-z0-9_-]{1,100})\/role$/);
    if (req.method === 'POST' && adminRoleMatch) {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const adminRole = String(body.adminRole || '');
      const active = body.active === true;
      const customPermissions = adminRole === 'custom'
        ? normalizeCustomAdminPermissions(body.adminPermissions)
        : null;
      const note = String(body.note || '').trim().slice(0, 500);
      const targetId = adminRoleMatch[1];
      if (!['super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor', 'custom'].includes(adminRole)
        || (adminRole === 'custom' && !customPermissions)
        || note.length < 5) {
        throw fail(400, 'INVALID_ADMIN_ROLE', 'Choose a valid administrator role and provide a reason of at least five characters.');
      }
      const storedRole = adminRole === 'custom' ? 'operations' : adminRole;
      if (targetId === user.id) throw fail(409, 'SELF_ADMIN_CHANGE', 'Use another Super Admin to change your own role or access.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const target = await client.query(
          `SELECT admin_role, custom_permissions, active FROM teko_admin_accounts WHERE user_id = $1 FOR UPDATE`,
          [targetId],
        );
        if (!target.rowCount) throw fail(404, 'ADMIN_ACCOUNT_NOT_FOUND', 'Administrator account not found.');
        const removesActiveSuperAdmin = target.rows[0].admin_role === 'super_admin'
          && target.rows[0].active && (!active || adminRole !== 'super_admin');
        if (removesActiveSuperAdmin) {
          const count = await client.query(`SELECT count(*)::int AS total FROM teko_admin_accounts WHERE active = true AND admin_role = 'super_admin'`);
          if (Number(count.rows[0]?.total) <= 1) throw fail(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');
        }
        await client.query(
          `UPDATE teko_admin_accounts
              SET admin_role = $2, custom_permissions = $3::jsonb, active = $4, updated_at = now()
            WHERE user_id = $1`,
          [targetId, storedRole, customPermissions ? JSON.stringify(customPermissions) : null, active],
        );
        await client.query('DELETE FROM teko_admin_sessions WHERE user_id = $1', [targetId]);
        await writeAdminAudit(client, user.id, 'administrator_role_updated', 'admin_account', targetId, {
          previousRole: target.rows[0].custom_permissions ? 'custom' : target.rows[0].admin_role,
          previousActive: target.rows[0].active,
          adminRole,
          adminPermissions: customPermissions,
          active,
          note,
        });
        await client.query('COMMIT');
        return sendJson(res, 200, { ok: true, id: targetId, status: active ? adminRole : 'disabled' });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'PUT' && route === '/v1/admin/dashboard/commission-settings') {
      ensureAdmin(user, 'finance.manage');
      const body = await readJson(req);
      const paymentProviderFeePercent = Number(body?.paymentProviderFeePercent);
      const withdrawalProviderFeePercent = Number(body?.withdrawalProviderFeePercent);
      if (![paymentProviderFeePercent, withdrawalProviderFeePercent].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
        throw fail(400, 'INVALID_PROVIDER_FEE', 'Provider fee percentages must be between 0 and 100.');
      }
      const client = await pool.connect();
      let settings;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ($1, '{}'::jsonb) ON CONFLICT (setting_key) DO NOTHING`,
          [DASHBOARD_ANALYTICS_SETTING_KEY],
        );
        const current = await client.query(
          `SELECT setting_value FROM teko_runtime_settings WHERE setting_key = $1 FOR UPDATE`,
          [DASHBOARD_ANALYTICS_SETTING_KEY],
        );
        const previous = dashboardSettingsFromValue(current.rows[0]?.setting_value);
        const next = {
          paymentProviderFeePercent: Math.round(paymentProviderFeePercent * 100) / 100,
          withdrawalProviderFeePercent: Math.round(withdrawalProviderFeePercent * 100) / 100,
          resetAt: previous.resetAt,
        };
        await client.query(
          `UPDATE teko_runtime_settings
              SET setting_value = $2::jsonb, updated_at = now(), updated_by_user_id = $3, updated_by_name = $4
            WHERE setting_key = $1`,
          [DASHBOARD_ANALYTICS_SETTING_KEY, JSON.stringify(next), user.id, user.full_name],
        );
        await writeAdminAudit(client, user.id, 'admin.dashboard_provider_fees_updated', 'dashboard_analytics', 'dashboard_analytics', {
          paymentProviderFeePercent: next.paymentProviderFeePercent,
          withdrawalProviderFeePercent: next.withdrawalProviderFeePercent,
        });
        await client.query('COMMIT');
        settings = {
          paymentProviderFeePercent: next.paymentProviderFeePercent,
          withdrawalProviderFeePercent: next.withdrawalProviderFeePercent,
        };
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, settings);
    }

    if (req.method === 'POST' && route === '/v1/admin/dashboard/reset') {
      ensureAdmin(user, 'finance.manage');
      const client = await pool.connect();
      let resetAt;
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO teko_runtime_settings (setting_key, setting_value)
           VALUES ($1, '{}'::jsonb) ON CONFLICT (setting_key) DO NOTHING`,
          [DASHBOARD_ANALYTICS_SETTING_KEY],
        );
        const current = await client.query(
          `SELECT setting_value FROM teko_runtime_settings WHERE setting_key = $1 FOR UPDATE`,
          [DASHBOARD_ANALYTICS_SETTING_KEY],
        );
        const previous = dashboardSettingsFromValue(current.rows[0]?.setting_value);
        const next = { ...previous };
        const saved = await client.query(
          `UPDATE teko_runtime_settings
              SET setting_value = jsonb_set($2::jsonb, '{resetAt}', to_jsonb(now()), true),
                  updated_at = now(), updated_by_user_id = $3, updated_by_name = $4
            WHERE setting_key = $1
            RETURNING setting_value->>'resetAt' AS reset_at`,
          [DASHBOARD_ANALYTICS_SETTING_KEY, JSON.stringify(next), user.id, user.full_name],
        );
        resetAt = saved.rows[0]?.reset_at || new Date().toISOString();
        await writeAdminAudit(client, user.id, 'admin.dashboard_statistics_reset', 'dashboard_analytics', 'dashboard_analytics', {
          resetAt,
          recordsDeleted: false,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return sendJson(res, 200, { resetAt });
    }

    if (req.method === 'GET' && route === '/v1/admin/dashboard') {
      ensureAdmin(user, 'dashboard.read');
      const fromDate = dashboardDateInput(url.searchParams.get('fromDate'), 'fromDate', fail);
      const toDate = dashboardDateInput(url.searchParams.get('toDate'), 'toDate', fail);
      const today = new Date().toISOString().slice(0, 10);
      if ((fromDate && fromDate > today) || (toDate && toDate > today)) {
        throw fail(400, 'INVALID_DATE_RANGE', 'Dashboard dates cannot be in the future.');
      }
      if (fromDate && toDate && fromDate > toDate) {
        throw fail(400, 'INVALID_DATE_RANGE', 'The start date must be on or before the end date.');
      }
      const settingResult = await pool.query(
        `SELECT setting_value FROM teko_runtime_settings WHERE setting_key = $1`,
        [DASHBOARD_ANALYTICS_SETTING_KEY],
      );
      const settings = dashboardSettingsFromValue(settingResult.rows[0]?.setting_value);
      const requestedStart = fromDate ? new Date(`${fromDate}T00:00:00.000Z`) : null;
      const resetStart = settings.resetAt ? new Date(settings.resetAt) : null;
      const rangeStart = resetStart && (!requestedStart || resetStart > requestedStart) ? resetStart : requestedStart;
      const rangeEnd = toDate ? new Date(`${toDate}T00:00:00.000Z`) : null;
      if (rangeEnd) rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 1);
      const rangeStartIso = rangeStart?.toISOString() || null;
      const rangeEndIso = rangeEnd?.toISOString() || null;
      const rangeLengthDays = requestedStart
        ? Math.ceil(((rangeEnd || new Date(`${today}T00:00:00.000Z`)).getTime() - requestedStart.getTime()) / 86400000)
        : null;
      const grain = rangeLengthDays !== null && rangeLengthDays <= 180 ? 'day' : 'month';
      const [totals, series, recent, balances] = await Promise.all([
        pool.query(
          `SELECT
             (SELECT count(*)::int FROM teko_users u
               WHERE u.role IN ('Client', 'Vendeur')
                 AND ($1::timestamptz IS NULL OR u.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR u.created_at < $2)) AS users,
             (SELECT count(*)::int FROM teko_users u
               WHERE u.role = 'Vendeur'
                 AND ($1::timestamptz IS NULL OR u.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR u.created_at < $2)) AS sellers,
             (SELECT count(DISTINCT l.user_id)::int FROM teko_device_user_links l
                JOIN teko_users u ON u.id = l.user_id
               WHERE u.role IN ('Client', 'Vendeur')
                 AND ($1::timestamptz IS NULL OR l.last_seen_at >= $1)
                 AND ($2::timestamptz IS NULL OR l.last_seen_at < $2)) AS active_users,
             (SELECT count(DISTINCT o.buyer_id)::int FROM teko_orders o
               WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                 AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS paying_buyers,
             (SELECT count(*)::int FROM teko_shops s
               WHERE s.status = 'published' AND s.visibility = 'public'
                 AND ($1::timestamptz IS NULL OR s.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR s.created_at < $2)) AS published_shops,
             (SELECT count(DISTINCT oi.seller_id)::int
                FROM teko_order_items oi
                JOIN teko_orders o ON o.id = oi.order_id
                JOIN teko_shops s ON s.id = oi.shop_id
               WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                 AND s.status = 'published' AND s.visibility = 'public'
                 AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS active_sellers,
             (SELECT count(*)::int FROM teko_shops s
               WHERE ($1::timestamptz IS NULL OR s.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR s.created_at < $2)) AS shops,
             (SELECT count(*)::int FROM teko_products p
               WHERE ($1::timestamptz IS NULL OR p.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR p.created_at < $2)) AS products,
             (SELECT count(*)::int FROM teko_orders o
               WHERE ($1::timestamptz IS NULL OR o.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS orders,
             (SELECT count(*)::int FROM teko_orders WHERE status = 'Commande reçue') AS pending_orders,
             (SELECT count(*)::int FROM teko_orders WHERE status = 'Livrée' AND received_confirmed_at IS NOT NULL
                AND ($1::timestamptz IS NULL OR received_confirmed_at >= $1)
                AND ($2::timestamptz IS NULL OR received_confirmed_at < $2)) AS completed_orders,
             (SELECT count(*)::int FROM teko_orders o WHERE o.status = 'Annulée'
                AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS cancelled_orders,
             (SELECT COALESCE(sum(o.total), 0)::numeric FROM teko_orders o
               WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                 AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS payments_received_xof,
             (SELECT COALESCE(sum(w.payout_amount), 0)::numeric FROM teko_withdrawals w
               WHERE w.status = 'completed'
                 AND ($1::timestamptz IS NULL OR w.updated_at >= $1)
                 AND ($2::timestamptz IS NULL OR w.updated_at < $2)) AS completed_withdrawals_xof,
             (SELECT COALESCE(sum(o.protection_fee), 0)::numeric FROM teko_orders o
               WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                 AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS buyer_protection_fees_xof,
             (SELECT COALESCE(sum(GREATEST(gross.order_gross - ledger.amount_xof, 0)), 0)::numeric
                FROM teko_seller_balance_ledger ledger
                JOIN (
                  SELECT i.order_id, i.seller_id, i.shop_id,
                         sum(i.quantity * i.unit_price)::numeric AS order_gross
                    FROM teko_order_items i
                   GROUP BY i.order_id, i.seller_id, i.shop_id
                ) gross
                  ON gross.order_id = ledger.source_id
                 AND gross.seller_id = ledger.seller_id
                 AND gross.shop_id = ledger.shop_id
                JOIN teko_orders o ON o.id = ledger.source_id
               WHERE ledger.source_type = 'order_credit'
                 AND o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                 AND ($1::timestamptz IS NULL OR ledger.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR ledger.created_at < $2)) AS seller_collection_fees_xof,
             (SELECT COALESCE(sum(w.fee_amount), 0)::numeric FROM teko_withdrawals w
               WHERE w.status = 'completed'
                 AND ($1::timestamptz IS NULL OR w.updated_at >= $1)
                 AND ($2::timestamptz IS NULL OR w.updated_at < $2)) AS seller_withdrawal_fees_xof,
             (SELECT COALESCE(sum(o.total), 0)::numeric FROM teko_orders o
               WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                 AND o.payment_method IS DISTINCT FROM 'cash'
                 AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                 AND ($2::timestamptz IS NULL OR o.created_at < $2)) * $3::numeric / 100
             +
             (SELECT COALESCE(sum(w.payout_amount), 0)::numeric FROM teko_withdrawals w
               WHERE w.status = 'completed'
                 AND ($1::timestamptz IS NULL OR w.updated_at >= $1)
                 AND ($2::timestamptz IS NULL OR w.updated_at < $2)) * $4::numeric / 100
             AS estimated_provider_fees_xof,
             (SELECT count(*)::int FROM teko_orders WHERE refund_status IN ('manual_pending', 'payout_pending', 'pending_review')) AS pending_refunds,
             (SELECT count(*)::int FROM teko_orders WHERE payment_status IN ('pending', 'pending_manual_review')) AS pending_payments,
             (SELECT count(*)::int FROM teko_seller_kyc_submissions WHERE status = 'pending') AS pending_kyc,
             (SELECT count(*)::int FROM teko_order_reports WHERE status = 'pending') AS pending_reports,
             (SELECT count(*)::int FROM teko_withdrawals WHERE status IN ('requested', 'processing')) AS pending_withdrawals,
             (SELECT count(*)::int FROM teko_seller_certification_subscriptions WHERE status = 'active' AND expires_at > now()) AS active_certifications`,
          [rangeStartIso, rangeEndIso, settings.paymentProviderFeePercent, settings.withdrawalProviderFeePercent],
        ),
        pool.query(
          `WITH bounds AS (
             SELECT date_trunc($3, COALESCE(
                      $1::timestamptz,
                      (SELECT min(activity_at) FROM (
                         SELECT created_at AS activity_at FROM teko_orders
                         UNION ALL SELECT created_at FROM teko_users WHERE role IN ('Client', 'Vendeur')
                         UNION ALL SELECT updated_at FROM teko_withdrawals WHERE status = 'completed'
                       ) activity_dates),
                      now()
                    )) AS start_at,
                    date_trunc($3, COALESCE($2::timestamptz - interval '1 microsecond', now())) AS end_at
           ),
           buckets AS (
             SELECT generate_series(
                      start_at,
                      end_at,
                      CASE WHEN $3 = 'month' THEN interval '1 month' ELSE interval '1 day' END
                    ) AS bucket
               FROM bounds
              WHERE start_at <= end_at
           )
           SELECT to_char(b.bucket, 'YYYY-MM-DD') AS date,
                  (SELECT count(*)::int FROM teko_orders o
                    WHERE date_trunc($3, o.created_at) = b.bucket
                      AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                      AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS orders,
                  (SELECT COALESCE(sum(o.total), 0)::numeric FROM teko_orders o
                    WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                      AND date_trunc($3, o.created_at) = b.bucket
                      AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                      AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS gross_xof,
                  (SELECT count(*)::int FROM teko_users u
                    WHERE u.role IN ('Client', 'Vendeur')
                      AND date_trunc($3, u.created_at) = b.bucket
                      AND ($1::timestamptz IS NULL OR u.created_at >= $1)
                      AND ($2::timestamptz IS NULL OR u.created_at < $2)) AS registrations,
                  (SELECT count(DISTINCT oi.seller_id)::int FROM teko_orders o
                     JOIN teko_order_items oi ON oi.order_id = o.id
                     JOIN teko_shops s ON s.id = oi.shop_id
                    WHERE o.payment_status = 'paid' AND o.refund_status IS DISTINCT FROM 'completed'
                      AND s.status = 'published' AND s.visibility = 'public'
                      AND date_trunc($3, o.created_at) = b.bucket
                      AND ($1::timestamptz IS NULL OR o.created_at >= $1)
                      AND ($2::timestamptz IS NULL OR o.created_at < $2)) AS active_sellers
             FROM buckets b
            ORDER BY b.bucket`,
          [rangeStartIso, rangeEndIso, grain],
        ),
        auditRows(8),
        loadPlatformBalances(pool),
      ]);
      const row = totals.rows[0] || {};
      const grossCommissionsXof = (Number(row.buyer_protection_fees_xof) || 0)
        + (Number(row.seller_collection_fees_xof) || 0)
        + (Number(row.seller_withdrawal_fees_xof) || 0);
      const estimatedProviderFeesXof = Number(row.estimated_provider_fees_xof) || 0;
      return sendJson(res, 200, {
        range: { fromDate, toDate, resetAt: settings.resetAt },
        commissionSettings: {
          paymentProviderFeePercent: settings.paymentProviderFeePercent,
          withdrawalProviderFeePercent: settings.withdrawalProviderFeePercent,
        },
        totals: {
          users: Number(row.users) || 0,
          sellers: Number(row.sellers) || 0,
          activeUsers: Number(row.active_users) || 0,
          payingBuyers: Number(row.paying_buyers) || 0,
          publishedShops: Number(row.published_shops) || 0,
          activeSellers: Number(row.active_sellers) || 0,
          shops: Number(row.shops) || 0,
          products: Number(row.products) || 0,
          orders: Number(row.orders) || 0,
          pendingOrders: Number(row.pending_orders) || 0,
          completedOrders: Number(row.completed_orders) || 0,
          cancelledOrders: Number(row.cancelled_orders) || 0,
          paymentsReceivedXof: Number(row.payments_received_xof) || 0,
          completedWithdrawalsXof: Number(row.completed_withdrawals_xof) || 0,
          buyerProtectionFeesXof: Number(row.buyer_protection_fees_xof) || 0,
          sellerCollectionFeesXof: Number(row.seller_collection_fees_xof) || 0,
          sellerWithdrawalFeesXof: Number(row.seller_withdrawal_fees_xof) || 0,
          grossCommissionsXof,
          estimatedProviderFeesXof,
          netCommissionsXof: grossCommissionsXof - estimatedProviderFeesXof,
          sellerTotalBalanceXof: balances.sellerTotalBalanceXof,
          totalCoinsAcrossAccounts: balances.totalCoinsAcrossAccounts,
          pendingRefunds: Number(row.pending_refunds) || 0,
          pendingPayments: Number(row.pending_payments) || 0,
          pendingKyc: Number(row.pending_kyc) || 0,
          pendingReports: Number(row.pending_reports) || 0,
          pendingWithdrawals: Number(row.pending_withdrawals) || 0,
          activeCertifications: Number(row.active_certifications) || 0,
        },
        series: series.rows.map((point) => ({
          date: point.date,
          orders: Number(point.orders) || 0,
          grossXof: Number(point.gross_xof) || 0,
          registrations: Number(point.registrations) || 0,
          activeSellers: Number(point.active_sellers) || 0,
        })),
        recentActivity: recent.map((event) => ({
          id: event.id, actorName: event.actor_name, actorEmail: event.actor_email,
          ipAddress: event.ip_address, city: event.city, country: event.country, userAgent: event.user_agent,
          eventType: event.event_type, entityType: event.entity_type, entityId: event.entity_id,
          data: event.data || {}, createdAt: event.created_at,
        })),
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/finance/transactions') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const type = String(url.searchParams.get('type') || 'all');
      const supportedTypes = ['all', 'orders', 'payments', 'refunds', 'seller_balance', 'withdrawals', 'referrals', 'certifications', 'withdrawal_accounts'];
      if (!supportedTypes.includes(type)) throw fail(400, 'INVALID_FINANCE_TYPE', 'Choose a supported financial record type.');
      const search = options.search ? `%${options.search}%` : null;
      const selectedType = type === 'all' ? null : type;
      const result = await pool.query(
        `WITH order_sellers AS (
           SELECT i.order_id,
                  string_agg(DISTINCT seller.full_name, ', ') AS seller_names,
                  string_agg(DISTINCT seller.email, ', ') AS seller_emails,
                  string_agg(DISTINCT shop.name, ', ') AS shop_names
             FROM teko_order_items i
             JOIN teko_users seller ON seller.id = i.seller_id
             JOIN teko_shops shop ON shop.id = i.shop_id
            GROUP BY i.order_id
         ), referral_history AS (
           SELECT t.*,
                  COALESCE(sum(t.amount_xof) OVER (
                    PARTITION BY t.user_id ORDER BY t.created_at, t.id
                    ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                  ), 0)::numeric(14,2) AS balance_before,
                  sum(t.amount_xof) OVER (
                    PARTITION BY t.user_id ORDER BY t.created_at, t.id
                    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
                  )::numeric(14,2) AS balance_after
             FROM teko_referral_transactions t
         ), records AS (
           SELECT o.id::text AS id, 'orders'::text AS type,
                  COALESCE(o.order_reference, o.transaction_reference, o.id)::text AS reference,
                  buyer.id::text AS user_id, buyer.full_name::text AS user_name, buyer.email::text AS user_email,
                  NULL::text AS shop_id,
                  COALESCE(os.seller_names, '')::text AS counterparty_name,
                  COALESCE(os.shop_names, '')::text AS shop_name,
                  o.total::numeric(14,2) AS amount_xof, o.payment_status::text AS status,
                  NULL::text AS balance_scope, NULL::numeric(14,2) AS balance_before_xof,
                  NULL::numeric(14,2) AS balance_after_xof,
                  audit.actor_name_snapshot::text AS actor_name, audit.ip_address::text,
                  audit.city::text, audit.country::text, o.created_at AS occurred_at,
                  COALESCE(o.refund_status, '')::text AS note,
                  concat_ws(' ', buyer.phone, os.seller_emails)::text AS search_text
             FROM teko_orders o
             JOIN teko_users buyer ON buyer.id = o.buyer_id
             LEFT JOIN order_sellers os ON os.order_id = o.id
             LEFT JOIN LATERAL (
               SELECT a.actor_name_snapshot, a.ip_address, a.city, a.country
                 FROM teko_audit_events a
                WHERE a.entity_id = o.id AND a.entity_type IN ('order', 'payment')
                ORDER BY a.created_at DESC LIMIT 1
             ) audit ON true
           UNION ALL
           SELECT e.id, CASE WHEN e.event_type = 'refund' THEN 'refunds' ELSE 'payments' END,
                  COALESCE(CASE WHEN e.event_type = 'refund' THEN o.refund_reference ELSE o.payment_reference END,
                           o.transaction_reference, o.order_reference, o.id),
                  buyer.id, buyer.full_name, buyer.email, NULL::text, COALESCE(os.seller_names, ''),
                  COALESCE(os.shop_names, ''), o.total::numeric(14,2), e.next_status,
                  NULL::text, NULL::numeric(14,2), NULL::numeric(14,2),
                  COALESCE(actor.full_name, audit.actor_name_snapshot), COALESCE(audit.ip_address, NULL),
                  audit.city, audit.country, e.created_at, COALESCE(e.note, e.previous_status, ''),
                  concat_ws(' ', buyer.phone, os.seller_emails)
             FROM teko_payment_events e
             JOIN teko_orders o ON o.id = e.order_id
             JOIN teko_users buyer ON buyer.id = o.buyer_id
             LEFT JOIN order_sellers os ON os.order_id = o.id
             LEFT JOIN teko_users actor ON actor.id = e.actor_user_id
             LEFT JOIN LATERAL (
               SELECT a.actor_name_snapshot, a.ip_address, a.city, a.country
                 FROM teko_audit_events a
                WHERE a.entity_id = e.id OR (a.entity_id = o.id AND a.entity_type IN ('order', 'payment'))
                ORDER BY a.created_at DESC LIMIT 1
             ) audit ON true
           UNION ALL
           SELECT l.id, 'seller_balance', l.source_type, seller.id, seller.full_name, seller.email, shop.id,
                  seller.full_name, shop.name, l.amount_xof, l.source_type, 'seller_wallet',
                  l.balance_before_xof, l.balance_after_xof, l.actor_name, l.ip_address,
                   l.city, l.country, l.created_at, l.reason, concat_ws(' ', seller.email, seller.phone)
             FROM teko_seller_balance_ledger l
             JOIN teko_users seller ON seller.id = l.seller_id
             JOIN teko_shops shop ON shop.id = l.shop_id
             WHERE l.source_type IN ('order_credit', 'order_refund', 'withdrawal_release', 'admin_adjustment')
           UNION ALL
           SELECT w.id, 'withdrawals',
                  COALESCE(w.id, ''), seller.id, seller.full_name, seller.email, shop.id, seller.full_name, shop.name,
                  -w.amount, w.status, 'seller_wallet', ledger.balance_before_xof, ledger.balance_after_xof,
                  COALESCE(audit.actor_name_snapshot, ledger.actor_name, seller.full_name),
                  COALESCE(audit.ip_address, ledger.ip_address), COALESCE(audit.city, ledger.city),
                  COALESCE(audit.country, ledger.country), w.created_at,
                  concat_ws(' · ', w.operator_id_snapshot, w.owner_name_snapshot,
                    CASE WHEN length(w.phone_snapshot) >= 4
                      THEN left(w.phone_snapshot, 2) || repeat('*', greatest(length(w.phone_snapshot) - 4, 1)) || right(w.phone_snapshot, 2)
                       ELSE '****' END), concat_ws(' ', seller.email, seller.phone)
             FROM teko_withdrawals w
             JOIN teko_users seller ON seller.id = w.owner_id
             JOIN teko_shops shop ON shop.id = w.shop_id
             LEFT JOIN teko_seller_balance_ledger ledger
               ON ledger.source_type = 'withdrawal_reserve' AND ledger.source_id = w.id
              AND ledger.seller_id = w.owner_id AND ledger.shop_id = w.shop_id
             LEFT JOIN LATERAL (
               SELECT a.actor_name_snapshot, a.ip_address, a.city, a.country
                 FROM teko_audit_events a
                WHERE a.entity_type = 'withdrawal' AND a.entity_id = w.id
                ORDER BY a.created_at DESC LIMIT 1
             ) audit ON true
           UNION ALL
           SELECT t.id, 'referrals', t.id, member.id, member.full_name, member.email, NULL::text,
                  member.full_name, '', t.amount_xof, t.status, 'referral_commission',
                  t.balance_before, t.balance_after, NULL::text, NULL::text, NULL::text, NULL::text,
                   t.created_at, t.type, concat_ws(' ', member.email, member.phone)
             FROM referral_history t
             JOIN teko_users member ON member.id = t.user_id
           UNION ALL
           SELECT c.id, 'certifications', c.payment_reference, owner.id, owner.full_name, owner.email, shop.id,
                  owner.full_name, shop.name, c.amount_xof, c.payment_status, NULL::text,
                  NULL::numeric(14,2), NULL::numeric(14,2), audit.actor_name_snapshot,
                  audit.ip_address, audit.city, audit.country, c.created_at,
                   concat_ws(' · ', c.status, c.payment_method, c.provider_reference), concat_ws(' ', owner.email, owner.phone)
             FROM teko_seller_certification_subscriptions c
             JOIN teko_users owner ON owner.id = c.owner_id
             JOIN teko_shops shop ON shop.id = c.shop_id
             LEFT JOIN LATERAL (
               SELECT a.actor_name_snapshot, a.ip_address, a.city, a.country
                 FROM teko_audit_events a
                WHERE a.entity_id = c.id AND a.entity_type = 'certification_subscription'
                ORDER BY a.created_at DESC LIMIT 1
             ) audit ON true
           UNION ALL
           SELECT a.id, 'withdrawal_accounts', a.entity_id,
                  owner.id, owner.full_name, owner.email, shop.id, owner.full_name, shop.name,
                  NULL::numeric(14,2), a.event_type, NULL::text, NULL::numeric(14,2), NULL::numeric(14,2),
                  COALESCE(a.actor_name_snapshot, admin.full_name), a.ip_address, a.city, a.country,
                  a.created_at, concat_ws(' · ', a.data->>'operatorId', a.data->>'ownerName',
                   a.data->>'maskedPhone', a.data->>'reason'), concat_ws(' ', owner.email, owner.phone)
             FROM teko_audit_events a
             JOIN teko_users admin ON admin.id = a.actor_user_id
             JOIN teko_users owner ON owner.id = a.data->>'ownerId'
             JOIN teko_shops shop ON shop.id = a.data->>'shopId'
            WHERE a.event_type IN ('withdrawal_account_added', 'withdrawal_account_updated')
         ), filtered AS (
           SELECT * FROM records
            WHERE ($1::text IS NULL OR concat_ws(' ', id, reference, user_id, user_name, user_email, shop_id,
                     counterparty_name, shop_name, status, note, actor_name, ip_address, city, country, search_text) ILIKE $1)
              AND ($2::text IS NULL OR type = $2)
         )
         SELECT filtered.*, count(*) OVER()::int AS total
           FROM filtered
          ORDER BY occurred_at DESC, id DESC
          LIMIT $3 OFFSET $4`,
        [search, selectedType, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = result.rows.map((row) => ({
        id: row.id, type: row.type, reference: row.reference,
        userId: row.user_id, userName: row.user_name, userEmail: row.user_email, shopId: row.shop_id,
        counterpartyName: row.counterparty_name, shopName: row.shop_name,
        amountXof: row.amount_xof === null ? null : Number(row.amount_xof),
        status: row.status, balanceScope: row.balance_scope,
        balanceBeforeXof: row.balance_before_xof === null ? null : Number(row.balance_before_xof),
        balanceAfterXof: row.balance_after_xof === null ? null : Number(row.balance_after_xof),
        actorName: row.actor_name, ipAddress: row.ip_address, city: row.city, country: row.country,
        occurredAt: row.occurred_at, note: row.note,
      }));
      return sendJson(res, 200, pagedResponse(items, result.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/finance/withdrawal-accounts') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length}
          OR s.name ILIKE $${params.length} OR a.phone ILIKE $${params.length} OR a.operator_id ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_withdrawal_accounts a
           JOIN teko_users u ON u.id = a.owner_id JOIN teko_shops s ON s.id = a.shop_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT a.id, a.owner_id, u.full_name AS owner_name, u.email, a.shop_id, s.name AS shop_name,
                a.operator_id, a.owner_name AS account_owner_name, a.phone,
                a.created_at, a.updated_at
           FROM teko_withdrawal_accounts a
           JOIN teko_users u ON u.id = a.owner_id JOIN teko_shops s ON s.id = a.shop_id ${where}
          ORDER BY a.updated_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      return sendJson(res, 200, pagedResponse(rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, ownerName: row.owner_name, ownerEmail: row.email,
        shopId: row.shop_id, shopName: row.shop_name, accountOwnerName: row.account_owner_name,
        operator: row.operator_id, maskedPhone: maskPhone(row.phone),
        createdAt: row.created_at, updatedAt: row.updated_at,
      })), count.rows[0]?.total, options));
    }

    if (req.method === 'POST' && route === '/v1/admin/finance/withdrawal-accounts') {
      ensureAdmin(user, 'finance.manage');
      const body = await readJson(req);
      const accountId = String(body.accountId || '').trim();
      const ownerId = String(body.ownerId || '').trim();
      const shopId = String(body.shopId || '').trim();
      const operatorId = String(body.operatorId || '');
      const ownerName = String(body.ownerName || '').trim().slice(0, 120);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const phoneDigits = phone.replace(/\D/g, '');
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (!ownerId || !shopId || !['mixx', 'moov'].includes(operatorId)) throw fail(400, 'INVALID_WITHDRAWAL_ACCOUNT', 'Select a seller, shop, and supported mobile money operator.');
      if (ownerName.length < 2 || phoneDigits.length < 8 || phoneDigits.length > 15) throw fail(400, 'INVALID_WITHDRAWAL_ACCOUNT', 'Enter a holder name and valid mobile money number.');
      if (reason.length < 5) throw fail(400, 'FINANCE_REASON_REQUIRED', 'Add a reason of at least five characters.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = await client.query(
          `SELECT id, full_name, email FROM teko_users WHERE id = $1 AND role IN ('Vendeur', 'Admin') FOR SHARE`,
          [ownerId],
        );
        if (!owner.rowCount) throw fail(404, 'SELLER_NOT_FOUND', 'The selected seller was not found.');
        const shop = await client.query(
          'SELECT id, name FROM teko_shops WHERE id = $1 AND owner_id = $2 FOR UPDATE',
          [shopId, ownerId],
        );
        if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'The selected shop does not belong to this seller.');
        const existing = accountId
          ? await client.query(
            'SELECT id, owner_id, shop_id, operator_id, owner_name, phone FROM teko_withdrawal_accounts WHERE id = $1 FOR UPDATE',
            [accountId],
          )
          : await client.query(
            'SELECT id, owner_id, shop_id, operator_id, owner_name, phone FROM teko_withdrawal_accounts WHERE shop_id = $1 AND operator_id = $2 FOR UPDATE',
            [shopId, operatorId],
          );
        if (existing.rowCount && (existing.rows[0].owner_id !== ownerId || existing.rows[0].shop_id !== shopId)) {
          throw fail(409, 'WITHDRAWAL_ACCOUNT_OWNER_MISMATCH', 'This payout account belongs to another seller or shop.');
        }
        const old = existing.rows[0] || null;
        const id = old?.id || `withdrawal-account-${randomUUID()}`;
        const saved = old
          ? await client.query(
            `UPDATE teko_withdrawal_accounts
                SET operator_id = $2, owner_name = $3, phone = $4, updated_at = now()
              WHERE id = $1
              RETURNING id, owner_id, shop_id, operator_id, owner_name, phone, created_at, updated_at`,
            [id, operatorId, ownerName, phone],
          )
          : await client.query(
            `INSERT INTO teko_withdrawal_accounts (id, owner_id, shop_id, operator_id, owner_name, phone)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, owner_id, shop_id, operator_id, owner_name, phone, created_at, updated_at`,
            [id, ownerId, shopId, operatorId, ownerName, phone],
          );
        const maskedOld = old ? maskPhone(old.phone) : null;
        const maskedNew = maskPhone(phone);
        const action = old ? 'withdrawal_account_updated' : 'withdrawal_account_added';
        await writeAdminAudit(client, user.id, action, 'withdrawal_account', id, {
          ownerId, ownerName, shopId, shopName: shop.rows[0].name, operatorId,
          maskedOldPhone: maskedOld, maskedPhone: maskedNew, reason,
        });
        await recordSecurityEvent(client, req, {
          eventType: `admin.${action}`,
          severity: 'medium',
          actorUserId: user.id,
          actorName: user.full_name,
          targetUserId: ownerId,
          data: { shopId, operatorId, maskedPhone: maskedNew, reason },
        });
        await client.query('COMMIT');
        const row = saved.rows[0];
        return sendJson(res, old ? 200 : 201, {
          account: {
            id: row.id, ownerId: row.owner_id, ownerName: owner.rows[0].full_name,
            ownerEmail: owner.rows[0].email, shopId: row.shop_id, shopName: shop.rows[0].name,
            operator: row.operator_id, accountOwnerName: row.owner_name,
            maskedPhone: maskPhone(row.phone), createdAt: row.created_at, updatedAt: row.updated_at,
          },
        });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (error.code === '23505') throw fail(409, 'WITHDRAWAL_ACCOUNT_CONFLICT', 'An account already exists for this operator and shop.');
        throw error;
      } finally {
        client.release();
      }
    }

    const sellerBalanceAdjustmentMatch = route.match(/^\/v1\/admin\/finance\/sellers\/([A-Za-z0-9_-]{1,100})\/adjustments$/);
    if (req.method === 'POST' && sellerBalanceAdjustmentMatch) {
      ensureAdmin(user, 'finance.manage');
      const body = await readJson(req);
      await verifyAdminTurnstile(body.turnstileToken, 'admin_wallet_adjustment');
      const shopId = String(body.shopId || '').trim();
      const amountXof = Number(body.amountXof);
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (!Number.isSafeInteger(amountXof) || amountXof === 0 || Math.abs(amountXof) > 1_000_000_000) {
        throw fail(400, 'INVALID_BALANCE_ADJUSTMENT', 'Enter a non-zero whole-number adjustment within the supported limit.');
      }
      if (reason.length < 5) throw fail(400, 'FINANCE_REASON_REQUIRED', 'Add a reason of at least five characters.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const seller = await client.query(
          `SELECT id, full_name FROM teko_users WHERE id = $1 AND role IN ('Vendeur', 'Admin') FOR SHARE`,
          [sellerBalanceAdjustmentMatch[1]],
        );
        if (!seller.rowCount) throw fail(404, 'SELLER_NOT_FOUND', 'The selected seller was not found.');
        const shop = await client.query(
          'SELECT id, name FROM teko_shops WHERE id = $1 AND owner_id = $2 FOR UPDATE',
          [shopId, seller.rows[0].id],
        );
        if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'The selected shop does not belong to this seller.');
        const balance = await client.query(
          `SELECT COALESCE(sum(amount_xof), 0)::numeric AS value
             FROM teko_seller_balance_ledger WHERE seller_id = $1 AND shop_id = $2`,
          [seller.rows[0].id, shopId],
        );
        const balanceBefore = Number(balance.rows[0].value);
        const balanceAfter = balanceBefore + amountXof;
        if (amountXof < 0 && balanceAfter < 0) throw fail(409, 'NEGATIVE_SELLER_BALANCE', 'This debit cannot make the seller balance negative.');
        const id = `ledger-${randomUUID()}`;
        const requestContext = getClientContext(req);
        await client.query(
          `INSERT INTO teko_seller_balance_ledger
             (id, seller_id, shop_id, source_type, source_id, amount_xof,
              balance_before_xof, balance_after_xof, reason, actor_user_id,
              actor_name, ip_address, city, country, user_agent)
           VALUES ($1, $2, $3, 'admin_adjustment', $4, $5, $6, $7, $8,
                   $9, $10, $11, $12, $13, $14)`,
          [
            id, seller.rows[0].id, shopId, id, amountXof, balanceBefore,
            balanceAfter, reason, user.id, user.full_name, requestContext.ipAddress,
            requestContext.city, requestContext.country, requestContext.userAgent,
          ],
        );
        await writeAdminAudit(client, user.id, 'seller_balance_adjusted', 'seller_balance', id, {
          sellerId: seller.rows[0].id, sellerName: seller.rows[0].full_name,
          shopId, shopName: shop.rows[0].name, amountXof,
          balanceBeforeXof: balanceBefore, balanceAfterXof: balanceAfter, reason,
        });
        await recordSecurityEvent(client, req, {
          eventType: 'admin.seller_balance_adjusted',
          severity: 'high',
          actorUserId: user.id,
          actorName: user.full_name,
          targetUserId: seller.rows[0].id,
          data: { shopId, amountXof, balanceBeforeXof: balanceBefore, balanceAfterXof: balanceAfter, reason },
        });
        await client.query('COMMIT');
        return sendJson(res, 200, {
          id, sellerId: seller.rows[0].id, shopId, amountXof,
          balanceBeforeXof: balanceBefore, balanceAfterXof: balanceAfter,
        });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/notifications/audience-count') {
      ensureAdmin(user, 'users.write');
      const audience = String(url.searchParams.get('audience') || '');
      const popup = url.searchParams.get('popup') !== 'false';
      return sendJson(res, 200, await countPushBroadcastAudience(pool, { audience, popup }));
    }

    if (req.method === 'POST' && route === '/v1/admin/notifications/broadcast') {
      ensureAdmin(user, 'users.write');
      const body = await readJson(req);
      const title = String(body.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      const message = String(body.body || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      const allowedAudiences = [
        'all', 'Client', 'Vendeur', 'kyc_unverified', 'kyc_verified', 'ads_none',
        'app_outdated', 'app_outdated_android', 'app_outdated_ios',
      ];
      const audience = String(body.audience || 'all');
      if (!allowedAudiences.includes(audience)) {
        throw fail(400, 'INVALID_BROADCAST_AUDIENCE', 'Choisissez un public valide pour cette notification.');
      }
      if (title.length < 3 || title.length > 100) {
        throw fail(400, 'INVALID_BROADCAST_TITLE', 'Le titre doit contenir entre 3 et 100 caractères.');
      }
      if (message.length < 3 || message.length > 400) {
        throw fail(400, 'INVALID_BROADCAST_BODY', 'Le message doit contenir entre 3 et 400 caractères.');
      }
      let popup = null;
      if (body.popup !== undefined) {
        popup = normalizeAdminNotificationPopupInput(body.popup, audience, fail);
      }
      const broadcastData = popup ? { popup } : {};
      const jobId = enqueuePushBroadcast(
        pool,
        { audience, title, body: message, data: broadcastData },
        async ({ jobId: completedJobId, result, error }) => {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            await writeAdminAudit(
              client,
              user.id,
              'admin_push_broadcast_completed',
              'notification',
              completedJobId,
              error
                ? { audience, title, popup: Boolean(popup), status: 'failed', errorCode: error.code || 'PUSH_BROADCAST_FAILED' }
                : { audience, title, popup: Boolean(popup), status: 'completed', ...result },
            );
            await client.query('COMMIT');
          } catch (auditError) {
            await client.query('ROLLBACK').catch(() => {});
            throw auditError;
          } finally {
            client.release();
          }
        },
      );
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAdminAudit(client, user.id, 'admin_push_broadcast', 'notification', jobId, {
          audience,
          title,
          popup: popup ? { imageKey: popup.imageKey, buttonTarget: popup.buttonTarget || null } : null,
          status: 'queued',
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        cancelPushBroadcast(jobId);
        throw error;
      } finally {
        client.release();
      }
      startPushBroadcast(jobId);
      return sendJson(res, 202, { ok: true, status: 'queued', audience, jobId });
    }

    const broadcastStatusMatch = route.match(/^\/v1\/admin\/notifications\/broadcast\/([0-9a-f-]{36})$/i);
    if (req.method === 'GET' && broadcastStatusMatch) {
      ensureAdmin(user, 'users.write');
      const jobId = broadcastStatusMatch[1];
      const auditRows = await pool.query(
        `SELECT event_type, data, created_at
           FROM teko_audit_events
          WHERE actor_user_id = $1
            AND entity_type = 'notification'
            AND entity_id = $2
            AND event_type IN ('admin_push_broadcast', 'admin_push_broadcast_completed')
          ORDER BY created_at ASC`,
        [user.id, jobId],
      );
      const queuedEvent = auditRows.rows.find((row) => row.event_type === 'admin_push_broadcast');
      if (!queuedEvent) throw fail(404, 'PUSH_BROADCAST_NOT_FOUND', 'Cette diffusion est introuvable.');
      const completedEvent = auditRows.rows.find((row) => row.event_type === 'admin_push_broadcast_completed');
      const queuedData = queuedEvent.data && typeof queuedEvent.data === 'object' ? queuedEvent.data : {};
      const completedData = completedEvent?.data && typeof completedEvent.data === 'object' ? completedEvent.data : {};
      const isComplete = Boolean(completedEvent);
      const optionalCount = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : null;
      const pushErrors = Array.isArray(completedData.pushErrors)
        ? completedData.pushErrors
          .filter((item) => item && typeof item.code === 'string')
          .map((item) => ({ code: item.code.slice(0, 100), count: optionalCount(item.count) || 0 }))
        : [];
      return sendJson(res, 200, {
        jobId,
        audience: queuedData.audience,
        status: isComplete ? (completedData.status === 'failed' ? 'failed' : 'completed') : 'queued',
        recipients: isComplete ? optionalCount(completedData.recipients) : null,
        targetedTokens: isComplete ? optionalCount(completedData.targetedTokens) : null,
        accepted: isComplete ? optionalCount(completedData.accepted) : null,
        failed: isComplete ? optionalCount(completedData.failed) : null,
        pushErrors,
        errorCode: isComplete && typeof completedData.errorCode === 'string'
          ? completedData.errorCode.slice(0, 100)
          : null,
        queuedAt: queuedEvent.created_at,
        completedAt: completedEvent?.created_at || null,
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/notifications') {
      ensureAdmin(user, 'dashboard.read');
      const options = adminListOptions(url);
      if (options.readStatus && !['all', 'unread', 'read'].includes(options.readStatus)) {
        throw fail(400, 'INVALID_NOTIFICATION_FILTER', 'Choose unread, read or all notifications.');
      }
      const params = [];
      let where = 'WHERE true';
      if (options.readStatus === 'unread') where += ' AND n.read_at IS NULL';
      if (options.readStatus === 'read') where += ' AND n.read_at IS NOT NULL';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (n.title ILIKE $${params.length} OR n.body ILIKE $${params.length} OR n.category ILIKE $${params.length} OR COALESCE(n.entity_id, '') ILIKE $${params.length})`;
      }
      const count = await pool.query(`SELECT count(*)::int AS total FROM teko_admin_notifications n ${where}`, params);
      const rows = await pool.query(
        `SELECT n.id, n.category, n.title, n.body, n.entity_type, n.entity_id, n.data, n.read_at, n.created_at
           FROM teko_admin_notifications n ${where}
          ORDER BY n.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, category: row.category, title: row.title, body: row.body,
        entityType: row.entity_type, entityId: row.entity_id, data: row.data || {},
        readAt: row.read_at, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const notificationReadMatch = route.match(/^\/v1\/admin\/notifications\/([A-Za-z0-9_-]{1,100})\/read$/);
    if (req.method === 'POST' && notificationReadMatch) {
      ensureAdmin(user, 'dashboard.read');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await client.query(
          `UPDATE teko_admin_notifications SET read_at = COALESCE(read_at, now())
            WHERE id = $1 RETURNING id, read_at`,
          [notificationReadMatch[1]],
        );
        if (!result.rowCount) throw fail(404, 'ADMIN_NOTIFICATION_NOT_FOUND', 'Administrator notification not found.');
        await writeAdminAudit(client, user.id, 'admin_notification_read', 'admin_notification', result.rows[0].id, {});
        await client.query('COMMIT');
        return sendJson(res, 200, { ok: true });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/referral-wallets') {
      ensureAdmin(user, 'referral_wallets.manage');
      const options = adminListOptions(url);
      const params = [];
      let where = "u.role IN ('Client', 'Vendeur')";
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (u.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(u.phone, '') ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_users u WHERE ${where}`,
        params,
      );
      const result = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.role, u.created_at,
                GREATEST(0, COALESCE(wallet.coins_balance, 0)) AS coins_balance,
                GREATEST(0, COALESCE(wallet.xof_balance, 0)) AS xof_balance
           FROM teko_users u
           LEFT JOIN LATERAL (
             SELECT COALESCE(sum(t.coins_delta), 0)::bigint AS coins_balance,
                    COALESCE(sum(t.amount_xof), 0)::numeric AS xof_balance
               FROM teko_referral_transactions t
              WHERE t.user_id = u.id
           ) wallet ON true
          WHERE ${where}
          ORDER BY u.created_at DESC, u.id
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = result.rows.map((row) => ({
        id: row.id,
        name: row.full_name || '',
        email: row.email || '',
        role: row.role,
        coinsBalance: Number(row.coins_balance) || 0,
        xofBalance: Number(row.xof_balance) || 0,
        createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const referralWalletMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})\/referral-wallet$/);
    if (req.method === 'PATCH' && referralWalletMatch) {
      ensureAdmin(user, 'referral_wallets.manage');
      const body = await readJson(req);
      await verifyAdminTurnstile(body.turnstileToken, 'admin_wallet_adjustment');
      const walletType = String(body.walletType || '');
      const newBalance = Number(body.newBalance);
      const note = String(body.note || '').trim().slice(0, 500);
      const maximumBalance = 1_000_000_000;
      if (!['coins', 'xof'].includes(walletType)) {
        throw fail(400, 'INVALID_REFERRAL_WALLET', 'Choose a supported referral wallet.');
      }
      if (!Number.isSafeInteger(newBalance) || newBalance < 0 || newBalance > maximumBalance) {
        throw fail(400, 'INVALID_REFERRAL_BALANCE', 'Enter a whole-number balance between 0 and 1,000,000,000.');
      }
      if (note.length < 5) {
        throw fail(400, 'INVALID_REFERRAL_WALLET_NOTE', 'Provide a reason of at least five characters.');
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query(
          'SELECT id, role FROM teko_users WHERE id = $1 FOR UPDATE',
          [referralWalletMatch[1]],
        );
        if (!account.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        if (!['Client', 'Vendeur'].includes(account.rows[0].role)) {
          throw fail(403, 'REFERRAL_WALLET_ACCOUNT_NOT_SUPPORTED', 'Only customer and seller referral wallets can be changed.');
        }

        const amountColumn = walletType === 'coins' ? 'coins_delta' : 'amount_xof';
        const balance = await client.query(
          `SELECT COALESCE(sum(${amountColumn}), 0)::numeric AS current_balance
             FROM teko_referral_transactions
            WHERE user_id = $1`,
          [referralWalletMatch[1]],
        );
        const previousBalance = Number(balance.rows[0]?.current_balance) || 0;
        const delta = Math.round((newBalance - previousBalance) * 100) / 100;
        if (delta === 0) {
          await client.query('COMMIT');
          return sendJson(res, 200, {
            userId: account.rows[0].id,
            walletType,
            previousBalance,
            newBalance,
            delta: 0,
            changed: false,
            transactionId: null,
            updatedAt: new Date().toISOString(),
          });
        }

        const transactionId = `referral-admin-adjustment-${randomUUID()}`;
        const coinsDelta = walletType === 'coins' ? delta : 0;
        const xofDelta = walletType === 'xof' ? delta : 0;
        const transaction = await client.query(
          `INSERT INTO teko_referral_transactions
             (id, user_id, type, coins_delta, amount_xof, status, data)
           VALUES ($1, $2, 'admin_adjustment', $3, $4, 'available', $5::jsonb)
           RETURNING created_at`,
          [
            transactionId,
            account.rows[0].id,
            coinsDelta,
            xofDelta,
            JSON.stringify({
              walletType,
              previousBalance,
              newBalance,
              delta,
              note,
              adjustedBy: user.id,
            }),
          ],
        );
        await writeAdminAudit(
          client,
          user.id,
          'admin.referral_wallet_adjusted',
          'referral_wallet',
          account.rows[0].id,
          { walletType, previousBalance, newBalance, delta, transactionId, note },
        );
        await client.query('COMMIT');
        return sendJson(res, 200, {
          userId: account.rows[0].id,
          walletType,
          previousBalance,
          newBalance,
          delta,
          changed: true,
          transactionId,
          updatedAt: transaction.rows[0].created_at,
        });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/user-referrals') {
      ensureAdmin(user, 'finance.read');
      const referrerId = String(url.searchParams.get('userId') || '').trim();
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(referrerId)) {
        throw fail(400, 'INVALID_REFERRAL_ACCOUNT', 'Choose a valid account to inspect.');
      }
      const options = adminListOptions(url);
      const accountResult = await pool.query(
        'SELECT id, full_name, email, role, invite_code FROM teko_users WHERE id = $1',
        [referrerId],
      );
      if (!accountResult.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');

      const search = options.search ? `%${options.search}%` : null;
      const memberWhere = `u.referred_by = $1
        AND ($2::text IS NULL OR concat_ws(' ', u.full_name, u.email, u.phone, u.role) ILIKE $2)`;
      const [summaryResult, countResult, memberResult] = await Promise.all([
        pool.query(
          `SELECT
             (SELECT count(*)::int FROM teko_users WHERE referred_by = $1) AS invited_users,
             (SELECT count(*)::int FROM teko_referral_transactions
               WHERE user_id = $1 AND type = 'reward' AND coins_delta > 0) AS rewarded_users,
             (SELECT COALESCE(sum(coins_delta), 0)::int FROM teko_referral_transactions
               WHERE user_id = $1 AND type = 'reward' AND coins_delta > 0) AS earned_reward_coins,
             GREATEST(0, (SELECT COALESCE(sum(coins_delta), 0)::int FROM teko_referral_transactions
               WHERE user_id = $1)) AS available_coins,
             (SELECT COALESCE(sum(amount_xof), 0)::numeric FROM teko_referral_transactions
               WHERE user_id = $1 AND type = 'conversion' AND amount_xof > 0) AS converted_xof,
             GREATEST(0, (SELECT COALESCE(sum(amount_xof), 0)::numeric FROM teko_referral_transactions
               WHERE user_id = $1)) AS available_xof,
             (SELECT COALESCE(sum(-amount_xof), 0)::numeric FROM teko_referral_transactions
               WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending' AND amount_xof < 0) AS pending_withdrawal_xof,
             (SELECT COALESCE(sum(-amount_xof), 0)::numeric FROM teko_referral_transactions
               WHERE user_id = $1 AND type = 'withdrawal' AND status IN ('completed', 'paid') AND amount_xof < 0) AS completed_withdrawal_xof`,
          [referrerId],
        ),
        pool.query(
          `SELECT count(*)::int AS total FROM teko_users u WHERE ${memberWhere}`,
          [referrerId, search],
        ),
        pool.query(
          `SELECT u.id, u.full_name, u.email, u.role, u.disabled_at, u.created_at,
                  COALESCE(reward.coins_delta, 0)::int AS reward_coins,
                  reward.status AS reward_status, reward.created_at AS rewarded_at,
                  reward.data->>'orderId' AS order_id
             FROM teko_users u
             LEFT JOIN LATERAL (
               SELECT t.coins_delta, t.status, t.created_at, t.data
                 FROM teko_referral_transactions t
                WHERE t.user_id = $1 AND t.type = 'reward'
                  AND t.data->>'referredUserId' = u.id
                ORDER BY t.created_at DESC LIMIT 1
             ) reward ON true
            WHERE ${memberWhere}
            ORDER BY u.created_at DESC, u.id
            LIMIT $3 OFFSET $4`,
          [referrerId, search, options.pageSize, (options.page - 1) * options.pageSize],
        ),
      ]);

      const summaryRow = summaryResult.rows[0] || {};
      const members = memberResult.rows.map((row) => ({
        id: row.id,
        name: row.full_name,
        email: row.email,
        role: row.role,
        status: row.disabled_at ? 'disabled' : 'active',
        createdAt: row.created_at,
        rewardCoins: Math.max(0, Number(row.reward_coins) || 0),
        rewardStatus: row.reward_status || null,
        rewardedAt: row.rewarded_at || null,
        orderId: row.order_id || null,
      }));
      return sendJson(res, 200, {
        account: {
          id: accountResult.rows[0].id,
          name: accountResult.rows[0].full_name,
          email: accountResult.rows[0].email,
          role: accountResult.rows[0].role,
          inviteCode: accountResult.rows[0].invite_code,
        },
        summary: {
          invitedUsers: Number(summaryRow.invited_users) || 0,
          rewardedUsers: Number(summaryRow.rewarded_users) || 0,
          earnedRewardCoins: Number(summaryRow.earned_reward_coins) || 0,
          availableCoins: Number(summaryRow.available_coins) || 0,
          convertedXof: Number(summaryRow.converted_xof) || 0,
          availableXof: Number(summaryRow.available_xof) || 0,
          pendingWithdrawalXof: Number(summaryRow.pending_withdrawal_xof) || 0,
          completedWithdrawalXof: Number(summaryRow.completed_withdrawal_xof) || 0,
        },
        team: pagedResponse(members, countResult.rows[0]?.total, options),
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/users') {
      ensureAdmin(user, 'users.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (u.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(u.phone, '') ILIKE $${params.length})`;
      }
      if (options.role && options.role !== 'all') {
        params.push(options.role);
        where += ` AND u.role = $${params.length}`;
      }
      if (options.status === 'active') where += ' AND u.disabled_at IS NULL';
      if (options.status === 'disabled') where += ' AND u.disabled_at IS NOT NULL';
      const count = await pool.query(`SELECT count(*)::int AS total FROM teko_users u ${where}`, params);
      const rows = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.invite_code, u.disabled_at, u.created_at,
                COALESCE((SELECT k.status FROM teko_seller_kyc_submissions k WHERE k.owner_id = u.id ORDER BY k.created_at DESC LIMIT 1),
                         u.profile->>'kycStatus', 'unverified') AS kyc_status,
                (SELECT count(*)::int FROM teko_shops s WHERE s.owner_id = u.id) AS shop_count,
                (SELECT count(*)::int FROM teko_orders o WHERE o.buyer_id = u.id) AS order_count
           FROM teko_users u ${where}
          ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, name: row.full_name, email: row.email, phone: row.phone,
        role: row.role, status: row.disabled_at ? 'disabled' : 'active', inviteCode: row.invite_code,
        kycStatus: row.kyc_status || 'unverified', createdAt: row.created_at,
        shopCount: Number(row.shop_count) || 0, orderCount: Number(row.order_count) || 0,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const adminUserDetailMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})$/);
    if (req.method === 'GET' && adminUserDetailMatch) {
      ensureAdmin(user, 'users.read');
      const account = await readAdminUserDetail(pool, adminUserDetailMatch[1], {
        includeLocation: hasAdminPermission(user, 'security.read'),
      });
      if (!account) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
      if (account.role === 'Admin') {
        throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator profiles are managed separately.');
      }
      return sendJson(res, 200, { account });
    }

    if (req.method === 'PATCH' && adminUserDetailMatch) {
      ensureAdmin(user, 'users.manage');
      const body = await readJson(req);
      const name = String(body.name || '').trim().replace(/\s+/g, ' ');
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim() || null;
      if (name.length < 2 || name.length > 120) {
        throw fail(400, 'INVALID_USER_NAME', 'Enter a name between 2 and 120 characters.');
      }
      const emailError = validateAccountEmail(email);
      if (emailError) throw fail(400, emailError, 'Veuillez utiliser un e-mail valide.');
      if (phone) {
        const phoneLength = phone.replace(/\D/g, '').length;
        if (!/^\+?[0-9\s().-]+$/.test(phone) || phoneLength < 8 || phoneLength > 15 || phone.length > 40) {
          throw fail(400, 'INVALID_USER_PHONE', 'Enter a valid phone number.');
        }
      }

      const targetId = adminUserDetailMatch[1];
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          'SELECT id, role, full_name, email, phone FROM teko_users WHERE id = $1 FOR UPDATE',
          [targetId],
        );
        if (!current.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        if (current.rows[0].role === 'Admin') {
          throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator profiles are managed separately.');
        }

        const changedFields = [];
        if (current.rows[0].full_name !== name) changedFields.push('name');
        if (current.rows[0].email !== email) changedFields.push('email');
        if ((current.rows[0].phone || null) !== phone) changedFields.push('phone');
        await client.query(
          `UPDATE teko_users
              SET full_name = $2, email = $3, phone = $4, updated_at = now()
            WHERE id = $1`,
          [targetId, name, email, phone],
        );

        let sessionsRevoked = 0;
        if (changedFields.includes('email')) {
          const removedSessions = await client.query(
            'DELETE FROM teko_sessions WHERE user_id = $1 RETURNING id',
            [targetId],
          );
          sessionsRevoked = Number(removedSessions.rowCount) || 0;
        }
        await writeAdminAudit(client, user.id, 'user_profile_updated', 'user', targetId, {
          changedFields,
          sessionsRevoked,
        });
        const account = await readAdminUserDetail(client, targetId, {
          includeLocation: hasAdminPermission(user, 'security.read'),
        });
        await client.query('COMMIT');
        return sendJson(res, 200, { account });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (error.code === '23505') {
          throw fail(409, 'ACCOUNT_CONFLICT', 'Email or phone is already assigned to another account.');
        }
        throw error;
      } finally {
        client.release();
      }
    }

    const adminUserPasswordResetMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})\/password-reset$/);
    if (req.method === 'POST' && adminUserPasswordResetMatch) {
      ensureAdmin(user, 'users.manage');
      const body = await readJson(req);
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 8 || newPassword.length > 200) {
        throw fail(400, 'WEAK_PASSWORD', 'Use a password between 8 and 200 characters.');
      }
      if (typeof hashPassword !== 'function') {
        throw fail(503, 'PASSWORD_RESET_UNAVAILABLE', 'Password reset is temporarily unavailable.');
      }
      const passwordHash = await hashPassword(newPassword);
      const targetId = adminUserPasswordResetMatch[1];
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          'SELECT id, role FROM teko_users WHERE id = $1 FOR UPDATE',
          [targetId],
        );
        if (!current.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        if (current.rows[0].role === 'Admin') {
          throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator passwords are managed separately.');
        }
        const updated = await client.query(
          'UPDATE teko_users SET password_hash = $2, updated_at = now() WHERE id = $1 RETURNING updated_at',
          [targetId, passwordHash],
        );
        const removedSessions = await client.query(
          'DELETE FROM teko_sessions WHERE user_id = $1 RETURNING id',
          [targetId],
        );
        const sessionsRevoked = Number(removedSessions.rowCount) || 0;
        await writeAdminAudit(client, user.id, 'user_password_reset', 'user', targetId, {
          sessionsRevoked,
        });
        await client.query('COMMIT');
        return sendJson(res, 200, {
          id: targetId,
          sessionsRevoked,
          updatedAt: updated.rows[0].updated_at,
        });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const permanentDeleteUserMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})\/permanent-delete$/);
    if (req.method === 'POST' && permanentDeleteUserMatch) {
      ensureAdmin(user, 'users.manage');
      const body = await readJson(req);
      const targetId = permanentDeleteUserMatch[1];
      const confirmEmail = String(body.confirmEmail || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(confirmEmail) || confirmEmail.length > 254) {
        throw fail(400, 'INVALID_CONFIRMATION_EMAIL', 'Enter the account email to confirm deletion.');
      }
      if (targetId === user.id) throw fail(409, 'SELF_DELETE_NOT_ALLOWED', 'You cannot delete your own administrator account.');

      const deletionQueue = await pool.query(
        `SELECT to_regclass('public.teko_account_deletion_file_queue') IS NOT NULL AS ready`,
      );
      if (deletionQueue.rows[0]?.ready !== true) {
        throw fail(503, 'ACCOUNT_DELETION_NOT_CONFIGURED', 'Account deletion is not ready on the server.');
      }

      const client = await pool.connect();
      let targetRole;
      let deletedOrders = 0;
      let removedReferralRewards = 0;
      let queuedFiles = { publicFilesQueued: 0, privateFilesQueued: 0, files: [] };
      let relatedOrderIds = [];
      try {
        await client.query('BEGIN');
        const current = await client.query(
          'SELECT id, role, email FROM teko_users WHERE id = $1 FOR UPDATE',
          [targetId],
        );
        if (!current.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        targetRole = current.rows[0].role;
        const adminAccount = await client.query(
          'SELECT 1 FROM teko_admin_accounts WHERE user_id = $1 FOR UPDATE',
          [targetId],
        );
        if (targetRole === 'Admin' || adminAccount.rowCount) {
          throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator accounts cannot be deleted here.');
        }
        if (String(current.rows[0].email || '').trim().toLowerCase() !== confirmEmail) {
          throw fail(409, 'CONFIRMATION_EMAIL_MISMATCH', 'The confirmation email does not match this account.');
        }

        queuedFiles = await queueAccountFilesForDeletion(client, targetId);
        await client.query(
          `DELETE FROM teko_risk_assessments
            WHERE entity_type = 'user' AND entity_id = $1`,
          [targetId],
        );
        const relatedEntities = await client.query(
          `SELECT $1::text AS id
           UNION SELECT id FROM teko_shops WHERE owner_id = $1
           UNION SELECT id FROM teko_products WHERE owner_id = $1
           UNION SELECT id FROM teko_orders o
             WHERE o.buyer_id = $1 OR EXISTS (
               SELECT 1 FROM teko_order_items oi
                WHERE oi.order_id = o.id AND oi.seller_id = $1
             )
           UNION SELECT id FROM teko_withdrawals WHERE owner_id = $1
           UNION SELECT id FROM teko_withdrawal_accounts WHERE owner_id = $1
           UNION SELECT id FROM teko_seller_kyc_submissions WHERE owner_id = $1
           UNION SELECT id FROM teko_seller_certification_subscriptions WHERE owner_id = $1
           UNION SELECT id FROM teko_seller_codes WHERE owner_id = $1
           UNION SELECT id FROM teko_ads WHERE owner_id = $1
           UNION SELECT id FROM teko_referral_transactions WHERE user_id = $1
           UNION SELECT id FROM teko_loyalty_spins WHERE user_id = $1
           UNION SELECT id FROM teko_negotiation_conversations
             WHERE buyer_id = $1 OR seller_id = $1
           UNION SELECT id FROM teko_negotiation_offers
             WHERE buyer_id = $1 OR seller_id = $1 OR proposer_id = $1
           UNION SELECT id FROM teko_negotiation_messages WHERE sender_id = $1
           UNION SELECT id FROM teko_conversation_reports
             WHERE reporter_id = $1 OR reported_user_id = $1
           UNION SELECT id FROM teko_negotiation_moderation_logs WHERE sender_id = $1`,
          [targetId],
        );
        const relatedEntityIds = (relatedEntities.rows || []).map((row) => String(row.id));
        const notices = await client.query(
          `DELETE FROM teko_admin_notifications
            WHERE entity_id = $1
               OR data->>'userId' = $1
               OR data->>'ownerId' = $1
               OR data->>'buyerId' = $1
               OR data->>'sellerId' = $1
               OR data->>'targetUserId' = $1
               OR position($1 in data::text) > 0
               OR position($2 in lower(coalesce(title, '') || ' ' || coalesce(body, '') || ' ' || data::text)) > 0
               OR entity_id = ANY($3::text[])
          RETURNING id`,
          [targetId, confirmEmail, relatedEntityIds],
        );
        const noticeIds = (notices.rows || []).map((row) => `admin-notification:${row.id}`);
        if (noticeIds.length) {
          await client.query(
            'DELETE FROM teko_telegram_outbox WHERE dedupe_key = ANY($1::text[])',
            [noticeIds],
          );
        }
        await client.query(
          `DELETE FROM teko_telegram_outbox
            WHERE position($1 in message) > 0
               OR position($2 in lower(message)) > 0`,
          [targetId, confirmEmail],
        );
        await client.query(
          `DELETE FROM teko_audit_events
            WHERE actor_user_id = $1
               OR entity_id = ANY($2::text[])
               OR position($1 in data::text) > 0
               OR position($3 in lower(data::text)) > 0`,
          [targetId, relatedEntityIds, confirmEmail],
        );
        const orders = await client.query(
          `DELETE FROM teko_orders o
            WHERE o.buyer_id = $1
               OR EXISTS (
                 SELECT 1 FROM teko_order_items oi
                  WHERE oi.order_id = o.id AND oi.seller_id = $1
               )
          RETURNING o.id`,
          [targetId],
        );
        relatedOrderIds = (orders.rows || []).map((row) => String(row.id));
        deletedOrders = orders.rowCount || 0;
        if (relatedOrderIds.length) {
          await client.query(
            `DELETE FROM teko_risk_assessments
              WHERE entity_type = 'order' AND entity_id = ANY($1::text[])`,
            [relatedOrderIds],
          );
          await client.query(
            `DELETE FROM teko_notifications
              WHERE data->>'orderId' = ANY($1::text[])`,
            [relatedOrderIds],
          );
          const orderNotices = await client.query(
            'DELETE FROM teko_admin_notifications WHERE entity_id = ANY($1::text[]) RETURNING id',
            [relatedOrderIds],
          );
          const orderNoticeIds = (orderNotices.rows || []).map((row) => `admin-notification:${row.id}`);
          if (orderNoticeIds.length) {
            await client.query(
              'DELETE FROM teko_telegram_outbox WHERE dedupe_key = ANY($1::text[])',
              [orderNoticeIds],
            );
          }
          await client.query(
            `DELETE FROM teko_telegram_outbox
              WHERE EXISTS (
                SELECT 1 FROM unnest($1::text[]) AS related(id)
                 WHERE position(related.id in teko_telegram_outbox.message) > 0
              )`,
            [relatedOrderIds],
          );
        }
        await client.query(
          `DELETE FROM teko_withdrawals
            WHERE owner_id = $1
               OR shop_id IN (SELECT id FROM teko_shops WHERE owner_id = $1)`,
          [targetId],
        );
        await client.query(
          `DELETE FROM teko_seller_balance_ledger
            WHERE seller_id = $1
               OR shop_id IN (SELECT id FROM teko_shops WHERE owner_id = $1)`,
          [targetId],
        );
        await client.query(
          'DELETE FROM teko_security_events WHERE actor_user_id = $1 OR target_user_id = $1',
          [targetId],
        );
        await client.query('DELETE FROM teko_device_events WHERE user_id = $1', [targetId]);
        await client.query('DELETE FROM teko_app_update_events WHERE user_id = $1', [targetId]);
        await client.query('DELETE FROM teko_seller_kyc_fingerprints WHERE owner_id = $1', [targetId]);
        const referralRewards = await client.query(
          `DELETE FROM teko_referral_transactions
            WHERE data->>'referredUserId' = $1
          RETURNING id`,
          [targetId],
        );
        removedReferralRewards = referralRewards.rowCount || 0;
        await client.query(
          `DELETE FROM teko_device_installations d
            USING teko_device_user_links target_link
            WHERE target_link.user_id = $1
              AND target_link.device_id = d.id
              AND NOT EXISTS (
                SELECT 1 FROM teko_device_user_links other_link
                 WHERE other_link.device_id = d.id
                   AND other_link.user_id <> $1
              )`,
          [targetId],
        );
        const deleted = await client.query(
          'DELETE FROM teko_users WHERE id = $1 RETURNING id',
          [targetId],
        );
        if (!deleted.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        await writeAdminAudit(client, user.id, 'user_permanently_deleted', 'account_deletion', 'redacted', {
          role: targetRole,
          deletedOrders,
          removedReferralRewards,
          publicFilesQueued: queuedFiles.publicFilesQueued,
          privateFilesQueued: queuedFiles.privateFilesQueued,
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }

      let cleanupPending = false;
      try {
        await purgeAccountDeletionFileQueue(pool);
        if (queuedFiles.files.length) {
          const publicKeys = queuedFiles.files
            .filter((file) => file.storageKind === 'public')
            .map((file) => file.storageKey);
          const privateKeys = queuedFiles.files
            .filter((file) => file.storageKind === 'kyc')
            .map((file) => file.storageKey);
          const pending = await pool.query(
            `SELECT EXISTS (
               SELECT 1 FROM teko_account_deletion_file_queue
                WHERE (storage_kind = 'public' AND storage_key = ANY($1::text[]))
                   OR (storage_kind = 'kyc' AND storage_key = ANY($2::text[]))
             ) AS pending`,
            [publicKeys, privateKeys],
          );
          cleanupPending = pending.rows[0]?.pending === true;
        }
      } catch {
        cleanupPending = queuedFiles.files.length > 0;
      }
      return sendJson(res, 200, { deleted: true, cleanupPending });
    }

    const userStatusMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && userStatusMatch) {
      ensureAdmin(user, 'users.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['active', 'disabled'].includes(status) || note.length < 5) throw fail(400, 'INVALID_USER_STATUS', 'Choose a status and provide a reason of at least five characters.');
      if (userStatusMatch[1] === user.id) throw fail(409, 'SELF_STATUS_CHANGE', 'You cannot disable your own administrator account here.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query('SELECT id, role FROM teko_users WHERE id = $1 FOR UPDATE', [userStatusMatch[1]]);
        if (!current.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        const adminAccount = await client.query(
          'SELECT 1 FROM teko_admin_accounts WHERE user_id = $1 FOR UPDATE',
          [userStatusMatch[1]],
        );
        if (current.rows[0].role === 'Admin' || adminAccount.rowCount) {
          throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator access is managed through server-side controls.');
        }
        await client.query(
          `UPDATE teko_users SET disabled_at = CASE WHEN $2 = 'disabled' THEN now() ELSE NULL END, updated_at = now() WHERE id = $1`,
          [userStatusMatch[1], status],
        );
        if (status === 'disabled') await client.query('DELETE FROM teko_sessions WHERE user_id = $1', [userStatusMatch[1]]);
        await writeAdminAudit(client, user.id, 'user_status_updated', 'user', userStatusMatch[1], { status, note });
        await client.query('COMMIT');
        return sendJson(res, 200, { id: userStatusMatch[1], status, updatedAt: new Date().toISOString() });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const userReferralCodeMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})\/referral-code$/);
    if (req.method === 'PATCH' && userReferralCodeMatch) {
      ensureAdmin(user, 'users.manage');
      const body = await readJson(req);
      const code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!/^[A-Z0-9]{4,12}$/.test(code)) {
        throw fail(400, 'INVALID_REFERRAL_CODE', 'Referral codes must contain 4 to 12 letters or numbers.');
      }
      if (note.length < 5) {
        throw fail(400, 'INVALID_REFERRAL_CODE_NOTE', 'Provide a reason of at least five characters.');
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          'SELECT id, role, invite_code FROM teko_users WHERE id = $1 FOR UPDATE',
          [userReferralCodeMatch[1]],
        );
        if (!current.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        if (current.rows[0].role === 'Admin') {
          throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator referral codes are managed separately.');
        }

        const result = await client.query(
          'UPDATE teko_users SET invite_code = $2, updated_at = now() WHERE id = $1 RETURNING id, invite_code, updated_at',
          [userReferralCodeMatch[1], code],
        );
        await writeAdminAudit(
          client,
          user.id,
          'user_referral_code_updated',
          'user',
          result.rows[0].id,
          { previousCode: current.rows[0].invite_code || null, inviteCode: result.rows[0].invite_code, note },
        );
        await client.query('COMMIT');
        return sendJson(res, 200, {
          id: result.rows[0].id,
          inviteCode: result.rows[0].invite_code,
          updatedAt: result.rows[0].updated_at,
        });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (error.code === '23505') {
          throw fail(409, 'REFERRAL_CODE_IN_USE', 'This referral code is already assigned to another account.');
        }
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/shops') {
      ensureAdmin(user, 'shops.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (s.id ILIKE $${params.length} OR s.name ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND s.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT s.id, s.name, s.owner_id, s.data, u.full_name AS owner_name, u.email AS owner_email,
                COALESCE(u.phone, '') AS owner_phone, s.status, s.visibility, COALESCE(s.city, '') AS city,
                s.admin_certified_at, cert_admin.full_name AS admin_certified_by_name,
                s.admin_private_at, private_admin.full_name AS admin_private_by_name,
                 COALESCE((SELECT k.status FROM teko_seller_kyc_submissions k
                    WHERE k.owner_id = s.owner_id ORDER BY k.created_at DESC LIMIT 1),
                    u.profile->>'kycStatus', 'unverified') AS kyc_status,
                (SELECT count(*)::int FROM teko_products p WHERE p.shop_id = s.id AND p.status <> 'removed') AS product_count,
                EXISTS (
                  SELECT 1 FROM teko_seller_certification_subscriptions c
                   WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
                ) AS paid_certification_active,
                (SELECT max(c.expires_at) FROM teko_seller_certification_subscriptions c
                  WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()) AS certification_expires_at,
                s.created_at, s.updated_at
           FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id
           LEFT JOIN teko_users cert_admin ON cert_admin.id = s.admin_certified_by
           LEFT JOIN teko_users private_admin ON private_admin.id = s.admin_private_by
           ${where}
          ORDER BY s.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map(adminShopRecord);
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const shopDetailMatch = route.match(/^\/v1\/admin\/shops\/([A-Za-z0-9_-]{1,100})$/);
    if (req.method === 'GET' && shopDetailMatch) {
      ensureAdmin(user, 'shops.read');
      const result = await pool.query(ADMIN_SHOP_DETAIL_QUERY, [shopDetailMatch[1]]);
      if (!result.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      return sendJson(res, 200, adminShopRecord(result.rows[0]));
    }

    if (req.method === 'PATCH' && shopDetailMatch) {
      ensureAdmin(user, 'shops.manage');
      const body = await readJson(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw fail(400, 'INVALID_SHOP_UPDATE', 'Provide shop fields and a review note.');
      }
      const allowedFields = new Set(['name', 'description', 'visibility', 'adminCertified', 'note']);
      if (Object.keys(body).some((key) => !allowedFields.has(key))) {
        throw fail(400, 'INVALID_SHOP_UPDATE', 'The shop update contains unsupported fields.');
      }
      const note = String(body.note || '').trim().slice(0, 500);
      if (note.length < 5) throw fail(400, 'REVIEW_NOTE_REQUIRED', 'Record an administrator review note of at least five characters.');
      const changedFields = [];
      const updates = [];
      const values = [shopDetailMatch[1]];
      const addValue = (column, value) => {
        values.push(value);
        updates.push(`${column} = $${values.length}`);
      };
      if (Object.prototype.hasOwnProperty.call(body, 'name')) {
        const nextName = typeof body.name === 'string' ? body.name.trim() : '';
        if (nextName.length < 2 || nextName.length > 120) {
          throw fail(400, 'INVALID_SHOP_NAME', 'Enter a shop name between two and 120 characters.');
        }
        addValue('name', nextName);
        changedFields.push('name');
      }
      if (Object.prototype.hasOwnProperty.call(body, 'description')) {
        if (typeof body.description !== 'string' || body.description.length > 2000) {
          throw fail(400, 'INVALID_SHOP_DESCRIPTION', 'The shop description must be text of at most 2000 characters.');
        }
        values.push(body.description.trim());
        updates.push(`data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('description', $${values.length})`);
        changedFields.push('description');
      }
      let nextVisibility;
      if (Object.prototype.hasOwnProperty.call(body, 'visibility')) {
        nextVisibility = String(body.visibility || '');
        if (!['public', 'private'].includes(nextVisibility)) {
          throw fail(400, 'INVALID_SHOP_VISIBILITY', 'Choose public or private visibility.');
        }
        addValue('visibility', nextVisibility);
        if (nextVisibility === 'private') {
          updates.push('admin_private_at = now()');
          values.push(user.id);
          updates.push(`admin_private_by = $${values.length}`);
        } else {
          updates.push('admin_private_at = NULL', 'admin_private_by = NULL');
        }
        changedFields.push('visibility');
      }
      let nextAdminCertified;
      if (Object.prototype.hasOwnProperty.call(body, 'adminCertified')) {
        if (typeof body.adminCertified !== 'boolean') {
          throw fail(400, 'INVALID_SHOP_CERTIFICATION', 'Choose whether the shop has manual administrator certification.');
        }
        nextAdminCertified = body.adminCertified;
        if (nextAdminCertified) {
          updates.push('admin_certified_at = now()');
          values.push(user.id);
          updates.push(`admin_certified_by = $${values.length}`);
        } else {
          updates.push('admin_certified_at = NULL', 'admin_certified_by = NULL');
        }
        changedFields.push('adminCertified');
      }
      if (!changedFields.length) throw fail(400, 'EMPTY_SHOP_UPDATE', 'Choose at least one shop field to update.');

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          `SELECT s.id, s.status, s.owner_id, u.profile,
                  EXISTS (SELECT 1 FROM teko_seller_kyc_submissions k
                           WHERE k.owner_id = s.owner_id AND k.status = 'approved') AS has_approved_kyc
             FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id
            WHERE s.id = $1 FOR UPDATE OF s`,
          [shopDetailMatch[1]],
        );
        if (!current.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
        const sellerVerified = current.rows[0].profile?.kycStatus === 'approved'
          || current.rows[0].has_approved_kyc === true;
        if (nextVisibility === 'public' && (current.rows[0].status !== 'published' || !sellerVerified)) {
          throw fail(409, 'SHOP_NOT_READY', 'The shop must be published and seller verification approved before it can be made public.');
        }
        if (nextAdminCertified === true && !sellerVerified) {
          throw fail(409, 'KYC_REQUIRED', 'Approved seller verification is required before manual shop certification.');
        }
        updates.push('updated_at = now()');
        await client.query(`UPDATE teko_shops SET ${updates.join(', ')} WHERE id = $1`, values);
        if (changedFields.includes('name') || changedFields.includes('description')) {
          await writeAdminAudit(client, user.id, 'shop_profile_updated', 'shop', shopDetailMatch[1], {
            changedFields: changedFields.filter((field) => field === 'name' || field === 'description'),
            note,
          });
        }
        if (changedFields.includes('visibility')) {
          await writeAdminAudit(client, user.id, 'shop_visibility_updated', 'shop', shopDetailMatch[1], { visibility: nextVisibility, note });
        }
        if (changedFields.includes('adminCertified')) {
          await writeAdminAudit(client, user.id, 'shop_manual_certification_updated', 'shop', shopDetailMatch[1], {
            adminCertified: nextAdminCertified,
            note,
          });
        }
        const result = await client.query(ADMIN_SHOP_DETAIL_QUERY, [shopDetailMatch[1]]);
        await client.query('COMMIT');
        return sendJson(res, 200, adminShopRecord(result.rows[0]));
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const shopStatusMatch = route.match(/^\/v1\/admin\/shops\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && shopStatusMatch) {
      ensureAdmin(user, 'shops.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['published', 'paused', 'rejected'].includes(status) || note.length < 5) throw fail(400, 'INVALID_SHOP_STATUS', 'Choose a status and provide a reason of at least five characters.');
      const client = await pool.connect();
      let sellerNotification;
      try {
        await client.query('BEGIN');
        const shop = await client.query(
          `SELECT s.id, s.owner_id, s.name, u.profile,
                  EXISTS (
                    SELECT 1 FROM teko_seller_kyc_submissions k
                     WHERE k.owner_id = s.owner_id AND k.status = 'approved'
                  ) AS has_approved_kyc
             FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id
            WHERE s.id = $1 FOR UPDATE OF s`,
          [shopStatusMatch[1]],
        );
        if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
        if (status === 'published'
          && shop.rows[0].profile?.kycStatus !== 'approved'
          && !shop.rows[0].has_approved_kyc) {
          throw fail(409, 'KYC_REQUIRED', 'Approved seller verification is required before publishing this shop.');
        }
        const result = await client.query(
          `UPDATE teko_shops SET status = $2,
             data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('adminNote', $3, 'moderatedBy', $4),
             updated_at = now() WHERE id = $1 RETURNING id, status, updated_at`,
          [shopStatusMatch[1], status, note, user.id],
        );
        const statusMessage = status === 'published'
          ? { title: 'Boutique approuvée', body: `Votre boutique « ${shop.rows[0].name} » a été approuvée par TEKO.` }
          : status === 'paused'
            ? { title: 'Boutique suspendue', body: `Votre boutique « ${shop.rows[0].name} » a été suspendue par TEKO.` }
            : { title: 'Boutique refusée', body: `Votre boutique « ${shop.rows[0].name} » ne peut pas être publiée pour le moment.` };
        sellerNotification = await persistSellerNotification(client, {
          userId: shop.rows[0].owner_id,
          ...statusMessage,
          data: {
            type: 'seller_shop_status_updated',
            route: 'SellerShop',
            shopId: shop.rows[0].id,
            status,
          },
        });
        await writeAdminAudit(client, user.id, 'shop_status_updated', 'shop', result.rows[0].id, { status, note });
        await client.query('COMMIT');
        dispatchPushNotification?.(sellerNotification.userId, sellerNotification);
        return sendJson(res, 200, { id: result.rows[0].id, status: result.rows[0].status, updatedAt: result.rows[0].updated_at });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/products') {
      ensureAdmin(user, 'products.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (p.id ILIKE $${params.length} OR p.name ILIKE $${params.length} OR s.name ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND p.status = $${params.length}`;
      }
      const shopIdFilter = String(url.searchParams.get('shopId') || '').trim();
      if (shopIdFilter) {
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(shopIdFilter)) {
          throw fail(400, 'INVALID_SHOP_ID', 'Choose a valid shop.');
        }
        params.push(shopIdFilter);
        where += ` AND p.shop_id = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id JOIN teko_users u ON u.id = p.owner_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT p.id, p.name, p.category, p.price, p.stock, p.status, p.product_type, p.shop_id,
                s.name AS shop_name, u.full_name AS seller_name, p.created_at
           FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
           JOIN teko_users u ON u.id = p.owner_id ${where}
          ORDER BY p.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, name: row.name, category: row.category, priceXof: Number(row.price),
        stock: row.stock === null ? null : Number(row.stock), status: row.status,
        productType: row.product_type || 'physical', shopId: row.shop_id,
        shopName: row.shop_name, sellerName: row.seller_name, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const productStatusMatch = route.match(/^\/v1\/admin\/products\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && productStatusMatch) {
      ensureAdmin(user, 'products.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['published', 'paused', 'rejected'].includes(status) || note.length < 5) throw fail(400, 'INVALID_PRODUCT_STATUS', 'Choose a status and provide a reason of at least five characters.');
      const client = await pool.connect();
      let sellerNotification;
      try {
        await client.query('BEGIN');
        const current = await client.query(
          `SELECT p.id, p.name, p.shop_id, p.owner_id,
                  s.status AS shop_status, u.profile AS owner_profile
             FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
             JOIN teko_users u ON u.id = p.owner_id
            WHERE p.id = $1 FOR UPDATE OF p`,
          [productStatusMatch[1]],
        );
        if (!current.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
        if (status === 'published' && (current.rows[0].shop_status !== 'published'
          || current.rows[0].owner_profile?.kycStatus !== 'approved')) {
          throw fail(409, 'SHOP_NOT_READY', 'The shop must be published and seller verification approved first.');
        }
        const result = await client.query(
          `UPDATE teko_products SET status = $2,
             data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('adminNote', $3, 'moderatedBy', $4),
             updated_at = now() WHERE id = $1 RETURNING id, status, updated_at`,
          [productStatusMatch[1], status, note, user.id],
        );
        const statusMessage = status === 'published'
          ? { title: 'Produit approuvé', body: `Votre produit « ${current.rows[0].name} » a été approuvé par TEKO.` }
          : status === 'paused'
            ? { title: 'Produit suspendu', body: `Votre produit « ${current.rows[0].name} » a été suspendu par TEKO.` }
            : { title: 'Produit refusé', body: `Votre produit « ${current.rows[0].name} » ne peut pas être publié pour le moment.` };
        sellerNotification = await persistSellerNotification(client, {
          userId: current.rows[0].owner_id,
          ...statusMessage,
          data: {
            type: 'seller_product_status_updated',
            route: 'SellerProducts',
            productId: current.rows[0].id,
            shopId: current.rows[0].shop_id,
            status,
          },
        });
        await writeAdminAudit(client, user.id, 'product_status_updated', 'product', result.rows[0].id, { status, note });
        await client.query('COMMIT');
        dispatchPushNotification?.(sellerNotification.userId, sellerNotification);
        return sendJson(res, 200, { id: result.rows[0].id, status: result.rows[0].status, updatedAt: result.rows[0].updated_at });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const productRemoveMatch = route.match(/^\/v1\/admin\/products\/([A-Za-z0-9_-]{1,100})\/remove$/);
    if (req.method === 'POST' && productRemoveMatch) {
      ensureAdmin(user, 'products.manage');
      const body = await readJson(req);
      const note = String(body?.note || '').trim().slice(0, 500);
      if (note.length < 5) throw fail(400, 'REVIEW_NOTE_REQUIRED', 'Record a removal reason of at least five characters.');
      const client = await pool.connect();
      let sellerNotification;
      try {
        await client.query('BEGIN');
        const current = await client.query(
          `SELECT id, name, shop_id, owner_id, status
             FROM teko_products WHERE id = $1 FOR UPDATE`,
          [productRemoveMatch[1]],
        );
        if (!current.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
        if (current.rows[0].status === 'removed') throw fail(409, 'PRODUCT_ALREADY_REMOVED', 'This product has already been removed.');
        const product = current.rows[0];
        const result = await client.query(
          `UPDATE teko_products SET status = 'removed', updated_at = now()
            WHERE id = $1 RETURNING id, status, updated_at`,
          [product.id],
        );
        const carts = await client.query('DELETE FROM teko_cart_items WHERE product_id = $1', [product.id]);
        const favorites = await client.query('DELETE FROM teko_favorites WHERE product_id = $1', [product.id]);
        sellerNotification = await persistSellerNotification(client, {
          userId: product.owner_id,
          title: 'Produit retiré du catalogue',
          body: `Votre produit « ${product.name} » a été retiré par TEKO. Motif : ${note}`,
          data: {
            type: 'seller_product_status_updated',
            route: 'SellerProducts',
            productId: product.id,
            shopId: product.shop_id,
            status: 'removed',
          },
        });
        await writeAdminAudit(client, user.id, 'product_removed', 'product', product.id, {
          shopId: product.shop_id,
          note,
          removedCartLines: Number(carts.rowCount) || 0,
          removedFavorites: Number(favorites.rowCount) || 0,
        });
        await client.query('COMMIT');
        dispatchPushNotification?.(sellerNotification.userId, sellerNotification);
        return sendJson(res, 200, {
          id: result.rows[0].id,
          status: result.rows[0].status,
          updatedAt: result.rows[0].updated_at,
        });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/orders') return listOrders(url, user, req, res);
    if (req.method === 'GET' && route === '/v1/admin/refunds') return listOrders(url, user, req, res, { refundsOnly: true });

    if (req.method === 'GET' && route === '/v1/admin/finance') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const period = String(url.searchParams.get('period') || '30d');
      if (!['7d', '30d', '90d'].includes(period)) throw fail(400, 'INVALID_PERIOD', 'Choose a supported reporting period.');
      const days = Number.parseInt(period, 10);
      const search = options.search ? `%${options.search}%` : null;
      const [summary, payments, eventCount, payouts, available, referral] = await Promise.all([
        pool.query(
          `SELECT COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day')), 0)::numeric AS gross,
                  COALESCE(sum(protection_fee) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND payment_status = 'paid'), 0)::numeric AS fees,
                  COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND payment_status IN ('pending', 'pending_manual_review')), 0)::numeric AS pending,
                  COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND payment_status = 'paid'), 0)::numeric AS verified,
                   COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND refund_status = 'completed'), 0)::numeric AS refunds,
                   COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND refund_status IN ('manual_pending', 'payout_pending', 'pending_review')), 0)::numeric AS pending_refunds
             FROM teko_orders`,
          [days],
        ),
        pool.query(
          `SELECT o.id, o.order_reference, o.transaction_reference, o.payment_reference, o.refund_reference,
                  u.full_name AS buyer_name, o.payment_method, o.payment_status, o.refund_status,
                  o.total, o.protection_fee, o.created_at,
                  (SELECT e.event_type FROM teko_payment_events e WHERE e.order_id = o.id ORDER BY e.created_at DESC LIMIT 1) AS last_event
             FROM teko_orders o JOIN teko_users u ON u.id = o.buyer_id
            WHERE o.created_at >= now() - ($1::int * interval '1 day')
              AND ($2::text IS NULL OR o.order_reference ILIKE $2 OR o.transaction_reference ILIKE $2
                   OR o.payment_reference ILIKE $2 OR u.full_name ILIKE $2 OR u.email ILIKE $2)
            ORDER BY o.created_at DESC LIMIT 20`,
          [days, search],
        ),
        pool.query(
          `SELECT count(*)::int AS total
             FROM teko_payment_events e
             JOIN teko_orders o ON o.id = e.order_id
             LEFT JOIN teko_users u ON u.id = e.actor_user_id
            WHERE e.created_at >= now() - ($1::int * interval '1 day')
              AND ($2::text IS NULL OR o.order_reference ILIKE $2 OR o.transaction_reference ILIKE $2
                   OR e.event_type ILIKE $2 OR COALESCE(u.full_name, '') ILIKE $2)`,
          [days, search],
        ),
        pool.query(
          `SELECT COALESCE(sum(payout_amount) FILTER (WHERE status IN ('requested', 'processing')), 0)::numeric AS pending,
                  COALESCE(sum(payout_amount) FILTER (WHERE status = 'completed'), 0)::numeric AS completed
             FROM teko_withdrawals WHERE created_at >= now() - ($1::int * interval '1 day')`,
          [days],
        ),
        pool.query(
          `SELECT COALESCE(sum(GREATEST(balance, 0)), 0)::numeric AS amount
             FROM (
               SELECT seller_id, shop_id, sum(amount_xof)::numeric AS balance
                 FROM teko_seller_balance_ledger
                GROUP BY seller_id, shop_id
             ) seller_balances`,
        ),
        pool.query(
          `SELECT COALESCE(sum(amount_xof), 0)::numeric AS amount FROM teko_referral_transactions
            WHERE status NOT IN ('rejected', 'cancelled') AND created_at >= now() - ($1::int * interval '1 day')`,
          [days],
        ),
      ]);
      const pageSize = options.pageSize;
      const offset = (options.page - 1) * pageSize;
      const events = await pool.query(
        `SELECT e.id, o.order_reference, o.transaction_reference, e.event_type, e.previous_status,
                e.next_status, e.note, u.full_name AS actor_name, e.created_at
           FROM teko_payment_events e JOIN teko_orders o ON o.id = e.order_id
           LEFT JOIN teko_users u ON u.id = e.actor_user_id
          WHERE e.created_at >= now() - ($1::int * interval '1 day')
            AND ($4::text IS NULL OR o.order_reference ILIKE $4 OR o.transaction_reference ILIKE $4
                 OR e.event_type ILIKE $4 OR COALESCE(u.full_name, '') ILIKE $4)
          ORDER BY e.created_at DESC LIMIT $2 OFFSET $3`,
        [days, pageSize, offset, search],
      );
      const row = summary.rows[0] || {};
      return sendJson(res, 200, {
        totals: {
          grossOrdersXof: Number(row.gross) || 0, platformFeesXof: Number(row.fees) || 0,
          pendingPaymentXof: Number(row.pending) || 0, verifiedPaymentXof: Number(row.verified) || 0,
          refundsXof: Number(row.refunds) || 0,
           pendingRefundsXof: Number(row.pending_refunds) || 0,
          pendingPayoutXof: Number(payouts.rows[0]?.pending) || 0,
          completedPayoutXof: Number(payouts.rows[0]?.completed) || 0,
          sellerAvailableXof: Number(available.rows[0]?.amount) || 0,
          referralCommissionsXof: Number(referral.rows[0]?.amount) || 0,
        },
        payments: payments.rows.map((row) => ({
          orderId: row.id, orderReference: row.order_reference, transactionReference: row.transaction_reference,
          paymentReference: row.payment_reference, refundReference: row.refund_reference,
          buyerName: row.buyer_name, paymentMethod: row.payment_method, paymentStatus: row.payment_status,
          refundStatus: row.refund_status, totalXof: Number(row.total), platformFeesXof: Number(row.protection_fee),
          createdAt: row.created_at, lastEvent: row.last_event,
        })),
        events: events.rows.map((row) => ({
          id: row.id, orderReference: row.order_reference, transactionReference: row.transaction_reference,
          type: row.event_type, previousStatus: row.previous_status, nextStatus: row.next_status,
          note: row.note, actorName: row.actor_name, createdAt: row.created_at,
        })),
        page: { page: options.page, pageSize, total: Number(eventCount.rows[0]?.total) || 0 },
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/withdrawals') {
      ensureAdmin(user, 'withdrawals.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (w.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR s.name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND w.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_withdrawals w JOIN teko_users u ON u.id = w.owner_id JOIN teko_shops s ON s.id = w.shop_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT w.id, w.owner_id, u.full_name AS seller_name, u.email AS seller_email, s.name AS shop_name,
                w.amount, w.fee_amount, w.payout_amount, w.status,
                COALESCE(w.operator_id_snapshot, a.operator_id) AS operator_id,
                CASE WHEN length(COALESCE(w.phone_snapshot, a.phone)) >= 4
                     THEN left(COALESCE(w.phone_snapshot, a.phone), 2)
                       || repeat('*', greatest(length(COALESCE(w.phone_snapshot, a.phone)) - 4, 1))
                       || right(COALESCE(w.phone_snapshot, a.phone), 2)
                     ELSE '****' END AS masked_phone,
                w.created_at, w.data->>'adminNote' AS admin_note
           FROM teko_withdrawals w JOIN teko_users u ON u.id = w.owner_id
           JOIN teko_shops s ON s.id = w.shop_id LEFT JOIN teko_withdrawal_accounts a ON a.id = w.account_id
           ${where}
          ORDER BY w.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, sellerName: row.seller_name, sellerEmail: row.seller_email,
        shopName: row.shop_name, amountXof: Number(row.amount), feeXof: Number(row.fee_amount),
        payoutXof: Number(row.payout_amount), status: row.status, operator: row.operator_id || 'Unknown',
        maskedPhone: row.masked_phone, createdAt: row.created_at, adminNote: row.admin_note,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/reports') {
      ensureAdmin(user, 'reports.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (r.id ILIKE $${params.length} OR o.order_reference ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND r.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_order_reports r JOIN teko_orders o ON o.id = r.order_id JOIN teko_users u ON u.id = r.reporter_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT r.id, r.order_id, o.order_reference, u.full_name AS reporter_name,
                u.email AS reporter_email, r.issues, r.details, r.status, r.created_at
           FROM teko_order_reports r JOIN teko_orders o ON o.id = r.order_id
           JOIN teko_users u ON u.id = r.reporter_id ${where}
          ORDER BY r.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, orderId: row.order_id, orderReference: row.order_reference,
        reporterName: row.reporter_name, reporterEmail: row.reporter_email,
        issues: Array.isArray(row.issues) ? row.issues.map(String) : [],
        details: row.details || '', status: row.status, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const reportMatch = route.match(/^\/v1\/admin\/reports\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && reportMatch) {
      ensureAdmin(user, 'reports.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['investigating', 'resolved', 'dismissed'].includes(status) || note.length < 3) throw fail(400, 'INVALID_REPORT_STATUS', 'Choose a report status and provide an administrator note.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const report = await client.query(
          `UPDATE teko_order_reports SET status = $2, updated_at = now() WHERE id = $1
           RETURNING id, order_id, reporter_id`,
          [reportMatch[1], status],
        );
        if (!report.rowCount) throw fail(404, 'REPORT_NOT_FOUND', 'Report not found.');
        await writeAdminAudit(client, user.id, 'order_report_status_updated', 'order_report', report.rows[0].id, { status, note });
        const message = `Votre signalement a été mis à jour : ${status}.`;
        const data = { type: 'order_report_updated', route: 'Notifications', reportId: report.rows[0].id, orderId: report.rows[0].order_id, status };
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'reports', 'Mise à jour du signalement', $3, $4::jsonb)`,
          [`notification-${randomUUID()}`, report.rows[0].reporter_id, message, JSON.stringify(data)],
        );
        await client.query('COMMIT');
        dispatchPushNotification(report.rows[0].reporter_id, { title: 'Mise à jour du signalement', body: message, data });
        return sendJson(res, 200, { id: report.rows[0].id, status, updatedAt: new Date().toISOString() });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const adminKycDetailMatch = route.match(/^\/v1\/admin\/seller-kyc\/([A-Za-z0-9_-]{1,100})$/);
    if (req.method === 'GET' && adminKycDetailMatch) {
      ensureAdmin(user, 'kyc.manage');
      const result = await pool.query(
        `SELECT k.id, k.owner_id, u.full_name AS account_name, u.email,
                k.document_type, k.full_name, k.date_of_birth, k.phone, k.address, k.status,
                k.review_note, k.consent_at, k.consent_version, k.created_at, k.updated_at,
                k.reviewed_at, reviewer.full_name AS reviewer_name,
                COALESCE((
                  SELECT array_agg(f.file_kind ORDER BY f.file_kind)
                    FROM teko_seller_kyc_files f
                   WHERE f.submission_id = k.id AND f.deleted_at IS NULL
                ), '{}') AS file_kinds,
                duplicates.match_count AS duplicate_document_match_count,
                duplicates.matches AS duplicate_document_matches,
                attempts.attempt_count AS duplicate_document_attempt_count,
                attempts.last_attempt_at AS last_duplicate_document_attempt_at,
                (duplicates.match_count > 0 OR attempts.attempt_count > 0) AS duplicate_document
           FROM teko_seller_kyc_submissions k
           JOIN teko_users u ON u.id = k.owner_id
           LEFT JOIN teko_users reviewer ON reviewer.id = k.reviewed_by
           LEFT JOIN LATERAL (
             SELECT count(*)::int AS match_count,
                    COALESCE(
                      jsonb_agg(
                        jsonb_build_object(
                          'submissionId', other.id,
                          'status', other.status,
                          'createdAt', other.created_at
                        ) ORDER BY other.created_at DESC
                      ),
                      '[]'::jsonb
                    ) AS matches
               FROM teko_seller_kyc_submissions other
              WHERE other.document_number_hmac = k.document_number_hmac
                AND other.owner_id <> k.owner_id
                AND other.id <> k.id
           ) duplicates ON true
           LEFT JOIN LATERAL (
             SELECT count(*)::int AS attempt_count, max(a.created_at) AS last_attempt_at
               FROM teko_audit_events a
              WHERE a.event_type = 'seller_kyc_duplicate_document_attempt'
                AND a.entity_type = 'seller_kyc'
                AND a.entity_id = k.id
           ) attempts ON true
          WHERE k.id = $1
          LIMIT 1`,
        [adminKycDetailMatch[1]],
      );
      if (!result.rowCount) throw fail(404, 'KYC_SUBMISSION_NOT_FOUND', 'Verification submission not found.');
      const row = result.rows[0];
      return sendJson(res, 200, {
        id: row.id,
        ownerId: row.owner_id,
        accountName: String(row.account_name || ''),
        email: String(row.email || ''),
        documentType: String(row.document_type || ''),
        fullName: String(row.full_name || ''),
        dateOfBirth: row.date_of_birth,
        phone: row.phone || '',
        address: row.address || '',
        status: row.status,
        reviewNote: row.review_note,
        consentAt: row.consent_at || row.created_at,
        consentVersion: String(row.consent_version || 'legacy'),
        createdAt: row.created_at,
        updatedAt: row.updated_at || row.created_at,
        reviewedAt: row.reviewed_at,
        reviewerName: row.reviewer_name,
        fileKinds: row.file_kinds || [],
        duplicateDocument: row.duplicate_document === true,
        duplicateDocumentMatchCount: Number(row.duplicate_document_match_count) || 0,
        duplicateDocumentAttemptCount: Number(row.duplicate_document_attempt_count) || 0,
        duplicateDocumentMatches: Array.isArray(row.duplicate_document_matches)
          ? row.duplicate_document_matches.map((match) => ({
            submissionId: String(match.submissionId),
              status: match.status === 'pending_review' ? 'pending' : match.status,
            createdAt: match.createdAt,
          }))
          : [],
        lastDuplicateDocumentAttemptAt: row.last_duplicate_document_attempt_at,
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/seller-kyc') {
      ensureAdmin(user, 'kyc.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (k.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR k.full_name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND k.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_seller_kyc_submissions k JOIN teko_users u ON u.id = k.owner_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT k.id, k.owner_id, u.full_name AS account_name, u.email, k.document_type,
                k.full_name, k.date_of_birth, k.phone, k.address, k.status, k.review_note, k.consent_at, k.created_at,
                k.reviewed_at, COALESCE(files.file_kinds, ARRAY[]::text[]) AS file_kinds,
                (SELECT count(*)::int FROM teko_seller_kyc_submissions other
                  WHERE other.document_number_hmac = k.document_number_hmac
                    AND other.owner_id <> k.owner_id AND other.id <> k.id) AS duplicate_document_match_count,
                (SELECT count(*)::int FROM teko_audit_events a
                  WHERE a.event_type = 'seller_kyc_duplicate_document_attempt'
                    AND a.entity_type = 'seller_kyc' AND a.entity_id = k.id) AS duplicate_document_attempt_count
           FROM teko_seller_kyc_submissions k JOIN teko_users u ON u.id = k.owner_id
           LEFT JOIN LATERAL (
             SELECT array_agg(f.file_kind ORDER BY f.file_kind) AS file_kinds
               FROM teko_seller_kyc_files f
              WHERE f.submission_id = k.id AND f.deleted_at IS NULL
           ) files ON true
          ${where}
          ORDER BY k.created_at DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, accountName: String(row.account_name || ''), email: String(row.email || ''),
        documentType: String(row.document_type || ''), fullName: String(row.full_name || ''), dateOfBirth: row.date_of_birth,
        phone: row.phone || '',
        address: row.address || '', status: row.status, reviewNote: row.review_note,
        consentAt: row.consent_at, createdAt: row.created_at, reviewedAt: row.reviewed_at,
        fileKinds: row.file_kinds || [],
        duplicateDocumentMatchCount: Number(row.duplicate_document_match_count) || 0,
        duplicateDocumentAttemptCount: Number(row.duplicate_document_attempt_count) || 0,
        duplicateDocument: Number(row.duplicate_document_match_count) > 0
          || Number(row.duplicate_document_attempt_count) > 0,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/certifications') {
      ensureAdmin(user, 'certifications.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (c.id ILIKE $${params.length} OR c.payment_reference ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR s.name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND c.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_seller_certification_subscriptions c
         JOIN teko_users u ON u.id = c.owner_id JOIN teko_shops s ON s.id = c.shop_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT c.id, c.owner_id, u.full_name AS seller_name, u.email AS seller_email,
                c.shop_id, s.name AS shop_name, c.amount_xof, c.status, c.payment_status,
                c.payment_method, c.payment_reference, c.provider_reference, c.starts_at, c.expires_at, c.created_at
           FROM teko_seller_certification_subscriptions c JOIN teko_users u ON u.id = c.owner_id
           JOIN teko_shops s ON s.id = c.shop_id ${where}
          ORDER BY c.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, sellerName: row.seller_name, sellerEmail: row.seller_email,
        shopId: row.shop_id, shopName: row.shop_name, amountXof: Number(row.amount_xof),
        status: row.status, paymentStatus: row.payment_status, paymentMethod: row.payment_method,
        paymentReference: row.payment_reference, providerReference: row.provider_reference,
        startsAt: row.starts_at, expiresAt: row.expires_at, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/audit') {
      ensureAdmin(user, 'audit.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (a.event_type ILIKE $${params.length} OR a.entity_type ILIKE $${params.length} OR a.entity_id ILIKE $${params.length}
          OR COALESCE(a.actor_name_snapshot, u.full_name, '') ILIKE $${params.length} OR u.email ILIKE $${params.length}
          OR a.ip_address ILIKE $${params.length} OR a.city ILIKE $${params.length} OR a.country ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_audit_events a LEFT JOIN teko_users u ON u.id = a.actor_user_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT a.id, COALESCE(a.actor_name_snapshot, u.full_name) AS actor_name, u.email AS actor_email,
                a.ip_address, a.city, a.country, a.user_agent, a.event_type,
                a.entity_type, a.entity_id, a.data, a.created_at
           FROM teko_audit_events a LEFT JOIN teko_users u ON u.id = a.actor_user_id ${where}
          ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, actorName: row.actor_name, actorEmail: row.actor_email,
        ipAddress: row.ip_address, city: row.city, country: row.country, userAgent: row.user_agent,
        eventType: row.event_type, entityType: row.entity_type, entityId: row.entity_id,
        data: row.data || {}, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    return false;
  };
}

module.exports = { createAdminRouteHandler };
