export const ALLOWED_ACCOUNT_EMAIL_DOMAINS = Object.freeze([
  'gmail.com',
  'googlemail.com',
  'icloud.com',
  'me.com',
  'mac.com',
]);

export const ACCOUNT_EMAIL_MESSAGE = 'Veuillez utiliser un e-mail valide.';

const allowedDomains = new Set(ALLOWED_ACCOUNT_EMAIL_DOMAINS);

export function isAllowedAccountEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  return allowedDomains.has(email.slice(email.lastIndexOf('@') + 1));
}
