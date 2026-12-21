'use strict';

const PROTECTED_PROFILE_KEYS = new Set([
  'role',
  'adminrole',
  'admin_role',
  'permissions',
  'isadmin',
  'is_admin',
  'disabledat',
  'disabled_at',
]);

function sanitizeSelfProfilePatch(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const patch = { ...value };
  for (const key of Object.keys(patch)) {
    const normalizedKey = key.toLowerCase();
    if (PROTECTED_PROFILE_KEYS.has(normalizedKey) || normalizedKey.startsWith('kyc')) {
      delete patch[key];
    }
  }
  return patch;
}

module.exports = { sanitizeSelfProfilePatch };
