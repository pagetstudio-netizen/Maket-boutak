import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const startupImagesSource = readFileSync(new URL('../src/startupImages.js', import.meta.url), 'utf8');

test('startup splash preloads marketplace images before opening the app', () => {
  assert.match(appSource, /Asset\.fromModule\(source\)\.downloadAsync\(\)/);
  assert.match(appSource, /const totalTasks = startupImageSources\.length \+ 2/);
  assert.match(appSource, /setProgressValue\(Math\.min\(0\.95, completed \/ totalTasks\)\)/);
  assert.match(appSource, /setAssetsLoaded\(true\)/);
  assert.match(appSource, /if \(!assetsLoaded \|\| !sessionChecked\) return undefined/);
  assert.match(appSource, /setTimeout\(onDone, 220\)/);
  assert.match(startupImagesSource, /\.\.\.products\.map\(\(product\) => product\.image\)/);
  assert.match(startupImagesSource, /\.\.\.ads\.map\(\(ad\) => ad\.img\)/);
  assert.match(startupImagesSource, /Object\.values\(icons\)/);
  assert.match(startupImagesSource, /onboarding\/market-merchant-photo\.jpg/);
  assert.match(startupImagesSource, /onboarding\/merchant-illustration\.png/);
});

test('startup splash keeps only the logo and accessible progress bar', () => {
  assert.match(appSource, /accessibilityLabel="Logo de TEKO"/);
  assert.match(appSource, /logo: \{ width: 144, height: 144 \}/);
  assert.match(appSource, /accessibilityRole="progressbar"/);
  assert.doesNotMatch(appSource, /splashStyles\.appName|La marketplace du Togo|Préparation de l’application/);
  assert.match(appSource, /MIN_SPLASH_DURATION_MS = 1000/);
});

test('notification permission waits for a signed-in session so guest onboarding stays uninterrupted', () => {
  assert.match(appSource, /if \(!user\?\.id \|\| readySessionKey !== sessionKey\) return undefined/);
  assert.match(appSource, /if \(active && user\?\.id && !permission\.granted\)/);
});
