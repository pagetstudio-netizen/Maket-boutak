'use strict';

const ADMIN_SESSION_COOKIE_NAME = '__Secure-teko_admin_session';
const ADMIN_SESSION_COOKIE_PATH = '/api/admin-proxy';
const ADMIN_SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
const MAX_ADMIN_SESSION_AGE_SECONDS = 24 * 60 * 60;

function readAdminSessionCookie(cookieHeader) {
  const matches = String(cookieHeader || '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${ADMIN_SESSION_COOKIE_NAME}=`));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(ADMIN_SESSION_COOKIE_NAME.length + 1);
  return ADMIN_SESSION_TOKEN_PATTERN.test(token) ? token : null;
}

function serializeAdminSessionCookie(token, expiresAt, now = Date.now()) {
  if (!ADMIN_SESSION_TOKEN_PATTERN.test(String(token || ''))) return null;
  const expiresAtMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs)) return null;
  const maxAge = Math.min(
    MAX_ADMIN_SESSION_AGE_SECONDS,
    Math.floor((expiresAtMs - now) / 1000),
  );
  if (maxAge <= 0) return null;
  const cookieExpiresAt = new Date(now + maxAge * 1000);
  return `${ADMIN_SESSION_COOKIE_NAME}=${token}; Path=${ADMIN_SESSION_COOKIE_PATH}; Max-Age=${maxAge}; Expires=${cookieExpiresAt.toUTCString()}; HttpOnly; Secure; SameSite=Strict`;
}

function clearAdminSessionCookie() {
  return `${ADMIN_SESSION_COOKIE_NAME}=; Path=${ADMIN_SESSION_COOKIE_PATH}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict`;
}

module.exports = {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_COOKIE_PATH,
  clearAdminSessionCookie,
  readAdminSessionCookie,
  serializeAdminSessionCookie,
};
