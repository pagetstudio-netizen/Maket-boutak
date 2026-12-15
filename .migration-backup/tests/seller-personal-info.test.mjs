import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8');

test('birth date uses native pickers instead of manual text entry', () => {
  assert.match(source, /type="date"/);
  assert.match(source, /DateTimePickerAndroid\.open\(\{/);
  assert.match(source, /function IOSBirthDatePicker/);
  assert.match(source, /display="spinner"/);
  assert.match(source, /testID="birth-date-native-trigger"/);
  assert.doesNotMatch(source, /<SellerField\s+label="Date de naissance \*"/);
});

test('birth date selection keeps the existing date format and blocks future dates', () => {
  assert.match(source, /function formatBirthDate\(date\)/);
  assert.match(source, /birthDate: normalizedBirthDate/);
  assert.match(source, /maximumDate=\{new Date\(\)\}/);
  assert.match(source, /max=\{formatLocalISODate\(new Date\(\)\)\}/);
  assert.match(source, /if \(date > new Date\(\)\) return null/);
});
