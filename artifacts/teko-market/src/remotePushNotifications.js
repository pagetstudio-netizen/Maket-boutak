import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getExpoPushToken({ requestPermission = false } = {}) {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && requestPermission) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('teko-notifications', {
      name: 'Notifications TEKO',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync('certification-reminders', {
      name: 'Rappels de certification',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
    });
  }

  const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error('EXPO_PROJECT_ID_MISSING');

  const response = await Notifications.getExpoPushTokenAsync({ projectId });
  return { token: response.data, platform: Platform.OS };
}

export function addRemotePushReceivedListener(listener) {
  if (Platform.OS === 'web') return { remove() {} };
  return Notifications.addNotificationReceivedListener(listener);
}

export function addRemotePushResponseListener(listener) {
  if (Platform.OS === 'web') return { remove() {} };
  return Notifications.addNotificationResponseReceivedListener(listener);
}

export async function getLastRemotePushResponse() {
  if (Platform.OS === 'web') return null;
  return Notifications.getLastNotificationResponseAsync();
}

export async function clearLastRemotePushResponse() {
  if (Platform.OS === 'web') return;
  await Notifications.clearLastNotificationResponseAsync();
}

export async function presentDevicePushNotification({ title, body, data = {} }) {
  if (!title || !body) return false;
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
        new window.Notification(String(title), { body: String(body) });
        return true;
      }
      return false;
    }
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return false;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('teko-notifications', {
        name: 'Notifications TEKO',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
      });
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: String(title),
        body: String(body),
        sound: 'default',
        data,
        ...(Platform.OS === 'android' ? { channelId: 'teko-notifications' } : {}),
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}
