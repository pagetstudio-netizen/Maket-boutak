const fs = require('node:fs/promises');
const { resolveKycFilePath } = require('./teko-kyc');

const REJECTED_PHOTO_RETENTION_DAYS = 5;
const RETENTION_BATCH_SIZE = 100;

async function purgeRejectedKycPhotos(pool) {
  if (!String(process.env.KYC_STORAGE_DIR || '').trim()) return 0;
  const result = await pool.query(
    `SELECT f.id, f.storage_key
       FROM teko_seller_kyc_files f
       JOIN teko_seller_kyc_submissions s ON s.id = f.submission_id
      WHERE s.status = 'rejected'
        AND s.reviewed_at <= now() - make_interval(days => $1)
        AND f.deleted_at IS NULL
      ORDER BY s.reviewed_at ASC
      LIMIT $2`,
    [REJECTED_PHOTO_RETENTION_DAYS, RETENTION_BATCH_SIZE],
  );
  let deleted = 0;
  for (const file of result.rows) {
    try {
      await fs.unlink(resolveKycFilePath(file.storage_key));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const marked = await pool.query(
      'UPDATE teko_seller_kyc_files SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL',
      [file.id],
    );
    deleted += marked.rowCount;
  }
  return deleted;
}

module.exports = { purgeRejectedKycPhotos, REJECTED_PHOTO_RETENTION_DAYS };
