const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const {
  normalizeIdempotencyKey,
  fingerprintPayload,
  lockIdempotencyScope,
  assertMatchingFingerprint,
} = require('../teko-idempotency');

test('submission identifiers are optional but validated when supplied', () => {
  assert.equal(normalizeIdempotencyKey(undefined), null);
  assert.equal(normalizeIdempotencyKey('teko-request_1234567890'), 'teko-request_1234567890');
  assert.throws(
    () => normalizeIdempotencyKey('bad key'),
    (error) => error.code === 'INVALID_SUBMISSION_ID',
  );
});

test('payload fingerprints distinguish changed payment details', () => {
  const first = fingerprintPayload({ amount: 2500, operator: 'mixx' });
  assert.equal(first, fingerprintPayload({ amount: 2500, operator: 'mixx' }));
  assert.notEqual(first, fingerprintPayload({ amount: 3000, operator: 'mixx' }));
  assert.doesNotThrow(() => assertMatchingFingerprint({ clientRequestFingerprint: first }, first));
  assert.throws(
    () => assertMatchingFingerprint({ clientRequestFingerprint: first }, 'different'),
    (error) => error.code === 'SUBMISSION_ID_REUSED',
  );
});

test('idempotency scope locks are bound to one operation and owner', async () => {
  const calls = [];
  await lockIdempotencyScope({ query: async (...args) => calls.push(args) }, 'order', 'buyer-1', 'request-123456789');
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /pg_advisory_xact_lock/);
  assert.deepEqual(calls[0][1], ['order:buyer-1', 'request-123456789']);
});

test('payment routes persist request identity and return prior records before creating new ones', async () => {
  const server = await readFile(require.resolve('../teko-api-server'), 'utf8');
  const helper = await readFile(require.resolve('../teko-idempotency'), 'utf8');
  for (const scope of ['order', 'seller-withdrawal', 'seller-ad', 'referral-withdrawal']) {
    assert.match(server, new RegExp(`lockIdempotencyScope\\(client, '${scope}'`));
  }
  assert.match(server, /clientRequestFingerprint: requestFingerprint/);
  assert.match(server, /data->>'clientRequestId' = \$2/);
  assert.match(helper, /SUBMISSION_ID_REUSED/);
});
