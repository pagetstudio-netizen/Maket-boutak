const test = require('node:test');
const assert = require('node:assert/strict');
const {
  purgeAccountDeletionFileQueue,
  queueAccountFilesForDeletion,
} = require('../teko-account-deletion');

test('file cleanup rejects unsafe storage keys before deleting account data', async () => {
  const statements = [];
  const client = {
    async query(sql) {
      statements.push(sql);
      if (sql.includes('FROM teko_media_assets')) {
        return { rows: [{ storage_key: '../../outside.png', is_private: false }], rowCount: 1 };
      }
      if (sql.includes('FROM teko_seller_kyc_files')) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    },
  };

  await assert.rejects(
    queueAccountFilesForDeletion(client, 'user-1'),
    { status: 503, code: 'ACCOUNT_FILE_CLEANUP_UNSAFE' },
  );
  assert.equal(statements.some((sql) => sql.includes('INSERT INTO teko_account_deletion_file_queue')), false);
});

test('file cleanup retries missing public files idempotently and clears completed queue entries', async () => {
  const calls = [];
  let remaining = 1;
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT id, storage_kind, storage_key')) {
        return {
          rows: [{ id: 'cleanup-1', storage_kind: 'public', storage_key: '2026/12/11111111-1111-4111-8111-111111111111.png' }],
          rowCount: 1,
        };
      }
      if (sql.includes('DELETE FROM teko_account_deletion_file_queue')) {
        remaining = 0;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const pool = {
    async connect() { return client; },
    async query(sql) {
      calls.push({ sql, params: [] });
      if (sql.includes('count(*)::int AS total')) return { rows: [{ total: remaining }], rowCount: 1 };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  const result = await purgeAccountDeletionFileQueue(pool);
  assert.deepEqual(result, { deleted: 1, cleanupPending: false });
  assert.ok(calls.some(({ sql }) => sql.includes('SAVEPOINT account_file_purge')));
  assert.ok(calls.some(({ sql }) => sql === 'COMMIT'));
});
