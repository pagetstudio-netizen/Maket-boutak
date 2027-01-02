const { createHash, createHmac, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { resolveKycStorageRoot } = require('./teko-kyc-storage');
const { deleteR2Object, getStorageProvider, putR2Object } = require('./teko-r2-storage');

const MAX_KYC_IMAGE_BYTES = 3 * 1024 * 1024;
const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const DOCUMENT_TYPES = new Set(['national_id', 'passport', 'voter_card']);

function kycError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function normalizeDocumentNumber(value) {
  return String(value || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeKycDateOfBirth(value) {
  const normalized = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw kycError(400, 'INVALID_KYC_BIRTH_DATE', 'Enter a valid date of birth.');
  }
  const [year, month, day] = normalized.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const validDate = year >= 1900
    && date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
  const now = new Date();
  const today = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
  if (!validDate || normalized > today) {
    throw kycError(400, 'INVALID_KYC_BIRTH_DATE', 'Enter a valid date of birth.');
  }
  return normalized;
}

function documentNumberFingerprint(value) {
  const secret = String(process.env.KYC_DEDUP_SECRET || '');
  if (secret.length < 32) {
    throw kycError(503, 'KYC_SECURITY_NOT_CONFIGURED', 'Secure identity verification is not configured.');
  }
  const normalized = normalizeDocumentNumber(value);
  if (normalized.length < 4 || normalized.length > 64) {
    throw kycError(400, 'INVALID_DOCUMENT_NUMBER', 'Enter a valid document number.');
  }
  return createHmac('sha256', secret).update(normalized, 'utf8').digest('hex');
}

function fileSignatureMatches(buffer, mimeType) {
  if (mimeType === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === 'image/webp') return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

function decodeImage(value, label) {
  if (!value || typeof value !== 'object') {
    throw kycError(400, 'KYC_FILE_REQUIRED', `Add the ${label} image.`);
  }
  const mimeType = String(value.mimeType || '').toLowerCase();
  const encoded = String(value.base64 || '');
  if (!MIME_EXTENSIONS[mimeType] || !encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw kycError(400, 'INVALID_KYC_FILE', `The ${label} file must be a JPEG, PNG, or WebP image.`);
  }
  if (encoded.length > Math.ceil(MAX_KYC_IMAGE_BYTES * 4 / 3) + 8) {
    throw kycError(413, 'KYC_FILE_TOO_LARGE', 'Each verification image must be 3 MB or smaller.');
  }
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > MAX_KYC_IMAGE_BYTES || buffer.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) {
    throw kycError(413, 'KYC_FILE_TOO_LARGE', 'Each verification image must be valid and no larger than 3 MB.');
  }
  if (!fileSignatureMatches(buffer, mimeType)) {
    throw kycError(400, 'INVALID_KYC_FILE', `The ${label} file content does not match its image type.`);
  }
  return { buffer, mimeType };
}

function parseKycFiles(documentType, input) {
  if (!DOCUMENT_TYPES.has(documentType)) {
    throw kycError(400, 'INVALID_DOCUMENT_TYPE', 'Choose an identity card, passport, or voter card.');
  }
  const expected = documentType === 'passport'
    ? ['documentFront', 'selfieWithDocument']
    : ['documentFront', 'documentBack', 'selfieWithDocument'];
  const fileLabels = {
    documentFront: documentType === 'passport' ? 'passport identity page' : 'front of the identity document',
    documentBack: 'back of the identity document',
    selfieWithDocument: 'photo holding the identity document',
  };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw kycError(400, 'KYC_FILES_REQUIRED', 'Add the required identity images.');
  }
  for (const key of Object.keys(input)) {
    if (!expected.includes(key)) throw kycError(400, 'UNEXPECTED_KYC_FILE', 'The submitted verification files do not match the selected document.');
  }
  const files = {};
  for (const key of expected) files[key] = decodeImage(input[key], fileLabels[key]);
  return files;
}

function storageRoot() {
  return resolveKycStorageRoot();
}

async function storeKycFiles(submissionId, files) {
  const storageProvider = getStorageProvider('kyc');
  const root = storageProvider === 'local' ? storageRoot() : null;
  const submissionDirectory = root ? path.join(root, submissionId) : null;
  if (submissionDirectory) {
    await fs.mkdir(submissionDirectory, { recursive: true, mode: 0o700 });
    await fs.chmod(root, 0o700);
    await fs.chmod(submissionDirectory, 0o700);
  }
  const stored = [];
  try {
    for (const [kind, file] of Object.entries(files)) {
      const extension = MIME_EXTENSIONS[file.mimeType];
      const filename = `${kind}-${randomUUID()}.${extension}`;
      const storageKey = `${submissionId}/${filename}`;
      const checksumSha256 = createHash('sha256').update(file.buffer).digest('hex');
      if (storageProvider === 'r2') {
        await putR2Object('kyc', storageKey, {
          body: file.buffer,
          contentType: file.mimeType,
          contentLength: file.buffer.length,
          checksumSha256,
        });
      } else {
        await fs.writeFile(path.join(submissionDirectory, filename), file.buffer, { flag: 'wx', mode: 0o600 });
      }
      stored.push({
        kind,
        storageKey,
        mimeType: file.mimeType,
        byteSize: file.buffer.length,
        storageProvider,
        checksumSha256,
      });
    }
    return stored;
  } catch (error) {
    await removeKycFiles(stored).catch(() => {});
    throw error;
  }
}

function resolveKycFilePath(storageKey) {
  const root = storageRoot();
  const normalizedKey = String(storageKey || '');
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(normalizedKey)) {
    throw kycError(404, 'KYC_FILE_NOT_FOUND', 'Verification file not found.');
  }
  const resolved = path.resolve(root, normalizedKey);
  if (!resolved.startsWith(`${root}${path.sep}`)) {
    throw kycError(404, 'KYC_FILE_NOT_FOUND', 'Verification file not found.');
  }
  return resolved;
}

async function removeKycFiles(files) {
  for (const file of files || []) {
    const storageKey = typeof file === 'string' ? file : file.storageKey;
    const storageProvider = typeof file === 'string' ? 'local' : file.storageProvider || 'local';
    if (storageProvider === 'r2' || storageProvider === 'local_r2') {
      await deleteR2Object('kyc', storageKey);
      if (storageProvider === 'local_r2' || String(process.env.KYC_STORAGE_DIR || '').trim()) {
        await fs.unlink(resolveKycFilePath(storageKey)).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
    } else if (storageProvider === 'local') {
      await fs.unlink(resolveKycFilePath(storageKey)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    } else {
      throw kycError(503, 'KYC_STORAGE_PROVIDER_INVALID', 'Secure identity document storage is not configured.');
    }
  }
}

module.exports = {
  DOCUMENT_TYPES,
  MAX_KYC_IMAGE_BYTES,
  decodeImage,
  documentNumberFingerprint,
  normalizeDocumentNumber,
  normalizeKycDateOfBirth,
  parseKycFiles,
  removeKycFiles,
  resolveKycFilePath,
  storeKycFiles,
};
