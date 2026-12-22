'use strict';

const SELF_PROFILE_KEYS = new Set(['gender', 'birthdate', 'avatar', 'selleronboarding']);
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeProfileValue(value, depth = 0) {
  if (depth > 20) return undefined;
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeProfileValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (!value || typeof value !== 'object') return value;

  const sanitized = {};
  for (const [key, item] of Object.entries(value)) {
    if (UNSAFE_OBJECT_KEYS.has(key.toLowerCase())) continue;
    const safeItem = sanitizeProfileValue(item, depth + 1);
    if (safeItem !== undefined) sanitized[key] = safeItem;
  }
  return sanitized;
}

function sanitizeSelfProfilePatch(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const patch = {};
  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase();
    if (!SELF_PROFILE_KEYS.has(normalizedKey) || UNSAFE_OBJECT_KEYS.has(normalizedKey)) continue;
    const safeItem = sanitizeProfileValue(item);
    if (safeItem !== undefined) patch[key] = safeItem;
  }
  return patch;
}

module.exports = { sanitizeSelfProfilePatch };
