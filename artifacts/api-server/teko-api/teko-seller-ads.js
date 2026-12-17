'use strict';

const DEFAULT_SELLER_ADS_CONFIG = {
  configurationVersion: 1,
  plans: [
    { days: 3, priceXof: 2000 },
    { days: 7, priceXof: 4000 },
    { days: 14, priceXof: 7000 },
  ],
};

const ALLOWED_DURATIONS = DEFAULT_SELLER_ADS_CONFIG.plans.map((plan) => plan.days);

function sellerAdsError(message, code = 'INVALID_SELLER_ADS_CONFIG', status = 400) {
  return Object.assign(new Error(message), { status, code });
}

function getDefaultSellerAdsConfig() {
  return JSON.parse(JSON.stringify(DEFAULT_SELLER_ADS_CONFIG));
}

function normalizeSellerAdsConfig(input, { nextVersion } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw sellerAdsError('Seller advertising configuration is required.');
  }
  if (!Array.isArray(input.plans) || input.plans.length !== ALLOWED_DURATIONS.length) {
    throw sellerAdsError('Configure one price for each supported campaign duration.');
  }

  const plans = ALLOWED_DURATIONS.map((days) => {
    const plan = input.plans.find((item) => Number(item?.days) === days);
    if (!plan) throw sellerAdsError(`The ${days}-day campaign price is required.`);
    const priceXof = Number(plan.priceXof);
    if (!Number.isSafeInteger(priceXof) || priceXof < 1 || priceXof > 50000000) {
      throw sellerAdsError(`The ${days}-day campaign price must be from 1 to 50,000,000 XOF.`);
    }
    return { days, priceXof };
  });

  return {
    configurationVersion: Number.isSafeInteger(nextVersion)
      ? nextVersion
      : Math.max(1, Number(input.configurationVersion) || 1),
    plans,
  };
}

async function readSellerAdsConfig(pool, { forUpdate = false } = {}) {
  const result = await pool.query(
    `SELECT setting_value, updated_at, updated_by_name
       FROM teko_runtime_settings
      WHERE setting_key = 'seller_ads_config'${forUpdate ? ' FOR UPDATE' : ''}`,
  );
  const row = result.rows[0];
  return {
    config: row ? normalizeSellerAdsConfig(row.setting_value) : getDefaultSellerAdsConfig(),
    updatedAt: row?.updated_at || null,
    updatedByName: row?.updated_by_name || null,
  };
}

function resolveSellerAdQuote(config, days, quotedPriceXof) {
  const requestedDays = Number(days);
  const plan = config.plans.find((item) => item.days === requestedDays);
  if (!plan) {
    throw sellerAdsError('Choose one of the available campaign durations.', 'INVALID_AD_CAMPAIGN');
  }
  const quote = Number(quotedPriceXof);
  if (!Number.isSafeInteger(quote) || quote !== plan.priceXof) {
    throw sellerAdsError(
      'The campaign price has changed. Refresh the advertising page before submitting.',
      'AD_PRICE_CHANGED',
      409,
    );
  }
  return plan;
}

module.exports = {
  ALLOWED_DURATIONS,
  getDefaultSellerAdsConfig,
  normalizeSellerAdsConfig,
  readSellerAdsConfig,
  resolveSellerAdQuote,
};
