'use strict';

const { createHash, randomUUID } = require('node:crypto');
const { getClientContext, recordSecurityEvent } = require('./teko-security');

const HIT_EVENT = 'request.rate_limit.hit';
const BLOCK_EVENT = 'request.rate_limit.blocked';
const RATE_LIMIT_EVENT_TYPES = [HIT_EVENT, BLOCK_EVENT];
let nextPruneAt = 0;

function hashBucket(action, dimension, value) {
  return createHash('sha256')
    .update(`${action}\0${dimension}\0${value}`)
    .digest('hex');
}

function buildRateLimitBuckets({
  action,
  ipAddress,
  userId,
  accountKey,
  includeIp = true,
  ipLimit,
  identityLimit,
}) {
  const buckets = [];
  if (includeIp && ipAddress && ipLimit?.max > 0) {
    buckets.push({
      dimension: 'ip',
      hash: hashBucket(action, 'ip', ipAddress),
      max: ipLimit.max,
      windowMs: ipLimit.windowMs,
    });
  }

  const identity = userId ? `user:${userId}` : accountKey ? `account:${String(accountKey).trim().toLowerCase()}` : '';
  if (identity && identityLimit?.max > 0) {
    buckets.push({
      dimension: userId ? 'user' : 'account',
      hash: hashBucket(action, userId ? 'user' : 'account', identity),
      max: identityLimit.max,
      windowMs: identityLimit.windowMs,
    });
  }
  return buckets;
}

function rateLimitError(retryAfterSeconds) {
  const delay = Math.max(1, Math.ceil(Number(retryAfterSeconds) || 1));
  const unit = delay === 1 ? 'seconde' : 'secondes';
  const error = new Error(`Trop de requêtes, veuillez réessayer dans ${delay} ${unit}.`);
  error.status = 429;
  error.code = 'RATE_LIMITED';
  error.retryAfterSeconds = delay;
  return error;
}

async function pruneOldRateLimitEvents(pool, now) {
  if (now < nextPruneAt || typeof pool.query !== 'function') return;
  nextPruneAt = now + 60 * 60_000;
  try {
    await pool.query(
      `DELETE FROM teko_security_events
        WHERE event_type = ANY($1::text[])
          AND occurred_at < now() - interval '7 days'`,
      [RATE_LIMIT_EVENT_TYPES],
    );
  } catch {
    nextPruneAt = now + 5 * 60_000;
  }
}

async function assertRateLimit(pool, req, {
  action,
  userId = null,
  accountKey = null,
  includeIp = true,
  ipLimit,
  identityLimit,
  blockMs = 30_000,
} = {}) {
  if (!/^[a-z0-9:_-]{1,100}$/i.test(String(action || ''))) {
    throw new TypeError('A bounded rate-limit action name is required.');
  }

  const context = getClientContext(req);
  const buckets = buildRateLimitBuckets({
    action,
    ipAddress: context.ipAddress,
    userId,
    accountKey,
    includeIp,
    ipLimit,
    identityLimit,
  });
  if (!buckets.length) return;

  const client = await pool.connect();
  let blocked = false;
  let activeCooldown = false;
  let retryAfterMs = 0;
  const exceededBuckets = [];
  try {
    await client.query('BEGIN');
    for (const bucket of [...buckets].sort((left, right) => left.hash.localeCompare(right.hash))) {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `teko-rate-limit:${bucket.hash}`,
      ]);
    }

    for (const bucket of buckets) {
      const state = await client.query(
        `WITH bucket_events AS (
           SELECT event_type, occurred_at, data
             FROM teko_security_events
            WHERE event_type = ANY($4::text[])
              AND data->>'bucketHash' = $1
              AND occurred_at >= now() - ($5::bigint * interval '1 millisecond')
         ),
         block_state AS (
           SELECT MAX(occurred_at) AS last_blocked_at,
                  MAX((data->>'blockedUntil')::timestamptz) AS blocked_until
             FROM bucket_events
            WHERE event_type = $3
         )
         SELECT COUNT(*) FILTER (
                  WHERE bucket_events.event_type = $2
                    AND bucket_events.occurred_at > COALESCE(
                      block_state.last_blocked_at,
                      now() - ($5::bigint * interval '1 millisecond')
                    )
                )::int AS hit_count,
                block_state.blocked_until
           FROM bucket_events
           CROSS JOIN block_state
          GROUP BY block_state.blocked_until`,
        [bucket.hash, HIT_EVENT, BLOCK_EVENT, RATE_LIMIT_EVENT_TYPES, bucket.windowMs],
      );
      const blockedUntil = state.rows[0]?.blocked_until
        ? new Date(state.rows[0].blocked_until).getTime()
        : 0;
      const now = Date.now();
      if (blockedUntil > now) {
        blocked = true;
        activeCooldown = true;
        retryAfterMs = Math.max(retryAfterMs, blockedUntil - now);
        continue;
      }
      if (Number(state.rows[0]?.hit_count || 0) >= bucket.max) {
        blocked = true;
        exceededBuckets.push(bucket);
        retryAfterMs = Math.max(retryAfterMs, blockMs);
      }
    }

    if (blocked) {
      if (!activeCooldown && exceededBuckets.length) {
        const blockedUntil = new Date(Date.now() + blockMs).toISOString();
        retryAfterMs = Math.max(retryAfterMs, Date.parse(blockedUntil) - Date.now());
        for (const bucket of exceededBuckets) {
          await client.query(
            `INSERT INTO teko_security_events
               (id, event_type, severity, actor_user_id, ip_address, city, country,
                method, path, user_agent, data)
             VALUES ($1, $2, 'low', $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
            [
              `security-rate-${randomUUID()}`,
              BLOCK_EVENT,
              userId,
              context.ipAddress,
              context.city,
              context.country,
              context.method,
              context.path,
              context.userAgent,
              JSON.stringify({ action, bucketHash: bucket.hash, blockedUntil }),
            ],
          );
        }
      }
      await client.query('COMMIT');
    } else {
      for (const bucket of buckets) {
        await client.query(
          `INSERT INTO teko_security_events
             (id, event_type, severity, actor_user_id, ip_address, city, country,
              method, path, user_agent, data)
           VALUES ($1, $2, 'low', $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
          [
            `security-rate-${randomUUID()}`,
            HIT_EVENT,
            userId,
            context.ipAddress,
            context.city,
            context.country,
            context.method,
            context.path,
            context.userAgent,
            JSON.stringify({ action, bucketHash: bucket.hash }),
          ],
        );
      }
      await client.query('COMMIT');
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  await pruneOldRateLimitEvents(pool, Date.now());
  if (blocked) {
    if (String(action).toLowerCase() === 'auth:admin-login') {
      await recordSecurityEvent(pool, req, {
        eventType: 'auth.rate_limited',
        severity: 'high',
        data: { category: 'admin_login', action: 'auth:admin-login', status: 429 },
        directTelegram: true,
      }).catch(() => {});
    }
    throw rateLimitError(Math.max(1, Math.ceil(retryAfterMs / 1000)));
  }
}

module.exports = {
  assertRateLimit,
  buildRateLimitBuckets,
};
