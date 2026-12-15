import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const appConfig = readFileSync(new URL('../app.json', import.meta.url), 'utf8');

test('auth compact layout stays stable while the Android keyboard resizes the app window', () => {
  assert.match(auth, /const authWindowHeight = Dimensions\.get\('window'\)\.height/);
  assert.match(auth, /const useCompactAuth = \(\) => authWindowHeight < 780/);
  assert.match(auth, /const \{ width, height \} = useWindowDimensions\(\)/);
});

test('auth form keeps taps and focus while the Android keyboard is open', () => {
  assert.match(auth, /keyboardShouldPersistTaps="handled"/);
  assert.match(auth, /keyboardDismissMode=\{Platform\.OS === 'ios' \? 'interactive' : 'none'\}/);
  assert.match(auth, /showSoftInputOnFocus/);
  assert.match(auth, /selectionColor=\{authGreen\}/);
  assert.match(auth, /cursorColor=\{authGreen\}/);
  assert.match(appConfig, /"softwareKeyboardLayoutMode": "resize"/);
  assert.equal((auth.match(/<KeyboardAvoidingView\b/g) || []).length, 1);
});
