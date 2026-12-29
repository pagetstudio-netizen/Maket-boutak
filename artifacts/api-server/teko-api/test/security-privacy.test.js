'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {
  getClientContext,
  redactAdminPath,
  recordSecurityEvent,
  sanitizeSecurityEventData,
  shouldReportAccessDenied,
} = require('../teko-security');
const { getConfiguredAdminPanel } = require('../teko-admin-panel');
const adminProxySource = fs.readFileSync(
  path.join(__dirname, '../../src/routes/admin-proxy.ts'),
  'utf8',
);
const adminAppSource = fs.readFileSync(
  path.join(__dirname, '../../../teko-admin/src/App.tsx'),
  'utf8',
);
const apiServerSource = fs.readFileSync(
  path.join(__dirname, '../teko-api-server.js'),
  'utf8',
);

test('administrator session token stays out of browser storage and resumes through a private HttpOnly cookie', () => {
  assert.match(adminAppSource, /let adminAuthToken: string \| null = null;/);
  assert.doesNotMatch(adminAppSource, /teko-admin-session-token|sessionStorage\.(?:getItem|setItem|removeItem)\([^)]*token/i);
  assert.match(apiServerSource, /ADMIN_SESSION_TTL_MS = 24 \* 60 \* 60 \* 1000/);
  assert.match(apiServerSource, /readAdminSessionCookie\(req\.headers\.cookie\)/);
  assert.match(apiServerSource, /serializeAdminSessionCookie\(session\.token, session\.expiresAt\)/);
  assert.match(apiServerSource, /DELETE FROM teko_admin_sessions WHERE token_hash = \$1', \[user\.token_hash\]/);
  assert.match(adminProxySource, /httpOnly: true/);
  assert.match(adminProxySource, /sameSite: "strict"/);
  assert.match(adminProxySource, /adminSessionCookieToken\(req\)/);
});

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

test('failed administrator logins are queued to Telegram without exposing the attempted email', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const queries = [];
  const occurredAt = new Date('2026-12-23T22:37:12.000Z');
  const pool = {
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.includes('INSERT INTO teko_security_events')) {
        return { rowCount: 1, rows: [{ id: values[0], occurred_at: occurredAt }] };
      }
      if (sql.includes('INSERT INTO teko_telegram_outbox')) return { rowCount: 1, rows: [] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  try {
    await recordSecurityEvent(pool, {
      method: 'POST',
      url: '/v1/admin/auth/login',
      headers: { 'user-agent': 'Test Browser' },
      socket: { remoteAddress: '203.0.113.10' },
    }, {
      eventType: 'admin.login.failed',
      severity: 'high',
      data: { attemptedEmail: 'admin@example.com', errorCode: 'INVALID_CREDENTIALS', status: 401 },
    });
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
  }

  const outbox = queries.find(({ sql }) => sql.includes('INSERT INTO teko_telegram_outbox'));
  assert.ok(outbox, 'failed admin credentials should create a Telegram outbox message');
  assert.equal(outbox.values[2], 'security.alert');
  assert.match(outbox.values[3], /Tentative de connexion administrateur refusée/);
  assert.match(outbox.values[3], /23\/12\/2026.*22:37:12 \(heure du Togo, UTC\+00:00\)/);
  assert.doesNotMatch(outbox.values[3], /admin@example\.com/);
  assert.doesNotMatch(JSON.stringify(queries), /admin@example\.com/);
});

test('directly delivered diagnostics can be saved without creating a duplicate Telegram queue message', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const queries = [];
  const pool = {
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.includes('INSERT INTO teko_security_events')) {
        return { rowCount: 1, rows: [{ id: values[0], occurred_at: new Date() }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  try {
    await recordSecurityEvent(pool, {
      method: 'POST',
      url: '/v1/client-errors',
      headers: { 'user-agent': 'Test Browser' },
      socket: { remoteAddress: '203.0.113.10' },
    }, {
      eventType: 'system.client_error',
      severity: 'medium',
      data: { errorCode: 'SHOP_REVIEW_REQUIRED' },
      skipTelegram: true,
    });
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
  }

  assert.ok(queries.some(({ sql }) => sql.includes('INSERT INTO teko_security_events')));
  assert.equal(queries.some(({ sql }) => sql.includes('INSERT INTO teko_telegram_outbox')), false);
});

test('repeated access-denied alerts are deduplicated and sent directly to the admin group', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  const previousFetch = global.fetch;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const postedMessages = [];
  const securityEventValues = [];
  let eventAlreadyRecorded = false;
  global.fetch = async (_url, options) => {
    postedMessages.push(JSON.parse(options.body));
    return {
      ok: true,
      async json() {
        return { ok: true, result: { message_id: 99 } };
      },
    };
  };
  const pool = {
    async query(sql, values) {
      if (sql.includes('INSERT INTO teko_security_events')) {
        securityEventValues.push(values);
        if (eventAlreadyRecorded) return { rowCount: 0, rows: [] };
        eventAlreadyRecorded = true;
        return {
          rowCount: 1,
          rows: [{ id: values[0], occurred_at: new Date('2026-12-25T12:00:00.000Z') }],
        };
      }
      if (sql.includes('INSERT INTO teko_telegram_outbox')) return { rowCount: 1, rows: [] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  const request = {
    method: 'GET',
    url: '/v1/seller/withdrawals',
    headers: { 'user-agent': 'TEKO AI audit' },
    socket: { remoteAddress: '196.168.198.37' },
  };
  const reportAccessDenied = () => recordSecurityEvent(pool, request, {
    eventType: 'request.access_denied',
    severity: 'medium',
    data: { status: 403, errorCode: 'SELLER_REQUIRED' },
    dedupeKey: '403:GET:/v1/seller/withdrawals:SELLER_REQUIRED',
    directTelegram: true,
  });

  try {
    await reportAccessDenied();
    await reportAccessDenied();
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
    global.fetch = previousFetch;
  }

  assert.equal(postedMessages.length, 1);
  assert.equal(securityEventValues[0][13], '1 day');
  assert.equal(securityEventValues[0][14], '403:GET:/v1/seller/withdrawals:SELLER_REQUIRED');
  assert.match(postedMessages[0].text, /Accès API refusé/);
  assert.match(postedMessages[0].text, /SELLER_REQUIRED/);
  assert.match(postedMessages[0].text, /GET \/v1\/seller\/withdrawals/);
  assert.match(postedMessages[0].text, /196\.168\.198\.37/);
});

test('expected unauthenticated requests do not generate Telegram security alerts', () => {
  assert.equal(shouldReportAccessDenied(401, 'AUTH_REQUIRED'), false);
  assert.equal(shouldReportAccessDenied(401, 'INVALID_SESSION'), true);
  assert.equal(shouldReportAccessDenied(403, 'SELLER_REQUIRED'), true);
  assert.match(
    apiServerSource,
    /if \(shouldReportAccessDenied\(status, errorCode\)\) \{\s*await recordSecurityEvent/,
  );
});

test('API access-denied handling requests direct delivery and uses a route-specific dedupe key', () => {
  assert.match(
    apiServerSource,
    /eventType: 'request\.access_denied'[\s\S]*?dedupeKey: `\$\{status\}:\$\{requestContext\.method\}:\$\{requestContext\.path\}:\$\{errorCode\}`,[\s\S]*?directTelegram: true/,
  );
});

test('successful logins and application/API errors request administrator delivery', () => {
  const clientErrorStart = apiServerSource.indexOf("if (req.method === 'POST' && route === '/v1/client-errors')");
  const clientErrorEnd = apiServerSource.indexOf("if (req.method === 'POST' && route === '/v1/auth/register')", clientErrorStart);
  assert.ok(clientErrorStart >= 0 && clientErrorEnd > clientErrorStart);
  assert.match(apiServerSource.slice(clientErrorStart, clientErrorEnd), /eventType: 'system\.client_error'[\s\S]*?directTelegram: true/);
  assert.match(apiServerSource, /eventType: 'system\.api_error'[\s\S]*?directTelegram: true/);
  assert.match(apiServerSource, /const authFailureEvents = \{[\s\S]*?login: 'user\.login\.failed'[\s\S]*?registration: 'user\.registration\.failed'/);
  assert.match(apiServerSource, /eventType: authFailureEvent[\s\S]*?directTelegram: true/);
  assert.match(apiServerSource, /req\.authAction = 'registration'/);
  assert.match(apiServerSource, /req\.authAction = 'login'/);
  assert.match(apiServerSource, /eventType: 'user\.registration\.success'[\s\S]*?skipTelegram: true,[\s\S]*?returnDetails: true/);
  assert.match(apiServerSource, /eventType: authEventType[\s\S]*?deliverSecurityAlert\(pool, req/);
  assert.match(apiServerSource, /eventType: 'admin\.login\.failed'[\s\S]*?directTelegram: true/);
  assert.match(apiServerSource, /eventType: 'admin\.login\.success'[\s\S]*?directTelegram: true/);
  assert.match(apiServerSource, /eventType: 'user\.login\.success'[\s\S]*?skipTelegram: true,[\s\S]*?returnDetails: true/);
  assert.match(apiServerSource, /if \(loginEvent\) \{\s*void deliverSecurityAlert\(pool, req/);
});

test('direct Telegram delivery can send low-severity successful-login alerts', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  const previousFetch = global.fetch;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const postedMessages = [];
  global.fetch = async (_url, options) => {
    postedMessages.push(JSON.parse(options.body));
    return {
      ok: true,
      async json() {
        return { ok: true, result: { message_id: 101 } };
      },
    };
  };
  const pool = {
    async query(sql, values) {
      if (sql.includes('INSERT INTO teko_security_events')) {
        return {
          rowCount: 1,
          rows: [{ id: values[0], occurred_at: new Date('2026-12-25T13:00:00.000Z') }],
        };
      }
      if (sql.includes('INSERT INTO teko_telegram_outbox')) return { rowCount: 1, rows: [] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  try {
    await recordSecurityEvent(pool, {
      method: 'POST',
      url: '/v1/admin/auth/login',
      headers: { 'user-agent': 'Admin browser' },
      socket: { remoteAddress: '203.0.113.10' },
    }, {
      eventType: 'admin.login.success',
      severity: 'info',
      actorName: 'Administrateur test',
      data: { adminRole: 'owner' },
      directTelegram: true,
    });
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
    global.fetch = previousFetch;
  }

  assert.equal(postedMessages.length, 1);
  assert.match(postedMessages[0].text, /Connexion administrateur/);
  assert.match(postedMessages[0].text, /Administrateur test/);
});
