'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { applyApiSecurityHeaders } = require('../teko-http-security');

const serverSource = readFileSync(require.resolve('../teko-api-server.js'), 'utf8');

test('API responses enable HSTS and remove the application framework header', () => {
  const headers = new Map([['X-Powered-By', 'Express']]);
  const response = {
    removeHeader(name) {
      headers.delete(name);
    },
    setHeader(name, value) {
      headers.set(name, value);
    },
  };

  applyApiSecurityHeaders(response);

  assert.equal(headers.get('Strict-Transport-Security'), 'max-age=31536000');
  assert.equal(headers.has('X-Powered-By'), false);
  assert.match(serverSource, /async function handleRequest\(req, res\) \{\s*applyApiSecurityHeaders\(res\);/);
});
