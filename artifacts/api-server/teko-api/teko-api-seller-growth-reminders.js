'use strict';

const { randomUUID } = require('node:crypto');
const { createDatabasePool } = require('./teko-api-db');
const { sendPushToUser } = require('./teko-api-push');

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const SELLER_GROWTH_ADVISORY_LOCK = 738201146;
const PUSH_RETRY_LIMIT = 3;
const PUSH_RETRY_DELAY_MS = DAY_MS;
const PUSH_PENDING_MAX_AGE_DAYS = 7;

function timeOf(value) {
  const time = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(time) ? time : null;
}

function daysSince(value, now) {
  const time = timeOf(value);
  return time === null ? -1 : (now - time) / DAY_MS;
}

function makeReminder({
  kind,
  shopId,
  shopName,
  title,
  body,
  route,
  icon,
  priority,
  cooldownDays,
  maxInWindow,
  windowDays,
}) {
  return {
    kind,
    reminderKey: `${kind}:${shopId || 'account'}`,
    shopId: shopId || null,
    shopName: shopName || null,
    title,
    body,
    route,
    icon,
    priority,
    cooldownDays,
    maxInWindow,
    windowDays,
  };
}

function getSellerGrowthReminder(row, now = Date.now()) {
  const shopId = row.shop_id ? String(row.shop_id) : '';
  const shopName = String(row.shop_name || 'votre boutique');
  if (!shopId) {
    const startedAt = timeOf(row.profile?.sellerOnboarding?.shopCreationStartedAt);
    const reminderStart = startedAt ?? timeOf(row.account_created_at);
    const requiredDelay = startedAt === null ? DAY_MS : 3 * HOUR_MS;
    if (reminderStart === null || now - reminderStart < requiredDelay) return null;
    return makeReminder({
      kind: 'complete_shop',
      title: 'Terminez la création de votre boutique',
      body: startedAt === null
        ? 'Votre boutique n’est pas encore créée. Ouvrez votre espace vendeur pour la configurer et présenter vos articles sur TEKO.'
        : 'Vous avez commencé la configuration de votre boutique. Reprenez-la pour la terminer et présenter vos articles sur TEKO.',
      route: 'SellerShop',
      icon: 'storefront-outline',
      priority: 1,
      cooldownDays: 3,
      maxInWindow: 3,
      windowDays: 30,
    });
  }

  const shopAgeDays = daysSince(row.shop_created_at, now);
  const productCount = Number(row.product_count || 0);
  const publishedProductCount = Number(row.published_product_count || 0);
  const draftProductCount = Number(row.draft_product_count || 0);
  const isKycApproved = row.kyc_approved === true;
  const isShopApproved = String(row.shop_status || '') === 'published';
  const isShopPublic = isShopApproved && String(row.shop_visibility || '') !== 'private';
  const certificationExpiresAt = timeOf(row.shop_data?.certificationExpiresAt);
  const hasLegacyActiveCertification = row.shop_data?.cert === true
    && (certificationExpiresAt === null || certificationExpiresAt > now);

  if (productCount === 0 && shopAgeDays >= 1) {
    return makeReminder({
      kind: 'add_products',
      shopId,
      shopName,
      title: 'Ajoutez vos premiers produits',
      body: `Votre boutique « ${shopName} » n’a pas encore de produit. Ajoutez vos articles pour commencer à les présenter dans l’application.`,
      route: 'SellerProducts',
      icon: 'cube-outline',
      priority: 2,
      cooldownDays: 5,
      maxInWindow: 3,
      windowDays: 30,
    });
  }

  if (productCount > 0 && isKycApproved && isShopApproved && !isShopPublic) {
    return makeReminder({
      kind: 'publish_shop',
      shopId,
      shopName,
      title: 'Votre boutique est prête à être rendue publique',
      body: `Votre boutique « ${shopName} » est approuvée, mais elle est encore privée. Rendez-la publique pour présenter vos produits aux clients.`,
      route: 'SellerShop',
      icon: 'eye-outline',
      priority: 3,
      cooldownDays: 7,
      maxInWindow: 3,
      windowDays: 30,
    });
  }

  if (productCount > 0 && draftProductCount > 0 && publishedProductCount === 0 && isKycApproved && isShopPublic) {
    return makeReminder({
      kind: 'publish_products',
      shopId,
      shopName,
      title: 'Finalisez la mise en ligne de vos produits',
      body: `Les produits de « ${shopName} » ne sont pas encore publiés. Consultez votre espace produits pour terminer leur mise en ligne.`,
      route: 'SellerProducts',
      icon: 'cube-outline',
      priority: 4,
      cooldownDays: 5,
      maxInWindow: 3,
      windowDays: 30,
    });
  }

  if (
    isShopPublic
    && isKycApproved
    && productCount >= 3
    && Number(row.active_certification_count || 0) === 0
    && Number(row.pending_certification_count || 0) === 0
    && !hasLegacyActiveCertification
  ) {
    return makeReminder({
      kind: 'certify_shop',
      shopId,
      shopName,
      title: 'Renforcez la confiance autour de votre boutique',
      body: `Votre boutique « ${shopName} » peut demander la certification TEKO. Consultez les conditions dans votre espace vendeur.`,
      route: 'Certification',
      icon: 'ribbon-outline',
      priority: 5,
      cooldownDays: 30,
      maxInWindow: 2,
      windowDays: 90,
    });
  }

  if (
    isShopPublic
    && publishedProductCount > 0
    && Number(row.active_or_pending_ad_count || 0) === 0
  ) {
    return makeReminder({
      kind: 'promote_shop',
      shopId,
      shopName,
      title: 'Faites connaître vos produits',
      body: `Mettez en avant un produit publié de « ${shopName} » avec TEKO Ads.`,
      route: 'SellerAds',
      icon: 'megaphone-outline',
      priority: 6,
      cooldownDays: 30,
      maxInWindow: 2,
      windowDays: 90,
    });
  }

  if (
    isShopPublic
    && publishedProductCount > 0
    && Number(row.existing_code_count || 0) === 0
  ) {
    return makeReminder({
      kind: 'create_discount_code',
      shopId,
      shopName,
      title: 'Proposez une remise à vos clients',
      body: `Créez un code de réduction pour les produits de « ${shopName} ».`,
      route: 'SellerCodes',
      icon: 'pricetag-outline',
      priority: 7,
      cooldownDays: 30,
      maxInWindow: 2,
      windowDays: 90,
    });
  }

  return null;
}

function historyAllowsReminder(reminder, userHistory, now = Date.now()) {
  const recent = Array.isArray(userHistory) ? userHistory : [];
  const globalCooldown = 3 * DAY_MS;
  const lastReminder = recent.reduce((latest, item) => {
    const createdAt = timeOf(item.created_at);
    return createdAt !== null && (latest === null || createdAt > latest) ? createdAt : latest;
  }, null);
  if (lastReminder !== null && now - lastReminder < globalCooldown) return false;

  const sameReminder = recent.filter((item) => (
    item.reminder_key === reminder.reminderKey
    && daysSince(item.created_at, now) <= reminder.windowDays
  ));
  if (sameReminder.length >= reminder.maxInWindow) return false;
  const lastSameReminder = sameReminder.reduce((latest, item) => {
    const createdAt = timeOf(item.created_at);
    return createdAt !== null && (latest === null || createdAt > latest) ? createdAt : latest;
  }, null);
  return lastSameReminder === null || now - lastSameReminder >= reminder.cooldownDays * DAY_MS;
}

async function getSellerProgressRows(client) {
  const result = await client.query(
    `SELECT u.id AS user_id,
            u.created_at AS account_created_at,
            u.profile,
            shop.id AS shop_id,
            shop.name AS shop_name,
            shop.status AS shop_status,
            shop.visibility AS shop_visibility,
            shop.data AS shop_data,
            shop.created_at AS shop_created_at,
            COALESCE(products.product_count, 0)::int AS product_count,
            COALESCE(products.published_product_count, 0)::int AS published_product_count,
            COALESCE(products.draft_product_count, 0)::int AS draft_product_count,
            COALESCE(codes.existing_code_count, 0)::int AS existing_code_count,
            COALESCE(ads.active_or_pending_ad_count, 0)::int AS active_or_pending_ad_count,
            COALESCE(certifications.active_certification_count, 0)::int AS active_certification_count,
            COALESCE(certifications.pending_certification_count, 0)::int AS pending_certification_count,
            (
              COALESCE(u.profile->>'kycStatus', '') = 'approved'
              OR EXISTS (
                SELECT 1
                  FROM teko_seller_kyc_submissions AS kyc
                 WHERE kyc.owner_id = u.id AND kyc.status = 'approved'
              )
            ) AS kyc_approved
       FROM teko_users AS u
       LEFT JOIN teko_shops AS shop
         ON shop.owner_id = u.id AND shop.status <> 'deleted'
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS product_count,
                COUNT(*) FILTER (WHERE product.status = 'published')::int AS published_product_count,
                COUNT(*) FILTER (WHERE product.status = 'draft')::int AS draft_product_count
           FROM teko_products AS product
          WHERE product.owner_id = u.id AND product.shop_id = shop.id
       ) AS products ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*) FILTER (WHERE code.status IN ('active', 'draft', 'pending_review'))::int AS existing_code_count
           FROM teko_seller_codes AS code
          WHERE code.owner_id = u.id AND code.shop_id = shop.id
       ) AS codes ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*) FILTER (
                  WHERE ad.status IN ('pending_payment', 'pending_review')
                     OR (ad.status = 'active' AND (ad.ends_at IS NULL OR ad.ends_at > now()))
                )::int AS active_or_pending_ad_count
           FROM teko_ads AS ad
          WHERE ad.owner_id = u.id AND ad.shop_id = shop.id
       ) AS ads ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*) FILTER (WHERE subscription.status = 'active' AND subscription.expires_at > now())::int AS active_certification_count,
                COUNT(*) FILTER (WHERE subscription.status = 'pending_payment')::int AS pending_certification_count
           FROM teko_seller_certification_subscriptions AS subscription
          WHERE subscription.owner_id = u.id AND subscription.shop_id = shop.id
       ) AS certifications ON true
      LEFT JOIN teko_user_settings AS user_settings ON user_settings.user_id = u.id
      WHERE u.role = 'Vendeur'
        AND u.disabled_at IS NULL
        AND COALESCE((user_settings.settings->>'notifications')::boolean, true) = true
      ORDER BY u.created_at ASC, shop.created_at ASC NULLS FIRST`,
  );
  return result.rows;
}

async function getReminderHistory(client, now) {
  const result = await client.query(
    `SELECT user_id, data->>'reminderKey' AS reminder_key, created_at
       FROM teko_notifications
      WHERE data->>'type' = 'seller_growth_reminder'
        AND created_at >= $1`,
    [new Date(now - 90 * DAY_MS).toISOString()],
  );
  const history = new Map();
  for (const row of result.rows) {
    const rows = history.get(row.user_id) || [];
    rows.push(row);
    history.set(row.user_id, rows);
  }
  return history;
}

async function createDueSellerReminders(pool, now = Date.now()) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [SELLER_GROWTH_ADVISORY_LOCK]);
    const sellerRows = await getSellerProgressRows(client);
    const history = await getReminderHistory(client, now);
    const bestBySeller = new Map();
    for (const row of sellerRows) {
      const candidate = getSellerGrowthReminder(row, now);
      if (!candidate) continue;
      if (!historyAllowsReminder(candidate, history.get(row.user_id) || [], now)) continue;
      const current = bestBySeller.get(row.user_id);
      if (!current || candidate.priority < current.reminder.priority) {
        bestBySeller.set(row.user_id, { row, reminder: candidate });
      }
    }

    const created = [];
    for (const [userId, candidate] of bestBySeller) {
      const userHistory = history.get(userId) || [];
      if (!historyAllowsReminder(candidate.reminder, userHistory, now)) continue;
      const { reminder, row } = candidate;
      const data = {
        type: 'seller_growth_reminder',
        reminderKind: reminder.kind,
        reminderKey: reminder.reminderKey,
        recipientRole: 'Vendeur',
        route: reminder.route,
        icon: reminder.icon,
        pushStatus: 'pending',
        pushAttempts: 0,
        ...(reminder.shopId ? { shopId: reminder.shopId } : {}),
      };
      const notification = await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'seller', $3, $4, $5::jsonb)
         RETURNING id, user_id, title, body, data, created_at`,
        [
          `growth-reminder-${randomUUID()}`,
          row.user_id,
          reminder.title,
          reminder.body,
          JSON.stringify(data),
        ],
      );
      created.push(notification.rows[0]);
      userHistory.push({ reminder_key: reminder.reminderKey, created_at: new Date(now).toISOString() });
      history.set(userId, userHistory);
    }
    await client.query('COMMIT');
    return created;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function getPendingPushReminders(pool, now = Date.now()) {
  const result = await pool.query(
    `SELECT notification.id, notification.user_id, notification.title, notification.body, notification.data
       FROM teko_notifications AS notification
       JOIN teko_users AS user_account ON user_account.id = notification.user_id
       LEFT JOIN teko_user_settings AS settings ON settings.user_id = notification.user_id
      WHERE notification.data->>'type' = 'seller_growth_reminder'
        AND COALESCE(notification.data->>'pushStatus', 'pending') = 'pending'
        AND COALESCE((notification.data->>'pushAttempts')::int, 0) < $1
        AND notification.read_at IS NULL
        AND notification.created_at >= $2
        AND user_account.disabled_at IS NULL
        AND COALESCE((settings.settings->>'notifications')::boolean, true) = true
        AND (
          notification.data->>'pushNextAttemptAt' IS NULL
          OR (notification.data->>'pushNextAttemptAt')::timestamptz <= $3
        )
      ORDER BY notification.created_at ASC
      LIMIT 500`,
    [
      PUSH_RETRY_LIMIT,
      new Date(now - PUSH_PENDING_MAX_AGE_DAYS * DAY_MS).toISOString(),
      new Date(now).toISOString(),
    ],
  );
  return result.rows;
}

async function recordPushAttempt(pool, notification, { status, attempts, nextAttemptAt = null }) {
  await pool.query(
    `UPDATE teko_notifications
        SET data = data || jsonb_build_object(
          'pushStatus', $2::text,
          'pushAttempts', $3::int,
          'pushNextAttemptAt', $4::text
        )
      WHERE id = $1 AND data->>'type' = 'seller_growth_reminder'`,
    [notification.id, status, attempts, nextAttemptAt],
  );
}

async function deliverSellerReminderPushes(pool, now = Date.now(), pushSender = sendPushToUser) {
  const pending = await getPendingPushReminders(pool, now);
  const summary = { sent: 0, waitingForDevice: 0, retrying: 0, failed: 0 };
  for (const notification of pending) {
    const currentAttempts = Number(notification.data?.pushAttempts || 0);
    try {
      const delivery = await pushSender(pool, notification.user_id, {
        title: notification.title,
        body: notification.body,
        data: notification.data,
      });
      if (delivery.reason === 'no_push_token') {
        await recordPushAttempt(pool, notification, {
          status: 'pending',
          attempts: currentAttempts,
          nextAttemptAt: new Date(now + PUSH_RETRY_DELAY_MS).toISOString(),
        });
        summary.waitingForDevice += 1;
        continue;
      }
      const sent = delivery.accepted > 0;
      const attempts = currentAttempts + 1;
      const status = sent ? 'sent' : attempts >= PUSH_RETRY_LIMIT ? 'failed' : 'pending';
      await recordPushAttempt(pool, notification, {
        status,
        attempts,
        nextAttemptAt: status === 'pending' ? new Date(now + PUSH_RETRY_DELAY_MS).toISOString() : null,
      });
      if (sent) summary.sent += 1;
      else if (status === 'failed') summary.failed += 1;
      else summary.retrying += 1;
    } catch {
      const attempts = currentAttempts + 1;
      const status = attempts >= PUSH_RETRY_LIMIT ? 'failed' : 'pending';
      await recordPushAttempt(pool, notification, {
        status,
        attempts,
        nextAttemptAt: status === 'pending' ? new Date(now + PUSH_RETRY_DELAY_MS).toISOString() : null,
      });
      if (status === 'failed') summary.failed += 1;
      else summary.retrying += 1;
    }
  }
  return summary;
}

async function runSellerGrowthReminders(pool) {
  const created = await createDueSellerReminders(pool);
  const delivery = await deliverSellerReminderPushes(pool);
  return {
    notificationsCreated: created.length,
    ...delivery,
  };
}

module.exports = {
  createDueSellerReminders,
  deliverSellerReminderPushes,
  getPendingPushReminders,
  getSellerGrowthReminder,
  historyAllowsReminder,
  runSellerGrowthReminders,
};

if (require.main === module) {
  const pool = createDatabasePool();
  runSellerGrowthReminders(pool)
    .then((summary) => console.log(JSON.stringify(summary)))
    .catch((error) => {
      console.error('Seller growth reminders failed:', error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
