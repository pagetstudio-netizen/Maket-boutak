'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const {
  assertRateLimit,
  buildRateLimitBuckets,
} = require('../teko-rate-limit');
const apiServer = readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');

function createRateLimitPool() {
  const events = [];
  const telegramOutbox = [];
  return {
    events,
    telegramOutbox,
    async query(sql, params = []) {
      if (sql.includes('DELETE FROM teko_security_events')) return { rowCount: 0, rows: [] };
      if (sql.includes('INSERT INTO teko_security_events')) return { rowCount: 1, rows: [{ id: params[0] }] };
      if (sql.includes('INSERT INTO teko_telegram_outbox')) {
        telegramOutbox.push(params);
        return { rowCount: 1, rows: [] };
      }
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
              .sort((left, right) => right.createdAt - left.createdAt);
            const lastBlockAt = blocks[0]?.createdAt ?? 0;
            return {
              rowCount: 1,
              rows: [{
                hit_count: recent.filter((event) => event.eventType === hitEvent
                  && (!lastBlockAt || event.createdAt > lastBlockAt)).length,
                blocked_until: blocks.length ? blocks[0].data.blockedUntil : null,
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

test('an account remains blocked when requests move to a different IP', async () => {
  const pool = createRateLimitPool();
  const config = {
    action: 'auth-login',
    ipLimit: { max: 5, windowMs: 60_000 },
    identityLimit: { max: 1, windowMs: 60_000 },
  };
  await assertRateLimit(pool, req('203.0.113.9'), { ...config, accountKey: 'seller@example.com' });
  await assert.rejects(
    assertRateLimit(pool, req('203.0.113.10'), { ...config, accountKey: 'seller@example.com' }),
    (error) => error.status === 429
      && error.retryAfterSeconds === 30
      && error.message === 'Trop de requêtes, veuillez réessayer dans 30 secondes.',
  );
});

test('an active cooldown reports its remaining time instead of restarting the full delay', async () => {
  const pool = createRateLimitPool();
  const config = {
    action: 'auth-login',
    includeIp: false,
    accountKey: 'seller@example.com',
    identityLimit: { max: 1, windowMs: 60_000 },
  };
  const bucket = buildRateLimitBuckets({
    action: config.action,
    accountKey: config.accountKey,
    includeIp: false,
    identityLimit: config.identityLimit,
  })[0];
  pool.events.push({
    eventType: 'request.rate_limit.blocked',
    createdAt: Date.now(),
    data: {
      bucketHash: bucket.hash,
      blockedUntil: new Date(Date.now() + 4_000).toISOString(),
    },
  });
  await assert.rejects(
    assertRateLimit(pool, req(), config),
    (error) => error.status === 429
      && error.retryAfterSeconds >= 1
      && error.retryAfterSeconds <= 4
      && error.message.includes(`dans ${error.retryAfterSeconds} seconde`),
  );
});

test('an expired cooldown resets the quota so the next request can proceed', async () => {
  const pool = createRateLimitPool();
  const config = {
    action: 'auth-login',
    includeIp: false,
    accountKey: 'seller@example.com',
    identityLimit: { max: 1, windowMs: 15 * 60_000 },
  };
  const bucket = buildRateLimitBuckets({
    action: config.action,
    accountKey: config.accountKey,
    includeIp: false,
    identityLimit: config.identityLimit,
  })[0];
  const now = Date.now();
  pool.events.push(
    {
      eventType: 'request.rate_limit.hit',
      createdAt: now - 5_000,
      data: { bucketHash: bucket.hash },
    },
    {
      eventType: 'request.rate_limit.blocked',
      createdAt: now - 4_000,
      data: { bucketHash: bucket.hash, blockedUntil: new Date(now - 1_000).toISOString() },
    },
  );

  await assertRateLimit(pool, req(), config);
  assert.equal(pool.events.filter((event) => event.eventType === 'request.rate_limit.hit').length, 2);
});

test('blocked administrator logins send one direct Telegram security alert', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  const previousFetch = global.fetch;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const postedMessages = [];
  global.fetch = async (_url, options) => {
    postedMessages.push(JSON.parse(options.body));
    return {
      ok: true,
      async json() {
        return { ok: true, result: { message_id: 100 } };
      },
    };
  };
  const pool = createRateLimitPool();
  const request = { ...req(), url: '/v1/admin/auth/login' };
  const config = {
    action: 'auth:admin-login',
    accountKey: 'administrator@example.com',
    ipLimit: { max: 1, windowMs: 60_000 },
    identityLimit: { max: 2, windowMs: 60_000 },
  };

  try {
    await assertRateLimit(pool, request, config);
    await assert.rejects(assertRateLimit(pool, request, config), (error) => error.status === 429);
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
    global.fetch = previousFetch;
  }

  assert.equal(postedMessages.length, 1, 'the blocked admin login should send one direct security alert');
  assert.match(postedMessages[0].text, /Limitation de tentatives de connexion/);
  assert.match(postedMessages[0].text, /admin_login/);
  assert.doesNotMatch(postedMessages[0].text, /administrator@example\.com/);
});

test('public API requests and signed payment callbacks have IP limits', () => {
  assert.match(apiServer, /if \(!user && route\.startsWith\('\/v1\/'\)\) \{\s*await assertRateLimit\(pool, req, \{\s*action: 'public:api',\s*ipLimit: \{ max: 600, windowMs: 60_000 \}/);
  assert.match(apiServer, /action: 'provider:gombo-callback',\s*ipLimit: \{ max: 300, windowMs: 60_000 \}/);
  assert.match(apiServer, /action: 'provider:feexpay-callback',\s*ipLimit: \{ max: 300, windowMs: 60_000 \}/);
});
