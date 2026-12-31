import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getGoogleNativeRedirectUri } from '../src/googleAuthConfig.mjs';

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
  assert.match(auth, /getGoogleNativeRedirectUri\(googleClientId\)/);
  assert.match(auth, /scopes: \['openid', 'profile', 'email'\]/);
  assert.match(auth, /response\.params\?\.id_token/);
});

test('native Google callback schemes are registered on iOS and Android', async () => {
  const config = JSON.parse(await source('../app.json'));
  const clientIds = [
    config.expo.extra.googleAuth.iosClientId,
    config.expo.extra.googleAuth.androidClientId,
  ];
  const callbackSchemes = clientIds.map((clientId) => (
    `com.googleusercontent.apps.${clientId.replace(/\.apps\.googleusercontent\.com$/, '')}`
  ));
  const iosSchemes = config.expo.ios.infoPlist.CFBundleURLTypes.flatMap((item) => item.CFBundleURLSchemes);
  const androidSchemes = config.expo.android.intentFilters
    .flatMap((filter) => filter.data.map((item) => item.scheme));

  for (const scheme of callbackSchemes) {
    assert.ok(iosSchemes.includes(scheme), `Missing iOS callback scheme ${scheme}`);
    assert.ok(androidSchemes.includes(scheme), `Missing Android callback scheme ${scheme}`);
  }
});

test('Google callback uses the reverse client-ID scheme for both native platforms', () => {
  assert.equal(
    getGoogleNativeRedirectUri('879879477284-311urf9j7mr7kn7hcptrcarn1e01j0de.apps.googleusercontent.com'),
    'com.googleusercontent.apps.879879477284-311urf9j7mr7kn7hcptrcarn1e01j0de:/oauthredirect',
  );
  assert.equal(
    getGoogleNativeRedirectUri('879879477284-3pf1jkmed2o3io8df9o47fkvf9m36as2.apps.googleusercontent.com'),
    'com.googleusercontent.apps.879879477284-3pf1jkmed2o3io8df9o47fkvf9m36as2:/oauthredirect',
  );
  assert.equal(getGoogleNativeRedirectUri('not-a-google-client'), '');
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
