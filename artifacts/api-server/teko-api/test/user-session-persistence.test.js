'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { touchSessionDevice } = require('../teko-device-security');

test('active user sessions slide their 30-day expiry without extending administrator sessions', async () => {
  const calls = [];
  const db = {
    async query(sql, values) {
      calls.push({ sql, values });
      return { rowCount: 1, rows: [] };
    },
  };

  await touchSessionDevice(db, {}, {
    id: 'user-1',
    token_hash: 'session-hash',
    session_scope: 'user',
    session_device_id: null,
  });
  await touchSessionDevice(db, {}, {
    id: 'admin-1',
    token_hash: 'admin-hash',
    session_scope: 'admin',
    session_device_id: 'device-1',
  });

  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /UPDATE teko_sessions[\s\S]*SET expires_at = now\(\) \+ interval '30 days'/);
  assert.match(calls[0].sql, /expires_at <= now\(\) \+ interval '7 days'/);
  assert.deepEqual(calls[0].values, [null, 'user-1', 'session-hash']);
});
