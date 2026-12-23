import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAuthStartRoute } from '../src/authStartRoute.mjs';

test('unauthenticated users start at onboarding and signed-in users start at their role home', () => {
  assert.equal(getAuthStartRoute(null), 'Onboarding');
  assert.equal(getAuthStartRoute({ role: 'Client' }), 'Client');
  assert.equal(getAuthStartRoute({ role: 'Vendeur' }), 'Vendeur');
  assert.equal(getAuthStartRoute({ role: 'Livreur' }), 'Livreur');
  assert.equal(getAuthStartRoute({ role: 'unknown' }), 'Client');
});

test('signup role screen is registered alongside onboarding and client home', async () => {
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  assert.match(app, /name="Login" component=\{LoginScreen\}/);
  assert.match(app, /import RoleScreen from '\.\/src\/screens\/RoleScreen'/);
  assert.match(app, /name="Role" component=\{RoleScreen\}/);
  assert.match(app, /name="Onboarding" component=\{OnboardingScreen\}/);
  assert.match(app, /initialRouteName=\{initialRouteName\}/);
  assert.match(app, /initialRouteName="Accueil"/);
});
