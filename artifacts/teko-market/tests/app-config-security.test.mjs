import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const appJsonPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app.json');
const { validateReleaseApiBaseUrl } = require('../scripts/build-environment');

test('static Expo configuration contains no Replit origin', () => {
  const config = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  assert.equal(config.expo.extra.apiBaseUrl, 'https://api.pagetstudio-back.top');
  assert.equal(config.expo.extra.trackingApiUrl, undefined);
  assert.doesNotMatch(JSON.stringify(config), /replit/i);
});

test('static Expo configuration preserves both TEKO deep-link schemes', () => {
  const config = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  assert.equal(config.expo.scheme, 'teko');
  assert.ok(config.expo.ios.infoPlist.CFBundleURLTypes.some(
    ({ CFBundleURLSchemes }) => CFBundleURLSchemes.includes('tg.teko.app'),
  ));
  assert.ok(config.expo.android.intentFilters.some(
    ({ data }) => data.some(({ scheme }) => scheme === 'tg.teko.app'),
  ));
});

test('release API validation accepts the configured TEKO HTTPS origin', () => {
  assert.equal(
    validateReleaseApiBaseUrl({
      EAS_BUILD_PROFILE: 'production',
      EXPO_PUBLIC_API_BASE_URL: 'https://api.pagetstudio-back.top',
    }),
    'https://api.pagetstudio-back.top',
  );
});

test('release API validation rejects Replit hosts and non-origin paths', () => {
  assert.throws(
    () => validateReleaseApiBaseUrl({
      EAS_BUILD_PROFILE: 'production',
      EXPO_PUBLIC_API_BASE_URL: 'https://teko-api.replit.dev',
    }),
    /without credentials, paths, or Replit hosts/,
  );
  assert.throws(
    () => validateReleaseApiBaseUrl({
      TEKO_PRODUCTION_BUILD: '1',
      EXPO_PUBLIC_API_BASE_URL: 'https://api.pagetstudio-back.top/v1',
    }),
    /without credentials, paths, or Replit hosts/,
  );
});
