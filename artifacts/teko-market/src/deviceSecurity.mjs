import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const INSTALLATION_ID_KEY = 'teko-installation-id-v1';
const INSTALLATION_TIME_KEY = 'teko-installation-time-v1';
let installationIdPromise;
let registrationPayloadPromise;

async function getInstallationId() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  if (!installationIdPromise) {
    installationIdPromise = (async () => {
      const installedAt = await Application.getInstallationTimeAsync().catch(() => null);
      const installedAtValue = installedAt instanceof Date && Number.isFinite(installedAt.getTime())
        ? String(installedAt.getTime())
        : null;
      const savedId = await SecureStore.getItemAsync(INSTALLATION_ID_KEY);
      const savedInstalledAt = await SecureStore.getItemAsync(INSTALLATION_TIME_KEY);
      if (savedId && (!installedAtValue || savedInstalledAt === installedAtValue)) return savedId;
      const randomPart = `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
      const createdId = `teko-${Date.now().toString(36)}-${randomPart}`.slice(0, 120);
      await SecureStore.setItemAsync(INSTALLATION_ID_KEY, createdId);
      if (installedAtValue) await SecureStore.setItemAsync(INSTALLATION_TIME_KEY, installedAtValue);
      return createdId;
    })().catch(() => null);
  }
  return installationIdPromise;
}

export async function getDeviceRegistrationPayload() {
  if (!registrationPayloadPromise) {
    registrationPayloadPromise = (async () => {
      const installationId = await getInstallationId();
      if (!installationId) return null;
      const platform = Platform.OS;
      if (platform !== 'android' && platform !== 'ios') return null;
      return {
        installationId,
        platform,
        manufacturer: Device.manufacturer || null,
        brand: Device.brand || null,
        modelName: Device.modelName || null,
        osVersion: Device.osVersion || String(Platform.Version || ''),
        appVersion: Application.nativeApplicationVersion || Constants.expoConfig?.version || null,
        appBuild: Application.nativeBuildVersion || null,
        isPhysicalDevice: Boolean(Device.isDevice),
      };
    })().catch(() => null);
  }
  return registrationPayloadPromise;
}

export async function getDeviceRequestHeaders() {
  const device = await getDeviceRegistrationPayload();
  if (!device) return {};
  return {
    'X-TEKO-Platform': device.platform,
    'X-TEKO-Installation-Id': device.installationId,
    'X-TEKO-App-Version': device.appVersion || '',
    'X-TEKO-App-Build': device.appBuild || '',
  };
}
