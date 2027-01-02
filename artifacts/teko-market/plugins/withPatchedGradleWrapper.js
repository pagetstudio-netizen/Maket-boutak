const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const GRADLE_VERSION = '9.4.1';
const GRADLE_DISTRIBUTION_URL = `https\\://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip`;
const GRADLE_DISTRIBUTION_SHA256 = '2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb';

function patchGradleWrapperProperties(content) {
  const normalized = String(content || '');
  const distributionLine = `distributionUrl=${GRADLE_DISTRIBUTION_URL}`;
  const sha256Line = `distributionSha256Sum=${GRADLE_DISTRIBUTION_SHA256}`;

  let next = /^distributionUrl=.*$/m.test(normalized)
    ? normalized.replace(/^distributionUrl=.*$/m, distributionLine)
    : `${normalized.trimEnd()}\n${distributionLine}\n`;

  if (/^distributionSha256Sum=.*$/m.test(next)) {
    next = next.replace(/^distributionSha256Sum=.*$/m, sha256Line);
  } else {
    next = `${next.trimEnd()}\n${sha256Line}\n`;
  }

  return next;
}

function withPatchedGradleWrapper(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const wrapperPath = path.join(
        mod.modRequest.platformProjectRoot,
        'gradle',
        'wrapper',
        'gradle-wrapper.properties',
      );
      const current = await fs.readFile(wrapperPath, 'utf8');
      const updated = patchGradleWrapperProperties(current);
      if (updated !== current) {
        await fs.writeFile(wrapperPath, updated, 'utf8');
      }
      return mod;
    },
  ]);
}

withPatchedGradleWrapper.GRADLE_VERSION = GRADLE_VERSION;
withPatchedGradleWrapper.GRADLE_DISTRIBUTION_URL = GRADLE_DISTRIBUTION_URL;
withPatchedGradleWrapper.GRADLE_DISTRIBUTION_SHA256 = GRADLE_DISTRIBUTION_SHA256;
withPatchedGradleWrapper.patchGradleWrapperProperties = patchGradleWrapperProperties;

module.exports = withPatchedGradleWrapper;
