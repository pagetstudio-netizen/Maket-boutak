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
  assert.equal(withPatchedGradleWrapper.GRADLE_VERSION, '9.3.1');
});

test('patchGradleWrapperProperties pins Gradle 9.3.1 with SHA-256 verification', () => {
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

  assert.match(patched, /^distributionUrl=https\\:\/\/services\.gradle\.org\/distributions\/gradle-9\.3\.1-bin\.zip$/m);
  assert.match(patched, /^distributionSha256Sum=b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06$/m);
  assert.equal(withPatchedGradleWrapper.patchGradleWrapperProperties(patched), patched);
});
