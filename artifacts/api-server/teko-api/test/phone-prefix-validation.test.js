const test = require('node:test');
const assert = require('node:assert/strict');
const { getTogoPaymentPhonePrefixError } = require('../teko-phone-prefixes');

test('Mixx accepts only 70, 71, 73, 90, and 93 Togo numbers', () => {
  for (const prefix of ['70', '71', '73', '90', '93']) {
    assert.equal(getTogoPaymentPhonePrefixError(`${prefix}123456`, 'mixx'), '');
    assert.equal(getTogoPaymentPhonePrefixError(`+228 ${prefix} 12 34 56`, 'mixx'), '');
  }
  assert.equal(
    getTogoPaymentPhonePrefixError('79 12 34 56', 'mixx'),
    'Veuillez saisir un numéro de téléphone commençant par 70, 71, 73, 90 ou 93.',
  );
});

test('Moov accepts only 79, 96, and 99 Togo numbers', () => {
  for (const prefix of ['79', '96', '99']) {
    assert.equal(getTogoPaymentPhonePrefixError(`${prefix}123456`, 'moov'), '');
  }
  assert.equal(
    getTogoPaymentPhonePrefixError('90 12 34 56', 'moov'),
    'Veuillez saisir un numéro de téléphone commençant par 79, 96 ou 99.',
  );
});

test('other operators are not affected by the Togo carrier-prefix rule', () => {
  assert.equal(getTogoPaymentPhonePrefixError('80123456', 'other'), '');
});
