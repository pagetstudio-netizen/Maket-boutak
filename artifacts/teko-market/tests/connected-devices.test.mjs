import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [screen, api, schema, migration] = await Promise.all([
  readFile(new URL('../src/screens/ConnectedDevicesScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  readFile(new URL('../../api-server/teko-api/teko-api-schema.sql', import.meta.url), 'utf8'),
  readFile(new URL('../../api-server/teko-api/teko-api-migrate.js', import.meta.url), 'utf8'),
]);

test('connected-device screen loads device details, marks trust, and confirms revocation', () => {
  assert.match(screen, /tekoApi\('\/v1\/me\/devices'\)/);
  assert.match(screen, /method: 'PATCH', body: \{ trusted \}/);
  assert.match(screen, /method: 'DELETE'/);
  assert.match(screen, /confirmAction\(\{[\s\S]*?confirmLabel: 'Déconnecter'/);
  assert.match(screen, /device\.isCurrent/);
  assert.doesNotMatch(screen, /cinq jours|5 jours/i);
});

test('account settings open the connected-device screen for permitted account roles', async () => {
  const [settings, app] = await Promise.all([
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
  ]);
  assert.match(settings, /\['Client', 'Vendeur'\]\.includes\(user\.role\)[\s\S]*?title="Appareils connectés"[\s\S]*?navigation\.navigate\('ConnectedDevices'\)/);
  assert.match(app, /name="ConnectedDevices" component=\{CustomerConnectedDevicesRoute\}/);
});

test('Plesk API scopes devices to the signed-in account and enforces the age rule server-side', () => {
  assert.match(api, /req\.method === 'GET' && route === '\/v1\/me\/devices'[\s\S]*?ensureDeviceManagementAccess\(user\)[\s\S]*?listConnectedDevices\(user\)/);
  assert.match(api, /connectedDeviceDisconnectMatch && req\.method === 'DELETE'/);
  assert.match(api, /canManageOtherDevices\(user\.session_created_at\)/);
  assert.match(api, /Pour des raisons de sécurité, cette action n’est pas disponible pour le moment\./);
  assert.match(api, /DELETE FROM teko_sessions[\s\S]*?user_id = \$1 AND device_id = \$2/);
  assert.match(api, /DELETE FROM teko_push_tokens WHERE user_id = \$1 AND device_id = \$2/);
  assert.match(api, /s\.created_at AS session_created_at/);
  assert.doesNotMatch(api, /session.*5 jours|5 jours.*session/i);
});

test('schema migration stores trust and ties push notifications to their device', () => {
  assert.match(schema, /ALTER TABLE teko_device_user_links[\s\S]*?ADD COLUMN IF NOT EXISTS trusted_at timestamptz/);
  assert.match(schema, /ALTER TABLE teko_push_tokens[\s\S]*?ADD COLUMN IF NOT EXISTS device_id text REFERENCES teko_device_installations\(id\) ON DELETE SET NULL/);
  assert.match(migration, /const MIGRATION_VERSION = 32/);
});
