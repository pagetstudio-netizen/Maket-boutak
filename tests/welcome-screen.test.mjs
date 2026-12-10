import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAuthStartRoute } from '../src/authStartRoute.mjs';

test('unauthenticated users start at the marketplace and signed-in users start at their role home', () => {
  assert.equal(getAuthStartRoute(null), 'Client');
  assert.equal(getAuthStartRoute({ role: 'Client' }), 'Client');
  assert.equal(getAuthStartRoute({ role: 'Vendeur' }), 'Vendeur');
  assert.equal(getAuthStartRoute({ role: 'Livreur' }), 'Livreur');
  assert.equal(getAuthStartRoute({ role: 'unknown' }), 'Client');
});

test('welcome screen is no longer registered in the app', async () => {
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  assert.match(app, /name="Login" component=\{LoginScreen\}/);
  assert.doesNotMatch(app, /WelcomeScreen|name="Welcome"|RoleScreen|name="Role"/);
});
