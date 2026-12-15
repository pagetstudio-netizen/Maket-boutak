import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [settingsSource, appSource, cartSource] = await Promise.all([
  readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
  readFile(new URL('../App.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
]);

test('settings keeps real TEKO options and uses role-specific profile paths', () => {
  assert.match(settingsSource, /settingsTitle}>Notifications/);
  assert.match(settingsSource, /settingsTitle}>Offres promotionnelles/);
  assert.match(settingsSource, /onValueChange=\{\(value\) => toggleNotificationPreference\('promotions', value\)\}/);
  assert.doesNotMatch(settingsSource, /Autoriser les notifications sur cet appareil|requestDeviceNotifications|getLocalNotificationPermission/);
  assert.match(settingsSource, /navigation\.navigate\('ReferralWallet'\)/);
  assert.match(settingsSource, /role === 'Vendeur' \? 'SellerPersonalInfo' : 'ProfileEdit'/);
  assert.match(settingsSource, /user\?\.role === 'Vendeur' && <SettingsActionRow[\s\S]*?title="Comptes de retrait"[\s\S]*?jusqu’à 2/i);
  assert.match(settingsSource, /navigation\.navigate\('Support', supportParams\)/);
  assert.match(settingsSource, /title="Modifier mon mot de passe"/);
  assert.doesNotMatch(settingsSource, /Mon compte est vérifié|Premium/);
});

test('password screen requires the current password and matching eight-character replacement', () => {
  assert.match(settingsSource, /Confirmer le nouveau mot de passe/);
  assert.match(settingsSource, /currentPassword/);
  assert.match(settingsSource, /password\.length < 8/);
  assert.match(settingsSource, /password !== confirmation/);
  assert.match(appSource, /name="ChangePassword" component={ChangePasswordScreen}/);
});

test('password change is submitted to the authenticated API', () => {
  assert.match(cartSource, /const changePassword = async \(currentPassword, pass\)/);
  assert.match(cartSource, /tekoApi\('\/v1\/auth\/password'/);
  assert.match(cartSource, /changePassword, logout/);
});
