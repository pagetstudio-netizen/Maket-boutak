const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sendExpoPushMessages,
  sendPushToUsers,
  sendPushBroadcast,
  enqueuePushBroadcast,
  startPushBroadcast,
} = require('../teko-api-push');

test('targeted push fan-out deduplicates users and respects the notification preference', async () => {
  let captured;
  const pool = {
    async query(sql, params) {
      captured = { sql, params };
      return { rows: [] };
    },
  };

  const result = await sendPushToUsers(pool, ['client-1', 'client-1', 'client-2'], {
    title: 'Nouveau produit publié',
    body: 'La boutique suivie a publié un produit.',
  });

  assert.deepEqual(result, { accepted: 0, errors: [], reason: 'no_push_token' });
  assert.deepEqual(captured.params, [['client-1', 'client-2']]);
  assert.match(captured.sql, /t\.enabled = true/);
  assert.match(captured.sql, /settings->>'notifications'/);
});

function broadcastPool({ tokens = [], users = [{ id: 'client-1' }, { id: 'seller-1' }], queryError } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT u.id')) {
        const cursor = params[0];
        return { rows: users.filter((user) => cursor === null || user.id > cursor).slice(0, params[1]) };
      }
      if (sql.includes('INSERT INTO teko_notifications')) return { rowCount: params[1].length };
      if (sql.includes('SELECT DISTINCT pt.token')) {
        if (queryError) throw queryError;
        return {
          rows: tokens
            .filter((token) => token > params[0])
            .slice(0, params[1])
            .map((token) => ({ token })),
        };
      }
      if (sql.includes('UPDATE teko_push_tokens')) return { rowCount: 1 };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
}

test('broadcast records in-app messages and reports when no devices have push tokens', async () => {
  const pool = broadcastPool();
  const result = await sendPushBroadcast(pool, {
    audience: 'all',
    title: 'Bonjour',
    body: 'Information TEKO',
  }, async () => {
    throw new Error('Push sender should not run without registered devices.');
  });

  assert.equal(result.recipients, 2);
  assert.equal(result.targetedTokens, 0);
  assert.equal(result.accepted, 0);
  assert.equal(result.failed, 0);
  assert.deepEqual(result.pushErrors, []);
  assert.ok(pool.calls.some(({ sql }) => sql.includes('INSERT INTO teko_notifications')));
});

test('broadcast audience filters distinguish all users, clients, and sellers', async () => {
  const cases = [
    ['all', 'AND true'],
    ['Client', "u.role = 'Client'"],
    ['Vendeur', "u.role = 'Vendeur'"],
  ];
  for (const [audience, expectedClause] of cases) {
    const pool = broadcastPool();
    await sendPushBroadcast(pool, {
      audience,
      title: 'Bonjour',
      body: 'Information TEKO',
    }, async () => ({ accepted: 0, errors: [] }));
    assert.ok(pool.calls.find(({ sql }) => sql.includes('SELECT u.id')).sql.includes(expectedClause), `${audience} should use its expected audience filter`);
  }
});

test('broadcast reports Expo transport failures without turning a saved in-app message into a failed request', async () => {
  const pool = broadcastPool({ tokens: ['ExpoPushToken[device_token_1]', 'ExpoPushToken[device_token_2]'] });
  const result = await sendPushBroadcast(pool, {
    audience: 'all',
    title: 'Bonjour',
    body: 'Information TEKO',
  }, async () => {
    throw Object.assign(new Error('Do not expose transport error details.'), {
      pushErrorCode: 'EXPO_PUSH_ACCESS_DENIED',
      pushHttpStatus: 401,
    });
  });

  assert.equal(result.recipients, 2);
  assert.equal(result.targetedTokens, 2);
  assert.equal(result.accepted, 0);
  assert.equal(result.failed, 2);
  assert.deepEqual(result.pushErrors, [{ code: 'EXPO_PUSH_ACCESS_DENIED', count: 2 }]);
});

test('Expo HTTP failures are classified without returning provider response data', async () => {
  await assert.rejects(
    sendExpoPushMessages(
      ['ExpoPushToken[device_token_1]'],
      { title: 'Bonjour', body: 'Information', data: {} },
      async () => ({
        ok: false,
        status: 401,
        async json() {
          return { errors: [{ message: 'private provider response' }] };
        },
      }),
    ),
    (error) => {
      assert.equal(error.pushErrorCode, 'EXPO_PUSH_ACCESS_DENIED');
      assert.equal(error.pushHttpStatus, 401);
      assert.doesNotMatch(error.message, /private provider response/);
      return true;
    },
  );
});

test('broadcast summarizes Expo ticket errors and disables devices that are no longer registered', async () => {
  const tokens = ['ExpoPushToken[device_token_1]', 'ExpoPushToken[device_token_2]'];
  const pool = broadcastPool({ tokens });
  const result = await sendPushBroadcast(pool, {
    audience: 'Vendeur',
    title: 'Bonjour',
    body: 'Information TEKO',
  }, async () => ({
    accepted: 0,
    errors: [
      { token: tokens[0], code: 'DeviceNotRegistered' },
      { token: tokens[1], code: 'InvalidCredentials' },
    ],
  }));

  assert.equal(result.failed, 2);
  assert.deepEqual(result.pushErrors, [
    { code: 'DeviceNotRegistered', count: 1 },
    { code: 'InvalidCredentials', count: 1 },
  ]);
  const cleanup = pool.calls.find(({ sql }) => sql.includes('UPDATE teko_push_tokens'));
  assert.deepEqual(cleanup.params[0], [tokens[0]]);
});

test('unavailable device-token tables return a visible setup diagnostic after the in-app notice is saved', async () => {
  const pool = broadcastPool({
    queryError: Object.assign(new Error('database relation detail'), { code: '42P01' }),
  });
  const result = await sendPushBroadcast(pool, {
    audience: 'all',
    title: 'Bonjour',
    body: 'Information TEKO',
  });

  assert.equal(result.recipients, 2);
  assert.equal(result.targetedTokens, 0);
  assert.deepEqual(result.pushErrors, [{ code: 'PUSH_DEVICE_REGISTRATION_NOT_READY', count: 0 }]);
  assert.ok(pool.calls.some(({ sql }) => sql.includes('INSERT INTO teko_notifications')));
});

test('missing broadcast storage surfaces a safe Plesk schema message', async () => {
  const pool = {
    async query() {
      throw Object.assign(new Error('private database details'), { code: '42P01' });
    },
  };
  await assert.rejects(
    sendPushBroadcast(pool, { audience: 'all', title: 'Bonjour', body: 'Information TEKO' }),
    (error) => {
      assert.equal(error.code, 'PUSH_STORAGE_NOT_READY');
      assert.equal(error.status, 503);
      assert.equal(error.safeMessage, 'Le stockage des notifications push n’est pas prêt sur l’API TEKO. Appliquez la mise à jour du schéma PostgreSQL Plesk.');
      assert.doesNotMatch(error.safeMessage, /private database details/);
      return true;
    },
  );
});

test('broadcast pages recipients and tokens and inserts notifications in bounded batches', async () => {
  const users = Array.from({ length: 501 }, (_, index) => ({ id: `user-${String(index).padStart(4, '0')}` }));
  const tokens = Array.from({ length: 501 }, (_, index) => `ExpoPushToken[${String(index).padStart(4, '0')}]`);
  const pool = broadcastPool({ users, tokens });
  const pushPages = [];

  const result = await sendPushBroadcast(pool, {
    audience: 'all',
    title: 'Bonjour',
    body: 'Information TEKO',
  }, async (pageTokens) => {
    pushPages.push(pageTokens.length);
    return { accepted: pageTokens.length, errors: [] };
  });

  assert.equal(result.recipients, 501);
  assert.equal(result.targetedTokens, 501);
  assert.equal(result.accepted, 501);
  assert.deepEqual(pushPages, [500, 1]);
  assert.deepEqual(
    pool.calls
      .filter(({ sql }) => sql.includes('INSERT INTO teko_notifications'))
      .map(({ params }) => params[1].length),
    [250, 250, 1],
  );
});

test('Expo sends independent 100-token batches with a concurrency limit of three', async () => {
  const tokens = Array.from({ length: 450 }, (_, index) => `ExpoPushToken[${index}]`);
  let active = 0;
  let peak = 0;
  const startedAt = [];
  const result = await sendExpoPushMessages(tokens, {
    title: 'Bonjour',
    body: 'Information TEKO',
  }, async (_url, options) => {
    active += 1;
    peak = Math.max(peak, active);
    startedAt.push(Date.now());
    await new Promise((resolve) => setTimeout(resolve, 450));
    active -= 1;
    const payload = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return { data: payload.map(() => ({ status: 'ok' })) };
      },
    };
  });

  assert.equal(peak, 3);
  assert.ok(startedAt.slice(1).every((time, index) => time - startedAt[index] >= 180));
  assert.equal(result.accepted, 450);
  assert.deepEqual(result.errors, []);
});

test('broadcast enqueue returns before its worker finishes', async () => {
  const pool = broadcastPool();
  let completeJob;
  const completed = new Promise((resolve) => {
    completeJob = resolve;
  });
  let completedSynchronously = false;
  const jobId = enqueuePushBroadcast(pool, {
    audience: 'all',
    title: 'Bonjour',
    body: 'Information TEKO',
  }, (result) => {
    completedSynchronously = true;
    completeJob(result);
  });

  assert.match(jobId, /^[0-9a-f-]{36}$/i);
  assert.equal(completedSynchronously, false);
  assert.equal(pool.calls.length, 0);
  assert.equal(startPushBroadcast(jobId), true);
  const result = await completed;
  assert.equal(result.result.recipients, 2);
  assert.equal(completedSynchronously, true);
});
