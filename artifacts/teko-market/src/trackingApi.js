import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { tekoApi } from './tekoApi';

function getBaseUrl() {
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL || Constants.expoConfig?.extra?.apiBaseUrl;
  if (apiBaseUrl) return apiBaseUrl.replace(/\/$/, '');
  const configured = Constants.expoConfig?.extra?.trackingApiUrl;
  if (configured) return configured.replace(/\/$/, '');

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:3001`;
  }

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) return `http://${hostUri.replace(/:\d+$/, '')}:3001`;
  return '';
}

export const trackingApiBase = getBaseUrl();

async function request(path, init) {
  if (!trackingApiBase) throw new Error('Tracking server URL is not configured');
  return tekoApi(path, { ...init, timeoutMs: 8000 });
}

export function createTrackingSession({ orderId, address, destination }) {
  return request('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ orderId, address, destination }),
  });
}

export function getTrackingSession(customerToken) {
  return request(`/api/sessions/${encodeURIComponent(customerToken)}`);
}

export function sendCourierLocation(courierToken, location) {
  return request(`/api/courier/${encodeURIComponent(courierToken)}/location`, {
    method: 'POST',
    body: JSON.stringify({
      latitude: location.coords?.latitude ?? location.latitude,
      longitude: location.coords?.longitude ?? location.longitude,
      accuracy: location.coords?.accuracy ?? location.accuracy,
    }),
  });
}

export function stopCourierLocation(courierToken) {
  return request(`/api/courier/${encodeURIComponent(courierToken)}/stop`, {
    method: 'POST',
    body: '{}',
  });
}
