'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  getDefaultSellerAdsConfig,
  normalizeSellerAdsConfig,
  resolveSellerAdQuote,
} = require('../teko-seller-ads');

test('seller ad prices default to the existing three campaign durations', () => {
  assert.deepEqual(getDefaultSellerAdsConfig(), {
    configurationVersion: 1,
    plans: [
      { days: 3, priceXof: 2000 },
      { days: 7, priceXof: 4000 },
      { days: 14, priceXof: 7000 },
    ],
  });
});

test('admin pricing accepts only positive prices for each supported duration', () => {
  assert.deepEqual(normalizeSellerAdsConfig({
    plans: [
      { days: 14, priceXof: 13000 },
      { days: 3, priceXof: 2500 },
      { days: 7, priceXof: 5500 },
    ],
  }, { nextVersion: 4 }), {
    configurationVersion: 4,
    plans: [
      { days: 3, priceXof: 2500 },
      { days: 7, priceXof: 5500 },
      { days: 14, priceXof: 13000 },
    ],
  });

  assert.throws(() => normalizeSellerAdsConfig({
    plans: [{ days: 3, priceXof: 0 }, { days: 7, priceXof: 4000 }, { days: 14, priceXof: 7000 }],
  }), { status: 400, code: 'INVALID_SELLER_ADS_CONFIG' });
  assert.throws(() => normalizeSellerAdsConfig({
    plans: [{ days: 3, priceXof: 2000 }, { days: 7, priceXof: 4000 }],
  }), { status: 400, code: 'INVALID_SELLER_ADS_CONFIG' });
});

test('seller quote is taken from the current administrator price and rejects stale amounts', () => {
  const config = getDefaultSellerAdsConfig();
  assert.deepEqual(resolveSellerAdQuote(config, 7, 4000), { days: 7, priceXof: 4000 });
  assert.throws(() => resolveSellerAdQuote(config, 7, 4100), {
    status: 409,
    code: 'AD_PRICE_CHANGED',
  });
  assert.throws(() => resolveSellerAdQuote(config, 5, 4000), {
    status: 400,
    code: 'INVALID_AD_CAMPAIGN',
  });
});
