'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  assertStorageKey,
  getR2Config,
  getStorageProvider,
  publicR2Url,
} = require('../teko-r2-storage');

function withR2Environment(t, extra = {}) {
  const keys = [
    'MEDIA_STORAGE_PROVIDER',
    'KYC_STORAGE_PROVIDER',
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_PUBLIC_BUCKET',
    'R2_KYC_BUCKET',
    'R2_PUBLIC_BASE_URL',
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, extra);
  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

test('storage provider remains local until the Plesk environment opts into R2', (t) => {
  withR2Environment(t);
  assert.equal(getStorageProvider('public'), 'local');
  assert.equal(getStorageProvider('kyc'), 'local');
});

test('private KYC R2 settings do not require a public image domain', (t) => {
  withR2Environment(t, {
    KYC_STORAGE_PROVIDER: 'r2',
    R2_ACCOUNT_ID: 'a'.repeat(32),
    R2_ACCESS_KEY_ID: 'test-access-key',
    R2_SECRET_ACCESS_KEY: 'test-secret-key',
    R2_KYC_BUCKET: 'teko-private-kyc',
  });
  assert.equal(getStorageProvider('kyc'), 'r2');
  assert.equal(getR2Config('kyc').bucket, 'teko-private-kyc');
});

test('public R2 URLs require a custom HTTPS domain and keep key path segments', (t) => {
  withR2Environment(t, {
    R2_ACCOUNT_ID: 'b'.repeat(32),
    R2_ACCESS_KEY_ID: 'test-access-key',
    R2_SECRET_ACCESS_KEY: 'test-secret-key',
    R2_PUBLIC_BUCKET: 'teko-public-media',
    R2_PUBLIC_BASE_URL: 'https://media.example.test',
  });
  assert.equal(
    publicR2Url('2027/01/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp'),
    'https://media.example.test/2027/01/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp',
  );
  assert.throws(() => assertStorageKey('kyc', '../../private.jpg'), {
    code: 'OBJECT_STORAGE_KEY_INVALID',
  });
});

test('R2 rejects insecure public origins and the development r2.dev host', (t) => {
  withR2Environment(t, {
    R2_ACCOUNT_ID: 'c'.repeat(32),
    R2_ACCESS_KEY_ID: 'test-access-key',
    R2_SECRET_ACCESS_KEY: 'test-secret-key',
    R2_PUBLIC_BUCKET: 'teko-public-media',
    R2_PUBLIC_BASE_URL: 'https://public-bucket.r2.dev',
  });
  assert.throws(() => getR2Config('public'), { code: 'R2_PUBLIC_URL_NOT_CONFIGURED' });
});
