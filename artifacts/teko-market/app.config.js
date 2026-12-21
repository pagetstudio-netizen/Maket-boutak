const port = process.env.TRACKING_API_PORT || '3001';
const domain = process.env.REPLIT_DEV_DOMAIN;
const trackingApiUrl = process.env.EXPO_PUBLIC_TRACKING_API_URL
  || (domain ? `https://${domain}:${port}` : '');
const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://api.pagetstudio-back.top').replace(/\/$/, '');
const googleAuth = {
  iosClientId: '879879477284-311urf9j7mr7kn7hcptrcarn1e01j0de.apps.googleusercontent.com',
  androidClientId: '879879477284-3pf1jkmed2o3io8df9o47fkvf9m36as2.apps.googleusercontent.com',
};

module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    trackingApiUrl,
    apiBaseUrl,
    googleAuth,
  },
});
