'use strict';

const { randomUUID } = require('node:crypto');
const { removeKycFiles, resolveKycFilePath } = require('./teko-kyc');
const { removeProductMediaFiles } = require('./teko-media');
const { getR2Config } = require('./teko-r2-storage');

const PUBLIC_STORAGE_KEY = /^\d{4}\/(?:0[1-9]|1[0-2])\/[a-f0-9-]+\.(?:jpg|png|webp)$/i;
const KYC_STORAGE_KEY = /^[A-Za-z0-9-]+\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/;

function deletionError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

async function queueAccountFilesForDeletion(client, userId) {
  const [media, kyc] = await Promise.all([
    client.query(
      `SELECT storage_key, is_private, storage_provider
         FROM teko_media_assets
        WHERE owner_id = $1
        FOR UPDATE`,
      [userId],
    ),
    client.query(
      `SELECT storage_key, storage_provider
         FROM teko_seller_kyc_files
        WHERE owner_id = $1
        FOR UPDATE`,
      [userId],
    ),
  ]);

  const files = new Map();
  for (const row of media.rows) {
    const storageKey = String(row.storage_key || '');
    const storageKind = row.is_private ? 'kyc' : 'public';
    const storageProvider = row.storage_provider || 'local';
    const valid = storageKind === 'kyc'
      ? KYC_STORAGE_KEY.test(storageKey)
      : PUBLIC_STORAGE_KEY.test(storageKey);
    if (!valid || !['local', 'local_r2', 'r2'].includes(storageProvider)) {
      throw deletionError(503, 'ACCOUNT_FILE_CLEANUP_UNSAFE', 'Account files cannot be safely removed.');
    }
    files.set(`${storageKind}:${storageKey}`, { storageKind, storageKey, storageProvider });
  }
  for (const row of kyc.rows) {
    const storageKey = String(row.storage_key || '');
    const storageProvider = row.storage_provider || 'local';
    if (!KYC_STORAGE_KEY.test(storageKey) || !['local', 'local_r2', 'r2'].includes(storageProvider)) {
      throw deletionError(503, 'ACCOUNT_FILE_CLEANUP_UNSAFE', 'Account files cannot be safely removed.');
    }
    files.set(`kyc:${storageKey}`, { storageKind: 'kyc', storageKey, storageProvider });
  }

  const queued = [...files.values()];
  const kycFiles = queued.filter((file) => file.storageKind === 'kyc');
  for (const file of queued) {
    if (file.storageProvider === 'r2' || file.storageProvider === 'local_r2') {
      getR2Config(file.storageKind === 'kyc' ? 'kyc' : 'public');
    }
    else if (file.storageKind === 'kyc') resolveKycFilePath(file.storageKey);
  }

  for (const file of queued) {
    await client.query(
      `INSERT INTO teko_account_deletion_file_queue (id, storage_kind, storage_key, storage_provider)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (storage_kind, storage_key)
       DO UPDATE SET storage_provider = EXCLUDED.storage_provider`,
      [randomUUID(), file.storageKind, file.storageKey, file.storageProvider],
    );
  }
  return {
    publicFilesQueued: queued.filter((file) => file.storageKind === 'public').length,
    privateFilesQueued: kycFiles.length,
    files: queued,
  };
}

async function purgeAccountDeletionFileQueue(pool, { limit = 500 } = {}) {
  const client = await pool.connect();
  let deleted = 0;
  let failed = 0;
  try {
    await client.query('BEGIN');
    const pending = await client.query(
      `SELECT id, storage_kind, storage_key, storage_provider
         FROM teko_account_deletion_file_queue
        ORDER BY created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED`,
      [limit],
    );
    for (const file of pending.rows) {
      await client.query('SAVEPOINT account_file_purge');
      try {
        if (file.storage_kind === 'kyc') {
          await removeKycFiles([{ storageKey: file.storage_key, storageProvider: file.storage_provider || 'local' }]);
        } else if (file.storage_kind === 'public') {
          await removeProductMediaFiles([{ storageKey: file.storage_key, storageProvider: file.storage_provider || 'local' }]);
        } else {
          failed += 1;
          continue;
        }
        await client.query(
          'DELETE FROM teko_account_deletion_file_queue WHERE id = $1',
          [file.id],
        );
        await client.query('RELEASE SAVEPOINT account_file_purge');
        deleted += 1;
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT account_file_purge');
        await client.query('RELEASE SAVEPOINT account_file_purge');
        failed += 1;
      }
    }
    await client.query('COMMIT');
    const count = await pool.query(
      'SELECT count(*)::int AS total FROM teko_account_deletion_file_queue',
    );
    return {
      deleted,
      cleanupPending: Number(count.rows[0]?.total) > 0 || failed > 0,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  purgeAccountDeletionFileQueue,
  queueAccountFilesForDeletion,
};
