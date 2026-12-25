import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const packageConfig = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const appConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const entrySource = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
const buildSource = readFileSync(new URL('../scripts/build.js', import.meta.url), 'utf8');

test('React Navigation is the only root navigator and owns deep-link handling', () => {
  assert.equal(packageConfig.main, 'index.js');
  assert.equal(packageConfig.dependencies['expo-router'], undefined);
  assert.equal(appConfig.expo.plugins.includes('expo-router'), false);
  assert.equal(appConfig.expo.web.output, 'single');
  assert.equal((appSource.match(/<NavigationContainer\b/g) || []).length, 1);
  assert.match(appSource, /<NavigationContainer[\s\S]*?linking=\{linking\}/);
  assert.doesNotMatch(appSource, /linking=\{user\?\.id \? linking : undefined\}/);
  assert.doesNotMatch(appSource, /<NavigationContainer\s+independent/);
  assert.match(appSource, /https:\/\/share\.myteko\.africa/);
  assert.match(appSource, /SellerProfile:\s*'boutique\/:id'/);
});

test('the custom root entry retains the application error boundary', () => {
  assert.match(entrySource, /registerRootComponent\(TekoRoot\)/);
  assert.match(entrySource, /<ErrorBoundary(?:\s[^>]*)?>[\s\S]*?<App\s*\/>[\s\S]*?<\/ErrorBoundary>/);
});

test('the static app bundle is built from the same React Navigation entry', () => {
  assert.match(buildSource, /path\.resolve\(projectRoot,\s*'index\.js'\)/);
  assert.doesNotMatch(buildSource, /expo-router\/entry/);
});
