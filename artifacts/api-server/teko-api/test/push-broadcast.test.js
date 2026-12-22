const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sendExpoPushMessages,
  sendPushBroadcast,
} = require('../teko-api-push');

function broadcastPool({ tokens = [], queryError } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT u.id')) return { rows: [{ id: 'client-1' }, { id: 'seller-1' }] };
      if (sql.includes('INSERT INTO teko_notifications')) return { rowCount: params[1].length };
      if (sql.includes('SELECT DISTINCT pt.token')) {
        if (queryError) throw queryError;
        return { rows: tokens.map((token) => ({ token })) };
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
    assert.ok(pool.calls[0].sql.includes(expectedClause), `${audience} should use its expected audience filter`);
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
