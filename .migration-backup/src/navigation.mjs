export function goBackOrNavigate(navigation, fallbackRoute, params) {
  if (navigation?.canGoBack?.()) {
    navigation.goBack();
    return 'back';
  }

  navigation.navigate(fallbackRoute, params);
  return 'fallback';
}
