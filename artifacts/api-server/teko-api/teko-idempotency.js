'use strict';

const { createHash } = require('node:crypto');

function normalizeIdempotencyKey(value) {
  const key = String(value ?? '').trim();
  if (!key) return null;
  if (!/^[A-Za-z0-9_-]{16,120}$/.test(key)) {
    throw Object.assign(new Error('The submission identifier is invalid.'), {
      status: 400,
      code: 'INVALID_SUBMISSION_ID',
    });
  }
  return key;
}

function fingerprintPayload(payload) {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

async function lockIdempotencyScope(client, scope, ownerId, key) {
  await client.query(
    'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
    [`${scope}:${ownerId}`, key],
  );
}

function assertMatchingFingerprint(data, fingerprint) {
  if (data?.clientRequestFingerprint !== fingerprint) {
    throw Object.assign(new Error('This submission identifier was already used for different information.'), {
      status: 409,
      code: 'SUBMISSION_ID_REUSED',
    });
  }
}

module.exports = {
  normalizeIdempotencyKey,
  fingerprintPayload,
  lockIdempotencyScope,
  assertMatchingFingerprint,
};
