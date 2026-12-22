'use strict';

const ALLOWED_ACCOUNT_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'icloud.com',
  'me.com',
  'mac.com',
]);

function validateAccountEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'INVALID_EMAIL';

  const domain = email.slice(email.lastIndexOf('@') + 1);
  return ALLOWED_ACCOUNT_EMAIL_DOMAINS.has(domain) ? null : 'UNSUPPORTED_EMAIL_DOMAIN';
}

module.exports = { validateAccountEmail };
