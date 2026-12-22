'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  getClientContext,
  redactAdminPath,
  recordSecurityEvent,
  sanitizeSecurityEventData,
} = require('../teko-security');
const { getConfiguredAdminPanel } = require('../teko-admin-panel');

test('security events redact email values, including nested historical event data', () => {
  const safe = sanitizeSecurityEventData({
    attemptedEmail: 'customer@example.com',
    detail: 'Login submitted by customer@example.com',
    nested: [{ email: 'admin@example.com' }],
    status: 401,
  });

  assert.deepEqual(safe, {
    attemptedEmail: '[EMAIL REDACTED]',
    detail: 'Login submitted by [EMAIL REDACTED]',
    nested: [{ email: '[EMAIL REDACTED]' }],
    status: 401,
  });
  assert.doesNotMatch(JSON.stringify(safe), /customer@example\.com|admin@example\.com/);
});

test('security event paths redact the configured private administrator path', () => {
  const panel = getConfiguredAdminPanel('https://admin.example.com/private-console-token');

  assert.equal(
    redactAdminPath('/private-console-token/login', panel),
    '/[admin-panel]/login',
  );
  assert.equal(
    redactAdminPath('/private-console-token/security', panel),
    '/[admin-panel]/security',
  );
  assert.equal(redactAdminPath('/v1/admin/auth/login', panel), '/v1/admin/auth/login');
});

test('request context does not retain the configured private administrator path', () => {
  const previous = process.env.RESPONSABLE_PANEL_URL;
  process.env.RESPONSABLE_PANEL_URL = 'https://admin.example.com/private-console-token';
  try {
    const context = getClientContext({
      method: 'GET',
      url: '/private-console-token/login',
      headers: { 'user-agent': 'Test Browser' },
      socket: { remoteAddress: '203.0.113.10' },
    });
    assert.equal(context.path, '/[admin-panel]/login');
  } finally {
    if (previous === undefined) delete process.env.RESPONSABLE_PANEL_URL;
    else process.env.RESPONSABLE_PANEL_URL = previous;
  }
});

test('new security events store redacted email data and administrator paths', async () => {
  const previous = process.env.RESPONSABLE_PANEL_URL;
  process.env.RESPONSABLE_PANEL_URL = 'https://admin.example.com/private-console-token';
  let savedValues;
  try {
    await recordSecurityEvent(
      {
        async query(_sql, values) {
          savedValues = values;
          return { rowCount: 1 };
        },
      },
      {
        method: 'POST',
        url: '/private-console-token/login',
        headers: { 'user-agent': 'Test Browser' },
        socket: { remoteAddress: '203.0.113.10' },
      },
      {
        eventType: 'admin.login.failed',
        severity: 'low',
        data: { attemptedEmail: 'admin@example.com' },
      },
    );

    assert.equal(savedValues[10], '/[admin-panel]/login');
    assert.equal(JSON.parse(savedValues[12]).attemptedEmail, '[EMAIL REDACTED]');
    assert.doesNotMatch(savedValues[10], /private-console-token/);
    assert.doesNotMatch(savedValues[12], /admin@example\.com/);
  } finally {
    if (previous === undefined) delete process.env.RESPONSABLE_PANEL_URL;
    else process.env.RESPONSABLE_PANEL_URL = previous;
  }
});
