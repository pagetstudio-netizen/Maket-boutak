import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const appConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const notificationsPlugin = appConfig.expo.plugins.find(
  (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-notifications',
);

test('Android notifications use the branded monochrome icon', () => {
  assert.ok(notificationsPlugin, 'expo-notifications should use its configured plugin');
  assert.equal(notificationsPlugin[1].icon, './assets/notification-icon.png');
  assert.equal(notificationsPlugin[1].color, '#09A841');
  assert.ok(existsSync(new URL('../assets/notification-icon.png', import.meta.url)));
  assert.ok(existsSync(new URL('../assets/notification-icon.svg', import.meta.url)));
});
