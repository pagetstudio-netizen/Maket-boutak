const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };
const detailRow = {
  id: 'kyc-1',
  owner_id: 'seller-1',
  account_name: 'Boutique Test',
  email: 'seller@example.test',
  document_type: 'national_id',
  full_name: 'Nom déclaré',
  date_of_birth: '1990-01-02',
  phone: '+22890000000',
  address: 'Lomé',
  status: 'pending',
  review_note: null,
  consent_at: '2026-12-28T10:00:00.000Z',
  consent_version: '2026-01',
  created_at: '2026-12-28T10:00:00.000Z',
  updated_at: '2026-12-28T10:00:00.000Z',
  reviewed_at: null,
  reviewer_name: null,
  file_kinds: ['documentFront', 'selfieWithDocument'],
  duplicate_document_match_count: 1,
  duplicate_document_matches: [{ submissionId: 'kyc-old', status: 'rejected', createdAt: '2026-11-01T10:00:00.000Z' }],
  duplicate_document_attempt_count: 2,
  last_duplicate_document_attempt_at: '2026-12-28T09:00:00.000Z',
  duplicate_document: true,
};

function createHarness({ detail = detailRow, listRows = [] } = {}) {
  const permissions = [];
  const calls = [];
  const handler = createAdminRouteHandler({
    pool: {
      async query(sql, params = []) {
        calls.push({ sql, params });
        if (sql.includes('WHERE k.id = $1')) {
          return { rows: detail ? [detail] : [], rowCount: detail ? 1 : 0 };
        }
        if (sql.includes('SELECT count(*)::int AS total FROM teko_seller_kyc_submissions')) {
          return { rows: [{ total: listRows.length }], rowCount: 1 };
        }
        if (sql.includes('SELECT k.id, k.owner_id, u.full_name AS account_name')) {
          return { rows: listRows, rowCount: listRows.length };
        }
        throw new Error(`Unexpected pool query: ${sql}`);
      },
    },
    ensureAdmin(_user, permission) { permissions.push(permission); },
    readJson: async (req) => req.body,
    fail(status, code, message) { return Object.assign(new Error(message), { status, code }); },
    sendJson(res, statusCode, body) {
      res.statusCode = statusCode;
      res.body = body;
      return body;
    },
  });

  return {
    calls,
    permissions,
    async run(method, path) {
      const req = { method, body: {} };
      const res = {};
      await handler(req, res, new URL(`https://api.example.test${path}`), path.split('?')[0], admin);
      return res;
    },
  };
}

test('KYC detail is restricted to reviewers and returns HMAC-based duplicate signals without a document number', async () => {
  const harness = createHarness();
  const response = await harness.run('GET', '/v1/admin/seller-kyc/kyc-1');

  assert.deepEqual(harness.permissions, ['kyc.manage']);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.duplicateDocument, true);
  assert.equal(response.body.duplicateDocumentMatchCount, 1);
  assert.equal(response.body.duplicateDocumentAttemptCount, 2);
  assert.deepEqual(response.body.duplicateDocumentMatches, [{
    submissionId: 'kyc-old',
    status: 'rejected',
    createdAt: '2026-11-01T10:00:00.000Z',
  }]);
  assert.deepEqual(response.body.fileKinds, ['documentFront', 'selfieWithDocument']);
  assert.equal(JSON.stringify(response.body).includes('documentNumber'), false);
  assert.equal(JSON.stringify(response.body).includes('document_number_hmac'), false);
});

test('KYC list displays safe duplicate flags while requiring only read permission', async () => {
  const harness = createHarness({
    listRows: [{
      id: 'kyc-1',
      owner_id: 'seller-1',
      account_name: 'Boutique Test',
      email: 'seller@example.test',
      document_type: 'national_id',
      full_name: 'Nom déclaré',
      date_of_birth: '1990-01-02',
      phone: '+22890000000',
      address: 'Lomé',
      status: 'pending',
      consent_at: '2026-12-28T10:00:00.000Z',
      created_at: '2026-12-28T10:00:00.000Z',
      reviewed_at: null,
      file_kinds: ['documentFront'],
      duplicate_document_match_count: 1,
      duplicate_document_attempt_count: 2,
    }],
  });

  const response = await harness.run('GET', '/v1/admin/seller-kyc');

  assert.deepEqual(harness.permissions, ['kyc.read']);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.items[0].duplicateDocument, true);
  assert.equal(response.body.items[0].duplicateDocumentMatchCount, 1);
  assert.equal(response.body.items[0].duplicateDocumentAttemptCount, 2);
});

test('missing KYC detail returns a not-found error', async () => {
  const harness = createHarness({ detail: null });
  await assert.rejects(
    () => harness.run('GET', '/v1/admin/seller-kyc/missing'),
    (error) => error.status === 404 && error.code === 'KYC_SUBMISSION_NOT_FOUND',
  );
});
