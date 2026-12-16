import { Linking, Platform } from 'react-native';
import { getDeviceRegistrationPayload } from './deviceSecurity.mjs';
import { tekoApi } from './tekoApi.js';

export async function checkAppUpdatePolicy({ record = true } = {}) {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    return { status: 'disabled', platform: null };
  }
  const device = await getDeviceRegistrationPayload();
  if (!device) throw new Error('APP_INSTALLATION_ID_UNAVAILABLE');

  const query = new URLSearchParams({ platform: device.platform });
  const policy = await tekoApi(`/v1/app/update-policy?${query.toString()}`, {
    auth: false,
    timeoutMs: 10_000,
  });

  if (record && !__DEV__) {
    void tekoApi('/v1/app/update-events', {
      method: 'POST',
      body: {},
      timeoutMs: 8_000,
    }).catch(() => {});
  }
  return policy;
}

export async function openUpdateStore(storeUrl) {
  const rawUrl = String(storeUrl || '').trim();
  let target;
  try {
    target = new URL(rawUrl);
  } catch {
    throw new Error('STORE_URL_NOT_CONFIGURED');
  }
  if (target.protocol !== 'https:' || target.username || target.password) {
    throw new Error('STORE_URL_INVALID');
  }
  await Linking.openURL(target.toString());
}
