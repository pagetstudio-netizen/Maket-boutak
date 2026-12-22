'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { markNotificationRead } = require('../teko-notifications');

const serverSource = readFileSync(require.resolve('../teko-api-server.js'), 'utf8');

test('notification read update is restricted to its owner and reports missing rows', async () => {
  let captured;
  const pool = {
    async query(sql, params) {
      captured = { sql, params };
      return { rowCount: 0 };
    },
  };

  const marked = await markNotificationRead(pool, 'user-1', 'notification-2');

  assert.equal(marked, false);
  assert.match(captured.sql, /WHERE id = \$1 AND user_id = \$2 RETURNING id/);
  assert.deepEqual(captured.params, ['notification-2', 'user-1']);
  assert.match(serverSource, /if \(!marked\) throw fail\(404, 'NOTIFICATION_NOT_FOUND'/);
});

test('owned notification read is reported as successful', async () => {
  const pool = { async query() { return { rowCount: 1 }; } };
  assert.equal(await markNotificationRead(pool, 'user-1', 'notification-2'), true);
});
