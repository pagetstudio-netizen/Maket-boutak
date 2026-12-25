const { randomUUID } = require('node:crypto');
const { isBelowTargetSql, loadAppUpdateConfig } = require('./teko-app-updates');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;
const EXPO_BATCH_CONCURRENCY = 3;
const EXPO_REQUESTS_PER_SECOND = 5;
const BROADCAST_USER_PAGE_SIZE = 250;
const BROADCAST_TOKEN_PAGE_SIZE = 500;
const MAX_QUEUED_BROADCASTS = 25;

const broadcastQueue = [];
let broadcastQueueRunning = false;
let broadcastQueueScheduled = false;
const expoRequestQueue = [];
let activeExpoRequests = 0;
let nextExpoRequestAt = 0;
let expoRequestTimer = null;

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
  const batches = [];
  for (let offset = 0; offset < tokens.length; offset += EXPO_BATCH_SIZE) {
    batches.push(tokens.slice(offset, offset + EXPO_BATCH_SIZE));
  }
  let nextBatchIndex = 0;
  let firstError;

  async function sendNextBatches() {
    while (!firstError && nextBatchIndex < batches.length) {
      const batch = batches[nextBatchIndex++];
      try {
        const result = await sendExpoPushBatch(batch, message, fetchImpl, accessToken);
        accepted += result.accepted;
        errors.push(...result.errors);
      } catch (error) {
        firstError = error;
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(EXPO_BATCH_CONCURRENCY, batches.length) },
      () => sendNextBatches(),
    ),
  );
  if (firstError) throw firstError;
  return { accepted, errors };
}

async function sendExpoPushBatch(batch, message, fetchImpl, accessToken) {
  let response;
  let payload;
  try {
    ({ response, payload } = await withExpoRequestSlot(async () => {
      const response = await fetchImpl(EXPO_PUSH_URL, {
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
      return { response, payload: await response.json().catch(() => ({})) };
    }));
  } catch {
    throw expoPushError('EXPO_PUSH_NETWORK_ERROR');
  }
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
  let accepted = 0;
  const errors = [];
  tickets.forEach((ticket, index) => {
    if (ticket?.status === 'ok') accepted += 1;
    else errors.push({
      token: batch[index],
      code: ticket?.details?.error || 'PUSH_SEND_FAILED',
    });
  });
  return { accepted, errors };
}

function withExpoRequestSlot(send) {
  return new Promise((resolve, reject) => {
    expoRequestQueue.push({ send, resolve, reject });
    drainExpoRequestQueue();
  });
}

function drainExpoRequestQueue() {
  if (expoRequestTimer || !expoRequestQueue.length || activeExpoRequests >= EXPO_BATCH_CONCURRENCY) return;
  const delay = Math.max(0, nextExpoRequestAt - Date.now());
  if (delay > 0) {
    expoRequestTimer = setTimeout(() => {
      expoRequestTimer = null;
      drainExpoRequestQueue();
    }, delay);
    return;
  }

  const request = expoRequestQueue.shift();
  activeExpoRequests += 1;
  nextExpoRequestAt = Date.now() + 1000 / EXPO_REQUESTS_PER_SECOND;
  Promise.resolve().then(request.send).then(request.resolve, request.reject).finally(() => {
    activeExpoRequests -= 1;
    drainExpoRequestQueue();
  });
  drainExpoRequestQueue();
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

async function sendPushToUsers(pool, userIds, message) {
  const recipients = [...new Set((userIds || []).map((userId) => String(userId || '').trim()).filter(Boolean))];
  if (!recipients.length) return { accepted: 0, errors: [], reason: 'no_recipients' };

  const result = await pool.query(
    `SELECT DISTINCT t.token
       FROM teko_push_tokens t
      WHERE t.user_id = ANY($1::text[])
        AND t.enabled = true
        AND COALESCE(
          (SELECT (settings->>'notifications')::boolean
             FROM teko_user_settings
            WHERE user_id = t.user_id),
          true
        ) = true`,
    [recipients],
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

const APP_UPDATE_AUDIENCES = {
  app_outdated_android: ['android'],
  app_outdated_ios: ['ios'],
  app_outdated: ['android', 'ios'],
};
const ALLOWED_BROADCAST_AUDIENCES = new Set([
  'all', 'Client', 'Vendeur', 'kyc_unverified', 'kyc_verified', 'ads_none',
  ...Object.keys(APP_UPDATE_AUDIENCES),
]);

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
    case 'ads_none':
      return "u.role = 'Vendeur' AND NOT EXISTS (SELECT 1 FROM teko_ads a WHERE a.owner_id = u.id)";
    case 'all':
      return "u.role IN ('Client', 'Vendeur')";
    default:
      throw Object.assign(new Error('Unsupported notification audience.'), {
        status: 400,
        code: 'INVALID_BROADCAST_AUDIENCE',
      });
  }
}

function appUpdateTrackingError() {
  return Object.assign(
    new Error('Le suivi des versions doit être installé pour cibler les anciennes versions de TEKO.'),
    {
      status: 503,
      code: 'APP_UPDATE_MIGRATION_REQUIRED',
      safeMessage: 'Le suivi des versions doit être installé sur l’API TEKO pour cibler ces comptes.',
    },
  );
}

async function resolveAudienceFilter(pool, audience, firstParameter = 3) {
  if (!Object.hasOwn(APP_UPDATE_AUDIENCES, audience)) {
    return { where: buildAudienceWhereClause(audience), params: [] };
  }

  let config;
  try {
    config = await loadAppUpdateConfig(pool);
  } catch (error) {
    if (isPushSchemaError(error)) throw appUpdateTrackingError();
    throw error;
  }

  const targets = APP_UPDATE_AUDIENCES[audience]
    .filter((platform) => config[platform].currentVersion && config[platform].currentBuild);
  if (!targets.length) {
    throw Object.assign(
      new Error('Configurez une version et un build courants avant de cibler les anciennes versions.'),
      {
        status: 409,
        code: 'APP_UPDATE_TARGET_NOT_CONFIGURED',
        safeMessage: 'Configurez la version et le build courants dans les règles de mise à jour avant de choisir cette cible.',
      },
    );
  }

  let nextParameter = firstParameter;
  const params = [];
  const platformClauses = targets.map((platform) => {
    const versionParameter = `$${nextParameter++}`;
    const buildParameter = `$${nextParameter++}`;
    params.push(config[platform].currentVersion, config[platform].currentBuild);
    return `(latest.platform = '${platform}' AND ${isBelowTargetSql(
      'latest.app_version',
      'latest.app_build',
      versionParameter,
      buildParameter,
    )})`;
  });

  return {
    where: `EXISTS (
      SELECT 1
        FROM (
          SELECT DISTINCT ON (e.user_id, e.platform)
                 e.user_id, e.platform, e.app_version, e.app_build
            FROM teko_app_update_events e
           WHERE e.user_id IS NOT NULL
           ORDER BY e.user_id, e.platform, e.occurred_at DESC
        ) latest
       WHERE latest.user_id = u.id
         AND (${platformClauses.join(' OR ')})
    )`,
    params,
  };
}

async function countPushBroadcastAudience(pool, { audience = 'all', popup = true } = {}) {
  if (!ALLOWED_BROADCAST_AUDIENCES.has(audience)) {
    throw Object.assign(new Error('Unsupported notification audience.'), {
      status: 400,
      code: 'INVALID_BROADCAST_AUDIENCE',
    });
  }

  const filter = await resolveAudienceFilter(pool, audience, 1);
  const popupPreferenceFilter = popup
    ? `AND COALESCE(
         (SELECT (settings->>'notifications')::boolean
            FROM teko_user_settings
           WHERE user_id = u.id),
         true
       ) = true
       AND COALESCE(
         (SELECT (settings->>'promotions')::boolean
            FROM teko_user_settings
           WHERE user_id = u.id),
         true
       ) = true`
    : '';
  try {
    const result = await pool.query(
      `WITH eligible_users AS (
         SELECT u.id
           FROM teko_users u
          WHERE u.status = 'active'
            AND ${filter.where}
            ${popupPreferenceFilter}
       )
       SELECT count(DISTINCT eligible_users.id)::int AS recipients,
              count(DISTINCT push_tokens.user_id)::int AS push_accounts,
              count(DISTINCT push_tokens.token)::int AS push_devices
         FROM eligible_users
         LEFT JOIN teko_push_tokens push_tokens
           ON push_tokens.user_id = eligible_users.id
          AND push_tokens.enabled = true
          AND COALESCE(
            (SELECT (settings->>'notifications')::boolean
               FROM teko_user_settings
              WHERE user_id = eligible_users.id),
            true
          ) = true
          ${popup ? `AND COALESCE(
            (SELECT (settings->>'promotions')::boolean
               FROM teko_user_settings
              WHERE user_id = eligible_users.id),
            true
          ) = true` : ''}`,
      filter.params,
    );
    return {
      audience,
      recipients: Number(result.rows[0]?.recipients || 0),
      pushAccounts: Number(result.rows[0]?.push_accounts || 0),
      pushDevices: Number(result.rows[0]?.push_devices || 0),
    };
  } catch (error) {
    if (isPushSchemaError(error) && Object.hasOwn(APP_UPDATE_AUDIENCES, audience)) {
      throw appUpdateTrackingError();
    }
    if (isPushSchemaError(error)) throw pushStorageError();
    throw error;
  }
}

async function sendPushBroadcast(pool, { audience = 'all', title, body, data = {} }, pushSender = sendExpoPushMessages) {
  if (!ALLOWED_BROADCAST_AUDIENCES.has(audience)) {
    throw Object.assign(new Error('Unsupported notification audience.'), {
      status: 400,
      code: 'INVALID_BROADCAST_AUDIENCE',
    });
  }
  const normalizedAudience = audience;
  const audienceFilter = await resolveAudienceFilter(pool, normalizedAudience, 3);
  const audienceWhere = audienceFilter.where;
  const recipientRole = normalizedAudience === 'Client'
    ? 'Client'
    : ['Vendeur', 'kyc_verified', 'kyc_unverified', 'ads_none'].includes(normalizedAudience)
      ? 'Vendeur'
      : undefined;
  const popup = data.popup && typeof data.popup === 'object' && !Array.isArray(data.popup)
    ? { ...data.popup, enabled: true, viewCount: 0 }
    : null;
  const popupPreferenceFilter = popup
    ? `AND COALESCE(
         (SELECT (settings->>'notifications')::boolean
            FROM teko_user_settings
           WHERE user_id = u.id),
         true
       ) = true
       AND COALESCE(
         (SELECT (settings->>'promotions')::boolean
            FROM teko_user_settings
           WHERE user_id = u.id),
         true
       ) = true`
    : '';
  const popupTokenPreferenceFilter = popup
    ? "AND COALESCE((us.settings->>'promotions')::boolean, true) = true"
    : '';
  const notificationData = {
    ...data,
    ...(popup ? { popup } : {}),
    type: 'admin_broadcast',
    audience: normalizedAudience,
    ...(recipientRole ? { recipientRole } : {}),
  };
  const payloadData = JSON.stringify(notificationData);

  let recipients = 0;
  let userCursor = '';
  while (true) {
    let usersResult;
    try {
      usersResult = await pool.query(
        `SELECT u.id
           FROM teko_users u
          WHERE u.status = 'active'
            AND ${audienceWhere}
            ${popupPreferenceFilter}
            AND u.id > $1
          ORDER BY u.id
          LIMIT $2`,
        [userCursor, BROADCAST_USER_PAGE_SIZE, ...audienceFilter.params],
      );
    } catch (error) {
      if (isPushSchemaError(error) && Object.hasOwn(APP_UPDATE_AUDIENCES, normalizedAudience)) {
        throw appUpdateTrackingError();
      }
      if (isPushSchemaError(error)) throw pushStorageError();
      throw error;
    }
    const userIds = usersResult.rows.map((row) => row.id);
    if (!userIds.length) break;

    const ids = userIds.map(() => `notif-${randomUUID()}`);
    try {
      await pool.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         SELECT id, user_id, 'announcement', $3, $4, $5::jsonb
           FROM unnest($1::text[], $2::text[]) AS t(id, user_id)`,
        [ids, userIds, title, body, payloadData],
      );
    } catch (error) {
      if (isPushSchemaError(error)) throw pushStorageError();
      throw error;
    }
    recipients += userIds.length;
    userCursor = userIds[userIds.length - 1];
  }

  if (!recipients) {
    return { recipients: 0, targetedTokens: 0, accepted: 0, failed: 0, pushErrors: [] };
  }

  let targetedTokens = 0;
  let accepted = 0;
  let failed = 0;
  let tokenCursor = '';
  const pushErrorCounts = new Map();
  const addPushErrorCount = (code, count) => {
    pushErrorCounts.set(code, (pushErrorCounts.get(code) || 0) + count);
  };
  while (true) {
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
            AND COALESCE((us.settings->>'notifications')::boolean, true) = true
             ${popupTokenPreferenceFilter}
            AND pt.token > $1
          ORDER BY pt.token
          LIMIT $2`,
        [tokenCursor, BROADCAST_TOKEN_PAGE_SIZE, ...audienceFilter.params],
      );
    } catch (error) {
      if (isPushSchemaError(error)) {
        if (Object.hasOwn(APP_UPDATE_AUDIENCES, normalizedAudience)) throw appUpdateTrackingError();
        addPushErrorCount('PUSH_DEVICE_REGISTRATION_NOT_READY', 0);
        break;
      }
      throw error;
    }
    const tokens = tokensResult.rows.map((row) => row.token);
    if (!tokens.length) break;
    targetedTokens += tokens.length;
    tokenCursor = tokens[tokens.length - 1];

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
      failed += tokens.length;
      addPushErrorCount(error.pushErrorCode, tokens.length);
      continue;
    }

    accepted += delivery.accepted;
    failed += delivery.errors.length;
    for (const { code, count } of pushErrorSummary(delivery.errors)) {
      addPushErrorCount(code, count);
    }
    const invalidTokens = delivery.errors
      .filter((item) => item.code === 'DeviceNotRegistered')
      .map((item) => item.token);
    if (invalidTokens.length) {
      try {
        await pool.query(
          'UPDATE teko_push_tokens SET enabled = false, updated_at = now() WHERE token = ANY($1::text[])',
          [invalidTokens],
        );
      } catch {
        addPushErrorCount('PUSH_TOKEN_CLEANUP_FAILED', invalidTokens.length);
      }
    }
  }
  return {
    recipients,
    targetedTokens,
    accepted,
    failed,
    pushErrors: [...pushErrorCounts.entries()]
      .map(([code, count]) => ({ code: String(code).slice(0, 100), count }))
      .sort((left, right) => left.code.localeCompare(right.code)),
  };
}

function enqueuePushBroadcast(pool, broadcast, onComplete = () => {}) {
  if (broadcastQueue.length + Number(broadcastQueueRunning) >= MAX_QUEUED_BROADCASTS) {
    throw Object.assign(new Error('The notification broadcast queue is full.'), {
      status: 503,
      code: 'PUSH_BROADCAST_QUEUE_FULL',
      safeMessage: 'Le service de diffusion est occupé. Réessayez dans quelques instants.',
    });
  }
  const jobId = randomUUID();
  broadcastQueue.push({ jobId, pool, broadcast, onComplete, ready: false });
  return jobId;
}

function startPushBroadcast(jobId) {
  const job = broadcastQueue.find((item) => item.jobId === jobId);
  if (!job) return false;
  job.ready = true;
  scheduleBroadcastQueue();
  return true;
}

function cancelPushBroadcast(jobId) {
  const index = broadcastQueue.findIndex((item) => item.jobId === jobId);
  if (index < 0) return false;
  broadcastQueue.splice(index, 1);
  scheduleBroadcastQueue();
  return true;
}

function scheduleBroadcastQueue() {
  if (
    broadcastQueueScheduled
    || broadcastQueueRunning
    || !broadcastQueue.length
    || !broadcastQueue[0].ready
  ) return;
  broadcastQueueScheduled = true;
  setImmediate(() => {
    broadcastQueueScheduled = false;
    void runBroadcastQueue();
  });
}

async function runBroadcastQueue() {
  if (broadcastQueueRunning) return;
  broadcastQueueRunning = true;
  try {
    while (broadcastQueue.length && broadcastQueue[0].ready) {
      const job = broadcastQueue.shift();
      let result;
      let error;
      try {
        result = await sendPushBroadcast(job.pool, job.broadcast);
      } catch (caught) {
        error = caught;
      }
      try {
        await job.onComplete({ jobId: job.jobId, result, error });
      } catch (auditError) {
        console.error(JSON.stringify({
          code: 'PUSH_BROADCAST_COMPLETION_AUDIT_FAILED',
          jobId: job.jobId,
          message: String(auditError?.message || 'unknown error').slice(0, 160),
        }));
      }
    }
  } finally {
    broadcastQueueRunning = false;
    scheduleBroadcastQueue();
  }
}

module.exports = {
  sendExpoPushMessages,
  sendPushToUser,
  sendPushToUsers,
  sendPushBroadcast,
  countPushBroadcastAudience,
  enqueuePushBroadcast,
  startPushBroadcast,
  cancelPushBroadcast,
};
