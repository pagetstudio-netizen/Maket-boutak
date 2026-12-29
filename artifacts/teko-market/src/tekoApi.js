import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { getDeviceRegistrationPayload, getDeviceRequestHeaders } from './deviceSecurity.mjs';

const TOKEN_KEY = 'teko_api_session';
const API_BASE_URL = String(
  process.env.EXPO_PUBLIC_API_BASE_URL || Constants.expoConfig?.extra?.apiBaseUrl || '',
).replace(/\/$/, '');
const CLIENT_RENDER_SCREENS = new Set(['native-action', 'referral-wallet', 'loyalty-wheel']);
let tokenCache;

export class TekoApiError extends Error {
  constructor(message, code, status, retryAfterSeconds = null) {
    super(message);
    this.name = 'TekoApiError';
    this.code = code || 'API_ERROR';
    this.status = status || 500;
    const retryAfter = Number(retryAfterSeconds);
    this.retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.ceil(retryAfter)
      : null;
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

async function reportClientApiError(path, method, error) {
  const safePath = String(path || '').split(/[?#]/, 1)[0];
  const safeMethod = String(method || 'GET').toUpperCase();
  if (
    !API_BASE_URL
    || safePath === '/v1/client-errors'
    || (safePath === '/v1/auth/me' && safeMethod === 'GET' && Number(error?.status) === 401)
  ) return;
  if (Number(error?.status) >= 500 || error?.code === 'INVALID_CREDENTIALS') return;

  const device = await getDeviceRegistrationPayload().catch(() => null);
  const deviceHeaders = await getDeviceRequestHeaders().catch(() => ({}));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_500);
  try {
    await fetch(`${API_BASE_URL}/v1/client-errors`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...deviceHeaders },
      body: JSON.stringify({
        failedPath: safePath,
        failedMethod: safeMethod,
        status: Number(error?.status) || 0,
        errorCode: String(error?.code || 'NETWORK_ERROR'),
        errorName: String(error?.name || 'Error'),
        technicalMessage: String(error?.message || 'Request failed.'),
        clientStack: String(error?.stack || ''),
        platform: Platform.OS,
        appVersion: device?.appVersion || Constants.expoConfig?.version || null,
        appBuild: device?.appBuild || null,
      }),
      signal: controller.signal,
    });
  } catch {
    // Error reporting is best-effort; never replace the original action result.
  } finally {
    clearTimeout(timeout);
  }
}

function renderErrorFingerprint(error, componentStack, screen) {
  const value = `${screen}\n${String(error?.name || 'Error')}\n${String(componentStack || '')}`;
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return `APP_RENDER_${(hash >>> 0).toString(16)}`;
}

export function reportClientRenderError(error, componentStack, screen = 'native-action') {
  if (!API_BASE_URL) return;
  const safeScreen = CLIENT_RENDER_SCREENS.has(screen) ? screen : 'native-action';

  void (async () => {
    const device = await getDeviceRegistrationPayload().catch(() => null);
    const deviceHeaders = await getDeviceRequestHeaders().catch(() => ({}));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3_500);

    try {
      await fetch(`${API_BASE_URL}/v1/client-errors`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...deviceHeaders,
        },
        body: JSON.stringify({
          failedPath: `/v1/mobile/${safeScreen}`,
          failedMethod: 'POST',
          status: 0,
          errorCode: renderErrorFingerprint(error, componentStack, safeScreen),
          errorName: String(error?.name || 'Error').slice(0, 100),
          technicalMessage: String(error?.message || 'A rendering error occurred.').slice(0, 1_200),
          clientStack: String(componentStack || '').slice(0, 4_000),
          platform: Platform.OS,
          appVersion: device?.appVersion || Constants.expoConfig?.version || null,
          appBuild: device?.appBuild || null,
        }),
        signal: controller.signal,
      });
    } catch {
      // Crash reporting is best-effort and must not replace the recovery screen.
    } finally {
      clearTimeout(timeout);
    }
  })();
}

export function reportClientActionError(action, error) {
  if (error instanceof TekoApiError) return;
  const safeAction = new Set(['share', 'export', 'native-action']).has(String(action)) ? String(action) : 'native-action';
  void reportClientApiError(`/v1/mobile/${safeAction}`, 'POST', error);
}

export function reportDeliveryAddressSaveMismatch(requestedCount, savedCount, usedProfileRefresh = false) {
  const expectedCount = Number.isInteger(requestedCount) ? requestedCount : 0;
  const returnedCount = Number.isInteger(savedCount) ? savedCount : null;
  const responseLabel = usedProfileRefresh
    ? 'The authenticated profile reread'
    : 'The profile update response';
  const error = new TekoApiError(
    returnedCount === null
      ? `${responseLabel} contained no delivery-address list; ${expectedCount} addresses were requested.`
      : `${responseLabel} contained ${returnedCount} delivery addresses; ${expectedCount} were requested.`,
    'DELIVERY_ADDRESS_PERSISTENCE_MISMATCH',
    200,
  );
  void reportClientApiError('/v1/me', 'PATCH', error);
}

export async function tekoApi(path, options = {}) {
  if (!API_BASE_URL) throw new TekoApiError('API base URL is not configured.', 'API_NOT_CONFIGURED', 503);
  const { auth, timeoutMs = 12_000, signal: externalSignal, ...fetchOptions } = options;
  if (externalSignal?.aborted) throw new TekoApiError('The request was cancelled.', 'REQUEST_CANCELLED', 0);
  const deviceHeaders = await getDeviceRequestHeaders().catch(() => ({}));
  const headers = { Accept: 'application/json', ...deviceHeaders, ...(fetchOptions.headers || {}) };
  const token = auth === false ? null : await readSessionToken();
  if (externalSignal?.aborted) throw new TekoApiError('The request was cancelled.', 'REQUEST_CANCELLED', 0);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (fetchOptions.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  externalSignal?.addEventListener?.('abort', abortFromCaller, { once: true });
  if (externalSignal?.aborted) controller.abort();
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
    if (externalSignal?.aborted) {
      throw new TekoApiError('The request was cancelled.', 'REQUEST_CANCELLED', 0);
    }
    if (error?.name === 'AbortError') {
      const timeoutError = new TekoApiError('The API request timed out.', 'API_TIMEOUT', 408);
      void reportClientApiError(path, fetchOptions.method, timeoutError);
      throw timeoutError;
    }
    void reportClientApiError(path, fetchOptions.method, error);
    throw error;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener?.('abort', abortFromCaller);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const retryAfterSeconds = Number(response.headers?.get?.('Retry-After'));
    const apiError = new TekoApiError(
      data.message || data.error || 'The API request failed.',
      data.error,
      response.status,
      retryAfterSeconds,
    );
    void reportClientApiError(path, fetchOptions.method, apiError);
    throw apiError;
  }
  return data;
}

export async function tekoApiUpload(path, fileUri, {
  mimeType,
  timeoutMs = 90_000,
  maxBytes = 5 * 1024 * 1024,
  signal: externalSignal,
} = {}) {
  if (!API_BASE_URL) throw new TekoApiError('API base URL is not configured.', 'API_NOT_CONFIGURED', 503);
  if (externalSignal?.aborted) throw new TekoApiError('The request was cancelled.', 'REQUEST_CANCELLED', 0);
  const token = await readSessionToken();
  if (!token) throw new TekoApiError('Sign in to continue.', 'AUTH_REQUIRED', 401);
  const deviceHeaders = await getDeviceRequestHeaders().catch(() => ({}));
  if (externalSignal?.aborted) throw new TekoApiError('The request was cancelled.', 'REQUEST_CANCELLED', 0);
  const file = new File(String(fileUri || ''));
  if (!file.exists) throw new TekoApiError('The selected image is no longer available.', 'UPLOAD_FILE_NOT_FOUND', 400);
  if (file.size > maxBytes) throw new TekoApiError('The image is larger than the allowed size.', 'MEDIA_FILE_TOO_LARGE', 413);
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  externalSignal?.addEventListener?.('abort', abortFromCaller, { once: true });
  if (externalSignal?.aborted) controller.abort();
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
    if (externalSignal?.aborted) {
      throw new TekoApiError('The request was cancelled.', 'REQUEST_CANCELLED', 0);
    }
    if (error?.name === 'AbortError') {
      const timeoutError = new TekoApiError('The image upload timed out.', 'API_TIMEOUT', 408);
      void reportClientApiError(path, 'POST', timeoutError);
      throw timeoutError;
    }
    void reportClientApiError(path, 'POST', error);
    throw error;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener?.('abort', abortFromCaller);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const retryAfterSeconds = Number(response.headers?.get?.('Retry-After'));
    const apiError = new TekoApiError(
      data.message || data.error || 'The image could not be uploaded.',
      data.error,
      response.status,
      retryAfterSeconds,
    );
    void reportClientApiError(path, 'POST', apiError);
    throw apiError;
  }
  return data;
}
