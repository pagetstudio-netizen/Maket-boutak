import { Platform } from 'react-native';
import { getDeviceRegistrationPayload } from './deviceSecurity.mjs';
import { tekoApi } from './tekoApi';
import { applyRemoteTheme } from './theme';
import TekoAppIcon from '../modules/teko-app-icon/src';

const VISUAL_ENDPOINT = '/v1/app/visual-identity';
const REPORT_ENDPOINT = '/v1/app/visual-identity/report';
const VALID_ICONS = new Set(['classic-green', 'black', 'white', 'special', 'promotional']);
const visualListeners = new Set();
let syncInFlight;
let lastConfiguration;
let lastSyncAt = 0;
let lastSyncResult;

export function subscribeVisualUpdates(listener) {
  visualListeners.add(listener);
  return () => visualListeners.delete(listener);
}

function emitVisualUpdate() {
  for (const listener of visualListeners) {
    try {
      listener();
    } catch {}
  }
}

function normalizeRemoteConfig(config) {
  if (!config || typeof config !== 'object') return null;
  const iconId = VALID_ICONS.has(config.currentIconId) ? config.currentIconId : 'classic-green';
  const version = Number(config.configurationVersion);
  return {
    ...config,
    currentIconId: iconId,
    configurationVersion: Number.isInteger(version) && version > 0 ? version : 0,
    enabled: config.enabled === true,
  };
}

async function reportState(device, config, status, supportedIds, appliedIconId) {
  if (!device?.installationId || !device.platform) return;
  const payload = {
    installationId: device.installationId,
    platform: device.platform,
    appVersion: device.appVersion,
    appBuild: device.appBuild,
    availableIconIds: supportedIds,
    appliedIconId: appliedIconId || null,
    configurationVersion: config?.configurationVersion || 0,
    status,
  };
  await tekoApi(REPORT_ENDPOINT, {
    method: 'POST',
    auth: false,
    timeoutMs: 5000,
    body: payload,
  }).catch(() => {});
}

async function sync() {
  if (!['android', 'ios'].includes(Platform.OS)) return { available: false, reason: 'unsupported-platform' };
  const device = await getDeviceRegistrationPayload();
  if (!device) return { available: false, reason: 'installation-unavailable' };
  const configResponse = await tekoApi(`${VISUAL_ENDPOINT}?platform=${device.platform}`, {
    auth: false,
    timeoutMs: 5000,
  });
  const config = normalizeRemoteConfig(configResponse);
  if (!config) return { available: false, reason: 'invalid-response' };

  const remoteThemeChanged = applyRemoteTheme(config.theme);
  const configurationChanged = lastConfiguration !== config.configurationVersion;
  lastConfiguration = config.configurationVersion;
  if (remoteThemeChanged) emitVisualUpdate();

  if (!TekoAppIcon) {
    await reportState(device, config, 'unavailable', ['classic-green'], null);
    return { available: true, status: 'unavailable', themeChanged: remoteThemeChanged };
  }

  const supportedIds = [...new Set(TekoAppIcon.getSupportedIconIds()
    .filter((iconId) => VALID_ICONS.has(iconId)))];
  const currentIconId = TekoAppIcon.getCurrentIconId();
  if (!config.enabled) {
    await reportState(device, config, 'disabled', supportedIds, currentIconId);
    return { available: true, status: 'disabled', themeChanged: remoteThemeChanged };
  }
  if (!supportedIds.includes(config.currentIconId)) {
    await reportState(device, config, 'unsupported', supportedIds, currentIconId);
    return { available: true, status: 'unsupported', themeChanged: remoteThemeChanged };
  }
  try {
    const appliedIconId = currentIconId === config.currentIconId
      ? currentIconId
      : await TekoAppIcon.setIcon(config.currentIconId);
    await reportState(device, config, 'applied', supportedIds, appliedIconId);
    return {
      available: true,
      status: 'applied',
      configurationChanged,
      themeChanged: remoteThemeChanged,
      iconId: appliedIconId,
    };
  } catch {
    await reportState(device, config, 'failed', supportedIds, currentIconId);
    return { available: true, status: 'failed', themeChanged: remoteThemeChanged };
  }
}

export async function syncAppVisualIdentity() {
  if (!syncInFlight && Date.now() - lastSyncAt < 30_000 && lastSyncResult) return lastSyncResult;
  if (!syncInFlight) {
    syncInFlight = sync().catch((error) => ({
      available: false,
      reason: error?.code || 'network-error',
    })).then((result) => {
      lastSyncAt = Date.now();
      lastSyncResult = result;
      return result;
    }).finally(() => {
      syncInFlight = undefined;
    });
  }
  return syncInFlight;
}
