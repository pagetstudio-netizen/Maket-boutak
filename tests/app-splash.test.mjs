import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const startupImagesSource = readFileSync(new URL('../src/startupImages.js', import.meta.url), 'utf8');

test('startup splash preloads marketplace images before opening the app', () => {
  assert.match(appSource, /Asset\.fromModule\(source\)\.downloadAsync\(\)/);
  assert.match(appSource, /setProgressValue\(completed \/ startupImageSources\.length\)/);
  assert.match(appSource, /setAssetsLoaded\(true\)/);
  assert.match(appSource, /if \(!assetsLoaded\) return undefined/);
  assert.match(appSource, /setTimeout\(onDone, 220\)/);
  assert.match(startupImagesSource, /\.\.\.products\.map\(\(product\) => product\.image\)/);
  assert.match(startupImagesSource, /\.\.\.ads\.map\(\(ad\) => ad\.img\)/);
  assert.match(startupImagesSource, /Object\.values\(icons\)/);
});

test('startup splash shows TEKO branding and an accessible progress bar', () => {
  assert.match(appSource, /accessibilityLabel="Logo de TEKO"/);
  assert.match(appSource, /<Text style=\{splashStyles\.appName\}>TEKO<\/Text>/);
  assert.match(appSource, /accessibilityRole="progressbar"/);
  assert.match(appSource, /MIN_SPLASH_DURATION_MS = 1000/);
});
