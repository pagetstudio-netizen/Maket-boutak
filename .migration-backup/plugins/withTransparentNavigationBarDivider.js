const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

module.exports = function withTransparentNavigationBarDivider(config) {
  return withAndroidStyles(config, (config) => {
    config.modResults = AndroidConfig.Styles.assignStylesValue(config.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:navigationBarDividerColor',
      value: '#00000000',
    });
    return config;
  });
};
