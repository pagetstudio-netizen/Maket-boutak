import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sellerSource = readFileSync(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8');
const personalInfoSource = readFileSync(new URL('../src/components/PersonalInfoScreen.js', import.meta.url), 'utf8');
const clientSource = readFileSync(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('client and seller personal information use the same profile screen', () => {
  assert.match(clientSource, /return <PersonalInfoScreen navigation=\{navigation\} fallbackRoute="Client" \/>/);
  assert.match(sellerSource, /return <PersonalInfoScreen navigation=\{navigation\} fallbackRoute="Vendeur" \/>/);
  assert.match(appSource, /name="ProfileEdit" component=\{CustomerProfileEditRoute\} options=\{NH\}/);
  assert.match(appSource, /name="SellerPersonalInfo" component=\{SellerPersonalInfoScreen\} options=\{NH\}/);
  assert.match(personalInfoSource, /Mes informations personnelles/);
  assert.match(personalInfoSource, /numberOfLines=\{1\}[\s\S]*?minimumFontScale=\{0\.82\}/);
  assert.match(personalInfoSource, /label="Téléphone"/);
  assert.match(personalInfoSource, /label="Email"/);
  assert.match(personalInfoSource, /label="Date de naissance"/);
  assert.match(personalInfoSource, /label="Genre"/);
  assert.match(personalInfoSource, /label="Commune"/);
});

test('personal information header avoids a doubled top inset on web', () => {
  assert.match(personalInfoSource, /edges=\{Platform\.OS === 'web' \? \[\] : \['top'\]\}/);
  assert.match(personalInfoSource, /Platform\.OS === 'web' && insets\.top > 0 && \{ paddingTop: insets\.top \}/);
  assert.doesNotMatch(personalInfoSource, /Math\.max\(insets\.top, 67\)/);
  assert.match(personalInfoSource, /screen: \{ flex: 1, backgroundColor: colors\.surface \}/);
  assert.match(personalInfoSource, /scroll: \{ flex: 1, backgroundColor: colors\.white \}/);
});

test('personal information pages keep a one-line title and compact top spacing', () => {
  assert.match(personalInfoSource, /whiteSpace: 'nowrap'/);
  assert.match(personalInfoSource, /minHeight: 60/);
  assert.match(personalInfoSource, /content: \{ paddingHorizontal: 20, paddingTop: 14 \}/);
  assert.match(personalInfoSource, /marginBottom: 18/);
});

test('birth date can be added later with native and web date pickers', () => {
  assert.match(personalInfoSource, /type="date"/);
  assert.match(personalInfoSource, /DateTimePickerAndroid\.open\(\{/);
  assert.match(personalInfoSource, /function IOSBirthDatePicker/);
  assert.match(personalInfoSource, /display="spinner"/);
  assert.match(personalInfoSource, /testID="personal-info-birth-date"/);
  assert.match(personalInfoSource, /if \(event\?\.type === 'set' && selectedDate\)/);
  assert.doesNotMatch(sellerSource, /Date de naissance \*/);
  assert.doesNotMatch(sellerSource, /if \(!gender\)/);
});

test('birth date selection is persisted in the existing profile with optional clearing', () => {
  assert.match(personalInfoSource, /function formatBirthDate\(value\)/);
  assert.match(personalInfoSource, /birthDate: dateToISO\(draftBirthDate\)/);
  assert.match(personalInfoSource, /birthDate: null/);
  assert.match(personalInfoSource, /maximumDate=\{new Date\(\)\}/);
  assert.match(personalInfoSource, /max=\{dateToISO\(new Date\(\)\)\}/);
  assert.match(cartSource, /hasOwnProperty\.call\(patch, 'birthDate'\)[\s\S]*birthDate: patch\.birthDate \|\| null/);
  assert.match(cartSource, /hasOwnProperty\.call\(patch, 'gender'\)[\s\S]*gender: patch\.gender \|\| null/);
});
