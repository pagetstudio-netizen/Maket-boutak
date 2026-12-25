'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { claimNextNotificationPopup, markNotificationRead } = require('../teko-notifications');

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

test('popup claims are private to the user and atomically stop after two displays', async () => {
  let captured;
  const pool = {
    async query(sql, params) {
      captured = { sql, params };
      return {
        rows: [{
          id: 'notif-campaign-1',
          title: 'Annonce',
          body: 'Message TEKO',
          popup: { imageKey: 'icon_bell', viewCount: 1 },
          created_at: '2026-12-25T12:00:00.000Z',
        }],
      };
    },
  };

  const popup = await claimNextNotificationPopup(pool, 'user-1', [
    'notif-seen-1', 'notif-seen-1', 'not a valid id',
  ]);

  assert.deepEqual(captured.params, ['user-1', ['notif-seen-1']]);
  assert.match(captured.sql, /n\.user_id = \$1/);
  assert.match(captured.sql, /n\.data->'popup'->>'enabled' = 'true'/);
  assert.match(captured.sql, /LEAST\(\(n\.data->'popup'->>'viewCount'\)::int, 2\)/);
  assert.match(captured.sql, /FOR UPDATE OF n SKIP LOCKED/);
  assert.match(captured.sql, /settings->>'promotions'/);
  assert.match(captured.sql, /settings->>'notifications'/);
  assert.match(captured.sql, /read_at = COALESCE\(n\.read_at, now\(\)\)/);
  assert.equal(popup.id, 'notif-campaign-1');
  assert.equal(popup.popup.viewCount, 1);
});

test('no popup is returned when every eligible campaign has already been claimed twice', async () => {
  const pool = { async query() { return { rows: [] }; } };
  assert.equal(await claimNextNotificationPopup(pool, 'user-1'), null);
});

test('the authenticated mobile API exposes a popup claim route', () => {
  const routeStart = serverSource.indexOf("if (route === '/v1/notifications/popups/claim' && req.method === 'POST')");
  const route = serverSource.slice(routeStart, routeStart + 700);
  assert.ok(routeStart >= 0);
  assert.match(route, /ensureAuth\(user\)/);
  assert.match(route, /claimNextNotificationPopup\(pool, user\.id, excludedIds\)/);
});
