import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

const locationSkipWebStorageKey = 'teko-location-continue-without-v1';
const locationSkipMarkerFile = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}teko-location-continue-without-v1`
  : null;

export async function hasContinuedWithoutLocation() {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(locationSkipWebStorageKey) === 'true';
    } catch {
      return false;
    }
  }

  if (!locationSkipMarkerFile) return false;
  try {
    return (await FileSystem.getInfoAsync(locationSkipMarkerFile)).exists;
  } catch {
    return false;
  }
}

export async function markContinuedWithoutLocation() {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(locationSkipWebStorageKey, 'true');
      return true;
    } catch {
      return false;
    }
  }

  if (!locationSkipMarkerFile) return false;
  try {
    await FileSystem.writeAsStringAsync(locationSkipMarkerFile, 'continued');
    return true;
  } catch {
    return false;
  }
}
