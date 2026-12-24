const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { notifyKycOperationFailure } = require('../teko-kyc-notifications');

test('operational KYC failures notify administrators without exposing submitted identity data', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const queries = [];
  const client = {
    async query(sql, values) {
      queries.push({ sql, values });
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const pool = { async connect() { return client; } };

  try {
    const notified = await notifyKycOperationFailure(pool, {
      userId: 'user-test-42',
      operation: 'submission',
      error: {
        status: 503,
        code: 'KYC_STORAGE_NOT_CONFIGURED',
        message: 'Sensitive applicant name and document data must never be included.',
      },
      occurredAt: new Date('2026-12-24T07:30:00.000Z'),
    });
    assert.equal(notified, true);
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
  }

  const adminNotification = queries.find(({ sql }) => sql.includes('INSERT INTO teko_admin_notifications'));
  const telegramOutbox = queries.find(({ sql }) => sql.includes('INSERT INTO teko_telegram_outbox'));
  assert.ok(adminNotification);
  assert.ok(telegramOutbox);
  assert.equal(adminNotification.values[1], 'kyc');
  assert.equal(telegramOutbox.values[2], 'kyc.operation.failed');
  const message = telegramOutbox.values[3];
  assert.match(message, /Échec technique lors de la vérification/);
  assert.match(message, /Code : KYC_STORAGE_NOT_CONFIGURED/);
  assert.match(message, /Statut : HTTP 503/);
  assert.match(message, /ID du compte vendeur : user-test-42/);
  assert.match(message, /24\/12\/2026 07:30:00 \(heure du Togo, UTC\+00:00\)/);
  assert.doesNotMatch(message, /Sensitive applicant name|document data/);
  assert.doesNotMatch(JSON.stringify(queries), /Sensitive applicant name|document data/);
});

test('expected KYC validation errors do not create technical alerts', async () => {
  let connected = false;
  const pool = { async connect() { connected = true; throw new Error('should not connect'); } };
  const notified = await notifyKycOperationFailure(pool, {
    userId: 'user-test-42',
    operation: 'submission',
    error: { status: 400, code: 'INVALID_KYC_ADDRESS' },
  });
  assert.equal(notified, false);
  assert.equal(connected, false);
});

test('both KYC photo upload and final submission report operational failures', async () => {
  const server = await readFile(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
  const uploadStart = server.indexOf("if (req.method === 'POST' && route === '/v1/seller/kyc/files')");
  const uploadEnd = server.indexOf("if (req.method === 'GET' && route === '/v1/admin/auth/me')", uploadStart);
  const submitStart = server.indexOf("if (route === '/v1/seller/kyc' && req.method === 'POST')");
  const submitEnd = server.indexOf("const shopCollection = route === '/v1/shops'", submitStart);
  assert.ok(uploadStart >= 0 && uploadEnd > uploadStart);
  assert.ok(submitStart >= 0 && submitEnd > submitStart);
  assert.match(server.slice(uploadStart, uploadEnd), /reportKycOperationalFailure\(error, \{ userId: user\.id, operation: 'photo_upload' \}\)/);
  assert.match(server.slice(submitStart, submitEnd), /reportKycOperationalFailure\(error, \{ userId: user\.id, operation: 'submission' \}\)/);
});
