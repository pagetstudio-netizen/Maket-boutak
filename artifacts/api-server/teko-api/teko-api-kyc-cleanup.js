const { createDatabasePool } = require('./teko-api-db');
const { purgeRejectedKycPhotos } = require('./teko-kyc-retention');
const { purgeExpiredStagedMedia } = require('./teko-media');

async function run() {
  const pool = createDatabasePool();
  try {
    const deletedFiles = await purgeRejectedKycPhotos(pool);
    const deletedStagedMedia = await purgeExpiredStagedMedia(pool);
    console.log(JSON.stringify({ ok: true, deletedFiles, deletedStagedMedia }));
  } finally {
    await pool.end();
  }
}

run().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    code: error.code || 'KYC_CLEANUP_FAILED',
    message: 'KYC photo cleanup did not complete.',
  }));
  process.exitCode = 1;
});
