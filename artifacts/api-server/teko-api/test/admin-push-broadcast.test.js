const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const jobId = 'b7a5bda1-35e8-4a21-9f84-12dddb1c2b15';

function createHandler(auditRows) {
  const calls = [];
  const pool = {
    calls,
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: auditRows };
    },
  };
  const handler = createAdminRouteHandler({
    pool,
    ensureAdmin(_user, permission) {
      assert.equal(permission, 'users.write');
    },
    readJson: async () => ({}),
    fail(status, code, message) {
      return Object.assign(new Error(message), { status, code });
    },
    sendJson(res, status, body) {
      res.status = status;
      res.body = body;
    },
  });
  return { handler, calls };
}

test('broadcast status reports that a queued job is still processing', async () => {
  const queuedAt = '2026-12-25T10:00:00.000Z';
  const { handler, calls } = createHandler([{
    event_type: 'admin_push_broadcast',
    data: { audience: 'all', status: 'queued' },
    created_at: queuedAt,
  }]);
  const response = {};

  await handler(
    { method: 'GET' },
    response,
    new URL(`https://api.example.test/v1/admin/notifications/broadcast/${jobId}`),
    `/v1/admin/notifications/broadcast/${jobId}`,
    { id: 'admin-1', admin_role: 'super_admin' },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    jobId,
    audience: 'all',
    status: 'queued',
    recipients: null,
    targetedTokens: null,
    accepted: null,
    failed: null,
    pushErrors: [],
    errorCode: null,
    queuedAt,
    completedAt: null,
  });
  assert.deepEqual(calls[0].params, ['admin-1', jobId]);
  assert.match(calls[0].sql, /actor_user_id = \$1/);
});

test('broadcast status reports Expo acceptance and aggregate push failures without exposing tokens', async () => {
  const queuedAt = '2026-12-25T10:00:00.000Z';
  const completedAt = '2026-12-25T10:00:03.000Z';
  const { handler } = createHandler([
    {
      event_type: 'admin_push_broadcast',
      data: { audience: 'Vendeur', status: 'queued' },
      created_at: queuedAt,
    },
    {
      event_type: 'admin_push_broadcast_completed',
      data: {
        audience: 'Vendeur',
        status: 'completed',
        recipients: 14,
        targetedTokens: 11,
        accepted: 9,
        failed: 2,
        pushErrors: [{ code: 'DeviceNotRegistered', count: 2 }],
      },
      created_at: completedAt,
    },
  ]);
  const response = {};

  await handler(
    { method: 'GET' },
    response,
    new URL(`https://api.example.test/v1/admin/notifications/broadcast/${jobId}`),
    `/v1/admin/notifications/broadcast/${jobId}`,
    { id: 'admin-1', admin_role: 'super_admin' },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    jobId,
    audience: 'Vendeur',
    status: 'completed',
    recipients: 14,
    targetedTokens: 11,
    accepted: 9,
    failed: 2,
    pushErrors: [{ code: 'DeviceNotRegistered', count: 2 }],
    errorCode: null,
    queuedAt,
    completedAt,
  });
  assert.equal(JSON.stringify(response.body).includes('ExpoPushToken'), false);
});

test('broadcast status does not reveal another administrator’s job', async () => {
  const { handler } = createHandler([]);
  const response = {};

  await assert.rejects(
    handler(
      { method: 'GET' },
      response,
      new URL(`https://api.example.test/v1/admin/notifications/broadcast/${jobId}`),
      `/v1/admin/notifications/broadcast/${jobId}`,
      { id: 'admin-1', admin_role: 'super_admin' },
    ),
    (error) => error.status === 404 && error.code === 'PUSH_BROADCAST_NOT_FOUND',
  );
});
