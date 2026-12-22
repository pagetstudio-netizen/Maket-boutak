'use strict';

const ADMIN_PROXY_PREFIX = '/api/admin-proxy';

function mapAdminProxyRoute(route) {
  const pathname = String(route || '');
  if (!pathname.startsWith(`${ADMIN_PROXY_PREFIX}/`)) return pathname;

  const suffix = pathname.slice(ADMIN_PROXY_PREFIX.length);
  if (suffix === '/kyc' || suffix.startsWith('/kyc/')) {
    return `/v1/admin/seller-kyc${suffix.slice('/kyc'.length)}`;
  }
  return `/v1/admin${suffix}`;
}

module.exports = { mapAdminProxyRoute };
