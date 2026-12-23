const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
const schema = fs.readFileSync(path.join(__dirname, '..', 'teko-api-schema.sql'), 'utf8');
const migration = fs.readFileSync(path.join(__dirname, '..', 'teko-api-migrate.js'), 'utf8');

test('Google authentication links verified existing accounts by subject or email and preserves the existing role', () => {
  const route = server.match(/if \(req\.method === 'POST' && route === '\/v1\/auth\/google'\) \{([\s\S]*?)\n  \}\n\n  if \(req\.method === 'POST' && route === GOMBO_CALLBACK_PATH\)/)?.[1] || '';
  assert.ok(route);
  assert.match(route, /WHERE google_sub = \$1/);
  assert.match(route, /WHERE lower\(email\) = \$1/);
  assert.match(route, /account\?\.role === 'Admin'/);
  assert.match(route, /account\.phone/);
  assert.match(route, /provider = 'google'/);
  assert.doesNotMatch(route, /throw fail\(501, 'GOOGLE_AUTH_NOT_CONFIGURED'/);
});

test('new Google accounts require a selected customer or seller role and a valid phone', () => {
  const route = server.match(/if \(req\.method === 'POST' && route === '\/v1\/auth\/google'\) \{([\s\S]*?)\n  \}\n\n  if \(req\.method === 'POST' && route === GOMBO_CALLBACK_PATH\)/)?.[1] || '';
  assert.match(route, /requestedRole = body\.role === 'Vendeur' \|\| body\.role === 'Client'/);
  assert.match(route, /\^\\\+\[1-9\]\\d\{6,14\}\$/);
  assert.match(route, /requiresProfileCompletion: true/);
  assert.match(route, /INSERT INTO teko_user_settings/);
  assert.match(route, /createAdminNotification/);
});

test('Google account subjects are added with an additive schema migration', () => {
  assert.match(schema, /ADD COLUMN IF NOT EXISTS google_sub text/);
  assert.match(schema, /CREATE UNIQUE INDEX IF NOT EXISTS teko_users_google_sub_uq/);
  assert.match(migration, /MIGRATION_VERSION = 27/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS teko_account_deletion_file_queue/);
});
