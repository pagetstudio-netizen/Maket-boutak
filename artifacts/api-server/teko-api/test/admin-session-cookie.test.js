'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  ADMIN_SESSION_COOKIE_NAME,
  clearAdminSessionCookie,
  readAdminSessionCookie,
  serializeAdminSessionCookie,
} = require('../teko-admin-session-cookie');

const token = 'a'.repeat(43);
const now = Date.parse('2026-12-25T12:00:00.000Z');

test('administrator session cookie can be restored without exposing it to browser JavaScript', () => {
  const header = `other=value; ${ADMIN_SESSION_COOKIE_NAME}=${token}; theme=dark`;
  assert.equal(readAdminSessionCookie(header), token);

  const cookie = serializeAdminSessionCookie(token, new Date(now + 24 * 60 * 60_000), now);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\/api\/admin-proxy/);
  assert.match(cookie, /Max-Age=86400/);
});

test('administrator session cookies reject malformed and duplicate values', () => {
  assert.equal(readAdminSessionCookie(`${ADMIN_SESSION_COOKIE_NAME}=not-a-session`), null);
  assert.equal(readAdminSessionCookie(`${ADMIN_SESSION_COOKIE_NAME}=${token}; ${ADMIN_SESSION_COOKIE_NAME}=${token}`), null);
  assert.equal(serializeAdminSessionCookie('bad token', new Date(now + 60_000), now), null);
  assert.equal(serializeAdminSessionCookie(token, new Date(now - 60_000), now), null);
});

test('administrator logout cookie expires immediately with matching security attributes', () => {
  const cookie = clearAdminSessionCookie();
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\/api\/admin-proxy/);
});
