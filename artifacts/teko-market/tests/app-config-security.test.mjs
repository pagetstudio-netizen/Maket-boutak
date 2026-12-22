import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const appConfigPath = require.resolve('../app.config.js');
const appJsonPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app.json');

function withEnv(values, run) {
  const previous = new Map();
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  delete require.cache[appConfigPath];
  try {
    return run();
  } finally {
    delete require.cache[appConfigPath];
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('release Expo config does not embed Replit host or project identifiers', () => {
  withEnv({
    EAS_BUILD_PROFILE: 'production',
    EXPO_PUBLIC_API_BASE_URL: 'https://api.pagetstudio-back.top',
    REPLIT_DEV_DOMAIN: 'preview.replit.dev',
    REPL_ID: 'replit-project-id',
    EXPO_PUBLIC_REPL_ID: 'public-replit-project-id',
    EXPO_PUBLIC_TRACKING_API_URL: 'https://tracking.replit.dev',
  }, () => {
    const createAppConfig = require(appConfigPath);
    const config = createAppConfig({ config: { extra: {} } });
    assert.equal(config.extra.apiBaseUrl, 'https://api.pagetstudio-back.top');
    assert.equal(config.extra.trackingApiUrl, undefined);
    assert.doesNotMatch(JSON.stringify(config), /replit/i);
  });
});

test('release Expo config refuses a Replit API base URL', () => {
  withEnv({
    EAS_BUILD_PROFILE: 'production',
    EXPO_PUBLIC_API_BASE_URL: 'https://teko-api.replit.dev',
  }, () => {
    assert.throws(() => require(appConfigPath), /without credentials, paths, or Replit hosts/);
  });
});

test('static Expo configuration contains no Replit origin', () => {
  const config = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  assert.equal(config.expo.extra.origin, undefined);
  assert.doesNotMatch(JSON.stringify(config), /replit/i);
});
