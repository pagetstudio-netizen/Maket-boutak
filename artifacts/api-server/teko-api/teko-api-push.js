const { randomUUID } = require('node:crypto');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function expoPushError(code, status) {
  return Object.assign(new Error('The Expo Push service request failed.'), {
    pushErrorCode: code,
    ...(Number.isInteger(status) ? { pushHttpStatus: status } : {}),
  });
}

function pushErrorSummary(errors) {
  const counts = new Map();
  for (const item of errors) {
    counts.set(item.code, (counts.get(item.code) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([code, count]) => ({ code: String(code).slice(0, 100), count }))
    .sort((left, right) => left.code.localeCompare(right.code));
}

function isPushSchemaError(error) {
  return ['42P01', '42703'].includes(error?.code);
}

function pushStorageError() {
  return Object.assign(
    new Error('Le stockage des notifications push n’est pas prêt sur l’API TEKO. Appliquez la mise à jour du schéma PostgreSQL Plesk.'),
    {
      status: 503,
      code: 'PUSH_STORAGE_NOT_READY',
      safeMessage: 'Le stockage des notifications push n’est pas prêt sur l’API TEKO. Appliquez la mise à jour du schéma PostgreSQL Plesk.',
    },
  );
}

async function sendExpoPushMessages(tokens, message, fetchImpl = globalThis.fetch) {
  let accepted = 0;
  const errors = [];
  const accessToken = process.env.EXPO_ACCESS_TOKEN;

  for (let offset = 0; offset < tokens.length; offset += 100) {
    const batch = tokens.slice(offset, offset + 100);
    let response;
    try {
      response = await fetchImpl(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(batch.map((token) => ({
          to: token,
          title: message.title,
          body: message.body,
          sound: 'default',
          priority: 'high',
          channelId: message.channelId || 'teko-notifications',
          data: message.data,
        }))),
      });
    } catch {
      throw expoPushError('EXPO_PUSH_NETWORK_ERROR');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = response.status === 401 || response.status === 403
        ? 'EXPO_PUSH_ACCESS_DENIED'
        : response.status === 429
          ? 'EXPO_PUSH_RATE_LIMITED'
          : 'EXPO_PUSH_HTTP_ERROR';
      throw expoPushError(code, response.status);
    }

    const tickets = Array.isArray(payload.data) ? payload.data : [];
    if (tickets.length !== batch.length) {
      throw expoPushError('EXPO_PUSH_INVALID_RESPONSE', response.status);
    }
    tickets.forEach((ticket, index) => {
      if (ticket?.status === 'ok') accepted += 1;
      else errors.push({
        token: batch[index],
        code: ticket?.details?.error || 'PUSH_SEND_FAILED',
      });
    });
  }
  return { accepted, errors };
}

async function sendPushToUser(pool, userId, message) {
  const result = await pool.query(
    `SELECT token
       FROM teko_push_tokens
      WHERE user_id = $1 AND enabled = true
        AND COALESCE(
          (SELECT (settings->>'notifications')::boolean
             FROM teko_user_settings
            WHERE user_id = $1),
          true
        ) = true`,
    [userId],
  );
  const tokens = result.rows.map((row) => row.token);
  if (!tokens.length) return { accepted: 0, errors: [], reason: 'no_push_token' };

  const delivery = await sendExpoPushMessages(tokens, message);
  const invalidTokens = delivery.errors
    .filter((item) => item.code === 'DeviceNotRegistered')
    .map((item) => item.token);
  if (invalidTokens.length) {
    await pool.query(
      'UPDATE teko_push_tokens SET enabled = false, updated_at = now() WHERE token = ANY($1::text[])',
      [invalidTokens],
    );
  }
  return delivery;
}

const ALLOWED_BROADCAST_AUDIENCES = new Set(['all', 'Client', 'Vendeur', 'kyc_unverified', 'kyc_verified']);

function buildAudienceWhereClause(audience) {
  switch (audience) {
    case 'Client':
      return "u.role = 'Client'";
    case 'Vendeur':
      return "u.role = 'Vendeur'";
    case 'kyc_verified':
      return "u.role = 'Vendeur' AND (COALESCE(u.profile->>'kycStatus', '') = 'approved' OR EXISTS (SELECT 1 FROM teko_seller_kyc_submissions k WHERE k.owner_id = u.id AND k.status = 'approved'))";
    case 'kyc_unverified':
      return "u.role = 'Vendeur' AND COALESCE(u.profile->>'kycStatus', '') <> 'approved' AND NOT EXISTS (SELECT 1 FROM teko_seller_kyc_submissions k WHERE k.owner_id = u.id AND k.status = 'approved')";
    case 'all':
    default:
      return 'true';
  }
}

async function sendPushBroadcast(pool, { audience = 'all', title, body, data = {} }, pushSender = sendExpoPushMessages) {
  const normalizedAudience = ALLOWED_BROADCAST_AUDIENCES.has(audience) ? audience : 'all';
  const audienceWhere = buildAudienceWhereClause(normalizedAudience);
  let usersResult;
  try {
    usersResult = await pool.query(
      `SELECT u.id
         FROM teko_users u
        WHERE u.status = 'active'
          AND ${audienceWhere}`,
    );
  } catch (error) {
    if (isPushSchemaError(error)) throw pushStorageError();
    throw error;
  }
  const userIds = usersResult.rows.map((row) => row.id);
  if (!userIds.length) {
    return { recipients: 0, targetedTokens: 0, accepted: 0, failed: 0, pushErrors: [] };
  }

  const recipientRole = normalizedAudience === 'Client'
    ? 'Client'
    : ['Vendeur', 'kyc_verified', 'kyc_unverified'].includes(normalizedAudience)
      ? 'Vendeur'
      : undefined;
  const notificationData = {
    ...data,
    type: 'admin_broadcast',
    audience: normalizedAudience,
    ...(recipientRole ? { recipientRole } : {}),
  };
  const payloadData = JSON.stringify(notificationData);
  for (let offset = 0; offset < userIds.length; offset += 250) {
    const batchUserIds = userIds.slice(offset, offset + 250);
    const ids = batchUserIds.map(() => `notif-${randomUUID()}`);
    try {
      await pool.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         SELECT id, user_id, 'announcement', $3, $4, $5::jsonb
           FROM unnest($1::text[], $2::text[]) AS t(id, user_id)`,
        [ids, batchUserIds, title, body, payloadData],
      );
    } catch (error) {
      if (isPushSchemaError(error)) throw pushStorageError();
      throw error;
    }
  }

  let tokensResult;
  try {
    tokensResult = await pool.query(
      `SELECT DISTINCT pt.token
         FROM teko_push_tokens pt
         JOIN teko_users u ON u.id = pt.user_id
         LEFT JOIN teko_user_settings us ON us.user_id = u.id
        WHERE pt.enabled = true
          AND u.status = 'active'
          AND ${audienceWhere}
          AND COALESCE((us.settings->>'notifications')::boolean, true) = true`,
    );
  } catch (error) {
    if (isPushSchemaError(error)) {
      return {
        recipients: userIds.length,
        targetedTokens: 0,
        accepted: 0,
        failed: 0,
        pushErrors: [{
          code: isPushSchemaError(error) ? 'PUSH_DEVICE_REGISTRATION_NOT_READY' : 'PUSH_DEVICE_LOOKUP_FAILED',
          count: 0,
        }],
      };
    }
    throw error;
  }
  const tokens = tokensResult.rows.map((row) => row.token);
  if (!tokens.length) {
    return { recipients: userIds.length, targetedTokens: 0, accepted: 0, failed: 0, pushErrors: [] };
  }

  let delivery;
  try {
    delivery = await pushSender(tokens, {
      title,
      body,
      channelId: 'teko-notifications',
      data: notificationData,
    });
  } catch (error) {
    if (!error?.pushErrorCode) throw error;
    return {
      recipients: userIds.length,
      targetedTokens: tokens.length,
      accepted: 0,
      failed: tokens.length,
      pushErrors: [{ code: error.pushErrorCode, count: tokens.length }],
    };
  }
  const invalidTokens = delivery.errors
    .filter((item) => item.code === 'DeviceNotRegistered')
    .map((item) => item.token);
  const cleanupErrors = [];
  if (invalidTokens.length) {
    try {
      await pool.query(
        'UPDATE teko_push_tokens SET enabled = false, updated_at = now() WHERE token = ANY($1::text[])',
        [invalidTokens],
      );
    } catch {
      cleanupErrors.push({ code: 'PUSH_TOKEN_CLEANUP_FAILED', count: invalidTokens.length });
    }
  }
  const pushErrors = pushErrorSummary(delivery.errors);
  if (cleanupErrors.length) pushErrors.push(...cleanupErrors);
  return {
    recipients: userIds.length,
    targetedTokens: tokens.length,
    accepted: delivery.accepted,
    failed: delivery.errors.length,
    pushErrors,
  };
}

module.exports = { sendExpoPushMessages, sendPushToUser, sendPushBroadcast };
