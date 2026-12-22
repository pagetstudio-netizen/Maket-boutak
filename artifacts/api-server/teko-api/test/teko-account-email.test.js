const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateAccountEmail } = require('../teko-account-email');

const server = fs.readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');

test('account email policy accepts Gmail and iCloud domains and their established aliases', () => {
  for (const email of [
    'teko.user@gmail.com',
    'TEKO.USER@googlemail.com',
    'teko.user@icloud.com',
    'teko.user@me.com',
    'teko.user@mac.com',
  ]) {
    assert.equal(validateAccountEmail(email), null, email);
  }
});

test('account email policy rejects malformed addresses and other domains', () => {
  assert.equal(validateAccountEmail('not-an-email'), 'INVALID_EMAIL');
  assert.equal(validateAccountEmail('teko user@gmail.com'), 'INVALID_EMAIL');
  assert.equal(validateAccountEmail('teko.user@outlook.com'), 'UNSUPPORTED_EMAIL_DOMAIN');
  assert.equal(validateAccountEmail('teko.user@gmail.com.example.org'), 'UNSUPPORTED_EMAIL_DOMAIN');
});

test('customer and Google authentication enforce the account email policy on the server', () => {
  const registerRoute = server.match(/if \(req\.method === 'POST' && route === '\/v1\/auth\/register'\) \{([\s\S]*?)\n  \}\n\n  if \(req\.method === 'POST' && route === '\/v1\/auth\/login'\)/)?.[1] || '';
  const loginRoute = server.match(/if \(req\.method === 'POST' && route === '\/v1\/auth\/login'\) \{([\s\S]*?)\n  \}\n\n  if \(req\.method === 'POST' && route === '\/v1\/admin\/auth\/login'\)/)?.[1] || '';
  const googleRoute = server.match(/if \(req\.method === 'POST' && route === '\/v1\/auth\/google'\) \{([\s\S]*?)\n  \}\n\n  if \(req\.method === 'POST' && route === GOMBO_CALLBACK_PATH\)/)?.[1] || '';

  assert.match(registerRoute, /assertAllowedAccountEmail\(email\)/);
  assert.match(loginRoute, /assertAllowedAccountEmail\(email\)/);
  assert.match(googleRoute, /assertAllowedAccountEmail\(identity\.email\)/);
});
