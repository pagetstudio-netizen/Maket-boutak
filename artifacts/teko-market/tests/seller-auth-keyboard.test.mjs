import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const sellerShared = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');
const appConfig = readFileSync(new URL('../app.json', import.meta.url), 'utf8');

test('login uses a normal scrollable flow without absolute-positioned inputs or hidden status bar', () => {
  assert.match(auth, /const authWindowHeight = Dimensions\.get\('window'\)\.height/);
  assert.match(auth, /const useCompactAuth = \(\) => authWindowHeight < 780/);
  assert.match(auth, /const \{ width \} = useWindowDimensions\(\)/);
  assert.match(auth, /const height = Math\.max\(Dimensions\.get\('screen'\)\.height, authWindowHeight\)/);
  assert.match(auth, /contentContainerStyle=\{\{ minHeight: height, flexGrow: 1 \}\}/);
  assert.doesNotMatch(auth, /<StatusBar hidden \/>/);
  assert.doesNotMatch(auth, /loginField:\s*\{[^}]*position:\s*'absolute'/);
});

test('auth forms avoid Android double-resize, autofill focus hijacking, and support sequential focus', () => {
  assert.match(auth, /keyboardShouldPersistTaps="handled"/);
  assert.match(auth, /keyboardDismissMode=\{Platform\.OS === 'ios' \? 'interactive' : 'none'\}/);
  assert.match(auth, /behavior=\{Platform\.OS === 'ios' \? 'padding' : undefined\}/);
  assert.doesNotMatch(auth, /behavior=\{Platform\.OS === 'ios' \? 'padding' : 'height'\}/);
  assert.match(auth, /importantForAutofill="no"/);
  assert.match(auth, /passRef\.current\?\.focus\(\)/);
  assert.match(auth, /emailRef\.current\?\.focus\(\)/);
  assert.match(auth, /phoneRef\.current\?\.focus\(\)/);
  assert.match(auth, /showSoftInputOnFocus/);
  assert.match(auth, /selectionColor=\{authGreen\}/);
  assert.match(auth, /cursorColor=\{authGreen\}/);
  assert.match(appConfig, /"softwareKeyboardLayoutMode": "resize"/);
  assert.equal((auth.match(/<KeyboardAvoidingView\b/g) || []).length, 2);
});

test('seller drawer respects Android status bar safe-area top inset', () => {
  assert.match(sellerShared, /statusBarTranslucent/);
  assert.match(sellerShared, /paddingTop:\s*Math\.max\(insets\.top,\s*Platform\.OS === 'android' \? \(StatusBar\.currentHeight \|\| 28\) : 0\) \+ 12/);
});
