import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('native Google sign-in uses the iOS and Android client IDs and asks Google for identity claims', async () => {
  const [configSource, auth] = await Promise.all([
    source('../app.json'),
    source('../src/screens/AuthScreens.js'),
  ]);
  const config = JSON.parse(configSource);
  assert.ok(config.expo.extra.googleAuth.iosClientId);
  assert.ok(config.expo.extra.googleAuth.androidClientId);
  assert.match(auth, /Google\.useIdTokenAuthRequest/);
  assert.match(auth, /scopes: \['openid', 'profile', 'email'\]/);
  assert.match(auth, /response\.params\?\.id_token/);
});

test('new Google registrations collect a phone, country code, and optional referral before navigation', async () => {
  const [auth, roleScreen, app] = await Promise.all([
    source('../src/screens/AuthScreens.js'),
    source('../src/screens/RoleScreen.js'),
    source('../App.js'),
  ]);
  assert.match(auth, /export function GoogleCompleteScreen/);
  assert.match(auth, /formatRegistrationPhone\(phoneCountry, phone\)/);
  assert.match(auth, /Code de parrainage \(facultatif\)/);
  assert.match(auth, /loginGoogle\([\s\S]*?role[\s\S]*?phone: internationalPhone/);
  assert.match(roleScreen, /navigation\.navigate\('GoogleComplete'/);
  assert.match(app, /name="GoogleComplete" component=\{GoogleCompleteScreen\}/);
});

test('Google profile tokens remain in memory and are not sent through navigation parameters', async () => {
  const [auth, cart, roleScreen] = await Promise.all([
    source('../src/screens/AuthScreens.js'),
    source('../src/cart.js'),
    source('../src/screens/RoleScreen.js'),
  ]);
  assert.match(cart, /pendingGoogleRegistration, setPendingGoogleRegistration/);
  assert.match(auth, /setPendingGoogleRegistration\(\{ idToken, profile: result\.profile \|\| \{\} \}\)/);
  assert.match(roleScreen, /navigation\.navigate\('GoogleComplete', \{\s*role,\s*returnTo: route\?\.params\?\.returnTo,\s*returnParams: route\?\.params\?\.returnParams/);
  assert.doesNotMatch(roleScreen, /navigation\.navigate\('GoogleComplete', \{[^}]*idToken/);
});
