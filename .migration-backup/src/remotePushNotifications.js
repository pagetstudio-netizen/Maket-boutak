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
