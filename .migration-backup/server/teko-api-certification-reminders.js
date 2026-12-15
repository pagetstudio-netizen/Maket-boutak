const { randomUUID } = require('node:crypto');
const { createDatabasePool } = require('./teko-api-db');
const { sendExpoPushMessages } = require('./teko-api-push');

async function expireCertificationSubscriptions(pool) {
  const expired = await pool.query(
    `UPDATE teko_seller_certification_subscriptions
        SET status = 'expired', updated_at = now()
      WHERE status = 'active' AND expires_at <= now()
      RETURNING shop_id`,
  );
  const shopIds = [...new Set(expired.rows.map((row) => row.shop_id))];
  if (shopIds.length) {
    await pool.query(
      `UPDATE teko_shops AS shop
          SET data = COALESCE(shop.data, '{}'::jsonb) || jsonb_build_object('cert', false),
              updated_at = now()
        WHERE shop.id = ANY($1::text[])
          AND NOT EXISTS (
            SELECT 1
              FROM teko_seller_certification_subscriptions AS current
             WHERE current.shop_id = shop.id
               AND current.status = 'active'
               AND current.expires_at > now()
          )`,
      [shopIds],
    );
  }
  return expired.rowCount;
}

async function getDueCertificationReminders(pool) {
  const result = await pool.query(
    `SELECT subscription.id AS subscription_id,
            subscription.owner_id,
            subscription.shop_id,
            subscription.expires_at,
            COALESCE(shop.name, 'votre boutique') AS shop_name,
            CASE WHEN subscription.expires_at <= now() + interval '2 days' THEN 2 ELSE 5 END AS days_before
       FROM teko_seller_certification_subscriptions AS subscription
       JOIN teko_shops AS shop ON shop.id = subscription.shop_id
      WHERE subscription.status = 'active'
        AND subscription.expires_at > now() + interval '1 day'
        AND subscription.expires_at <= now() + interval '5 days'
        AND (
          (subscription.expires_at > now() + interval '4 days'
           AND subscription.expires_at <= now() + interval '5 days')
          OR
          (subscription.expires_at > now() + interval '1 day'
           AND subscription.expires_at <= now() + interval '2 days')
        )
        AND NOT EXISTS (
          SELECT 1
            FROM teko_seller_certification_reminders AS reminder
           WHERE reminder.subscription_id = subscription.id
             AND reminder.days_before = CASE WHEN subscription.expires_at <= now() + interval '2 days' THEN 2 ELSE 5 END
             AND reminder.status = 'sent'
        )
      ORDER BY subscription.expires_at ASC`,
  );
  return result.rows;
}

async function prepareReminder(pool, subscription) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT id, owner_id, shop_id, status, expires_at
         FROM teko_seller_certification_subscriptions
        WHERE id = $1
        FOR UPDATE`,
      [subscription.subscription_id],
    );
    if (!current.rowCount || current.rows[0].status !== 'active' || new Date(current.rows[0].expires_at) <= new Date()) {
      await client.query('ROLLBACK');
      return null;
    }

    const reminder = await client.query(
      `INSERT INTO teko_seller_certification_reminders
         (id, subscription_id, owner_id, shop_id, days_before, status, attempts)
       VALUES ($1, $2, $3, $4, $5, 'pending', 1)
       ON CONFLICT (subscription_id, days_before)
       DO UPDATE SET status = 'pending',
                     attempts = teko_seller_certification_reminders.attempts + 1,
                     last_error = NULL,
                     updated_at = now()
       WHERE teko_seller_certification_reminders.status <> 'sent'
       RETURNING id`,
      [
        `cert-reminder-${randomUUID()}`,
        current.rows[0].id,
        current.rows[0].owner_id,
        current.rows[0].shop_id,
        subscription.days_before,
      ],
    );
    if (!reminder.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }
    const reminderId = reminder.rows[0].id;
    const days = Number(subscription.days_before);
    const title = 'Votre certification expire bientôt';
    const body = `L’abonnement de ${subscription.shop_name} expire dans ${days} jours. Renouvelez-le pour conserver le badge.`;
    await client.query(
      `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
       VALUES ($1, $2, 'certification', $3, $4, $5::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        `notification-${reminderId}`,
        current.rows[0].owner_id,
        title,
        body,
        JSON.stringify({
          type: 'certification_expiry',
          subscriptionId: current.rows[0].id,
          shopId: current.rows[0].shop_id,
          daysBefore: days,
          expiresAt: current.rows[0].expires_at,
        }),
      ],
    );
    await client.query('COMMIT');
    return {
      id: reminderId,
      subscriptionId: current.rows[0].id,
      ownerId: current.rows[0].owner_id,
      shopId: current.rows[0].shop_id,
      title,
      body,
      daysBefore: days,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function deliverReminder(pool, reminder) {
  const tokenResult = await pool.query(
    `SELECT token
       FROM teko_push_tokens
      WHERE user_id = $1 AND enabled = true
        AND COALESCE(
          (SELECT (settings->>'notifications')::boolean
             FROM teko_user_settings
            WHERE user_id = $1),
          true
        ) = true`,
    [reminder.ownerId],
  );
  const tokens = tokenResult.rows.map((row) => row.token);
  if (!tokens.length) {
    await pool.query(
      `UPDATE teko_seller_certification_reminders
          SET last_error = 'No enabled Expo push token is registered.', updated_at = now()
        WHERE id = $1 AND status = 'pending'`,
      [reminder.id],
    );
    return { delivered: false, reason: 'no_push_token' };
  }

  try {
    const delivery = await sendExpoPushMessages(tokens, {
      title: reminder.title,
      body: reminder.body,
      channelId: 'certification-reminders',
      data: {
        type: 'certification_expiry',
        subscriptionId: reminder.subscriptionId,
        shopId: reminder.shopId,
        daysBefore: reminder.daysBefore,
      },
    });
    const invalidTokens = delivery.errors
      .filter((item) => item.code === 'DeviceNotRegistered')
      .map((item) => item.token);
    if (invalidTokens.length) {
      await pool.query(
        'UPDATE teko_push_tokens SET enabled = false, updated_at = now() WHERE token = ANY($1::text[])',
        [invalidTokens],
      );
    }
    const status = delivery.accepted > 0 ? 'sent' : 'failed';
    await pool.query(
      `UPDATE teko_seller_certification_reminders
          SET status = $2,
              sent_at = CASE WHEN $2 = 'sent' THEN now() ELSE sent_at END,
              last_error = $3,
              updated_at = now()
        WHERE id = $1`,
      [reminder.id, status, delivery.errors[0]?.code || null],
    );
    return { delivered: delivery.accepted > 0, failedTokens: delivery.errors.length };
  } catch (error) {
    await pool.query(
      `UPDATE teko_seller_certification_reminders
          SET status = 'failed', last_error = $2, updated_at = now()
        WHERE id = $1`,
      [reminder.id, String(error.message || 'Push delivery failed.').slice(0, 300)],
    );
    return { delivered: false, reason: 'expo_request_failed' };
  }
}

async function runCertificationReminders(pool) {
  const expired = await expireCertificationSubscriptions(pool);
  const due = await getDueCertificationReminders(pool);
  const summary = { expired, remindersCreated: 0, pushSent: 0, pushPending: 0, pushFailed: 0 };
  for (const subscription of due) {
    const reminder = await prepareReminder(pool, subscription);
    if (!reminder) continue;
    summary.remindersCreated += 1;
    const result = await deliverReminder(pool, reminder);
    if (result.delivered) summary.pushSent += 1;
    else if (result.reason === 'no_push_token') summary.pushPending += 1;
    else summary.pushFailed += 1;
  }
  return summary;
}

module.exports = { runCertificationReminders, sendExpoPushMessages };

if (require.main === module) {
  const pool = createDatabasePool();
  runCertificationReminders(pool)
    .then((summary) => {
      console.log(JSON.stringify(summary));
    })
    .catch((error) => {
      console.error('Certification reminders failed:', error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
