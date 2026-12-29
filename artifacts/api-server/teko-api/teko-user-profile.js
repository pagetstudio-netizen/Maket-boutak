'use strict';

const SELF_PROFILE_KEYS = new Set(['gender', 'birthdate', 'avatar', 'selleronboarding', 'deliveryaddresses']);
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DELIVERY_ADDRESS_TEXT_LIMITS = {
  id: 100,
  country: 40,
  countryCode: 2,
  firstName: 80,
  lastName: 80,
  phone: 24,
  region: 60,
  city: 120,
  postalCode: 24,
  addressLine1: 480,
  addressLine2: 240,
};

function sanitizeDeliveryAddresses(value) {
  if (!Array.isArray(value)) return [];
  const addresses = value.slice(0, 20).map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const address = {};
    for (const [key, limit] of Object.entries(DELIVERY_ADDRESS_TEXT_LIMITS)) {
      address[key] = String(entry[key] || '').trim().slice(0, limit);
    }
    address.isDefault = entry.isDefault === true;
    const latitude = Number(entry.coordinates?.latitude);
    const longitude = Number(entry.coordinates?.longitude);
    if (
      Number.isFinite(latitude)
      && Number.isFinite(longitude)
      && latitude >= 5.8 && latitude <= 11.2
      && longitude >= -0.2 && longitude <= 2.0
    ) {
      address.coordinates = { latitude, longitude };
    }
    return address;
  }).filter((address) => address && address.id);
  const defaultIndex = Math.max(0, addresses.findIndex((address) => address.isDefault));
  return addresses.map((address, index) => ({
    ...address,
    isDefault: addresses.length > 0 && index === defaultIndex,
  }));
}

function publicDeliveryAddresses(profile) {
  return sanitizeDeliveryAddresses(profile?.deliveryAddresses);
}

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
    if (normalizedKey === 'deliveryaddresses') {
      patch[key] = sanitizeDeliveryAddresses(item);
      continue;
    }
    const safeItem = sanitizeProfileValue(item);
    if (safeItem !== undefined) patch[key] = safeItem;
  }
  return patch;
}

module.exports = { publicDeliveryAddresses, sanitizeSelfProfilePatch };
