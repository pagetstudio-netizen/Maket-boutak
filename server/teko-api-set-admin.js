const { randomUUID } = require('node:crypto');
const { createDatabasePool } = require('./teko-api-db');

async function main() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const confirmed = process.argv.includes('--confirm');
  if (!email || !confirmed) {
    throw new Error('Usage: node server/teko-api-set-admin.js <registered-email> --confirm');
  }

  const pool = createDatabasePool();
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `UPDATE teko_users SET role = 'Admin', updated_at = now()
          WHERE lower(email) = $1 AND disabled_at IS NULL
          RETURNING id`,
        [email],
      );
      if (!result.rowCount) throw new Error('No enabled account matched the supplied email.');
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'admin_role_granted', 'user', $2, '{"source":"operator_cli"}'::jsonb)`,
        [`audit-${randomUUID()}`, result.rows[0].id],
      );
      await client.query('COMMIT');
      console.log('Admin access granted to the selected registered account.');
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
