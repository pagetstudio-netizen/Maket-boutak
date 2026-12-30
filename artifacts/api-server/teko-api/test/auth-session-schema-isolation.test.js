'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const apiDir = path.join(__dirname, '..');
const server = readFileSync(path.join(apiDir, 'teko-api-server.js'), 'utf8');
const schema = readFileSync(path.join(apiDir, 'teko-api-schema.sql'), 'utf8');

test('mobile user authentication does not depend on the administrator custom-permissions column', () => {
  const start = server.indexOf('async function authenticatedUser');
  const end = server.indexOf('async function updateIdentityForRequest', start);
  assert.ok(start >= 0 && end > start);
  const source = server.slice(start, end);
  const userQuery = source.match(/const userSessionQuery = `([\s\S]*?)`;/)?.[1];
  const adminQuery = source.match(/const adminSessionQuery = `([\s\S]*?)`;/)?.[1];

  assert.ok(userQuery, 'expected a user-session query');
  assert.ok(adminQuery, 'expected an admin-session query');
  assert.doesNotMatch(userQuery, /teko_admin_accounts|a\.custom_permissions/);
  assert.match(adminQuery, /a\.custom_permissions AS admin_custom_permissions/);
  assert.match(source, /requestPath === '\/v1\/admin' \|\| requestPath\.startsWith\('\/v1\/admin\/'\)/);
  assert.match(source, /pool\.query\(isAdminSession \? adminSessionQuery : userSessionQuery/);
});

test('the additive schema migration can repair a database that lacks custom permissions', () => {
  assert.match(schema, /ALTER TABLE teko_admin_accounts ADD COLUMN IF NOT EXISTS custom_permissions jsonb/);
  const migration = readFileSync(path.join(apiDir, 'teko-api-migrate.js'), 'utf8');
  assert.match(migration, /const MIGRATION_VERSION = 33/);
});
