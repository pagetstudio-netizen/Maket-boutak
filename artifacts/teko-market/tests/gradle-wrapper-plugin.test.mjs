import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const withPatchedGradleWrapper = require('../plugins/withPatchedGradleWrapper.js');

test('app.json registers the compatible Gradle wrapper plugin without changing app identity', () => {
  assert.equal(appJson.expo.android.package, 'tg.teko.app');
  assert.equal(appJson.expo.ios.bundleIdentifier, 'tg.teko.app');
  assert.ok(appJson.expo.plugins.includes('./plugins/withPatchedGradleWrapper'));
  assert.equal(withPatchedGradleWrapper.GRADLE_VERSION, '9.4.1');
});

test('patchGradleWrapperProperties pins Gradle 9.4.1 with SHA-256 verification', () => {
  const original = [
    'distributionBase=GRADLE_USER_HOME',
    'distributionPath=wrapper/dists',
    'distributionUrl=https\\://services.gradle.org/distributions/gradle-9.4.1-bin.zip',
    'networkTimeout=10000',
    'validateDistributionUrl=true',
    'zipStoreBase=GRADLE_USER_HOME',
    'zipStorePath=wrapper/dists',
    '',
  ].join('\n');

  const patched = withPatchedGradleWrapper.patchGradleWrapperProperties(original);

  assert.match(patched, /^distributionUrl=https\\:\/\/services\.gradle\.org\/distributions\/gradle-9\.4\.1-bin\.zip$/m);
  assert.match(patched, /^distributionSha256Sum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb$/m);
  assert.equal(withPatchedGradleWrapper.patchGradleWrapperProperties(patched), patched);
});
