import Constants from 'expo-constants';
import { Platform } from 'react-native';

function getBaseUrl() {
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
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const headers = { ...(init?.headers || {}) };
    if (init?.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${trackingApiBase}${path}`, {
      ...init,
      signal: controller.signal,
      headers,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Tracking request failed');
    return data;
  } finally {
    clearTimeout(timeout);
  }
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
