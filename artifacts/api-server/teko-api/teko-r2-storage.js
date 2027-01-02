'use strict';

const {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} = require('@aws-sdk/client-s3');

const PROVIDERS = new Set(['local', 'r2']);
let client;

function storageError(code, message) {
  return Object.assign(new Error(message), { status: 503, code });
}

function getStorageProvider(kind) {
  const variable = kind === 'kyc' ? 'KYC_STORAGE_PROVIDER' : 'MEDIA_STORAGE_PROVIDER';
  const configured = String(process.env[variable] || 'local').trim().toLowerCase();
  if (!PROVIDERS.has(configured)) {
    throw storageError('OBJECT_STORAGE_PROVIDER_INVALID', `${variable} must be local or r2.`);
  }
  if (configured === 'r2') getR2Config(kind);
  return configured;
}

function getR2Config(kind) {
  const accountId = String(process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = String(process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketVariable = kind === 'kyc' ? 'R2_KYC_BUCKET' : 'R2_PUBLIC_BUCKET';
  const bucket = String(process.env[bucketVariable] || '').trim();

  if (!/^[a-f0-9]{32}$/i.test(accountId) || !accessKeyId || !secretAccessKey || !bucket) {
    throw storageError('R2_STORAGE_NOT_CONFIGURED', 'R2 object storage is not fully configured.');
  }
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw storageError('R2_BUCKET_INVALID', 'The configured R2 bucket name is invalid.');
  }

  let publicBaseUrl = null;
  if (kind !== 'kyc') {
    const rawBaseUrl = String(process.env.R2_PUBLIC_BASE_URL || '').trim();
    try {
      const url = new URL(rawBaseUrl);
      if (
        url.protocol !== 'https:'
        || url.username
        || url.password
        || (url.pathname !== '/' && url.pathname !== '')
        || url.search
        || url.hash
      ) throw new Error();
      publicBaseUrl = url.origin;
    } catch {
      throw storageError('R2_PUBLIC_URL_NOT_CONFIGURED', 'The public R2 image domain is not configured.');
    }
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    publicBaseUrl,
  };
}

function getClient(kind = 'public') {
  if (!client) {
    const config = getR2Config(kind);
    client = new S3Client({
      endpoint: config.endpoint,
      region: 'auto',
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return client;
}

function bucketFor(kind) {
  return getR2Config(kind).bucket;
}

function assertStorageKey(kind, storageKey) {
  const key = String(storageKey || '');
  const safe = kind === 'kyc'
    ? /^[A-Za-z0-9-]+\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(key)
    : /^\d{4}\/(?:0[1-9]|1[0-2])\/[a-f0-9-]+\.(?:jpg|png|webp)$/i.test(key);
  if (!safe) throw storageError('OBJECT_STORAGE_KEY_INVALID', 'The object storage key is invalid.');
  return key;
}

function publicR2Url(storageKey) {
  const key = assertStorageKey('public', storageKey);
  const baseUrl = getR2Config('public').publicBaseUrl;
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `${baseUrl}/${encoded}`;
}

async function putR2Object(kind, storageKey, { body, contentType, contentLength, checksumSha256 }) {
  const key = assertStorageKey(kind, storageKey);
  const config = getR2Config(kind);
  await getClient(kind).send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    ContentLength: contentLength,
    CacheControl: kind === 'kyc' ? 'private, no-store' : 'public, max-age=31536000, immutable',
    Metadata: checksumSha256 ? { 'sha256': checksumSha256 } : undefined,
  }));
}

async function getR2ObjectStream(kind, storageKey) {
  const key = assertStorageKey(kind, storageKey);
  const config = getR2Config(kind);
  const response = await getClient(kind).send(new GetObjectCommand({
    Bucket: config.bucket,
    Key: key,
  }));
  if (!response.Body) throw Object.assign(new Error('Stored object body is missing.'), { code: 'NoSuchKey' });
  return response.Body;
}

async function readR2ObjectBuffer(kind, storageKey, { maxBytes = 10 * 1024 * 1024 } = {}) {
  const stream = await getR2ObjectStream(kind, storageKey);
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) {
      stream.destroy?.();
      throw storageError('OBJECT_STORAGE_OBJECT_TOO_LARGE', 'The stored object exceeds the allowed size.');
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, totalBytes);
}

async function headR2Object(kind, storageKey) {
  const key = assertStorageKey(kind, storageKey);
  const config = getR2Config(kind);
  return getClient(kind).send(new HeadObjectCommand({
    Bucket: config.bucket,
    Key: key,
  }));
}

async function deleteR2Object(kind, storageKey) {
  const key = assertStorageKey(kind, storageKey);
  const config = getR2Config(kind);
  await getClient(kind).send(new DeleteObjectCommand({
    Bucket: config.bucket,
    Key: key,
  }));
}

module.exports = {
  assertStorageKey,
  deleteR2Object,
  getR2Config,
  getR2ObjectStream,
  getStorageProvider,
  headR2Object,
  putR2Object,
  publicR2Url,
  readR2ObjectBuffer,
};
