const fs = require('node:fs/promises');
const path = require('node:path');
const { createDatabasePool } = require('./teko-api-db');
const { buildShortReferralCodeUpdates } = require('./teko-referral-code');

const REFERRAL_CODE_MIGRATION_VERSION = 25;
const MIGRATION_VERSION = 26;

async function migrate() {
  const pool = createDatabasePool();
  const client = await pool.connect();
  try {
    const identity = await client.query(
      'SELECT current_database() AS database_name, current_user AS role_name, current_schema() AS schema_name',
    );
    if (identity.rows[0]?.schema_name !== 'public') {
      throw new Error('Unexpected database schema; migration stopped.');
    }

    const schema = await fs.readFile(path.join(__dirname, 'teko-api-schema.sql'), 'utf8');
    let referralCodesShortened = 0;
    await client.query('BEGIN');
    try {
      await client.query(schema);
      const applied = await client.query(
        'SELECT 1 FROM teko_schema_migrations WHERE version = $1 LIMIT 1',
        [REFERRAL_CODE_MIGRATION_VERSION],
      );
      if (!applied.rowCount) {
        const accounts = await client.query(
          `SELECT id, full_name, invite_code
             FROM teko_users
            WHERE invite_code IS NOT NULL
            ORDER BY id
            FOR UPDATE`,
        );
        const updates = buildShortReferralCodeUpdates(accounts.rows);
        if (updates.length) {
          await client.query(
            `UPDATE teko_users AS users
                SET invite_code = replacements.invite_code, updated_at = now()
               FROM unnest($1::text[], $2::text[]) AS replacements(user_id, invite_code)
              WHERE users.id = replacements.user_id`,
            [updates.map((update) => update.id), updates.map((update) => update.code)],
          );
        }
        referralCodesShortened = updates.length;
      }
      await client.query(
        'INSERT INTO teko_schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
        [REFERRAL_CODE_MIGRATION_VERSION],
      );
      await client.query(
        'INSERT INTO teko_schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
        [MIGRATION_VERSION],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }

    const result = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'teko_%' ORDER BY table_name",
    );
    console.log(JSON.stringify({
      ok: true,
      version: MIGRATION_VERSION,
      schema: identity.rows[0].schema_name,
      referralCodesShortened,
      tablesCreatedOrPresent: result.rows.map(({ table_name }) => table_name),
    }));
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    code: error.code || 'MIGRATION_FAILED',
    message: error.message || 'Migration failed.',
  }));
  process.exitCode = 1;
});
