import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';

const promptMarkerFile = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}teko-notification-permission-requested-v1`
  : null;
let promptAttemptedThisSession = false;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function configureAndroidChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Notifications TEKO',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
    });
  }
}

export async function getLocalNotificationPermission() {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { granted: false, canAskAgain: false, unavailable: true };
    }
    return {
      granted: window.Notification.permission === 'granted',
      canAskAgain: window.Notification.permission === 'default',
    };
  }
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted) await configureAndroidChannel();
  return permission;
}

export async function requestLocalNotificationPermission() {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { granted: false, canAskAgain: false, unavailable: true };
    }
    if (window.Notification.permission === 'granted') return { granted: true, canAskAgain: false };
    if (window.Notification.permission === 'denied') return { granted: false, canAskAgain: false };
    const permission = await window.Notification.requestPermission();
    return { granted: permission === 'granted', canAskAgain: permission === 'default' };
  }

  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (permission.granted) await configureAndroidChannel();
  return permission;
}

export async function requestFirstLaunchNotificationPermission() {
  const currentPermission = await getLocalNotificationPermission();
  if (currentPermission.granted || currentPermission.unavailable) return currentPermission;

  // Browsers require a user gesture before showing their notification prompt.
  if (Platform.OS === 'web') return { ...currentPermission, deferred: true };

  let alreadyPrompted = promptAttemptedThisSession;
  if (!alreadyPrompted && promptMarkerFile) {
    try {
      alreadyPrompted = (await FileSystem.getInfoAsync(promptMarkerFile)).exists;
    } catch {}
  }
  if (alreadyPrompted || !currentPermission.canAskAgain) {
    promptAttemptedThisSession = true;
    return currentPermission;
  }

  // Save before opening the OS prompt so a dismissed prompt is not repeated on every launch.
  promptAttemptedThisSession = true;
  if (promptMarkerFile) {
    try {
      await FileSystem.writeAsStringAsync(promptMarkerFile, 'requested');
    } catch {}
  }
  return requestLocalNotificationPermission();
}

async function localPermissionGranted() {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined'
      && 'Notification' in window
      && window.Notification.permission === 'granted';
  }
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted;
}

export async function sendLocalNotification({ title, body, data = {} } = {}) {
  if (!(await localPermissionGranted())) return false;
  if (Platform.OS === 'web') {
    new window.Notification(title || 'TEKO', { body: body || '', data });
    return true;
  }

  await Notifications.scheduleNotificationAsync({
    content: { title: title || 'TEKO', body: body || '', data, sound: 'default' },
    trigger: null,
  });
  return true;
}

export async function scheduleLocalNotification({ title, body, data = {}, triggerAt } = {}) {
  const timestamp = new Date(triggerAt).getTime();
  const delay = timestamp - Date.now();
  if (!Number.isFinite(timestamp) || delay <= 0 || !(await localPermissionGranted())) return null;

  if (Platform.OS === 'web') {
    if (delay > 2_147_000_000) return null;
    const id = window.setTimeout(() => {
      void sendLocalNotification({ title, body, data });
    }, delay);
    return { platform: 'web', id };
  }

  const id = await Notifications.scheduleNotificationAsync({
    content: { title: title || 'TEKO', body: body || '', data, sound: 'default' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(timestamp),
      ...(Platform.OS === 'android' ? { channelId: 'default' } : {}),
    },
  });
  return { platform: 'native', id };
}

export async function cancelLocalNotification(schedule) {
  if (!schedule) return;
  if (schedule.platform === 'web') {
    if (typeof window !== 'undefined') window.clearTimeout(schedule.id);
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(schedule.id);
  } catch {
    // La notification peut déjà avoir été affichée ou annulée par le système.
  }
}
