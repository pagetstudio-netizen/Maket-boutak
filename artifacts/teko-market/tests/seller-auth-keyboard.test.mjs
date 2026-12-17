import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const appConfig = readFileSync(new URL('../app.json', import.meta.url), 'utf8');

test('login keeps control sizing stable while the keyboard can scroll the form', () => {
  assert.match(auth, /const authWindowHeight = Dimensions\.get\('window'\)\.height/);
  assert.match(auth, /const useCompactAuth = \(\) => authWindowHeight < 780/);
  assert.match(auth, /const \{ width \} = useWindowDimensions\(\)/);
  assert.match(auth, /const height = Math\.max\(Dimensions\.get\('screen'\)\.height, authWindowHeight\)/);
  assert.match(auth, /contentContainerStyle=\{\{ minHeight: height, flexGrow: 1, paddingBottom: 28 \}\}/);
});

test('auth forms keep field taps and resize around the native keyboard', () => {
  assert.match(auth, /keyboardShouldPersistTaps="always"/);
  assert.match(auth, /keyboardDismissMode=\{Platform\.OS === 'ios' \? 'interactive' : 'none'\}/);
  assert.match(auth, /style=\{s\.loginViewport\}[\s\S]*?keyboardShouldPersistTaps="always"/);
  assert.match(auth, /behavior=\{Platform\.OS === 'ios' \? 'padding' : 'height'\}/);
  assert.match(auth, /keyboardVerticalOffset=\{0\}/);
  assert.match(auth, /showSoftInputOnFocus/);
  assert.match(auth, /selectionColor=\{authGreen\}/);
  assert.match(auth, /cursorColor=\{authGreen\}/);
  assert.match(appConfig, /"softwareKeyboardLayoutMode": "resize"/);
  assert.equal((auth.match(/<KeyboardAvoidingView\b/g) || []).length, 2);
});
