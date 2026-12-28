const test = require('node:test');
const assert = require('node:assert/strict');
const { recordDuplicateKycDocumentAttempt } = require('../teko-kyc-duplicates');

function createPool({ existingSubmissionId = 'kyc-original-1' } = {}) {
  const queries = [];
  const client = {
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql.includes('SELECT id') && sql.includes('FROM teko_seller_kyc_submissions')) {
        return { rows: existingSubmissionId ? [{ id: existingSubmissionId }] : [], rowCount: existingSubmissionId ? 1 : 0 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  return {
    queries,
    pool: { async connect() { return client; } },
  };
}

test('duplicate document attempt writes a privacy-safe admin alert linked to the existing KYC dossier', async () => {
  const { pool, queries } = createPool();

  const result = await recordDuplicateKycDocumentAttempt(pool, {
    attemptedOwnerId: 'seller-new',
    existingOwnerId: 'seller-existing',
    documentType: 'national_id',
  });

  assert.equal(result.existingSubmissionId, 'kyc-original-1');
  const audit = queries.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  const notification = queries.find(({ sql }) => sql.includes('INSERT INTO teko_admin_notifications'));
  assert.ok(audit);
  assert.ok(notification);
  assert.equal(audit.params[2], 'seller_kyc');
  assert.equal(audit.params[3], 'kyc-original-1');
  assert.deepEqual(JSON.parse(audit.params[4]), {
    attemptedOwnerId: 'seller-new',
    existingOwnerId: 'seller-existing',
    documentType: 'national_id',
  });
  assert.equal(notification.params[4], 'seller_kyc');
  assert.equal(notification.params[5], 'kyc-original-1');
  assert.deepEqual(JSON.parse(notification.params[6]), {
    type: 'duplicate_document_attempt',
    existingSubmissionId: 'kyc-original-1',
    documentType: 'national_id',
  });
  assert.equal(notification.params[3].includes('numéro de pièce'), true);
  assert.equal(queries.some(({ sql }) => sql.includes('telegram_outbox')), false);
});

test('duplicate attempt without an existing dossier still creates a KYC alert without a document identifier', async () => {
  const { pool, queries } = createPool({ existingSubmissionId: null });

  const result = await recordDuplicateKycDocumentAttempt(pool, {
    attemptedOwnerId: 'seller-new',
    existingOwnerId: null,
    documentType: 'passport',
  });

  assert.equal(result.existingSubmissionId, null);
  const audit = queries.find(({ sql }) => sql.includes('INSERT INTO teko_audit_events'));
  const notification = queries.find(({ sql }) => sql.includes('INSERT INTO teko_admin_notifications'));
  assert.equal(audit.params[2], 'seller_kyc_duplicate_attempt');
  assert.equal(notification.params[4], 'seller_kyc_duplicate_attempt');
  assert.equal(notification.params[5], audit.params[3]);
  assert.equal(JSON.stringify(queries).includes('documentNumber'), false);
  assert.equal(JSON.stringify(queries).includes('document_number_hmac'), false);
});
