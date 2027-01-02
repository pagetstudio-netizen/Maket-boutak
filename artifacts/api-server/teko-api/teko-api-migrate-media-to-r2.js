'use strict';

const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { createDatabasePool } = require('./teko-api-db');
const { imageSignatureMatches, localImagePath } = require('./teko-media');
const { resolveKycFilePath } = require('./teko-kyc');
const {
  deleteR2Object,
  getR2Config,
  headR2Object,
  putR2Object,
  publicR2Url,
  readR2ObjectBuffer,
} = require('./teko-r2-storage');

function migrationError(message) {
  return Object.assign(new Error(message), { code: 'R2_MEDIA_MIGRATION_FAILED' });
}

function fileKey(kind, storageKey) {
  return `${kind}:${storageKey}`;
}

function sourcePath(kind, storageKey) {
  return kind === 'kyc'
    ? resolveKycFilePath(storageKey)
    : localImagePath('public', storageKey);
}

async function loadMediaFiles(pool) {
  const [assets, kycFiles] = await Promise.all([
    pool.query(
      `SELECT id, owner_id, shop_id, product_id, storage_key, public_url, mime_type,
              byte_size, is_private, storage_provider, data
         FROM teko_media_assets
        ORDER BY id`,
    ),
    pool.query(
      `SELECT id, storage_key, mime_type, byte_size, storage_provider, checksum_sha256
         FROM teko_seller_kyc_files
        WHERE deleted_at IS NULL
        ORDER BY id`,
    ),
  ]);

  const files = new Map();
  for (const row of assets.rows) {
    const kind = row.is_private ? 'kyc' : 'public';
    const record = {
      kind,
      id: row.id,
      ownerId: row.owner_id,
      shopId: row.shop_id,
      productId: row.product_id,
      storageKey: row.storage_key,
      mimeType: row.mime_type,
      byteSize: Number(row.byte_size),
      storageProvider: row.storage_provider || 'local',
      checksumSha256: row.data?.checksumSha256 || null,
      data: row.data || {},
      table: 'teko_media_assets',
    };
    files.set(fileKey(kind, record.storageKey), record);
  }
  for (const row of kycFiles.rows) {
    const record = {
      kind: 'kyc',
      id: row.id,
      storageKey: row.storage_key,
      mimeType: row.mime_type,
      byteSize: Number(row.byte_size),
      storageProvider: row.storage_provider || 'local',
      checksumSha256: row.checksum_sha256 || null,
      data: {},
      table: 'teko_seller_kyc_files',
    };
    files.set(fileKey(record.kind, record.storageKey), record);
  }
  return [...files.values()];
}

async function readAndValidateLocalFile(record) {
  let buffer;
  try {
    buffer = await fs.readFile(sourcePath(record.kind, record.storageKey));
  } catch {
    throw migrationError(`A source file is missing (${record.kind}, database record ${record.id}).`);
  }
  if (
    !buffer.length
    || buffer.length !== record.byteSize
    || !imageSignatureMatches(buffer, record.mimeType)
  ) {
    throw migrationError(`A source file failed size or image validation (${record.kind}, database record ${record.id}).`);
  }
  const checksumSha256 = createHash('sha256').update(buffer).digest('hex');
  if (record.checksumSha256 && record.checksumSha256 !== checksumSha256) {
    throw migrationError(`A source file checksum does not match its database record (${record.kind}, database record ${record.id}).`);
  }
  return { buffer, checksumSha256 };
}

async function verifyR2File(record, checksumSha256 = record.checksumSha256) {
  let remote;
  try {
    remote = await headR2Object(record.kind, record.storageKey);
  } catch {
    throw migrationError(`An R2 object is missing or unreadable (${record.kind}, database record ${record.id}).`);
  }
  if (Number(remote.ContentLength) !== record.byteSize) {
    throw migrationError(`An R2 object size does not match (${record.kind}, database record ${record.id}).`);
  }
  const remoteChecksum = remote.Metadata?.sha256;
  if (checksumSha256 && remoteChecksum === checksumSha256) return checksumSha256;

  const remoteBuffer = await readR2ObjectBuffer(record.kind, record.storageKey, {
    maxBytes: record.kind === 'kyc' ? 3 * 1024 * 1024 : 10 * 1024 * 1024,
  });
  const actualChecksum = createHash('sha256').update(remoteBuffer).digest('hex');
  if (remoteBuffer.length !== record.byteSize || (checksumSha256 && actualChecksum !== checksumSha256)) {
    throw migrationError(`An R2 object checksum does not match (${record.kind}, database record ${record.id}).`);
  }
  return actualChecksum;
}

async function markCopiedInDatabase(pool, record, checksumSha256) {
  let updated;
  if (record.table === 'teko_media_assets') {
    updated = await pool.query(
      `UPDATE teko_media_assets
          SET storage_provider = 'local_r2',
              data = jsonb_set(data, '{checksumSha256}', to_jsonb($2::text), true)
        WHERE id = $1 AND storage_provider = 'local'
        RETURNING id`,
      [record.id, checksumSha256],
    );
  } else {
    updated = await pool.query(
      `UPDATE teko_seller_kyc_files
          SET storage_provider = 'local_r2', checksum_sha256 = $2
        WHERE id = $1 AND storage_provider = 'local' AND deleted_at IS NULL
        RETURNING id`,
      [record.id, checksumSha256],
    );
  }
  if (!updated.rowCount) {
    const table = record.table === 'teko_media_assets' ? 'teko_media_assets' : 'teko_seller_kyc_files';
    const current = await pool.query(`SELECT storage_provider FROM ${table} WHERE id = $1`, [record.id]);
    if (!current.rowCount) {
      await deleteR2Object(record.kind, record.storageKey);
    }
    throw migrationError('A media record changed during copy; run the migration plan again.');
  }
}

async function copyFiles(pool, files) {
  let copied = 0;
  let verified = 0;
  for (const record of files) {
    if (record.storageProvider === 'r2') {
      await verifyR2File(record);
      verified += 1;
      continue;
    }
    if (!['local', 'local_r2'].includes(record.storageProvider)) {
      throw migrationError(`An unsupported storage provider is recorded for database record ${record.id}.`);
    }
    const { buffer, checksumSha256 } = await readAndValidateLocalFile(record);
    let objectVerified = false;
    try {
      await verifyR2File(record, checksumSha256);
      objectVerified = true;
    } catch {
      await putR2Object(record.kind, record.storageKey, {
        body: buffer,
        contentType: record.mimeType,
        contentLength: buffer.length,
        checksumSha256,
      });
      await verifyR2File(record, checksumSha256);
      copied += 1;
      objectVerified = true;
    }
    if (objectVerified && record.storageProvider === 'local') {
      await markCopiedInDatabase(pool, record, checksumSha256);
      record.storageProvider = 'local_r2';
      record.checksumSha256 = checksumSha256;
    }
    verified += 1;
  }
  return { copied, verified };
}

async function verifyFiles(files) {
  let verified = 0;
  const checksums = new Map();
  for (const record of files) {
    let checksumSha256 = record.checksumSha256;
    if (record.storageProvider === 'local' || record.storageProvider === 'local_r2') {
      ({ checksumSha256 } = await readAndValidateLocalFile(record));
    } else if (record.storageProvider !== 'r2') {
      throw migrationError(`An unsupported storage provider is recorded for database record ${record.id}.`);
    }
    checksumSha256 = await verifyR2File(record, checksumSha256);
    checksums.set(fileKey(record.kind, record.storageKey), checksumSha256);
    verified += 1;
  }
  return { verified, checksums };
}

async function activateR2References(pool, verifiedFiles, checksums) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE teko_media_assets IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE teko_seller_kyc_files IN SHARE ROW EXCLUSIVE MODE');
    const currentFiles = await loadMediaFiles(client);
    if (currentFiles.length !== verifiedFiles.length) {
      throw migrationError('The media list changed during activation; run verification again.');
    }
    const verifiedKeys = new Set(verifiedFiles.map((file) => fileKey(file.kind, file.storageKey)));
    if (currentFiles.some((file) => !verifiedKeys.has(fileKey(file.kind, file.storageKey)))) {
      throw migrationError('New media appeared during activation; run verification again.');
    }

    const publicUrls = new Map();
    for (const record of currentFiles) {
      const checksumSha256 = checksums.get(fileKey(record.kind, record.storageKey));
      if (!checksumSha256) throw migrationError('A media checksum is missing; run verification again.');
      if (record.table === 'teko_media_assets') {
        const publicUrl = record.kind === 'public' ? publicR2Url(record.storageKey) : null;
        await client.query(
          `UPDATE teko_media_assets
              SET storage_provider = 'r2',
                  public_url = $2,
                  data = CASE
                    WHEN $3::text IS NULL THEN data
                    ELSE jsonb_set(data, '{checksumSha256}', to_jsonb($3::text), true)
                  END
            WHERE id = $1`,
          [record.id, publicUrl, checksumSha256],
        );
        if (record.kind === 'public') publicUrls.set(record.id, { url: publicUrl, mimeType: record.mimeType });
      } else {
        await client.query(
          `UPDATE teko_seller_kyc_files
              SET storage_provider = 'r2', checksum_sha256 = $2
            WHERE id = $1 AND deleted_at IS NULL`,
          [record.id, checksumSha256],
        );
      }
    }

    const products = await client.query(
      `SELECT id, data FROM teko_products
        WHERE data ? 'mediaAssetIds'
        FOR UPDATE`,
    );
    for (const product of products.rows) {
      const ids = Array.isArray(product.data?.mediaAssetIds) ? product.data.mediaAssetIds.map(String) : [];
      const linked = ids.map((id) => publicUrls.get(id));
      if (!ids.length || linked.some((media) => !media)) continue;
      const urls = linked.map((media) => media.url);
      const data = {
        ...product.data,
        image: urls[0],
        images: urls,
        gallery: urls,
        imageMimeTypes: linked.map((media) => media.mimeType),
      };
      await client.query('UPDATE teko_products SET data = $2::jsonb WHERE id = $1', [
        product.id,
        JSON.stringify(data),
      ]);
    }

    const shops = await client.query(
      'SELECT id, data FROM teko_shops WHERE data IS NOT NULL FOR UPDATE',
    );
    for (const shop of shops.rows) {
      let changed = false;
      const data = { ...(shop.data || {}) };
      for (const field of ['logo', 'banner']) {
        const current = data[field];
        if (!current || typeof current !== 'object' || Array.isArray(current)) continue;
        const asset = publicUrls.get(String(current.mediaAssetId || ''));
        if (!asset) continue;
        data[field] = {
          ...current,
          uri: asset.url,
          ...(Object.hasOwn(current, 'image') ? { image: asset.url } : {}),
          mimeType: asset.mimeType,
        };
        changed = true;
      }
      if (changed) {
        await client.query('UPDATE teko_shops SET data = $2::jsonb WHERE id = $1', [
          shop.id,
          JSON.stringify(data),
        ]);
      }
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function run() {
  const mode = process.argv[2] || 'plan';
  if (!['plan', 'copy', 'verify', 'activate'].includes(mode)) {
    throw new Error('Use one of: plan, copy, verify, activate.');
  }
  const pool = createDatabasePool();
  try {
    const files = await loadMediaFiles(pool);
    const summary = files.reduce((result, file) => {
      const key = `${file.kind}_${file.storageProvider}`;
      result[key] = (result[key] || 0) + 1;
      result.bytes += file.byteSize;
      return result;
    }, { bytes: 0 });

    if (mode === 'plan') {
      console.log(JSON.stringify({ ok: true, mode, files: files.length, summary }));
      return;
    }
    getR2Config('public');
    getR2Config('kyc');
    if (mode === 'copy') {
      const result = await copyFiles(pool, files);
      console.log(JSON.stringify({ ok: true, mode, ...result, files: files.length, summary }));
      return;
    }
    const result = await verifyFiles(files);
    if (mode === 'verify') {
      console.log(JSON.stringify({ ok: true, mode, ...result, files: files.length, summary }));
      return;
    }
    await activateR2References(pool, files, result.checksums);
    console.log(JSON.stringify({
      ok: true,
      mode,
      verified: result.verified,
      files: files.length,
      localCopiesKept: true,
      summary,
    }));
  } finally {
    await pool.end();
  }
}

run().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    code: error.code || 'R2_MEDIA_MIGRATION_FAILED',
    message: error.message || 'R2 media migration failed.',
  }));
  process.exitCode = 1;
});
