const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sendExpoPushMessages,
  sendPushToUsers,
  sendPushBroadcast,
  countPushBroadcastAudience,
  enqueuePushBroadcast,
  startPushBroadcast,
} = require('../teko-api-push');
const { invalidateAppUpdateConfigCache } = require('../teko-app-updates');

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

function broadcastPool({
  tokens = [],
  users = [{ id: 'client-1' }, { id: 'seller-1' }],
  queryError,
  updatePolicy = {},
  audienceCount = users.length,
  pushAccounts = 0,
  pushDevices = 0,
} = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (params[0] === 'app_update_policy') {
        return { rows: [{ setting_value: updatePolicy }] };
      }
      if (sql.includes('AS recipients') && sql.includes('eligible_users')) {
        return { rows: [{ recipients: audienceCount, push_accounts: pushAccounts, push_devices: pushDevices }] };
      }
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
    ['all', "u.role IN ('Client', 'Vendeur')"],
    ['Client', "u.role = 'Client'"],
    ['Vendeur', "u.role = 'Vendeur'"],
    ['ads_none', 'NOT EXISTS (SELECT 1 FROM teko_ads a WHERE a.owner_id = u.id)'],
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

test('outdated-app audiences use the latest linked account version and current platform target', async () => {
  const pool = broadcastPool({
    updatePolicy: {
      android: { mode: 'recommended', currentVersion: '2.4.0', currentBuild: '240' },
      ios: { mode: 'recommended', currentVersion: '2.3.0', currentBuild: '230' },
    },
  });

  await sendPushBroadcast(pool, {
    audience: 'app_outdated_android',
    title: 'Nouvelle version',
    body: 'Mettez TEKO à jour.',
  }, async () => ({ accepted: 0, errors: [] }));

  const userQuery = pool.calls.find(({ sql }) => sql.includes('SELECT u.id'));
  assert.match(userQuery.sql, /DISTINCT ON \(e\.user_id, e\.platform\)/);
  assert.match(userQuery.sql, /latest\.platform = 'android'/);
  assert.match(userQuery.sql, /latest\.app_version/);
  assert.deepEqual(userQuery.params, ['', 250, '2.4.0', '240']);
});

test('combined outdated-app audience includes each configured platform once', async () => {
  const pool = broadcastPool({
    updatePolicy: {
      android: { mode: 'recommended', currentVersion: '2.4.0', currentBuild: '240' },
      ios: { mode: 'recommended', currentVersion: '2.3.0', currentBuild: '230' },
    },
  });

  await sendPushBroadcast(pool, {
    audience: 'app_outdated',
    title: 'Nouvelle version',
    body: 'Mettez TEKO à jour.',
  }, async () => ({ accepted: 0, errors: [] }));

  const userQuery = pool.calls.find(({ sql }) => sql.includes('SELECT u.id'));
  assert.match(userQuery.sql, /latest\.platform = 'android'/);
  assert.match(userQuery.sql, /latest\.platform = 'ios'/);
  assert.deepEqual(userQuery.params, ['', 250, '2.4.0', '240', '2.3.0', '230']);
});

test('audience preview counts eligible accounts and returns a safe error without update targets', async () => {
  const pool = broadcastPool({
    audienceCount: 17,
    pushAccounts: 6,
    pushDevices: 9,
    updatePolicy: {
      android: { mode: 'recommended', currentVersion: '2.4.0', currentBuild: '240' },
    },
  });
  const result = await countPushBroadcastAudience(pool, { audience: 'app_outdated_android', popup: true });
  assert.deepEqual(result, { audience: 'app_outdated_android', recipients: 17, pushAccounts: 6, pushDevices: 9 });
  const countQuery = pool.calls.find(({ sql }) => sql.includes('AS push_devices'));
  assert.match(countQuery.sql, /settings->>'promotions'/);
  assert.match(countQuery.sql, /teko_push_tokens/);
  assert.match(countQuery.sql, /push_tokens\.enabled = true/);
  assert.match(countQuery.sql, /settings->>'notifications'/);
  assert.deepEqual(countQuery.params, ['2.4.0', '240']);

  invalidateAppUpdateConfigCache();
  await assert.rejects(
    countPushBroadcastAudience(broadcastPool(), { audience: 'app_outdated_ios' }),
    (error) => error.code === 'APP_UPDATE_TARGET_NOT_CONFIGURED' && error.status === 409,
  );
});

test('broadcast popup metadata is stored for each recipient and sent in the push payload', async () => {
  const pool = broadcastPool({ tokens: ['ExpoPushToken[device_token_1]'] });
  let pushMessage;
  await sendPushBroadcast(pool, {
    audience: 'Vendeur',
    title: 'Annonce TEKO',
    body: 'Découvrez les nouveautés.',
    data: {
      popup: { imageKey: 'icon_bell', buttonLabel: 'Voir les alertes', buttonTarget: 'Notifications' },
    },
  }, async (_tokens, message) => {
    pushMessage = message;
    return { accepted: 1, errors: [] };
  });

  const storedData = JSON.parse(pool.calls.find(({ sql }) => sql.includes('INSERT INTO teko_notifications')).params[4]);
  assert.equal(storedData.popup.enabled, true);
  assert.equal(storedData.popup.imageKey, 'icon_bell');
  assert.equal(storedData.popup.viewCount, 0);
  assert.equal(storedData.popup.buttonTarget, 'Notifications');
  assert.equal(pushMessage.data.popup.imageKey, 'icon_bell');
  assert.match(pool.calls.find(({ sql }) => sql.includes('SELECT u.id')).sql, /settings->>'promotions'/);
  assert.match(pool.calls.find(({ sql }) => sql.includes('SELECT DISTINCT pt.token')).sql, /us\.settings->>'promotions'/);
});

test('external action links stay in popup data for the app to open after a tap', async () => {
  const pool = broadcastPool({ tokens: ['ExpoPushToken[device_token_1]'] });
  let pushMessage;
  await sendPushBroadcast(pool, {
    audience: 'all',
    title: 'Nouvelle offre',
    body: 'Consultez le site.',
    data: {
      popup: {
        imageKey: 'icon_megaphone',
        buttonLabel: 'Voir l’offre',
        buttonTarget: 'ExternalUrl',
        buttonUrl: 'https://myteko.africa/offres',
      },
    },
  }, async (_tokens, message) => {
    pushMessage = message;
    return { accepted: 1, errors: [] };
  });

  const storedData = JSON.parse(pool.calls.find(({ sql }) => sql.includes('INSERT INTO teko_notifications')).params[4]);
  assert.equal(storedData.popup.buttonTarget, 'ExternalUrl');
  assert.equal(storedData.popup.buttonUrl, 'https://myteko.africa/offres');
  assert.equal(pushMessage.data.popup.buttonUrl, 'https://myteko.africa/offres');
});

test('an invalid broadcast audience fails instead of silently targeting everyone', async () => {
  await assert.rejects(
    sendPushBroadcast({ async query() { throw new Error('No query should run.'); } }, {
      audience: 'invalid',
      title: 'Bonjour',
      body: 'Information TEKO',
    }),
    (error) => {
      assert.equal(error.status, 400);
      assert.equal(error.code, 'INVALID_BROADCAST_AUDIENCE');
      return true;
    },
  );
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
