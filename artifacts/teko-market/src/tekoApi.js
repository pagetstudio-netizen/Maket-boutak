import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { getDeviceRequestHeaders } from './deviceSecurity.mjs';

const TOKEN_KEY = 'teko_api_session';
const API_BASE_URL = String(Constants.expoConfig?.extra?.apiBaseUrl || '').replace(/\/$/, '');
let tokenCache;

export class TekoApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.name = 'TekoApiError';
    this.code = code || 'API_ERROR';
    this.status = status || 500;
  }
}

export function isApiConfigured() {
  return Boolean(API_BASE_URL);
}

async function readSessionToken() {
  if (tokenCache !== undefined) return tokenCache;
  if (Platform.OS === 'web') {
    tokenCache = typeof window !== 'undefined' ? window.sessionStorage.getItem(TOKEN_KEY) : null;
    return tokenCache;
  }
  tokenCache = await SecureStore.getItemAsync(TOKEN_KEY);
  return tokenCache;
}

export async function setApiSessionToken(token) {
  tokenCache = String(token || '') || null;
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      if (tokenCache) window.sessionStorage.setItem(TOKEN_KEY, tokenCache);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    }
    return;
  }
  if (tokenCache) await SecureStore.setItemAsync(TOKEN_KEY, tokenCache);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function clearApiSessionToken() {
  await setApiSessionToken(null);
}

export async function tekoApi(path, options = {}) {
  if (!API_BASE_URL) throw new TekoApiError('API base URL is not configured.', 'API_NOT_CONFIGURED', 503);
  const { auth, timeoutMs = 12_000, ...fetchOptions } = options;
  const deviceHeaders = await getDeviceRequestHeaders().catch(() => ({}));
  const headers = { Accept: 'application/json', ...deviceHeaders, ...(fetchOptions.headers || {}) };
  const token = auth === false ? null : await readSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (fetchOptions.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
      body: fetchOptions.body === undefined || typeof fetchOptions.body === 'string' ? fetchOptions.body : JSON.stringify(fetchOptions.body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw new TekoApiError('The API request timed out.', 'API_TIMEOUT', 408);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new TekoApiError(data.message || data.error || 'The API request failed.', data.error, response.status);
  }
  return data;
}

export async function tekoApiUpload(path, fileUri, { mimeType, timeoutMs = 90_000, maxBytes = 5 * 1024 * 1024 } = {}) {
  if (!API_BASE_URL) throw new TekoApiError('API base URL is not configured.', 'API_NOT_CONFIGURED', 503);
  const token = await readSessionToken();
  if (!token) throw new TekoApiError('Sign in to continue.', 'AUTH_REQUIRED', 401);
  const deviceHeaders = await getDeviceRequestHeaders().catch(() => ({}));
  const file = new File(String(fileUri || ''));
  if (!file.exists) throw new TekoApiError('The selected image is no longer available.', 'UPLOAD_FILE_NOT_FOUND', 400);
  if (file.size > maxBytes) throw new TekoApiError('The image is larger than the allowed size.', 'MEDIA_FILE_TOO_LARGE', 413);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await expoFetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...deviceHeaders,
        'Content-Type': mimeType || file.type || 'application/octet-stream',
      },
      body: file,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw new TekoApiError('The image upload timed out.', 'API_TIMEOUT', 408);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new TekoApiError(data.message || data.error || 'The image could not be uploaded.', data.error, response.status);
  }
  return data;
}
