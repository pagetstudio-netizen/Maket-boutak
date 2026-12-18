import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const withPatchedGradleWrapper = require('../plugins/withPatchedGradleWrapper.js');

test('app.json registers the Gradle 9.9.4 wrapper plugin without changing app identity', () => {
  assert.equal(appJson.expo.android.package, 'tg.teko.app');
  assert.equal(appJson.expo.ios.bundleIdentifier, 'tg.teko.app');
  assert.ok(appJson.expo.plugins.includes('./plugins/withPatchedGradleWrapper'));
});

test('patchGradleWrapperProperties upgrades Gradle 9.3.1 to 9.9.4 with SHA-256 verification', () => {
  const original = [
    'distributionBase=GRADLE_USER_HOME',
    'distributionPath=wrapper/dists',
    'distributionUrl=https\\://services.gradle.org/distributions/gradle-9.3.1-bin.zip',
    'networkTimeout=10000',
    'validateDistributionUrl=true',
    'zipStoreBase=GRADLE_USER_HOME',
    'zipStorePath=wrapper/dists',
    '',
  ].join('\n');

  const patched = withPatchedGradleWrapper.patchGradleWrapperProperties(original);

  assert.match(patched, /^distributionUrl=https\\:\/\/services\.gradle\.org\/distributions\/gradle-9\.9\.4-bin\.zip$/m);
  assert.match(patched, /^distributionSha256Sum=b2e9488498a2495d12f499d55c9a16fc48b1961ef051d384e13276e333de9f9b$/m);
  assert.equal(withPatchedGradleWrapper.patchGradleWrapperProperties(patched), patched);
});
