const { randomUUID } = require('node:crypto');
const { createDatabasePool } = require('./teko-api-db');

async function main() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const confirmed = process.argv.includes('--confirm');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !confirmed) {
    throw new Error('Usage: node server/teko-api-set-admin.js <registered-email> --confirm');
  }

  const pool = createDatabasePool();
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(451728, 607391)');
      const existingAdmins = await client.query('SELECT count(*)::int AS total FROM teko_admin_accounts');
      if (Number(existingAdmins.rows[0]?.total) > 0) {
        throw new Error('Initial administrator setup has already been completed. Use the secured server process for any later role changes.');
      }
      const result = await client.query(
        `SELECT id, role FROM teko_users
          WHERE lower(email) = $1 AND disabled_at IS NULL
          FOR UPDATE`,
        [email],
      );
      if (!result.rowCount) throw new Error('No enabled account matched the supplied email.');
      await client.query(
        `UPDATE teko_users SET role = 'Admin', updated_at = now() WHERE id = $1`,
        [result.rows[0].id],
      );
      await client.query(
        `INSERT INTO teko_admin_accounts (user_id, admin_role, active)
         VALUES ($1, 'super_admin', true)`,
        [result.rows[0].id],
      );
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'initial_super_admin_created', 'user', $2, '{"source":"operator_cli","adminRole":"super_admin"}'::jsonb)`,
        [`audit-${randomUUID()}`, result.rows[0].id],
      );
      await client.query('COMMIT');
      console.log('The initial Super Admin account is ready. No password was created or printed by this command.');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error.message || 'Admin role update failed.');
  process.exitCode = 1;
});
