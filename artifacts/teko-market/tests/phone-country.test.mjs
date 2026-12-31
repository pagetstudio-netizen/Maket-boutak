import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PHONE_COUNTRY,
  formatRegistrationPhone,
  getTogoPhonePrefixError,
  normalizeCountrySearch,
  WEST_AFRICA_COUNTRIES,
} from '../src/phoneCountry.mjs';

test('registration offers the six configured country calling codes in the requested order', () => {
  assert.deepEqual(
    WEST_AFRICA_COUNTRIES.map(({ iso2, name, dialCode }) => ({ iso2, name, dialCode })),
    [
      { iso2: 'TG', name: 'Togo', dialCode: '+228' },
      { iso2: 'BJ', name: 'Bénin', dialCode: '+229' },
      { iso2: 'CI', name: 'Côte d’Ivoire', dialCode: '+225' },
      { iso2: 'BF', name: 'Burkina Faso', dialCode: '+226' },
      { iso2: 'ML', name: 'Mali', dialCode: '+223' },
      { iso2: 'SN', name: 'Sénégal', dialCode: '+221' },
    ],
  );
  assert.equal(DEFAULT_PHONE_COUNTRY.iso2, 'TG');
  assert.equal(DEFAULT_PHONE_COUNTRY.dialCode, '+228');
});

test('registration stores the selected country code with a national number', () => {
  assert.equal(formatRegistrationPhone(DEFAULT_PHONE_COUNTRY, '90 12 34 56'), '+22890123456');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'BJ'), '90 12 34 56'), '+22990123456');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'CI'), '07 12 34 56 78'), '+2250712345678');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'BF'), '70 12 34 56'), '+22670123456');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'ML'), '70 12 34 56'), '+22370123456');
  assert.equal(formatRegistrationPhone(WEST_AFRICA_COUNTRIES.find((country) => country.iso2 === 'SN'), '70 123 45 67'), '+221701234567');
});

test('registration rejects short numbers and values longer than international numbering allows', () => {
  assert.equal(formatRegistrationPhone(DEFAULT_PHONE_COUNTRY, '123456'), null);
  assert.equal(formatRegistrationPhone(DEFAULT_PHONE_COUNTRY, '80 12 34 56'), null);
  assert.equal(formatRegistrationPhone({ iso2: 'GH', dialCode: '+233' }, '0241234567'), null);
  assert.equal(formatRegistrationPhone({ iso2: 'US', dialCode: '+1' }, '2025550144'), null);
});

test('Togo registration accepts only the listed Mixx by Yas and Moov prefixes', () => {
  for (const prefix of ['70', '71', '73', '90', '93', '79', '96', '99']) {
    assert.equal(formatRegistrationPhone(DEFAULT_PHONE_COUNTRY, `${prefix} 12 34 56`), `+228${prefix}123456`);
  }
  assert.match(
    getTogoPhonePrefixError('80 12 34 56'),
    /70, 71, 73, 79, 90, 93, 96 ou 99/,
  );
  assert.equal(getTogoPhonePrefixError('90'), '');
});

test('payment prefix rules differ by selected Togo operator', () => {
  assert.equal(getTogoPhonePrefixError('70 12 34 56', 'mixx'), '');
  assert.equal(getTogoPhonePrefixError('+228 93 12 34 56', 'mixx'), '');
  assert.equal(getTogoPhonePrefixError('79 12 34 56', 'moov'), '');
  assert.equal(getTogoPhonePrefixError('+228 99 12 34 56', 'moov'), '');
  assert.match(getTogoPhonePrefixError('79 12 34 56', 'mixx'), /70, 71, 73, 90 ou 93/);
  assert.match(getTogoPhonePrefixError('70 12 34 56', 'moov'), /79, 96 ou 99/);
});

test('country search ignores accents and letter case', () => {
  assert.equal(normalizeCountrySearch('Côte d’Ivoire'), 'cote d’ivoire');
});
