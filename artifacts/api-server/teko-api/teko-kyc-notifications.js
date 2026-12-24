const { createHash } = require('node:crypto');
const { createAdminNotification } = require('./teko-admin-utils');
const { enqueueTelegramMessage } = require('./teko-telegram');

const OPERATION_LABELS = {
  photo_upload: 'Envoi d’une photo justificative',
  submission: 'Soumission du dossier',
};

function normalizedErrorCode(error) {
  const value = String(error?.code || 'KYC_OPERATION_FAILED');
  return /^[A-Z0-9_]{1,80}$/.test(value) ? value : 'KYC_OPERATION_FAILED';
}

function isOperationalKycFailure(error) {
  const status = Number(error?.status);
  return !Number.isFinite(status) || status === 408 || status >= 500;
}

function formatTogoDateTime(date) {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Lome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date).replace(/\u202f/g, ' ');
}

async function notifyKycOperationFailure(pool, { userId, operation, error, occurredAt = new Date() } = {}) {
  if (!isOperationalKycFailure(error)) return false;

  const safeOperation = Object.hasOwn(OPERATION_LABELS, operation) ? operation : 'submission';
  const label = OPERATION_LABELS[safeOperation];
  const accountId = String(userId || 'unknown').replace(/[^\w-]/g, '').slice(0, 100) || 'unknown';
  const errorCode = normalizedErrorCode(error);
  const numericStatus = Number(error?.status);
  const status = Number.isInteger(numericStatus) && numericStatus >= 400 && numericStatus <= 599
    ? numericStatus
    : 500;
  const routeLabel = safeOperation === 'photo_upload'
    ? 'POST /v1/seller/kyc/files'
    : 'POST /v1/seller/kyc';
  const message = [
    '[TEKO · KYC · ERREUR]',
    'Échec technique lors de la vérification d’un compte vendeur.',
    `Opération : ${label}`,
    `Code : ${errorCode}`,
    `Statut : HTTP ${status}`,
    `ID du compte vendeur : ${accountId}`,
    `Date et heure : ${formatTogoDateTime(occurredAt)} (heure du Togo, UTC+00:00)`,
    `Route : ${routeLabel}`,
  ].join('\n');
  const bucket = Math.floor(occurredAt.getTime() / (15 * 60 * 1000));
  const dedupeKey = `kyc-failure:${createHash('sha256')
    .update(`${accountId}:${safeOperation}:${errorCode}:${bucket}`)
    .digest('hex')}`;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await createAdminNotification(client, {
      category: 'kyc',
      title: 'Échec technique lors de l’envoi d’un dossier KYC',
      body: `L’opération « ${label} » a échoué. Consultez l’alerte technique du groupe TEKO.`,
      entityType: 'user',
      entityId: accountId === 'unknown' ? null : accountId,
      data: {
        userId: accountId === 'unknown' ? null : accountId,
        errorCode,
        status: `HTTP ${status}`,
        operation: safeOperation,
      },
      telegram: false,
    });
    await enqueueTelegramMessage(client, 'kyc.operation.failed', message, dedupeKey);
    await client.query('COMMIT');
    return true;
  } catch (queueError) {
    await client.query('ROLLBACK').catch(() => {});
    throw queueError;
  } finally {
    client.release();
  }
}

module.exports = {
  isOperationalKycFailure,
  notifyKycOperationFailure,
};
