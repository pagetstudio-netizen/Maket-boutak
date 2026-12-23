'use strict';

function referralNamePrefix(name) {
  const normalized = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (normalized.length >= 4) return normalized.slice(0, 6);
  return `${normalized}TEKO`.slice(0, 4) || 'TEKO';
}

function referralCodeCandidate(prefix, attempt) {
  if (attempt === 0) return prefix;
  const suffix = String(attempt).padStart(2, '0');
  const prefixLength = Math.max(1, 8 - suffix.length);
  return `${prefix.slice(0, prefixLength)}${suffix}`.slice(0, 8);
}

function generateReferralCodeFromName(name, usedCodes = []) {
  const prefix = referralNamePrefix(name);
  const used = new Set(usedCodes
    .map((code) => String(code || '').trim().toUpperCase())
    .filter(Boolean));
  for (let attempt = 0; attempt < 1_000_000; attempt += 1) {
    const candidate = referralCodeCandidate(prefix, attempt);
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('Impossible de générer un code de parrainage unique.');
}

function buildShortReferralCodeUpdates(accounts = []) {
  const used = new Set(accounts
    .filter((account) => account.invite_code && String(account.invite_code).length <= 8)
    .map((account) => String(account.invite_code).trim().toUpperCase()));
  const updates = [];
  for (const account of accounts) {
    if (!account?.id || !account.invite_code || String(account.invite_code).length <= 8) continue;
    const code = generateReferralCodeFromName(account.full_name, [...used]);
    used.add(code);
    updates.push({ id: String(account.id), code });
  }
  return updates;
}

async function generateUniqueReferralCode(db, name) {
  const prefix = referralNamePrefix(name);
  for (let attempt = 0; attempt < 1_000_000; attempt += 1) {
    const candidate = referralCodeCandidate(prefix, attempt);
    const existing = await db.query(
      'SELECT 1 FROM teko_users WHERE lower(invite_code) = lower($1) LIMIT 1',
      [candidate],
    );
    if (!existing.rowCount) return candidate;
  }
  throw new Error('Impossible de générer un code de parrainage unique.');
}

module.exports = {
  referralNamePrefix,
  referralCodeCandidate,
  generateReferralCodeFromName,
  buildShortReferralCodeUpdates,
  generateUniqueReferralCode,
};
