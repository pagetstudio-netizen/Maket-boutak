import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const PICKER_REQUEST_KEY = 'teko-image-picker-request-v1';

export async function saveImagePickerRequest(request) {
  if (Platform.OS !== 'android') return;
  try {
    await SecureStore.setItemAsync(PICKER_REQUEST_KEY, JSON.stringify({
      screen: request.screen,
      params: request.params || {},
      field: request.field || null,
      savedAt: Date.now(),
    }));
  } catch {
    // The picker must still open when recovery metadata cannot be stored.
  }
}

export async function readImagePickerRequest() {
  if (Platform.OS !== 'android') return null;
  try {
    const value = await SecureStore.getItemAsync(PICKER_REQUEST_KEY);
    if (!value) return null;
    const request = JSON.parse(value);
    return typeof request?.screen === 'string' ? request : null;
  } catch {
    return null;
  }
}

export async function clearImagePickerRequest() {
  if (Platform.OS !== 'android') return;
  try {
    await SecureStore.deleteItemAsync(PICKER_REQUEST_KEY);
  } catch {
    // A stale request is overwritten the next time the picker opens.
  }
}
