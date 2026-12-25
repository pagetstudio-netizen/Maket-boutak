const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const {
  createAdminNotification,
  runWithAdminAuditContext,
  setAdminAuditActor,
  writeAdminAudit,
} = require('../teko-admin-utils');

test('admin notifications queue a Telegram message with advertising request details', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const queries = [];
  const client = {
    async query(sql, params) {
      queries.push({ sql, params });
      return { rowCount: 1 };
    },
  };

  try {
    await createAdminNotification(client, {
      category: 'advertising',
      title: 'Nouvelle demande de publicité',
      body: 'Paiement manuel à vérifier avant traitement.',
      entityType: 'ad',
      entityId: 'ad-test',
      data: {
        ownerName: 'Vendeur test',
        shopName: 'Boutique test',
        productName: 'Produit test',
        productId: 'product-test',
        amountXof: 5000,
        durationDays: 7,
        status: 'Paiement à vérifier avant validation',
      },
    });
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
  }

  const adminNotification = queries.find(({ sql }) => sql.includes('INSERT INTO teko_admin_notifications'));
  const telegramOutbox = queries.find(({ sql }) => sql.includes('INSERT INTO teko_telegram_outbox'));
  assert.ok(adminNotification, 'the request should appear in the admin notification list');
  assert.ok(telegramOutbox, 'the request should be queued for the configured admin group');
  assert.equal(telegramOutbox.params[2], 'admin_notification.advertising');
  const message = telegramOutbox.params[3];
  assert.match(message, /Nouvelle demande de publicité/);
  assert.match(message, /Boutique test/);
  assert.match(message, /Produit test/);
  assert.match(message, /5\s?000 F CFA/);
  assert.match(message, /7 jours/);
  assert.match(message, /Paiement à vérifier avant validation/);
});

test('order payments, KYC, and seller withdrawals all create Telegram-enabled admin notifications', async () => {
  const server = await readFile(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
  const routes = [
    [
      "if (route === '/v1/seller/kyc' && req.method === 'POST')",
      "if (route === '/v1/seller/certification-subscriptions' && req.method === 'GET')",
    ],
    [
      "if (route === '/v1/orders' && req.method === 'POST')",
      "const orderStatusMatch = route.match",
    ],
    [
      "if (route === '/v1/seller/withdrawals' && req.method === 'POST')",
      "const adminWithdrawalMatch = route.match",
    ],
    [
      "if (route === '/v1/seller/ads' && req.method === 'POST')",
      'const sellerAdStop = route.match',
    ],
  ];
  for (const [startMarker, endMarker] of routes) {
    const start = server.indexOf(startMarker);
    const end = server.indexOf(endMarker, start + startMarker.length);
    assert.ok(start >= 0 && end > start, `expected route section ${startMarker}`);
    assert.match(server.slice(start, end), /createAdminNotification\(client/);
  }

  const referralStart = server.indexOf("if (route === '/v1/referrals/withdrawals' && req.method === 'POST')");
  const referralEnd = server.indexOf("if (route === '/v1/seller/ads' && req.method === 'GET')", referralStart);
  assert.ok(referralStart >= 0 && referralEnd > referralStart);
  assert.match(server.slice(referralStart, referralEnd), /enqueueTelegramMessage\(/);
});

test('successful administrator login avoids a duplicate queued alert and uses direct security delivery', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const queries = [];
  const client = {
    async query(sql, params) {
      queries.push({ sql, params });
      return { rowCount: 1 };
    },
  };

  try {
    await runWithAdminAuditContext({
      method: 'POST',
      url: '/v1/admin/auth/login',
      headers: { 'user-agent': 'Test Browser' },
      socket: { remoteAddress: '203.0.113.10' },
    }, async () => {
      setAdminAuditActor({
        id: 'admin-test',
        full_name: 'Administrateur test',
        admin_role: 'owner',
        session_scope: 'admin',
      });
      await writeAdminAudit(client, 'admin-test', 'admin_session_created', 'admin_account', 'admin-test', {
        adminRole: 'owner',
      });
    });
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
  }

  const outbox = queries.find(({ sql }) => sql.includes('INSERT INTO teko_telegram_outbox'));
  assert.ok(
    queries.some(({ sql }) => sql.includes('INSERT INTO teko_audit_events')),
    'the successful login must remain in the administrator audit',
  );
  assert.equal(outbox, undefined, 'the direct login alert must not be queued for a later duplicate send');
  const server = await readFile(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
  const successStart = server.indexOf("eventType: 'admin.login.success'");
  assert.ok(successStart >= 0);
  assert.match(server.slice(successStart, successStart + 300), /directTelegram: true/);
});
