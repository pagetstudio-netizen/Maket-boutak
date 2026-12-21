'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assertRateLimit,
  buildRateLimitBuckets,
} = require('../teko-rate-limit');

function createRateLimitPool() {
  const events = [];
  return {
    events,
    async query(sql, params = []) {
      if (sql.includes('DELETE FROM teko_security_events')) return { rowCount: 0, rows: [] };
      throw new Error(`Unexpected pool query: ${sql}`);
    },
    async connect() {
      return {
        async query(sql, params = []) {
          if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rowCount: 0, rows: [] };
          if (sql.includes('pg_advisory_xact_lock')) return { rowCount: 1, rows: [{}] };
          if (sql.includes('COUNT(*) FILTER')) {
            const [bucketHash, hitEvent, blockEvent, eventTypes, windowMs] = params;
            const recent = events.filter((event) => event.data.bucketHash === bucketHash
              && eventTypes.includes(event.eventType)
              && Date.now() - event.createdAt < Number(windowMs));
            const blocks = recent
              .filter((event) => event.eventType === blockEvent)
              .map((event) => Date.parse(event.data.blockedUntil));
            return {
              rowCount: 1,
              rows: [{
                hit_count: recent.filter((event) => event.eventType === hitEvent).length,
                blocked_until: blocks.length ? new Date(Math.max(...blocks)).toISOString() : null,
              }],
            };
          }
          if (sql.includes('INSERT INTO teko_security_events')) {
            const id = params[0];
            const eventType = params[1];
            const actorUserId = params[2];
            const ipAddress = params[3];
            const serializedData = params[9];
            events.push({
              id,
              eventType,
              actorUserId,
              ipAddress,
              data: JSON.parse(serializedData),
              createdAt: Date.now(),
            });
            return { rowCount: 1, rows: [] };
          }
          throw new Error(`Unexpected client query: ${sql}`);
        },
        release() {},
      };
    },
  };
}

function req(ip = '203.0.113.9') {
  return {
    method: 'POST',
    url: '/v1/seller/withdrawals',
    headers: {},
    socket: { remoteAddress: ip },
  };
}

const shortLimit = {
  action: 'seller-withdrawal',
  userId: 'seller-1',
  ipLimit: { max: 3, windowMs: 30_000 },
  identityLimit: { max: 2, windowMs: 30_000 },
  blockMs: 30_000,
};

test('rate-limit buckets independently cover the client IP and account without storing its identifier', () => {
  const buckets = buildRateLimitBuckets({
    action: 'auth-login',
    ipAddress: '203.0.113.9',
    accountKey: 'seller@example.com',
    ipLimit: { max: 20, windowMs: 900_000 },
    identityLimit: { max: 8, windowMs: 900_000 },
  });
  assert.equal(buckets.length, 2);
  assert.deepEqual(buckets.map((bucket) => bucket.dimension).sort(), ['account', 'ip']);
  assert.ok(buckets.every((bucket) => /^[a-f0-9]{64}$/.test(bucket.hash)));
  assert.ok(!JSON.stringify(buckets).includes('seller@example.com'));
});

test('rate limits authenticated withdrawals by both account and IP and returns a short cooldown', async () => {
  const pool = createRateLimitPool();
  await assertRateLimit(pool, req(), shortLimit);
  await assertRateLimit(pool, req(), shortLimit);
  await assert.rejects(
    assertRateLimit(pool, req(), shortLimit),
    (error) => error.status === 429
      && error.code === 'RATE_LIMITED'
      && error.retryAfterSeconds === 30,
  );
  assert.equal(pool.events.filter((event) => event.eventType === 'request.rate_limit.hit').length, 4);
  assert.equal(pool.events.filter((event) => event.eventType === 'request.rate_limit.blocked').length, 1);
});

test('a new account on the same IP still consumes the shared IP bucket', async () => {
  const pool = createRateLimitPool();
  const config = {
    action: 'auth-login',
    ipLimit: { max: 1, windowMs: 60_000 },
    identityLimit: { max: 4, windowMs: 60_000 },
  };
  await assertRateLimit(pool, req(), { ...config, accountKey: 'first@example.com' });
  await assert.rejects(
    assertRateLimit(pool, req(), { ...config, accountKey: 'second@example.com' }),
    (error) => error.status === 429,
  );
});

test('rate-limit identities are isolated across accounts sharing an IP', async () => {
  const pool = createRateLimitPool();
  const config = {
    action: 'auth-login',
    ipLimit: { max: 5, windowMs: 60_000 },
    identityLimit: { max: 1, windowMs: 60_000 },
  };
  await assertRateLimit(pool, req(), { ...config, accountKey: 'first@example.com' });
  await assert.rejects(
    assertRateLimit(pool, req(), { ...config, accountKey: 'first@example.com' }),
    (error) => error.status === 429,
  );
  await assertRateLimit(pool, req('203.0.113.10'), { ...config, accountKey: 'second@example.com' });
});
