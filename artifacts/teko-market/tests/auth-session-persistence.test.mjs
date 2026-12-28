import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../src/tekoApi.js', import.meta.url), 'utf8');

test('session restore retries temporary startup failures and retries after connectivity returns', () => {
  assert.match(cartSource, /const restoreSession = useCallback\(async \(\) =>/);
  assert.match(cartSource, /for \(let attempt = 0; attempt < 3; attempt \+= 1\)/);
  assert.match(cartSource, /if \(error\.status === 401\) \{\s*await clearApiSessionToken\(\)\.catch\(\(\) => \{\}\);/);
  assert.match(cartSource, /status === 408[\s\S]*status === 429[\s\S]*status >= 500/);
  assert.match(appSource, /networkRetryCount > 0 && sessionChecked && !user\?\.id\) void restoreSession\(\)/);
});

test('account tokens remain in secure native storage and refresh-persistent web session storage', () => {
  assert.match(apiSource, /SecureStore\.getItemAsync\(TOKEN_KEY\)/);
  assert.match(apiSource, /SecureStore\.setItemAsync\(TOKEN_KEY, tokenCache\)/);
  assert.match(apiSource, /window\.sessionStorage\.getItem\(TOKEN_KEY\)/);
  assert.match(apiSource, /window\.sessionStorage\.setItem\(TOKEN_KEY, tokenCache\)/);
});
