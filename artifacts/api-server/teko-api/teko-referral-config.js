'use strict';

const REFERRAL_CONFIG_SETTING_KEY = 'referral_program';
const DEFAULT_REFERRAL_CONFIG = Object.freeze({
  configurationVersion: 1,
  rewardCoins: 75,
  conversionCoins: 75,
  conversionXof: 105,
});
const MAX_REFERRAL_CONVERSION_COINS = 1_000_000;

function referralConfigError(field) {
  return Object.assign(new Error(`Le paramètre « ${field} » doit être un entier positif valide.`), {
    code: 'INVALID_REFERRAL_CONFIG',
    status: 400,
  });
}

function positiveInteger(value, field, maximum) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum) {
    throw referralConfigError(field);
  }
  return number;
}

function normalizeReferralConfig(input, { nextVersion } = {}) {
  const source = input?.config && typeof input.config === 'object' ? input.config : input;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw Object.assign(new Error('La configuration du parrainage est invalide.'), {
      code: 'INVALID_REFERRAL_CONFIG',
      status: 400,
    });
  }
  return {
    configurationVersion: Number.isSafeInteger(Number(nextVersion)) && Number(nextVersion) > 0
      ? Number(nextVersion)
      : Math.max(1, Number(source.configurationVersion) || DEFAULT_REFERRAL_CONFIG.configurationVersion),
    rewardCoins: positiveInteger(source.rewardCoins, 'rewardCoins', 1_000_000),
    conversionCoins: positiveInteger(source.conversionCoins, 'conversionCoins', 1_000_000),
    conversionXof: positiveInteger(source.conversionXof, 'conversionXof', 1_000_000_000),
  };
}

async function readReferralConfig(database, { forUpdate = false } = {}) {
  const result = await database.query(
    `SELECT setting_value, updated_at, updated_by_name
       FROM teko_runtime_settings
      WHERE setting_key = $1
      ${forUpdate ? 'FOR UPDATE' : 'FOR SHARE'}`,
    [REFERRAL_CONFIG_SETTING_KEY],
  );
  const row = result.rows[0];
  if (!row) {
    return {
      config: { ...DEFAULT_REFERRAL_CONFIG },
      updatedAt: null,
      updatedByName: null,
    };
  }
  let stored = row.setting_value;
  if (typeof stored === 'string') {
    try { stored = JSON.parse(stored); } catch { stored = null; }
  }
  return {
    config: normalizeReferralConfig({ ...DEFAULT_REFERRAL_CONFIG, ...(stored || {}) }),
    updatedAt: row.updated_at || null,
    updatedByName: row.updated_by_name || null,
  };
}

function publicReferralConfig(value) {
  const source = value?.config || value || DEFAULT_REFERRAL_CONFIG;
  return normalizeReferralConfig({ ...DEFAULT_REFERRAL_CONFIG, ...source });
}

function calculateReferralConversion(coins, config) {
  const requestedCoins = Number(coins);
  const minimumCoins = Number(config?.conversionCoins);
  const rateXof = Number(config?.conversionXof);
  if (
    !Number.isSafeInteger(requestedCoins)
    || requestedCoins < minimumCoins
    || requestedCoins > MAX_REFERRAL_CONVERSION_COINS
    || !Number.isSafeInteger(minimumCoins)
    || minimumCoins < 1
    || !Number.isSafeInteger(rateXof)
    || rateXof < 1
  ) return null;

  const amountXof = Math.floor((requestedCoins * rateXof) / minimumCoins);
  if (!Number.isSafeInteger(amountXof) || amountXof < 1) return null;
  return { coins: requestedCoins, xof: amountXof };
}

module.exports = {
  DEFAULT_REFERRAL_CONFIG,
  MAX_REFERRAL_CONVERSION_COINS,
  REFERRAL_CONFIG_SETTING_KEY,
  calculateReferralConversion,
  normalizeReferralConfig,
  publicReferralConfig,
  readReferralConfig,
};
