'use strict';

const CUSTOM_ADMIN_SECTIONS = [
  { key: 'dashboard', label: 'Vue d’ensemble', canManage: true },
  { key: 'notifications', label: 'Notifications', canManage: true },
  { key: 'users', label: 'Comptes', canManage: true },
  { key: 'shops', label: 'Boutiques', canManage: true },
  { key: 'products', label: 'Produits', canManage: true },
  { key: 'promotions', label: 'Bannières et promotions', canManage: true },
  { key: 'seller_ads', label: 'Publicité vendeurs', canManage: true },
  { key: 'orders', label: 'Commandes', canManage: true },
  { key: 'finance', label: 'Finance', canManage: true },
  { key: 'refunds', label: 'Remboursements', canManage: true },
  { key: 'withdrawals', label: 'Retraits', canManage: true },
  { key: 'referral_wallets', label: 'Wallets parrainage', canManage: true },
  { key: 'payments', label: 'Pays et opérateurs', canManage: true },
  { key: 'payment_providers', label: 'Prestataires de paiement', canManage: true },
  { key: 'security', label: 'Sécurité et appareils', canManage: true },
  { key: 'sharing', label: 'Partage et liens', canManage: true },
  { key: 'versions', label: 'Gestion des versions', canManage: true },
  { key: 'visual_identity', label: 'Identité visuelle', canManage: true },
  { key: 'platform_controls', label: 'Contrôle de la plateforme', canManage: true },
  { key: 'support_settings', label: 'Service client', canManage: true },
  { key: 'referral_settings', label: 'Parrainage et récompenses', canManage: true },
  { key: 'reports', label: 'Signalements', canManage: true },
  { key: 'kyc', label: 'Vérifications KYC', canManage: true },
  { key: 'certifications', label: 'Certifications', canManage: true },
  { key: 'activity', label: 'Journal d’audit', canManage: false },
];

const CUSTOM_ADMIN_PERMISSION_KEYS = new Set([
  'admin.read',
  ...CUSTOM_ADMIN_SECTIONS.flatMap(({ key, canManage }) => [
    `${key}.read`,
    ...(canManage ? [`${key}.manage`] : []),
  ]),
]);

const ADMIN_ROUTE_SECTIONS = [
  ['/v1/admin/admins', null],
  ['/v1/admin/auth', 'admin'],
  ['/v1/admin/dashboard', 'dashboard'],
  ['/v1/admin/notifications', 'notifications'],
  ['/v1/admin/users', 'users'],
  ['/v1/admin/user-referrals', 'finance'],
  ['/v1/admin/shops', 'shops'],
  ['/v1/admin/products', 'products'],
  ['/v1/admin/orders', 'orders'],
  ['/v1/admin/codes', 'shops'],
  ['/v1/admin/refunds', 'refunds'],
  ['/v1/admin/transactions', 'finance'],
  ['/v1/admin/finance', 'finance'],
  ['/v1/admin/withdrawals', 'withdrawals'],
  ['/v1/admin/referral-wallets', 'referral_wallets'],
  ['/v1/admin/payments', 'payments'],
  ['/v1/admin/payment-providers', 'payment_providers'],
  ['/v1/admin/seller-ads', 'seller_ads'],
  ['/v1/admin/ads', 'seller_ads'],
  ['/v1/admin/security', 'security'],
  ['/v1/admin/reports', 'reports'],
  ['/v1/admin/negotiations', 'reports'],
  ['/v1/admin/kyc', 'kyc'],
  ['/v1/admin/seller-kyc', 'kyc'],
  ['/v1/admin/certifications', 'certifications'],
  ['/v1/admin/audit', 'activity'],
  ['/v1/admin/home-banners', 'promotions'],
  ['/v1/admin/app-updates', 'versions'],
  ['/v1/admin/visual-identity', 'visual_identity'],
  ['/v1/admin/platform-controls', 'platform_controls'],
  ['/v1/admin/support/contact', 'support_settings'],
  ['/v1/admin/referral-config', 'referral_settings'],
  ['/v1/admin/loyalty/wheel', 'referral_settings'],
  ['/v1/admin/share', 'sharing'],
];

function normalizeCustomAdminPermissions(value) {
  if (!Array.isArray(value) || value.length > 100) return null;
  const permissions = new Set(['admin.read']);
  for (const item of value) {
    if (typeof item !== 'string' || !CUSTOM_ADMIN_PERMISSION_KEYS.has(item)) return null;
    permissions.add(item);
  }

  for (const { key, canManage } of CUSTOM_ADMIN_SECTIONS) {
    if (canManage && permissions.has(`${key}.manage`)) permissions.add(`${key}.read`);
  }

  return permissions.size > 1 ? [...permissions].sort() : null;
}

function customAdminPermissionForRoute(route, method, requiredPermission = '') {
  const pathname = String(route || '').split('?')[0].replace(/\/+$/, '') || '/';
  const referralWalletAction = /^\/v1\/admin\/users\/[A-Za-z0-9_-]{1,100}\/referral-wallet$/.test(pathname);
  const financeDashboardAction = [
    '/v1/admin/dashboard/commission-settings',
    '/v1/admin/dashboard/reset',
  ].includes(pathname);
  const section = referralWalletAction
    ? ['/v1/admin/users/:id/referral-wallet', 'referral_wallets']
    : financeDashboardAction
      ? ['/v1/admin/dashboard', 'finance']
    : ADMIN_ROUTE_SECTIONS.find(([prefix]) => (
      pathname === prefix || pathname.startsWith(`${prefix}/`)
    ));
  if (!section || !section[1]) return null;

  const [, key] = section;
  if (key === 'admin') return 'admin.read';
  const verb = String(method || '').toUpperCase();
  const requestedPermission = String(requiredPermission || '');
  const sensitiveKycFileRead = key === 'kyc'
    && pathname.includes('/files/')
    && requestedPermission === 'kyc.manage';
  const sensitiveKycDetailRead = key === 'kyc'
    && /^\/v1\/admin\/seller-kyc\/[A-Za-z0-9_-]{1,100}$/.test(pathname)
    && requestedPermission === 'kyc.manage';
  const permissionMode = sensitiveKycFileRead || sensitiveKycDetailRead || !['GET', 'HEAD'].includes(verb) ? 'manage' : 'read';
  const permission = `${key}.${permissionMode}`;
  return CUSTOM_ADMIN_PERMISSION_KEYS.has(permission) ? permission : null;
}

function hasCustomAdminPermission(permissions, permission) {
  return Array.isArray(permissions) && permissions.includes(permission);
}

module.exports = {
  CUSTOM_ADMIN_PERMISSION_KEYS,
  CUSTOM_ADMIN_SECTIONS,
  customAdminPermissionForRoute,
  hasCustomAdminPermission,
  normalizeCustomAdminPermissions,
};
