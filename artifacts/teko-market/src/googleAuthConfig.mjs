const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

export function getGoogleNativeRedirectUri(clientId) {
  const value = String(clientId || '').trim();
  if (!value.endsWith(GOOGLE_CLIENT_ID_SUFFIX)) return '';
  const clientIdPrefix = value.slice(0, -GOOGLE_CLIENT_ID_SUFFIX.length);
  if (!clientIdPrefix) return '';
  return `com.googleusercontent.apps.${clientIdPrefix}:/oauthredirect`;
}
