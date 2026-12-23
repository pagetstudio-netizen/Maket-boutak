import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const api = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../../api-server/teko-api/teko-api-schema.sql', import.meta.url), 'utf8');
const userProfile = readFileSync(new URL('../../api-server/teko-api/teko-user-profile.js', import.meta.url), 'utf8');
const storage = readFileSync(new URL('../../api-server/teko-api/teko-kyc-storage.js', import.meta.url), 'utf8');
const retention = readFileSync(new URL('../../api-server/teko-api/teko-kyc-retention.js', import.meta.url), 'utf8');

test('seller KYC endpoints require seller authentication and never return document numbers', () => {
  assert.match(api, /route === '\/v1\/seller\/kyc' && req\.method === 'GET'\) \{\s*ensureSeller\(user\)/);
  assert.match(api, /route === '\/v1\/seller\/kyc' && req\.method === 'POST'\) \{\s*ensureSeller\(user\)/);
  assert.match(api, /documentNumberFingerprint\(body\.documentNumber\)/);
  assert.doesNotMatch(schema, /\bdocument_number\s+text\b/i);
  assert.match(schema, /document_number_hmac text NOT NULL/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS teko_seller_kyc_fingerprints/);
  assert.match(api, /SELECT owner_id FROM teko_seller_kyc_fingerprints/);
  assert.match(api, /document_number_hmac, full_name, date_of_birth, phone, address/);
});

test('KYC documents are private and only administrator routes can inspect them', () => {
  assert.match(schema, /CREATE TABLE IF NOT EXISTS teko_seller_kyc_files/);
  assert.match(schema, /ALTER TABLE teko_seller_kyc_files ENABLE ROW LEVEL SECURITY/);
  assert.match(api, /adminKycFileMatch && req\.method === 'GET'\) \{\s*ensureAdmin\(user, 'kyc\.manage'\)/);
  assert.match(api, /adminKycReviewMatch && req\.method === 'POST'\) \{\s*ensureAdmin\(user, 'kyc\.manage'\)/);
  assert.match(api, /Content-Disposition': `inline; filename="identity-document\./);
  assert.match(storage, /process\.env\.KYC_STORAGE_DIR/);
  assert.match(retention, /s\.status = 'rejected'/);
  assert.match(retention, /make_interval\(days => \$1\)/);
  assert.doesNotMatch(retention, /s\.status = 'approved'/);
});

test('seller profile edits cannot grant KYC approval or publish without approval', () => {
  assert.match(api, /sanitizeSelfProfilePatch\(suppliedProfile\)/);
  assert.match(userProfile, /SELF_PROFILE_KEYS/);
  assert.match(userProfile, /!SELF_PROFILE_KEYS\.has\(normalizedKey\)/);
  assert.match(api, /if \(!approvedKyc\) throw fail\(403, 'KYC_REQUIRED'/);
});
