const { isReplitHost } = require('./scripts/build-environment');

const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://api.pagetstudio-back.top').replace(/\/$/, '');
const googleAuth = {
  iosClientId: '879879477284-311urf9j7mr7kn7hcptrcarn1e01j0de.apps.googleusercontent.com',
  androidClientId: '879879477284-3pf1jkmed2o3io8df9o47fkvf9m36as2.apps.googleusercontent.com',
};
const releaseProfiles = new Set(['preview', 'production', 'aab']);
const buildProfile = String(process.env.EAS_BUILD_PROFILE || '').toLowerCase();
const isReleaseBuild = releaseProfiles.has(buildProfile) || process.env.TEKO_PRODUCTION_BUILD === '1';

if (isReleaseBuild) {
  let apiUrl;
  try {
    apiUrl = new URL(apiBaseUrl);
  } catch {
    throw new Error('Release builds require an absolute HTTPS TEKO API URL.');
  }
  if (
    apiUrl.protocol !== 'https:'
    || apiUrl.username
    || apiUrl.password
    || apiUrl.pathname !== '/'
    || apiUrl.search
    || apiUrl.hash
    || isReplitHost(apiUrl.hostname)
  ) {
    throw new Error('Release builds require a TEKO HTTPS API origin without credentials, paths, or Replit hosts.');
  }
}

module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    apiBaseUrl,
    googleAuth,
  },
});
