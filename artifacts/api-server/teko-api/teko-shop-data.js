'use strict';

const EDITABLE_SHOP_DATA_KEYS = new Set([
  'name',
  'description',
  'desc',
  'category',
  'categories',
  'digitalsalesenabled',
  'phone',
  'email',
  'whatsapp',
  'city',
  'address',
  'locations',
  'social',
  'logo',
  'banner',
  'theme',
  'deliveryareas',
  'deliveryrates',
]);

const RESERVED_SHOP_DATA_KEYS = new Set([
  'verified',
  'certified',
  'isverified',
  'featured',
  'badge',
  'plan',
  'rating',
  'commissionrate',
  'cert',
  'certificationexpiresat',
  'kycstatus',
]);

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function copySafeJsonValue(value, depth = 0) {
  if (depth > 20) return undefined;
  if (Array.isArray(value)) {
    return value
      .map((item) => copySafeJsonValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (!value || typeof value !== 'object') return value;

  const safe = {};
  for (const [key, item] of Object.entries(value)) {
    if (UNSAFE_OBJECT_KEYS.has(key.toLowerCase())) continue;
    const copied = copySafeJsonValue(item, depth + 1);
    if (copied !== undefined) safe[key] = copied;
  }
  return safe;
}

function sanitizeSellerShopDataPatch(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const patch = {};
  for (const [key, item] of Object.entries(value)) {
    if (!EDITABLE_SHOP_DATA_KEYS.has(key.toLowerCase())) continue;
    const copied = copySafeJsonValue(item);
    if (copied !== undefined) patch[key] = copied;
  }
  return patch;
}

function sanitizeStoredShopData(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const safe = copySafeJsonValue(value);
  for (const key of Object.keys(safe)) {
    if (RESERVED_SHOP_DATA_KEYS.has(key.toLowerCase())) delete safe[key];
  }
  return safe;
}

module.exports = {
  sanitizeSellerShopDataPatch,
  sanitizeStoredShopData,
};
