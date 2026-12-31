import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [auth, checkout, api] = await Promise.all([
  readFile(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
]);

test('standard and Google registration show a live Togo prefix error and reject invalid prefixes', () => {
  assert.equal((auth.match(/getTogoPhonePrefixError\(phone\)/g) || []).length, 2);
  assert.equal((auth.match(/style=\{s\.phonePrefixError\} accessibilityRole="alert"/g) || []).length, 2);
  assert.match(auth, /phonePrefixError \|\| 'Saisissez au moins 7 chiffres pour le pays choisi\.'/);
  assert.match(auth, /phonePrefixError \|\| 'Choisis le pays et saisis un numéro valide pour continuer\.'/);
});

test('checkout validates the selected Mixx or Moov prefix live and before confirmation', () => {
  assert.match(checkout, /getTogoPhonePrefixError\(num, selectedPaymentOperator\.id\)/);
  assert.match(checkout, /setErr\(paymentCountryCode === 'TG' && selectedPaymentOperator[\s\S]*getTogoPhonePrefixError\(value, selectedPaymentOperator\.id\)/);
  assert.match(checkout, /if \(pay !== 'cash' && paymentPhonePrefixError\) return setErr\(paymentPhonePrefixError\)/);
});

test('Plesk API independently rejects a Togo payment number with the wrong operator prefix', () => {
  assert.match(api, /getTogoPaymentPhonePrefixError\(paymentPhone, selectedPaymentOperator\.id\)/);
  assert.match(api, /fail\(400, 'INVALID_PAYMENT_PHONE_PREFIX', phonePrefixError\)/);
});
