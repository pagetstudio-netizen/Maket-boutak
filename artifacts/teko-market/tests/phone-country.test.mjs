import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PHONE_COUNTRY,
  formatRegistrationPhone,
  normalizeCountrySearch,
  WEST_AFRICA_COUNTRIES,
} from '../src/phoneCountry.mjs';

test('registration offers all 16 West African country calling codes and defaults to Togo', () => {
  assert.equal(WEST_AFRICA_COUNTRIES.length, 16);
  assert.equal(DEFAULT_PHONE_COUNTRY.iso2, 'TG');
  assert.equal(DEFAULT_PHONE_COUNTRY.dialCode, '+228');
  assert.deepEqual(
    new Set(WEST_AFRICA_COUNTRIES.map((country) => country.iso2)),
    new Set(['TG', 'BJ', 'BF', 'CV', 'CI', 'GM', 'GH', 'GN', 'GW', 'LR', 'ML', 'MR', 'NE', 'NG', 'SN', 'SL']),
  );
});

test('registration stores the selected country code with a national number', () => {
  assert.equal(formatRegistrationPhone(DEFAULT_PHONE_COUNTRY, '90 12 34 56'), '+22890123456');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'NG'), '0803 123 4567'), '+2348031234567');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'GH'), '024 123 4567'), '+233241234567');
});

test('registration rejects short numbers and values longer than international numbering allows', () => {
  assert.equal(formatRegistrationPhone(DEFAULT_PHONE_COUNTRY, '123456'), null);
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'NG'), '080312345678901'), null);
  assert.equal(formatRegistrationPhone({ iso2: 'US', dialCode: '+1' }, '2025550144'), null);
});

test('country search ignores accents and letter case', () => {
  assert.equal(normalizeCountrySearch('Côte d’Ivoire'), 'cote d’ivoire');
});
