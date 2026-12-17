import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  documentNumberFingerprint,
  normalizeKycDateOfBirth,
  normalizeDocumentNumber,
  parseKycFiles,
  removeKycFiles,
  resolveKycFilePath,
  storeKycFiles,
} from '../../api-server/teko-api/teko-kyc.js';
import { purgeRejectedKycPhotos, REJECTED_PHOTO_RETENTION_DAYS } from '../../api-server/teko-api/teko-kyc-retention.js';

const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x54, 0x45, 0x4b, 0x4f]);
const photo = { mimeType: 'image/jpeg', base64: validJpeg.toString('base64') };

test('KYC date of birth accepts valid past dates and rejects invalid or future dates', () => {
  assert.equal(normalizeKycDateOfBirth('1990-04-23'), '1990-04-23');
  assert.throws(() => normalizeKycDateOfBirth('2023-02-29'), (error) => error.code === 'INVALID_KYC_BIRTH_DATE');
  assert.throws(() => normalizeKycDateOfBirth('1899-12-31'), (error) => error.code === 'INVALID_KYC_BIRTH_DATE');
  assert.throws(() => normalizeKycDateOfBirth('2100-01-01'), (error) => error.code === 'INVALID_KYC_BIRTH_DATE');
  assert.throws(() => normalizeKycDateOfBirth(''), (error) => error.code === 'INVALID_KYC_BIRTH_DATE');
});

test('KYC document numbers are normalized and keyed before comparison', () => {
  const previousSecret = process.env.KYC_DEDUP_SECRET;
  process.env.KYC_DEDUP_SECRET = 'test-only-kyc-secret-with-at-least-32-bytes';
  try {
    assert.equal(normalizeDocumentNumber('ab 123-xy'), 'AB123XY');
    assert.equal(documentNumberFingerprint('ab 123-xy'), documentNumberFingerprint('AB123XY'));
    assert.notEqual(documentNumberFingerprint('ab 123-xy'), 'AB123XY');
  } finally {
    if (previousSecret === undefined) delete process.env.KYC_DEDUP_SECRET;
    else process.env.KYC_DEDUP_SECRET = previousSecret;
  }
});

test('KYC form requires the right document sides and a matching image signature', () => {
  assert.deepEqual(Object.keys(parseKycFiles('national_id', {
    documentFront: photo,
    documentBack: photo,
    selfieWithDocument: photo,
  })), ['documentFront', 'documentBack', 'selfieWithDocument']);
  assert.deepEqual(Object.keys(parseKycFiles('passport', {
    documentFront: photo,
    selfieWithDocument: photo,
  })), ['documentFront', 'selfieWithDocument']);
  assert.throws(
    () => parseKycFiles('voter_card', { documentFront: photo, selfieWithDocument: photo }),
    (error) => error.code === 'KYC_FILE_REQUIRED',
  );
  assert.throws(
    () => parseKycFiles('passport', { documentFront: { ...photo, mimeType: 'image/png' }, selfieWithDocument: photo }),
    (error) => error.code === 'INVALID_KYC_FILE',
  );
});

test('KYC documents are stored under private paths with restrictive file permissions', async (t) => {
  const previousStorage = process.env.KYC_STORAGE_DIR;
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), 'teko-kyc-private-'));
  process.env.KYC_STORAGE_DIR = storageDirectory;
  t.after(async () => {
    if (previousStorage === undefined) delete process.env.KYC_STORAGE_DIR;
    else process.env.KYC_STORAGE_DIR = previousStorage;
    await rm(storageDirectory, { recursive: true, force: true });
  });

  const files = parseKycFiles('passport', { documentFront: photo, selfieWithDocument: photo });
  const stored = await storeKycFiles('kyc-test-submission', files);
  assert.equal(stored.length, 2);
  assert.ok(stored.every((file) => !file.storageKey.startsWith('http')));
  const imagePath = resolveKycFilePath(stored[0].storageKey);
  assert.deepEqual(await readFile(imagePath), validJpeg);
  assert.equal((await stat(imagePath)).mode & 0o777, 0o600);
  await removeKycFiles(stored);
  await assert.rejects(stat(imagePath), (error) => error.code === 'ENOENT');
});

test('KYC storage refuses a public Plesk document-root path', () => {
  const previousStorage = process.env.KYC_STORAGE_DIR;
  process.env.KYC_STORAGE_DIR = '/var/www/vhosts/teko/httpdocs/private-kyc';
  try {
    assert.throws(() => resolveKycFilePath('kyc-test/file.jpg'), (error) => error.code === 'KYC_STORAGE_NOT_PRIVATE');
  } finally {
    if (previousStorage === undefined) delete process.env.KYC_STORAGE_DIR;
    else process.env.KYC_STORAGE_DIR = previousStorage;
  }
});

test('rejected KYC photos are removed after five days while their database records remain', async (t) => {
  const previousStorage = process.env.KYC_STORAGE_DIR;
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), 'teko-kyc-retention-'));
  process.env.KYC_STORAGE_DIR = storageDirectory;
  t.after(async () => {
    if (previousStorage === undefined) delete process.env.KYC_STORAGE_DIR;
    else process.env.KYC_STORAGE_DIR = previousStorage;
    await rm(storageDirectory, { recursive: true, force: true });
  });

  const files = await storeKycFiles('kyc-retention-test', parseKycFiles('passport', {
    documentFront: photo,
    selfieWithDocument: photo,
  }));
  const photoPath = resolveKycFilePath(files[0].storageKey);
  let markedDeleted = false;
  const pool = {
    async query(sql) {
      if (sql.includes('SELECT f.id, f.storage_key')) {
        assert.match(sql, /s\.status = 'rejected'/);
        assert.match(sql, /make_interval\(days => \$1\)/);
        return { rows: [{ id: 'kyc-file-1', storage_key: files[0].storageKey }] };
      }
      if (sql.includes('UPDATE teko_seller_kyc_files SET deleted_at')) {
        markedDeleted = true;
        return { rowCount: 1 };
      }
      throw new Error('Unexpected cleanup query.');
    },
  };

  assert.equal(REJECTED_PHOTO_RETENTION_DAYS, 5);
  assert.equal(await purgeRejectedKycPhotos(pool), 1);
  assert.equal(markedDeleted, true);
  await assert.rejects(stat(photoPath), (error) => error.code === 'ENOENT');
  assert.equal(await readFile(resolveKycFilePath(files[1].storageKey)).then(() => true), true);
});
