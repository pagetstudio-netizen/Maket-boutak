const { createDatabasePool } = require('./teko-api-db');
const { purgeRejectedKycPhotos } = require('./teko-kyc-retention');

async function run() {
  const pool = createDatabasePool();
  try {
    const deletedFiles = await purgeRejectedKycPhotos(pool);
    console.log(JSON.stringify({ ok: true, deletedFiles }));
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
