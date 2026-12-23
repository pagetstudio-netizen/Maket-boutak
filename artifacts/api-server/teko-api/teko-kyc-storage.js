'use strict';

const path = require('node:path');

function kycStorageError(code, message) {
  const error = new Error(message);
  error.status = 503;
  error.code = code;
  return error;
}

function resolveKycStorageRoot(value = process.env.KYC_STORAGE_DIR) {
  const configured = String(value || '').trim();
  if (!configured) {
    throw kycStorageError('KYC_STORAGE_NOT_CONFIGURED', 'Secure identity document storage is not configured.');
  }

  const resolved = path.isAbsolute(configured)
    ? path.resolve(configured)
    : path.resolve(__dirname, configured);
  const publicSegments = new Set(['httpdocs', 'htdocs', 'public', 'public_html', 'wwwroot']);
  if (resolved.split(path.sep).some((segment) => publicSegments.has(segment.toLowerCase()))) {
    throw kycStorageError('KYC_STORAGE_NOT_PRIVATE', 'Identity document storage must be outside the public website directory.');
  }
  return resolved;
}

module.exports = { resolveKycStorageRoot };
