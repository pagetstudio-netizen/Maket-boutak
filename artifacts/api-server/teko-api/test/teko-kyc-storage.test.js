'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { resolveKycStorageRoot } = require('../teko-kyc-storage');
const { resolveKycFilePath, storeKycFiles } = require('../teko-kyc');

const apiRoot = path.dirname(require.resolve('../teko-kyc-storage'));

test('resolves a Plesk-relative private KYC directory from the API application root', () => {
  assert.equal(
    resolveKycStorageRoot('../../../teko-kyc-private'),
    path.resolve(apiRoot, '../../../teko-kyc-private'),
  );
});

test('continues to accept an absolute private KYC directory', () => {
  const absolutePath = path.join(os.tmpdir(), 'teko-private-kyc');
  assert.equal(resolveKycStorageRoot(absolutePath), absolutePath);
});

test('rejects an unset or public KYC directory', () => {
  assert.throws(() => resolveKycStorageRoot(''), { code: 'KYC_STORAGE_NOT_CONFIGURED' });
  assert.throws(
    () => resolveKycStorageRoot('../../../public/kyc'),
    { code: 'KYC_STORAGE_NOT_PRIVATE' },
  );
  assert.throws(
    () => resolveKycStorageRoot('../../../httpdocs/kyc'),
    { code: 'KYC_STORAGE_NOT_PRIVATE' },
  );
});

test('stores private KYC files beneath a relative Plesk path with restrictive permissions', async (t) => {
  const folderName = `teko-kyc-storage-test-${randomUUID()}`;
  const relativeSetting = `../../../${folderName}`;
  const root = path.resolve(apiRoot, relativeSetting);
  const previousSetting = process.env.KYC_STORAGE_DIR;
  process.env.KYC_STORAGE_DIR = relativeSetting;
  t.after(async () => {
    if (previousSetting === undefined) delete process.env.KYC_STORAGE_DIR;
    else process.env.KYC_STORAGE_DIR = previousSetting;
    await fs.rm(root, { recursive: true, force: true });
  });

  const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const saved = await storeKycFiles('submission-test', {
    documentFront: { mimeType: 'image/png', buffer: image },
  });
  const storedPath = resolveKycFilePath(saved[0].storageKey);
  const rootMode = (await fs.stat(root)).mode & 0o777;
  const fileMode = (await fs.stat(storedPath)).mode & 0o777;
  assert.ok(storedPath.startsWith(`${root}${path.sep}`));
  assert.equal(rootMode, 0o700);
  assert.equal(fileMode, 0o600);
});
