'use strict';

const { randomUUID } = require('node:crypto');
const { createAdminNotification } = require('./teko-admin-utils');

async function recordDuplicateKycDocumentAttempt(pool, { attemptedOwnerId, existingOwnerId, documentType }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existingSubmission = existingOwnerId
      ? await client.query(
        `SELECT id
           FROM teko_seller_kyc_submissions
          WHERE owner_id = $1
          ORDER BY created_at DESC
          LIMIT 1`,
        [existingOwnerId],
      )
      : { rows: [] };
    const existingSubmissionId = existingSubmission.rows[0]?.id || null;
    const entityId = existingSubmissionId || `kyc-duplicate-${randomUUID()}`;
    const entityType = existingSubmissionId ? 'seller_kyc' : 'seller_kyc_duplicate_attempt';
    const data = { attemptedOwnerId, existingOwnerId: existingOwnerId || null, documentType };

    await client.query(
      `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
       VALUES ($1, $2, 'seller_kyc_duplicate_document_attempt', $3, $4, $5::jsonb)`,
      [`audit-${randomUUID()}`, attemptedOwnerId, entityType, entityId, JSON.stringify(data)],
    );
    await createAdminNotification(client, {
      category: 'kyc',
      title: 'Doublon de pièce détecté',
      body: 'Une tentative de vérification a été bloquée car le numéro de pièce correspond à un dossier existant.',
      entityType,
      entityId,
      data: {
        type: 'duplicate_document_attempt',
        existingSubmissionId,
        documentType,
      },
      telegram: false,
    });
    await client.query('COMMIT');
    return { existingSubmissionId };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { recordDuplicateKycDocumentAttempt };
