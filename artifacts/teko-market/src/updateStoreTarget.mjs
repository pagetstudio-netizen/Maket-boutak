export function resolveUpdateStoreTarget(policy, platform) {
  const storeUrl = String(policy?.storeUrl || '').trim();

  if (platform === 'ios') {
    if (policy?.iosAppStoreDeployed !== true) return { status: 'ios-not-deployed' };
    if (!storeUrl) return { status: 'ios-link-missing' };
    return { status: 'ready', url: storeUrl };
  }

  if (platform === 'android') {
    if (!storeUrl) return { status: 'android-link-missing' };
    return { status: 'ready', url: storeUrl };
  }

  return { status: 'unsupported-platform' };
}
