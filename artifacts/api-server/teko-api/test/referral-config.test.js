'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_REFERRAL_CONFIG,
  normalizeReferralConfig,
  publicReferralConfig,
  readReferralConfig,
} = require('../teko-referral-config');

test('referral program defaults preserve the current reward and conversion values', () => {
  assert.deepEqual(normalizeReferralConfig(DEFAULT_REFERRAL_CONFIG), {
    configurationVersion: 1,
    rewardCoins: 75,
    conversionCoins: 75,
    conversionXof: 105,
  });
});

test('referral program accepts independent reward and conversion values', () => {
  assert.deepEqual(normalizeReferralConfig({
    rewardCoins: 120,
    conversionCoins: 80,
    conversionXof: 200,
  }, { nextVersion: 4 }), {
    configurationVersion: 4,
    rewardCoins: 120,
    conversionCoins: 80,
    conversionXof: 200,
  });
  assert.deepEqual(publicReferralConfig({ config: { rewardCoins: 90, conversionCoins: 60, conversionXof: 150 } }), {
    configurationVersion: 1,
    rewardCoins: 90,
    conversionCoins: 60,
    conversionXof: 150,
  });
});

test('referral program rejects non-positive, fractional, or excessive values', () => {
  for (const update of [
    { rewardCoins: 0 },
    { rewardCoins: 1.5 },
    { conversionCoins: 1_000_001 },
    { conversionXof: -1 },
    { conversionXof: 1_000_000_001 },
  ]) {
    assert.throws(() => normalizeReferralConfig({
      rewardCoins: 75,
      conversionCoins: 75,
      conversionXof: 105,
      ...update,
    }), { code: 'INVALID_REFERRAL_CONFIG', status: 400 });
  }
});

test('referral config reads the shared runtime setting and preserves update metadata', async () => {
  const missing = await readReferralConfig({
    async query() { return { rows: [] }; },
  });
  assert.deepEqual(missing.config, DEFAULT_REFERRAL_CONFIG);
  assert.equal(missing.updatedAt, null);

  let queryText = '';
  let queryValues = [];
  const saved = await readReferralConfig({
    async query(text, values) {
      queryText = text;
      queryValues = values;
      return {
        rows: [{
          setting_value: { configurationVersion: 3, rewardCoins: 90, conversionCoins: 60, conversionXof: 150 },
          updated_at: '2026-12-16T10:00:00.000Z',
          updated_by_name: 'Admin',
        }],
      };
    },
  }, { forUpdate: true });
  assert.match(queryText, /FOR UPDATE/);
  assert.deepEqual(queryValues, ['referral_program']);
  assert.equal(saved.config.rewardCoins, 90);
  assert.equal(saved.config.conversionCoins, 60);
  assert.equal(saved.config.conversionXof, 150);
  assert.equal(saved.updatedByName, 'Admin');
});
