'use strict';

const EDITABLE_SHOP_DATA_KEYS = new Set([
  'name',
  'description',
  'desc',
  'category',
  'categories',
  'digitalsalesenabled',
  'city',
  'address',
  'locations',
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
const PRIVATE_SHOP_CONTACT_KEYS = new Set(['phone', 'email', 'whatsapp', 'social']);
const ADMIN_SOCIAL_CONTACTS = [
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
];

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

function sanitizeShopDataForNonAdmin(value) {
  const safe = sanitizeStoredShopData(value);
  for (const key of Object.keys(safe)) {
    if (PRIVATE_SHOP_CONTACT_KEYS.has(key.toLowerCase())) delete safe[key];
  }
  return safe;
}

function adminShopContactSummary(value) {
  const data = sanitizeStoredShopData(value);
  const contacts = [];
  const addContact = (label, value, maxLength = 500) => {
    if (typeof value !== 'string') return;
    const normalized = value.trim().slice(0, maxLength);
    if (normalized) contacts.push(`${label} : ${normalized}`);
  };
  addContact('Téléphone', data.phone, 80);
  addContact('E-mail', data.email, 254);
  addContact('WhatsApp', data.whatsapp, 80);
  const social = data.social && typeof data.social === 'object' && !Array.isArray(data.social)
    ? data.social
    : {};
  for (const [key, label] of ADMIN_SOCIAL_CONTACTS) addContact(label, social[key], 500);
  return contacts.join(' · ');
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
  sanitizeShopDataForNonAdmin,
  sanitizeStoredShopData,
  adminShopContactSummary,
};
