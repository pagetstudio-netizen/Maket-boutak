const path = require('node:path');

const ADMIN_ASSET_PREFIX = '/__teko-admin-assets__/';
const ADMIN_BUILD_DIR = path.join(__dirname, '.teko-admin-build');
const ADMIN_ROUTE_SUFFIXES = new Set([
  '/',
  '/login',
  '/notifications',
  '/users',
  '/shops',
  '/products',
  '/orders',
  '/finance',
  '/transactions',
  '/refunds',
  '/withdrawals',
  '/security',
  '/promotions',
  '/visual-identity',
  '/platform-controls',
  '/support-settings',
  '/referral-settings',
  '/versions',
  '/reports',
  '/kyc',
  '/certifications',
  '/activity',
  '/admins',
  '/seller-ads',
  '/sharing',
  '/payments',
  '/referral-wallets',
]);

function normalizePath(value) {
  const pathValue = String(value || '/').replace(/\/+$/, '');
  return pathValue || '/';
}

function getConfiguredAdminPanel(rawValue = process.env.RESPONSABLE_PANEL_URL) {
  const raw = String(rawValue || '').trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      return null;
    }

    const configuredPath = normalizePath(url.pathname);
    if (configuredPath === '/' || configuredPath.toLowerCase() === '/login') return null;
    const loginPath = configuredPath.toLowerCase().endsWith('/login')
      ? configuredPath
      : `${configuredPath === '/' ? '' : configuredPath}/login`;
    const basePath = normalizePath(loginPath.slice(0, -'/login'.length) || '/');

    return {
      origin: url.origin,
      host: url.host.toLowerCase(),
      loginPath,
      basePath,
    };
  } catch {
    return null;
  }
}

function getRequestHost(req) {
  return String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
}

function matchesConfiguredAdminRequest(req, panel, { requireLoginPath = false, requirePanelPath = false } = {}) {
  if (!panel || getRequestHost(req) !== panel.host) return false;
  if (!requireLoginPath && !requirePanelPath) return true;

  const referer = String(req.headers.referer || '');
  if (!referer) return false;

  try {
    const source = new URL(referer);
    if (source.origin !== panel.origin) return false;
    const sourcePath = normalizePath(source.pathname);
    if (requireLoginPath) return sourcePath === panel.loginPath;
    return sourcePath === panel.basePath
      || panel.basePath === '/'
      || sourcePath.startsWith(`${panel.basePath}/`);
  } catch {
    return false;
  }
}

function isAdminPanelPagePath(pathname, panel) {
  if (!panel) return false;
  const currentPath = normalizePath(pathname);
  if (
    panel.basePath !== '/'
    && currentPath !== panel.basePath
    && !currentPath.startsWith(`${panel.basePath}/`)
  ) {
    return false;
  }
  const relativePath = panel.basePath === '/'
    ? currentPath
    : normalizePath(currentPath.slice(panel.basePath.length) || '/');
  return ADMIN_ROUTE_SUFFIXES.has(relativePath);
}

function resolveAdminAssetPath(pathname) {
  if (!String(pathname || '').startsWith(ADMIN_ASSET_PREFIX)) return null;

  let relativePath;
  try {
    relativePath = decodeURIComponent(String(pathname).slice(ADMIN_ASSET_PREFIX.length));
  } catch {
    return null;
  }

  const buildRoot = path.resolve(ADMIN_BUILD_DIR);
  if (relativePath === 'favicon.svg') return path.join(buildRoot, 'favicon.svg');
  if (!relativePath.startsWith('assets/') || relativePath.includes('\0')) return null;
  const filePath = path.resolve(buildRoot, relativePath);
  if (!filePath.startsWith(`${path.join(buildRoot, 'assets')}${path.sep}`)) return null;
  return filePath;
}

module.exports = {
  ADMIN_ASSET_PREFIX,
  ADMIN_BUILD_DIR,
  getConfiguredAdminPanel,
  getRequestHost,
  isAdminPanelPagePath,
  matchesConfiguredAdminRequest,
  normalizePath,
  resolveAdminAssetPath,
};
