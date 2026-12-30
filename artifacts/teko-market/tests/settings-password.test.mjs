import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [settingsSource, appSource, cartSource, supportSource, dialogSource] = await Promise.all([
  readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
  readFile(new URL('../App.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/SupportScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/ActionFeedbackModal.js', import.meta.url), 'utf8'),
]);

test('client and seller share the same settings layout and real destinations', () => {
  const settings = settingsSource.match(/export function SettingsScreen\([\s\S]*?(?=\nfunction SettingsNavigationRow)/)?.[0] || '';
  assert.ok(settings, 'SettingsScreen should be present');
  assert.match(settings, /COMPTE ET SÉCURITÉ/);
  assert.match(settings, /PRÉFÉRENCES/);
  assert.match(settings, /ASSISTANCE ET MENTIONS LÉGALES/);
  assert.match(settings, /title="Information personnelle"/);
  assert.match(settings, /title="Modification de mot de passe"/);
  assert.match(settings, /\['Client', 'Vendeur'\]\.includes\(user\.role\)[\s\S]*?title="Appareils connectés"[\s\S]*?navigation\.navigate\('ConnectedDevices'\)/);
  assert.match(settingsSource, /testID="settings-connected-devices"/);
  assert.match(appSource, /name="ConnectedDevices" component=\{CustomerConnectedDevicesRoute\}/);
  assert.match(settings, /user\?\.role === 'Client'[\s\S]*?title="Notification"[\s\S]*?navigation\.navigate\('Notifications'\)/);
  assert.match(settingsSource, /testID="settings-client-notifications"/);
  assert.match(appSource, /name="Notifications" component=\{CustomerNotificationsRoute\}/);
  assert.match(settings, /title="Notifications push"/);
  assert.match(settings, /onValueChange=\{togglePushNotifications\}/);
  assert.match(settingsSource, /const togglePushNotifications = async \(enabled\)/);
  assert.match(settingsSource, /updateSettings\(\{ notifications: false \}\)/);
  assert.match(settingsSource, /updateSettings\(\{ notifications: true \}\)/);
  assert.match(settings, /<SettingsUnavailableRow[\s\S]*?title="Vérification en deux étapes"[\s\S]*?onPress=\{showTwoFactorComingSoon\}/);
  assert.match(settings, /showActionModal\([\s\S]*?'Bientôt disponible'[\s\S]*?Cette fonctionnalité est en cours de déploiement et sera bientôt disponible chez vous\. Merci de votre patience\.[\s\S]*?'J’ai compris'[\s\S]*?'comingSoon'/);
  assert.match(dialogSource, /dialog\.variant === 'comingSoon'/);
  assert.match(dialogSource, /comingSoonCard/);
  assert.match(dialogSource, /comingSoonButton/);
  assert.match(settings, /title="Service client"/);
  assert.match(settings, /title="Politique de remboursement"[\s\S]*?openLegalPage\('refund'\)/);
  assert.match(settings, /title="Conditions d’utilisation"/);
  assert.match(settings, /title="À propos de TEKO"[\s\S]*?openLegalPage\('about'\)/);
  assert.match(settingsSource, /paddingTop: 0/);
  assert.match(settings, /settingsVersion[\s\S]*Version \{appVersion\}/);
  assert.match(settings, /const appVersion = getCurrentAppVersion\(\)/);
  assert.match(settingsSource, /const getCurrentAppVersion = \(\) => Constants\.expoConfig\?\.version \|\| Application\.nativeApplicationVersion \|\| null/);
  assert.match(settingsSource, /isAbout && !!appVersion[\s\S]*?Version de l’application[\s\S]*?Version \{appVersion\}/);
  assert.doesNotMatch(settings, /Gérer ma boutique|Inviter un ami|Offres promotionnelles|Langue/);
  assert.doesNotMatch(settingsSource, /Autoriser les notifications sur cet appareil|requestDeviceNotifications|getLocalNotificationPermission/);
  assert.match(settingsSource, /role === 'Vendeur' \? 'SellerPersonalInfo' : 'ProfileEdit'/);
  assert.match(settings, /user\?\.role === 'Vendeur'[\s\S]*?navigation\.navigate\('Support', \{ topic: 'Vendeurs' \}\)/);
  assert.match(supportSource, /const selectedTopic = topics\.some\(\(\[value\]\) => value === requestedTopic\) \? requestedTopic : 'Tout'/);
  assert.doesNotMatch(settingsSource, /Mon compte est vérifié|Premium/);
});

test('password screen requires the current password and matching eight-character replacement', () => {
  assert.match(settingsSource, /Confirmer le nouveau mot de passe/);
  assert.match(settingsSource, /currentPassword/);
  assert.match(settingsSource, /password\.length < 8/);
  assert.match(settingsSource, /password !== confirmation/);
  assert.match(appSource, /name="ChangePassword" component={CustomerChangePasswordRoute}/);
});

test('password change is submitted to the authenticated API', () => {
  assert.match(cartSource, /const changePassword = async \(currentPassword, pass\)/);
  assert.match(cartSource, /tekoApi\('\/v1\/auth\/password'/);
  assert.match(cartSource, /changePassword, logout/);
});
