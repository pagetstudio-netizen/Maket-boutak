'use strict';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const ALLOWED_PLATFORMS = new Set(['android', 'ios', 'web', 'other']);
const STATIC_ROUTE_SEGMENTS = new Set([
  'auth', 'login', 'register', 'password', 'logout', 'bootstrap', 'orders', 'withdrawals',
  'seller', 'client', 'users', 'shops', 'products', 'payments', 'payment', 'payment-config',
  'home-banners', 'share', 'catalog', 'support', 'contact', 'profile', 'referrals', 'reviews',
  'favorites', 'follows', 'notifications', 'devices', 'kyc', 'codes', 'ads', 'tracking',
  'status', 'cancel', 'receive', 'confirm', 'visibility', 'search', 'upload', 'uploads',
  'media', 'config', 'accounts', 'request', 'history', 'settings', 'withdrawal', 'mobile',
  'export', 'native-action', 'referral-wallet', 'loyalty-wheel',
]);

function sanitizeDiagnosticText(value, maxLength = 1200) {
  return String(value ?? '')
    .replace(/\r/g, '')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .replace(/\b(authorization)\s*[:=]\s*(?:bearer\s+)?(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\b(password|passwd|secret|token|api[_-]?key)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[REDACTED]')
    .replace(/https?:\/\/[^/\s:@]+:[^@\s/]+@/gi, 'https://[REDACTED]@')
    .replace(/\/bot\d{6,}:[A-Za-z0-9_-]{20,}/gi, '/bot[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[JWT]')
    .replace(/([?&](?:token|secret|password|key|email|phone)=)[^&\s]*/gi, '$1[REDACTED]')
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]')
    .replace(/(?<!\w)\+?\d[\d ().-]{6,}\d(?!\w)/g, '[PHONE]')
    .slice(0, maxLength);
}

function normalizeFailurePath(value) {
  const pathname = String(value || '').split(/[?#]/, 1)[0];
  if (!/^\/v1\/[A-Za-z0-9/_%-]{1,180}$/.test(pathname)) return '/unknown';
  const segments = pathname.split('/').filter(Boolean);
  const normalized = segments.slice(0, 2);
  for (let index = 2; index < segments.length; index += 1) {
    const segment = segments[index];
    if (STATIC_ROUTE_SEGMENTS.has(segment.toLowerCase())) {
      normalized.push(segment);
      continue;
    }
    normalized.push(':id');
    const safeAction = segments.slice(index + 1).find((part) => STATIC_ROUTE_SEGMENTS.has(part.toLowerCase()));
    if (safeAction) normalized.push(safeAction);
    break;
  }
  return `/${normalized.join('/')}`.slice(0, 180);
}

function normalizeClientErrorReport(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const failedPath = normalizeFailurePath(source.failedPath);
  const rawMethod = String(source.failedMethod || '').toUpperCase();
  const status = Number(source.status);
  const platform = String(source.platform || '').toLowerCase();
  const errorCode = String(source.errorCode || 'CLIENT_ERROR')
    .replace(/[^A-Za-z0-9_.-]/g, '')
    .slice(0, 100) || 'CLIENT_ERROR';
  const appValue = (value) => String(value || '').replace(/[^A-Za-z0-9.+_-]/g, '').slice(0, 40) || null;

  return {
    category: failedPath.startsWith('/v1/auth/')
      ? 'authentication'
      : /\/(orders|withdrawals|payments?)(\/|$)|payment-config/.test(failedPath)
        ? 'payment'
      : 'api',
    failedPath,
    failedMethod: ALLOWED_METHODS.has(rawMethod) ? rawMethod : 'UNKNOWN',
    status: Number.isInteger(status) && status >= 0 && status <= 599 ? status : 0,
    errorCode,
    errorName: sanitizeDiagnosticText(source.errorName, 100) || 'Error',
    technicalMessage: sanitizeDiagnosticText(source.technicalMessage, 1200),
    clientStack: sanitizeDiagnosticText(source.clientStack, 1600),
    platform: ALLOWED_PLATFORMS.has(platform) ? platform : 'other',
    appVersion: appValue(source.appVersion),
    appBuild: appValue(source.appBuild),
  };
}

function clientErrorDedupeKey(report) {
  return [
    report.category,
    report.failedPath,
    report.failedMethod,
    report.status,
    report.errorCode,
  ].join(':').slice(0, 300);
}

function isShopVisibilityCompatibilityFailure(report) {
  return report?.category === 'api'
    && report.failedPath === '/v1/shops/:id'
    && report.failedMethod === 'PATCH'
    && report.status === 409
    && ['SHOP_REVIEW_REQUIRED', 'SHOP_APPROVAL_REQUIRED'].includes(report.errorCode);
}

module.exports = {
  clientErrorDedupeKey,
  isShopVisibilityCompatibilityFailure,
  normalizeClientErrorReport,
  normalizeFailurePath,
  sanitizeDiagnosticText,
};
