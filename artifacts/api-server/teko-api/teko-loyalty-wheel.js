'use strict';

const crypto = require('node:crypto');

const LOYALTY_WHEEL_SETTING_KEY = 'loyalty_wheel';

const DEFAULT_LOYALTY_SEGMENTS = Object.freeze([
  Object.freeze({ id: 'seg-10', label: '+10', coins: 10, weight: 30, color: '#19352B', textColor: '#FFFFFF' }),
  Object.freeze({ id: 'seg-25', label: '+25', coins: 25, weight: 28, color: '#B9F36A', textColor: '#19352B' }),
  Object.freeze({ id: 'seg-50', label: '+50', coins: 50, weight: 20, color: '#EAF4D9', textColor: '#19352B' }),
  Object.freeze({ id: 'seg-75', label: '+75', coins: 75, weight: 12, color: '#19352B', textColor: '#FFFFFF' }),
  Object.freeze({ id: 'seg-100', label: '+100', coins: 100, weight: 7, color: '#B9F36A', textColor: '#19352B' }),
  Object.freeze({ id: 'seg-150', label: '+150', coins: 150, weight: 3, color: '#F2BD53', textColor: '#19352B' }),
]);

const DEFAULT_LOYALTY_WHEEL_CONFIG = Object.freeze({
  configurationVersion: 1,
  enabled: true,
  segments: DEFAULT_LOYALTY_SEGMENTS,
});

function loyaltyConfigError(message) {
  return Object.assign(new Error(message), {
    code: 'INVALID_LOYALTY_WHEEL_CONFIG',
    status: 400,
  });
}

function normalizeHexColor(value, fallback) {
  const raw = String(value || '').trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(raw)) return raw.toUpperCase();
  if (fallback) return fallback;
  throw loyaltyConfigError('Chaque couleur de segment doit être un code hexadécimal sur 6 caractères.');
}

function normalizeSegment(segment, index) {
  if (!segment || typeof segment !== 'object' || Array.isArray(segment)) {
    throw loyaltyConfigError('Chaque segment de la roue doit être un objet valide.');
  }
  const coins = Number(segment.coins);
  const weight = Number(segment.weight);
  if (!Number.isSafeInteger(coins) || coins < 1 || coins > 1_000_000) {
    throw loyaltyConfigError('Le gain en Teko coins de chaque segment doit être un entier positif.');
  }
  if (!Number.isSafeInteger(weight) || weight < 1 || weight > 10_000) {
    throw loyaltyConfigError('Le poids de chaque segment doit être un entier entre 1 et 10 000.');
  }
  const id = String(segment.id || `seg-${index + 1}`).trim().slice(0, 40) || `seg-${index + 1}`;
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id)) {
    throw loyaltyConfigError('L’identifiant d’un segment est invalide.');
  }
  const label = String(segment.label || `+${coins}`).trim().slice(0, 20) || `+${coins}`;
  const fallbackSegment = DEFAULT_LOYALTY_SEGMENTS[index % DEFAULT_LOYALTY_SEGMENTS.length];
  return {
    id,
    label,
    coins,
    weight,
    color: normalizeHexColor(segment.color, fallbackSegment.color),
    textColor: normalizeHexColor(segment.textColor, fallbackSegment.textColor),
  };
}

function normalizeLoyaltyWheelConfig(input, { nextVersion } = {}) {
  const source = input?.config && typeof input.config === 'object' ? input.config : input;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw loyaltyConfigError('La configuration de la roue de fidélité est invalide.');
  }
  const rawSegments = Array.isArray(source.segments) ? source.segments : DEFAULT_LOYALTY_SEGMENTS;
  if (rawSegments.length < 2 || rawSegments.length > 12) {
    throw loyaltyConfigError('La roue doit contenir entre 2 et 12 segments.');
  }
  const seenIds = new Set();
  const segments = rawSegments.map((segment, index) => {
    const normalized = normalizeSegment(segment, index);
    if (seenIds.has(normalized.id)) {
      throw loyaltyConfigError(`L’identifiant de segment « ${normalized.id} » est en double.`);
    }
    seenIds.add(normalized.id);
    return normalized;
  });
  return {
    configurationVersion: Number.isSafeInteger(Number(nextVersion)) && Number(nextVersion) > 0
      ? Number(nextVersion)
      : Math.max(1, Number(source.configurationVersion) || DEFAULT_LOYALTY_WHEEL_CONFIG.configurationVersion),
    enabled: source.enabled !== false,
    segments,
  };
}

async function readLoyaltyWheelConfig(database, { forUpdate = false } = {}) {
  const result = await database.query(
    `SELECT setting_value, updated_at, updated_by_name
       FROM teko_runtime_settings
      WHERE setting_key = $1
      ${forUpdate ? 'FOR UPDATE' : 'FOR SHARE'}`,
    [LOYALTY_WHEEL_SETTING_KEY],
  );
  const row = result.rows[0];
  if (!row) {
    return {
      config: normalizeLoyaltyWheelConfig(DEFAULT_LOYALTY_WHEEL_CONFIG),
      updatedAt: null,
      updatedByName: null,
    };
  }
  let stored = row.setting_value;
  if (typeof stored === 'string') {
    try { stored = JSON.parse(stored); } catch { stored = null; }
  }
  return {
    config: normalizeLoyaltyWheelConfig({ ...DEFAULT_LOYALTY_WHEEL_CONFIG, ...(stored || {}) }),
    updatedAt: row.updated_at || null,
    updatedByName: row.updated_by_name || null,
  };
}

function publicLoyaltyWheelConfig(value) {
  const source = value?.config || value || DEFAULT_LOYALTY_WHEEL_CONFIG;
  return normalizeLoyaltyWheelConfig({ ...DEFAULT_LOYALTY_WHEEL_CONFIG, ...source });
}

function pickWeightedSegment(segments, randomIntFn = crypto.randomInt) {
  if (!Array.isArray(segments) || segments.length === 0) {
    throw loyaltyConfigError('Aucun segment disponible pour le tirage.');
  }
  const totalWeight = segments.reduce((sum, segment) => sum + Number(segment.weight || 0), 0);
  if (!Number.isSafeInteger(totalWeight) || totalWeight <= 0) {
    throw loyaltyConfigError('Les poids de la roue sont invalides.');
  }
  let roll = randomIntFn(totalWeight);
  for (let index = 0; index < segments.length; index += 1) {
    const weight = Number(segments[index].weight || 0);
    if (roll < weight) {
      return { segment: segments[index], segmentIndex: index };
    }
    roll -= weight;
  }
  const lastIndex = segments.length - 1;
  return { segment: segments[lastIndex], segmentIndex: lastIndex };
}

async function grantLoyaltySpinForOrder(client, { userId, orderId, orderReference }) {
  if (!userId || !orderId) return null;
  const spinId = `loyalty-spin-${orderId}`;
  const inserted = await client.query(
    `INSERT INTO teko_loyalty_spins (id, user_id, order_id, order_reference, status)
     VALUES ($1, $2, $3, $4, 'available')
     ON CONFLICT (order_id) DO NOTHING
     RETURNING id, user_id, order_id, order_reference, status, created_at`,
    [spinId, userId, orderId, orderReference || orderId],
  );
  return inserted.rows[0] || null;
}

module.exports = {
  DEFAULT_LOYALTY_SEGMENTS,
  DEFAULT_LOYALTY_WHEEL_CONFIG,
  LOYALTY_WHEEL_SETTING_KEY,
  grantLoyaltySpinForOrder,
  normalizeLoyaltyWheelConfig,
  pickWeightedSegment,
  publicLoyaltyWheelConfig,
  readLoyaltyWheelConfig,
};
