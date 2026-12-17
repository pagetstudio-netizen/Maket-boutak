import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8');

test('seller KYC collects legal name and date of birth before submission', () => {
  assert.match(source, /Nom de famille et prénom\(s\) \*/);
  assert.match(source, /Date de naissance \*/);
  assert.match(source, /dateOfBirth,/);
  assert.match(source, /kyc-birth-date-web-picker/);
  assert.match(source, /kyc-birth-date-trigger/);
});
