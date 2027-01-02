const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} = require('node:crypto');
const {
  normalizeIdempotencyKey,
  fingerprintPayload,
  lockIdempotencyScope,
  assertMatchingFingerprint,
} = require('./teko-idempotency');
const { promisify } = require('node:util');
const { createDatabasePool } = require('./teko-api-db');
const { getR2ObjectStream } = require('./teko-r2-storage');
const {
  ADMIN_ASSET_PREFIX,
  ADMIN_BUILD_DIR,
  getConfiguredAdminPanel,
  getRequestHost,
  isAdminPanelPagePath,
  matchesConfiguredAdminRequest,
  resolveAdminAssetPath,
} = require('./teko-admin-panel');
const {
  adminListOptions,
  createAdminNotification,
  getAdminRequestRoute,
  hasAdminAuditRecord,
  pagedResponse,
  runWithAdminAuditContext,
  setAdminAuditActor,
  setAdminRequestRoute,
  writeAdminAudit,
} = require('./teko-admin-utils');
const { createAdminRouteHandler } = require('./teko-admin-routes');
const { mapAdminProxyRoute } = require('./teko-admin-proxy-paths');
const {
  clearAdminSessionCookie,
  readAdminSessionCookie,
  serializeAdminSessionCookie,
} = require('./teko-admin-session-cookie');
const {
  customAdminPermissionForRoute,
  hasCustomAdminPermission,
  normalizeCustomAdminPermissions,
} = require('./teko-admin-permissions');
const { nextTekoReference } = require('./teko-reference-codes');
const { getTogoPaymentPhonePrefixError } = require('./teko-phone-prefixes');
const { assessRefundPayoutEligibility, refundStatusFromProvider } = require('./teko-refund-state');
const { buildProviderDiagnostics } = require('./teko-provider-diagnostics');
const { listSellerCodes } = require('./teko-seller-codes');
const { activateCertificationSubscription } = require('./teko-certification-subscriptions');
const {
  getPublicShareShop,
  handleShareHttpRequest,
  loadShareConfig,
  recordShareMetric,
} = require('./teko-share');
const { publicSupportContact, readSupportContact } = require('./teko-support-contact');
const { calculateReferralConversion, publicReferralConfig, readReferralConfig } = require('./teko-referral-config');
const { generateUniqueReferralCode } = require('./teko-referral-code');
const { getProductVariant, normalizeProductVariantInventory } = require('./teko-product-variants');
const { validateProductDeliveryAreas } = require('./teko-product-delivery');
const { verifyGoogleIdToken } = require('./teko-google-auth');
const { validateAccountEmail } = require('./teko-account-email');
const {
  sanitizeSellerShopDataPatch,
  sanitizeShopDataForNonAdmin,
  sanitizeStoredShopData,
} = require('./teko-shop-data');
const { applyApiSecurityHeaders } = require('./teko-http-security');
const {
  TurnstileError,
  getPublicTurnstileConfig,
  verifyTurnstile,
} = require('./teko-turnstile');
const { claimNextNotificationPopup, markNotificationRead } = require('./teko-notifications');
const { hidePaymentProviderNames, sanitizeUserNotification } = require('./teko-notification-privacy');
const {
  grantLoyaltySpinForOrder,
  pickWeightedSegment,
  publicLoyaltyWheelConfig,
  readLoyaltyWheelConfig,
} = require('./teko-loyalty-wheel');
const {
  canAccessConversation,
  computeOfferExpiry,
  isOfferActionable,
  isOfferUsableForCheckout,
  normalizeOfferOriginalPrice,
  validateMessageBody,
  validateProposedPrice,
  validateReportPayload,
} = require('./teko-negotiation');
const {
  BLOCKED_CONTACT_MESSAGE,
  computeWarningLevel,
  inspectNegotiationContent,
} = require('./teko-negotiation-moderation');
const {
  CALLBACK_PATH: GOMBO_CALLBACK_PATH,
  checkTransactionStatus: checkGomboTransactionStatus,
  createDeposit: createGomboDeposit,
  createWithdrawal: createGomboWithdrawal,
  getGomboPlusReadiness,
  normalizeCallbackEvent,
  verifyCallbackSignature,
} = require('./teko-gomboplus');
const {
  CALLBACK_PATH: FEEXPAY_CALLBACK_PATH,
  checkPayinStatus: checkFeexPayinStatus,
  checkPayoutStatus: checkFeexPayoutStatus,
  createPayin: createFeexPayin,
  createPayout: createFeexPayout,
  feexPayPhoneNumber,
  getFeexPayReadiness,
  normalizeWebhookEvent: normalizeFeexWebhookEvent,
  verifyWebhookSignature: verifyFeexWebhookSignature,
} = require('./teko-feexpay');
const {
  findPaymentProvider,
  readPaymentProviderConfig,
} = require('./teko-payment-providers');
const { readSellerAdsConfig, resolveSellerAdQuote, normalizeSellerAdTarget } = require('./teko-seller-ads');
const {
  documentNumberFingerprint,
  normalizeKycDateOfBirth,
  parseKycFiles,
  removeKycFiles,
  resolveKycFilePath,
  storeKycFiles,
} = require('./teko-kyc');
const { purgeRejectedKycPhotos } = require('./teko-kyc-retention');
const { notifyKycOperationFailure } = require('./teko-kyc-notifications');
const { recordDuplicateKycDocumentAttempt } = require('./teko-kyc-duplicates');
const {
  attachProductMedia,
  productDataWithMedia,
  purgeExpiredStagedMedia,
  removeProductMediaFiles,
  uploadAppUpdateBanner,
  uploadAppIconAsset,
  uploadHomeBannerImage,
  uploadKycImage,
  uploadSellerPublicImage,
  readSellerProductImagesForAi,
  validateShopLogoAsset,
  validateShopBannerAsset,
  validateProductMediaIds,
} = require('./teko-media');
const {
  dailySellerLimit,
  generateProductContent,
  normalizeProductAiRequest,
  recordSellerAiRequest,
} = require('./teko-ai');
const { hasConfiguredHomeBanners, listHomeBanners } = require('./teko-home-banners');
const {
  publicPlatformControls,
  readPlatformControls,
  serviceUnavailableError,
} = require('./teko-platform-controls');
const {
  assertAmountLimits,
  findPaymentCountry,
  findUsablePaymentOperator,
  normalizePaymentConfig,
  publicPaymentConfig,
  readPaymentConfig,
} = require('./teko-payment-config');
const { sendPushToUser, sendPushToUsers } = require('./teko-api-push');
const {
  FOLLOWED_SHOP_PRODUCT_TITLE,
  FOLLOWED_SHOP_PRODUCT_BODY,
  createFollowedShopProductNotifications,
} = require('./teko-shop-follow-notifications');
const {
  deliverSecurityAlert,
  findActiveIpBlock,
  getClientContext,
  isTogoRequest,
  recordSecurityEvent,
  shouldReportAccessDenied,
} = require('./teko-security');
const { assertRateLimit } = require('./teko-rate-limit');
const { publicDeliveryAddresses, sanitizeSelfProfilePatch } = require('./teko-user-profile');
const {
  canManageOtherDevices,
  legacyDeviceSessionReference,
  recordDeviceActivity,
  recordOrderRiskAssessment,
  touchSessionDevice,
} = require('./teko-device-security');
const {
  currentLocationAlertLabel,
  normalizeCurrentLocation,
  persistCurrentLocation,
} = require('./teko-current-location');
const {
  activateDueIdentitySchedule,
  normalizeClientVisualReport,
  recordIdentityDeviceReport,
} = require('./teko-visual-identity');
const {
  decideUpdate,
  getPublicUpdatePolicy,
  identityFromRequest,
  loadAppUpdateConfig,
  normalizeInstalledIdentity,
  recordAppUpdateStatus,
} = require('./teko-app-updates');
const {
  dispatchTelegramOutbox,
  handleTelegramWebhook,
  hasTelegramDeliveryConfig,
  enqueueTelegramMessage,
  sendDirectSecurityAlert,
  TELEGRAM_WEBHOOK_PATH,
} = require('./teko-telegram');
const { enqueueDailyAdminReport } = require('./teko-daily-report');
const {
  clientErrorDedupeKey,
  normalizeClientErrorReport,
  sanitizeDiagnosticText,
} = require('./teko-diagnostics');

const PORT = Number(process.env.PORT || process.env.TEKO_API_PORT || process.env.TRACKING_API_PORT || 3000);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 1_000_000;
const MAX_KYC_BODY_BYTES = 14 * 1024 * 1024;
const DEFAULT_KYC_APPROVAL_NOTE = 'Votre identité a été vérifiée et approuvée par l’administration TEKO.';
const ORDER_STATUSES = ['Commande reçue', 'En préparation', 'En livraison', 'Livrée'];
const scryptAsync = promisify(scrypt);
const clientErrorAttempts = new Map();
const pool = createDatabasePool();
let cachedAdminPanelHtml;
const ADMIN_ROLE_PERMISSIONS = {
  super_admin: ['*'],
  operations: ['admin.read', 'dashboard.read', 'users.read', 'shops.read', 'shops.manage', 'products.read', 'products.manage', 'orders.read', 'reports.read', 'reports.manage', 'audit.read', 'security.read', 'referral_wallets.manage'],
  finance: ['admin.read', 'dashboard.read', 'orders.read', 'finance.read', 'finance.manage', 'withdrawals.read', 'withdrawals.manage', 'certifications.read', 'certifications.manage', 'audit.read', 'referral_wallets.manage'],
  kyc_reviewer: ['admin.read', 'dashboard.read', 'kyc.read', 'kyc.manage', 'audit.read', 'referral_wallets.manage'],
  auditor: ['admin.read', 'dashboard.read', 'users.read', 'shops.read', 'products.read', 'orders.read', 'finance.read', 'withdrawals.read', 'reports.read', 'kyc.read', 'certifications.read', 'audit.read', 'security.read', 'referral_wallets.manage'],
};

async function reportKycOperationalFailure(error, { userId, operation }) {
  try {
    await notifyKycOperationFailure(pool, { userId, operation, error });
  } catch {
    console.error(JSON.stringify({ code: 'KYC_FAILURE_ALERT_QUEUE_FAILED', operation }));
  }
}

function dispatchPushNotification(userId, { title, body, data = {}, channelId = 'teko-notifications' } = {}) {
  if (!userId || !title) return;
  void sendPushToUser(pool, userId, {
    title: hidePaymentProviderNames(title),
    body: hidePaymentProviderNames(body),
    data,
    channelId,
  })
    .then((delivery) => {
      if (delivery.errors?.length) {
        console.warn(`Push notification had ${delivery.errors.length} rejected token(s).`);
      }
    })
    .catch((error) => {
      console.warn('Push notification request failed:', String(error.message || 'unknown error').slice(0, 200));
    });
}

function dispatchPushNotificationToUsers(userIds, { title, body, data = {}, channelId = 'teko-notifications' } = {}) {
  if (!userIds?.length || !title) return;
  void sendPushToUsers(pool, userIds, {
    title: hidePaymentProviderNames(title),
    body: hidePaymentProviderNames(body),
    data,
    channelId,
  })
    .then((delivery) => {
      if (delivery.errors?.length) {
        console.warn(`Push notification had ${delivery.errors.length} rejected token(s).`);
      }
    })
    .catch((error) => {
      console.warn('Push notification request failed:', String(error.message || 'unknown error').slice(0, 200));
    });
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(JSON.stringify(body));
}

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function sellerWithdrawalResponse(row) {
  const data = row.data || {};
  const providerId = ['gomboplus', 'feexpay'].includes(data.providerId) ? data.providerId : undefined;
  return {
    id: row.id,
    amount: Number(row.amount),
    feeAmount: Number(row.fee_amount),
    feePercent: Number(data.feePercent) || 0,
    payoutAmount: Number(row.payout_amount),
    countryCode: String(data.countryCode || 'TG').toUpperCase(),
    operatorId: row.operator_id_snapshot || data.operatorId || '',
    status: row.status,
    payoutMethod: providerId || 'manual',
    ...(providerId ? { providerId } : {}),
    providerReference: data.providerReference || null,
    providerStatus: data.providerStatus || null,
  };
}

function sellerAdTargetType(row) {
  return row.data?.targetType || (row.product_id ? 'product' : 'shop');
}

function sellerAdResponse(row) {
  return {
    ...(row.data || {}),
    id: row.id,
    targetType: sellerAdTargetType(row),
    shopId: row.shop_id,
    ownerId: row.owner_id,
    productId: row.product_id,
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function allowedOrigins() {
  return new Set(String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean));
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const allowed = allowedOrigins();
  const panel = getConfiguredAdminPanel();
  const sameConfiguredPanel = panel
    && origin === panel.origin
    && getRequestHost(req) === panel.host;
  if (!allowed.has(origin) && !sameConfiguredPanel) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
  return true;
}

async function readJson(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw fail(413, 'BODY_TOO_LARGE', 'Request body is too large.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw fail(400, 'INVALID_JSON', 'A JSON object is required.');
    }
    return value;
  } catch (error) {
    if (error.status) throw error;
    throw fail(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
}

async function readRawBody(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw fail(413, 'BODY_TOO_LARGE', 'Request body is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function sendHtml(res, status, html, { cacheControl = 'no-store', headOnly = false } = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  });
  res.end(headOnly ? undefined : html);
}

function sendGenericAdminNotFound(res) {
  sendHtml(
    res,
    404,
    '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>TEKO</title></head><body><p>Une erreur est survenue.</p></body></html>',
  );
}

function adminAssetContentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return ({
    '.css': 'text/css; charset=utf-8',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
  })[extension] || 'application/octet-stream';
}

async function serveAdminPanelAsset(req, res, pathname, panel) {
  if (!pathname.startsWith(ADMIN_ASSET_PREFIX)) return false;
  if (
    !['GET', 'HEAD'].includes(String(req.method || '').toUpperCase())
    || !matchesConfiguredAdminRequest(req, panel, { requirePanelPath: true })
    || !isTogoRequest(req)
  ) {
    sendJson(res, 404, { error: 'NOT_FOUND' });
    return true;
  }

  const assetPath = resolveAdminAssetPath(pathname);
  if (!assetPath) {
    sendJson(res, 404, { error: 'NOT_FOUND' });
    return true;
  }

  try {
    const content = await fs.promises.readFile(assetPath);
    res.writeHead(200, {
      'Content-Type': adminAssetContentType(assetPath),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    sendJson(res, 404, { error: 'NOT_FOUND' });
  }
  return true;
}

async function serveAdminPanelPage(req, res, url, panel) {
  const isPanelPageRequest = (
    ['GET', 'HEAD'].includes(String(req.method || '').toUpperCase())
    && !url.pathname.startsWith('/api/')
    && !url.pathname.startsWith('/v1/')
    && url.pathname !== '/health'
    && url.pathname !== TELEGRAM_WEBHOOK_PATH
    && matchesConfiguredAdminRequest(req, panel)
    && isAdminPanelPagePath(url.pathname, panel)
  );
  if (!isPanelPageRequest) {
    return false;
  }

  if (!isTogoRequest(req)) {
    sendGenericAdminNotFound(res);
    return true;
  }

  try {
    if (!cachedAdminPanelHtml) {
      cachedAdminPanelHtml = await fs.promises.readFile(path.join(ADMIN_BUILD_DIR, 'index.html'), 'utf8');
    }
    sendHtml(res, 200, cachedAdminPanelHtml, { headOnly: req.method === 'HEAD' });
  } catch {
    sendHtml(
      res,
      503,
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>TEKO</title></head><body><p>Le service est temporairement indisponible.</p></body></html>',
    );
  }
  return true;
}

function matchesConfiguredAdminCredentials(email, password) {
  const expectedEmail = String(process.env.RESPONSABLE_EMAIL || '').trim().toLowerCase();
  const expectedPassword = String(process.env.RESPONSABLE_PASSWORD || '');
  if (!expectedEmail || !expectedPassword) return null;

  const actualEmail = Buffer.from(String(email || '').trim().toLowerCase(), 'utf8');
  const configuredEmail = Buffer.from(expectedEmail, 'utf8');
  const actualPassword = Buffer.from(String(password || ''), 'utf8');
  const configuredPassword = Buffer.from(expectedPassword, 'utf8');
  const emailMatches = actualEmail.length === configuredEmail.length
    && timingSafeEqual(actualEmail, configuredEmail);
  const passwordMatches = actualPassword.length === configuredPassword.length
    && timingSafeEqual(actualPassword, configuredPassword);
  return emailMatches && passwordMatches;
}

function normalizedEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function assertAllowedAccountEmail(email) {
  const validationError = validateAccountEmail(email);
  if (validationError === 'INVALID_EMAIL') {
    throw fail(400, validationError, 'Veuillez utiliser un e-mail valide.');
  }
  if (validationError) {
    throw fail(400, validationError, 'Veuillez utiliser un e-mail valide.');
  }
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.full_name,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    role: row.role,
    provider: row.provider,
    inviteCode: row.invite_code,
    referredBy: row.referred_by,
    profile: row.profile || {},
    deliveryAddresses: publicDeliveryAddresses(row.profile),
    currentLocation: publicCurrentLocation(row),
    kycStatus: row.profile?.kycStatus || 'unverified',
    createdAt: row.created_at,
  };
}

function publicCurrentLocation(row) {
  if (row?.current_location_latitude == null || row?.current_location_longitude == null) return null;
  const latitude = Number(row.current_location_latitude);
  const longitude = Number(row.current_location_longitude);
  if (
    !Number.isFinite(latitude)
    || !Number.isFinite(longitude)
    || latitude < -90
    || latitude > 90
    || longitude < -180
    || longitude > 180
  ) return null;
  return {
    latitude,
    longitude,
    accuracyMeters: row.current_location_accuracy_m == null ? null : Number(row.current_location_accuracy_m),
    city: row.current_location_city || null,
    region: row.current_location_region || null,
    country: row.current_location_country || null,
    consentAt: row.current_location_consent_at || null,
    updatedAt: row.current_location_updated_at || null,
  };
}

function publicAdminUser(row) {
  const permissions = row.admin_custom_permissions ?? row.custom_permissions;
  const hasCustomPolicy = permissions !== null && permissions !== undefined;
  const customPermissions = Array.isArray(permissions) ? permissions : (hasCustomPolicy ? [] : null);
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    role: row.role,
    adminRole: hasCustomPolicy ? 'custom' : row.admin_role,
    adminPermissions: customPermissions,
  };
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${Buffer.from(derived).toString('base64url')}`;
}

async function verifyPassword(password, stored) {
  const [scheme, saltValue, hashValue] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !saltValue || !hashValue) return false;
  const salt = Buffer.from(saltValue, 'base64url');
  const expected = Buffer.from(hashValue, 'base64url');
  const actual = Buffer.from(await scryptAsync(password, salt, expected.length));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function rateLimitAuth(req, accountKey = null, action = 'auth', { includeIp = true } = {}) {
  await assertRateLimit(pool, req, {
    action: `auth:${action}`,
    accountKey,
    includeIp,
    ipLimit: { max: 20, windowMs: 15 * 60_000 },
    identityLimit: { max: 8, windowMs: 15 * 60_000 },
    blockMs: 30_000,
  });
}

function rateLimitClientErrorReport(req) {
  const now = Date.now();
  const context = getClientContext(req);
  const installationId = String(req.headers['x-teko-installation-id'] || '')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 120);
  const key = `${context.ipAddress || 'unknown'}:${installationId || 'web'}`;
  const attempts = (clientErrorAttempts.get(key) || []).filter((timestamp) => now - timestamp < 5 * 60_000);
  attempts.push(now);
  clientErrorAttempts.set(key, attempts);
  if (clientErrorAttempts.size > 5000) {
    for (const [savedKey, savedAttempts] of clientErrorAttempts) {
      if (!savedAttempts.some((timestamp) => now - timestamp < 5 * 60_000)) clientErrorAttempts.delete(savedKey);
    }
    while (clientErrorAttempts.size > 5000) {
      clientErrorAttempts.delete(clientErrorAttempts.keys().next().value);
    }
  }
  if (attempts.length > 25) {
    throw fail(429, 'ERROR_REPORT_RATE_LIMITED', 'Error reporting is temporarily rate limited.');
  }
}

function createSessionToken() {
  return randomBytes(32).toString('base64url');
}

async function persistSession(client, userId, deviceId = null) {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await client.query(
    'INSERT INTO teko_sessions (token_hash, user_id, device_id, expires_at) VALUES ($1, $2, $3, $4)',
    [hashToken(token), userId, deviceId, expiresAt],
  );
  return { token, expiresAt: expiresAt.toISOString() };
}

async function persistAdminSession(client, userId) {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);
  await client.query(
    'INSERT INTO teko_admin_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [hashToken(token), userId, expiresAt],
  );
  return { token, expiresAt: expiresAt.toISOString() };
}

async function authenticatedUser(req) {
  const authorization = String(req.headers.authorization || '');
  const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const hasBearerToken = /^[A-Za-z0-9_-]{32,128}$/.test(bearerToken);
  const adminCookieToken = readAdminSessionCookie(req.headers.cookie);
  const requestPath = String(req.url || '').split('?')[0];
  const isAdminSession = requestPath === '/v1/admin' || requestPath.startsWith('/v1/admin/')
    || (!hasBearerToken && Boolean(adminCookieToken));
  const token = hasBearerToken ? bearerToken : adminCookieToken;
  if (!token || token.length < 32 || token.length > 128) return null;
  const userSessionQuery = `SELECT u.*, s.token_hash, 'user'::text AS session_scope,
               NULL::text AS admin_role, NULL::jsonb AS admin_custom_permissions,
               s.expires_at AS session_expires_at,
               s.device_id AS session_device_id,
               s.created_at AS session_created_at,
               s.last_seen_at AS session_last_seen_at
          FROM teko_sessions s
          JOIN teko_users u ON u.id = s.user_id
         WHERE s.token_hash = $1
           AND s.expires_at > now()
           AND u.disabled_at IS NULL
         LIMIT 1`;
  const adminSessionQuery = `SELECT u.*, s.token_hash, 'admin'::text AS session_scope,
               a.admin_role, a.custom_permissions AS admin_custom_permissions,
               s.expires_at AS session_expires_at,
               NULL::text AS session_device_id
          FROM teko_admin_sessions s
          JOIN teko_admin_accounts a ON a.user_id = s.user_id AND a.active = true
          JOIN teko_users u ON u.id = s.user_id
         WHERE s.token_hash = $1
           AND s.expires_at > now()
           AND u.disabled_at IS NULL
           AND u.role = 'Admin'
         LIMIT 1`;
  const result = await pool.query(isAdminSession ? adminSessionQuery : userSessionQuery, [hashToken(token)]);
  const user = result.rows[0] || null;
  if (user?.session_scope === 'user') await touchSessionDevice(pool, req, user);
  return user;
}

async function updateIdentityForRequest(req, user) {
  const requestIdentity = identityFromRequest(req);
  if (requestIdentity) return requestIdentity;
  if (user?.session_scope !== 'user' || !user.session_device_id) return null;
  const result = await pool.query(
    `SELECT installation_id, platform, app_version, app_build
       FROM teko_device_installations
      WHERE id = $1`,
    [user.session_device_id],
  );
  const device = result.rows[0];
  if (!device) return null;
  return normalizeInstalledIdentity({
    installationId: device.installation_id,
    platform: device.platform,
    appVersion: device.app_version,
    appBuild: device.app_build,
  });
}

function ensureAuth(user) {
  if (!user) throw fail(401, 'AUTH_REQUIRED', 'Sign in to continue.');
  if (user.session_scope === 'admin') throw fail(403, 'ADMIN_SESSION_SCOPE', 'Use the administrator console for this session.');
  return user;
}

function ensureSeller(user) {
  ensureAuth(user);
  if (!['Vendeur', 'Admin'].includes(user.role)) throw fail(403, 'SELLER_REQUIRED', 'Seller access is required.');
  return user;
}

function ensureDeviceManagementAccess(user) {
  ensureAuth(user);
  if (!['Client', 'Vendeur'].includes(user.role)) {
    throw fail(403, 'DEVICE_MANAGEMENT_FORBIDDEN', 'Account device management is not available for this role.');
  }
  return user;
}

async function getStagedKycFiles(ownerId, documentType, submittedFiles) {
  if (!['national_id', 'passport', 'voter_card'].includes(documentType)) {
    throw fail(400, 'INVALID_DOCUMENT_TYPE', 'Choose an identity card, passport, or voter card.');
  }
  const expected = documentType === 'passport'
    ? ['documentFront', 'selfieWithDocument']
    : ['documentFront', 'documentBack', 'selfieWithDocument'];
  if (!submittedFiles || typeof submittedFiles !== 'object' || Array.isArray(submittedFiles)) {
    throw fail(400, 'KYC_FILES_REQUIRED', 'Add the required identity images.');
  }
  const submittedKinds = Object.keys(submittedFiles);
  if (
    submittedKinds.length !== expected.length
    || expected.some((kind) => !submittedKinds.includes(kind))
  ) {
    throw fail(400, 'KYC_FILES_REQUIRED', 'Add the required identity images.');
  }
  const ids = expected.map((kind) => String(submittedFiles[kind] || '').trim());
  if (
    ids.some((id) => !/^media-[A-Za-z0-9-]{16,100}$/.test(id))
    || new Set(ids).size !== ids.length
  ) {
    throw fail(400, 'INVALID_KYC_FILE', 'One or more verification photos are invalid.');
  }
  const result = await pool.query(
    `SELECT id, storage_key, mime_type, byte_size, storage_provider, data
       FROM teko_media_assets
      WHERE id = ANY($1::text[])
        AND owner_id = $2
        AND is_private = true
        AND public_url IS NULL
        AND data->>'purpose' = 'seller_kyc_upload'`,
    [ids, ownerId],
  );
  const byId = new Map(result.rows.map((row) => [row.id, row]));
  const files = expected.map((kind, index) => {
    const file = byId.get(ids[index]);
    if (
      !file
      || file.data?.fileKind !== kind
      || !['image/jpeg', 'image/png', 'image/webp'].includes(file.mime_type)
      || Number(file.byte_size) <= 0
    ) {
      throw fail(400, 'INVALID_KYC_FILE', 'One or more verification photos are missing or do not match their document field.');
    }
    return {
      kind,
      storageKey: file.storage_key,
      mimeType: file.mime_type,
      byteSize: Number(file.byte_size),
      storageProvider: file.storage_provider || 'local',
      checksumSha256: file.data?.checksumSha256 || null,
      uploadId: file.id,
    };
  });
  return files;
}

function ensureAdmin(user, permission = 'admin.read') {
  if (!user) throw fail(401, 'AUTH_REQUIRED', 'Sign in to continue.');
  if (user.role !== 'Admin' || user.session_scope !== 'admin' || !user.admin_role) {
    throw fail(403, 'ADMIN_REQUIRED', 'TEKO administrator access is required.');
  }
  if (user.admin_custom_permissions !== null && user.admin_custom_permissions !== undefined) {
    if (!Array.isArray(user.admin_custom_permissions)) {
      throw fail(403, 'ADMIN_PERMISSION_REQUIRED', 'Your administrator role cannot perform this action.');
    }
    const routeContext = getAdminRequestRoute();
    const routePermission = customAdminPermissionForRoute(routeContext.path, routeContext.method, permission);
    if (!routePermission || !hasCustomAdminPermission(user.admin_custom_permissions, routePermission)) {
      throw fail(403, 'ADMIN_PERMISSION_REQUIRED', 'Your administrator role cannot perform this action.');
    }
    return user;
  }
  const permissions = ADMIN_ROLE_PERMISSIONS[user.admin_role] || [];
  if (!permissions.includes('*') && !permissions.includes(permission)) {
    throw fail(403, 'ADMIN_PERMISSION_REQUIRED', 'Your administrator role cannot perform this action.');
  }
  return user;
}

function hasAdminPermission(user, permission) {
  if (!user || user.role !== 'Admin' || user.session_scope !== 'admin' || !user.admin_role) return false;
  if (user.admin_custom_permissions !== null && user.admin_custom_permissions !== undefined) {
    return hasCustomAdminPermission(user.admin_custom_permissions, permission);
  }
  const permissions = ADMIN_ROLE_PERMISSIONS[user.admin_role] || [];
  return permissions.includes('*') || permissions.includes(permission);
}

const handleAdminRoute = createAdminRouteHandler({
  pool,
  ensureAdmin,
  hasAdminPermission,
  readJson,
  fail,
  sendJson,
  hashPassword,
  dispatchPushNotification,
  verifyProviderTransaction,
  checkAdminRefundPayout,
  uploadAppUpdateBanner,
  uploadAppIconAsset,
  uploadHomeBannerImage,
  verifyAdminTurnstile: (token, action) => verifyTurnstile({
    token,
    action,
    expectedHostname: getConfiguredAdminPanel()?.host
      ? new URL(getConfiguredAdminPanel().origin).hostname
      : null,
  }),
});

function asShop(row) {
  const data = sanitizeShopDataForNonAdmin(row.data || {});
  data.cert = row.active_certification === true || row.admin_certified_at != null;
  data.adminCertified = row.admin_certified_at != null;
  data.certificationExpiresAt = row.active_certification_expires_at || null;
  data.kycStatus = row.seller_kyc_status || 'unverified';
  return {
    ...data,
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    status: row.status,
    visibility: row.visibility,
    city: row.city || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getShopWithCertification(db, shopId) {
  const result = await db.query(
    `SELECT s.*, u.profile->>'kycStatus' AS seller_kyc_status,
            (s.admin_certified_at IS NOT NULL OR EXISTS (
               SELECT 1 FROM teko_seller_certification_subscriptions c
                WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
            )) AS active_certification,
            (
              SELECT max(c.expires_at) FROM teko_seller_certification_subscriptions c
               WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
            ) AS active_certification_expires_at
       FROM teko_shops s
       JOIN teko_users u ON u.id = s.owner_id
      WHERE s.id = $1
      LIMIT 1`,
    [shopId],
  );
  return result.rows[0] || null;
}

async function sellerHasApprovedKyc(db, ownerId, profile) {
  if (profile?.kycStatus === 'approved') return true;
  const result = await db.query(
    `SELECT 1 FROM teko_seller_kyc_submissions
      WHERE owner_id = $1 AND status = 'approved' LIMIT 1`,
    [ownerId],
  );
  return result.rowCount > 0;
}

function asProduct(row) {
  return {
    ...(row.data || {}),
    id: row.id,
    shopId: row.shop_id,
    ownerId: row.owner_id,
    name: row.name,
    cat: row.category,
    category: row.category,
    price: Number(row.price),
    stock: row.stock,
    productType: row.product_type,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELLER_PRODUCT_PAGE_DEFAULT = 50;
const SELLER_PRODUCT_PAGE_MAX = 100;

function sellerProductPageOptions(url) {
  const requestedLimit = url.searchParams.get('limit');
  const limit = requestedLimit === null ? SELLER_PRODUCT_PAGE_DEFAULT : Number(requestedLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > SELLER_PRODUCT_PAGE_MAX) {
    throw fail(400, 'INVALID_PRODUCT_PAGE_SIZE', `Product page size must be between 1 and ${SELLER_PRODUCT_PAGE_MAX}.`);
  }

  const cursor = url.searchParams.get('cursor');
  if (!cursor) return { limit, updatedAt: null, id: null };
  if (cursor.length > 512) throw fail(400, 'INVALID_PRODUCT_CURSOR', 'The product page cursor is invalid.');
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      !decoded
      || typeof decoded.updatedAt !== 'string'
      || !Number.isFinite(Date.parse(decoded.updatedAt))
      || typeof decoded.id !== 'string'
      || decoded.id.length < 1
      || decoded.id.length > 100
    ) {
      throw new Error('Invalid product cursor');
    }
    return { limit, updatedAt: new Date(decoded.updatedAt).toISOString(), id: decoded.id };
  } catch {
    throw fail(400, 'INVALID_PRODUCT_CURSOR', 'The product page cursor is invalid.');
  }
}

function sellerProductNextCursor(row) {
  if (!row) return null;
  return Buffer.from(JSON.stringify({
    updatedAt: new Date(row.updated_at).toISOString(),
    id: row.id,
  })).toString('base64url');
}

const SELLER_PRODUCT_LIST_COLUMNS = `
  p.id, p.shop_id, p.owner_id, p.name, p.category, p.price, p.stock,
  p.product_type, p.status, p.created_at, p.updated_at,
  jsonb_strip_nulls(jsonb_build_object(
    'image', COALESCE(NULLIF(p.data->'image', 'null'::jsonb), p.data->'images'->0),
    'icon', p.data->'icon',
    'digitalFile', CASE
      WHEN p.data->'digitalFile'->'name' IS NOT NULL
        THEN jsonb_build_object('name', p.data->'digitalFile'->'name')
      ELSE NULL
    END,
    'oldPrice', p.data->'oldPrice',
    'promoType', p.data->'promoType',
    'promoValue', p.data->'promoValue',
    'promo', p.data->'promo',
    'qty', p.data->'qty'
  )) AS data
`;

function sellerProductPage(result, limit) {
  const hasMore = result.rows.length > limit;
  const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
  return {
    products: rows.map(asProduct),
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? sellerProductNextCursor(rows[rows.length - 1]) : null,
    },
  };
}

function normalizeArea(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .trim();
}

function shopDeliveryFee(shopData, requestedArea) {
  const rates = Array.isArray(shopData?.deliveryRates) ? shopData.deliveryRates : [];
  if (!rates.length) return 0;
  const area = normalizeArea(requestedArea);
  const match = rates.find((rate) => {
    const configured = normalizeArea(rate?.area);
    return configured && area && (area.includes(configured) || configured.includes(area));
  });
  if (!match) return 0;
  const amount = Number(match.amount);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
}

async function getOrderForUser(orderId, user, queryable = pool) {
  const result = await queryable.query(
    `SELECT o.*,
            COALESCE(jsonb_agg(jsonb_build_object(
              'p', oi.item_snapshot || jsonb_build_object('id', oi.product_id, 'shopId', oi.shop_id, 'sellerId', oi.seller_id),
              'q', oi.quantity,
              'unitPrice', oi.unit_price
            ) ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]'::jsonb) AS items,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object('status', h.status, 'reason', h.reason, 'at', h.created_at) ORDER BY h.created_at)
              FROM teko_order_status_history h WHERE h.order_id = o.id
            ), '[]'::jsonb) AS status_history
       FROM teko_orders o
       LEFT JOIN teko_order_items oi ON oi.order_id = o.id
      WHERE o.id = $1
        AND (
          o.buyer_id = $2
          OR $3 = 'Admin'
           OR (
             EXISTS (SELECT 1 FROM teko_order_items own WHERE own.order_id = o.id AND own.seller_id = $2)
             AND (
               COALESCE(o.data->>'providerId', o.data->>'paymentProviderId', 'manual') NOT IN ('gomboplus', 'feexpay')
               OR o.payment_status IN ('paid', 'refunded')
             )
           )
        )
      GROUP BY o.id
      LIMIT 1`,
    [orderId, user.id, user.role],
  );
  return result.rows[0] || null;
}

function maskPaymentPhone(value) {
  const phone = String(value || '');
  if (phone.length < 4) return '****';
  return `${phone.slice(0, 2)}${'*'.repeat(Math.max(1, phone.length - 4))}${phone.slice(-2)}`;
}

async function writeProviderSystemAudit(client, eventType, entityType, entityId, data = {}, actorName = 'Gumbo+') {
  await client.query(
    `INSERT INTO teko_audit_events
       (id, actor_user_id, actor_name_snapshot, event_type, entity_type, entity_id, data)
     VALUES ($1, NULL, $2, $3, $4, $5, $6::jsonb)`,
    [`provider-audit-${randomUUID()}`, actorName, eventType, entityType, String(entityId), JSON.stringify(data)],
  );
}

async function reverseSellerCreditsForRefund(client, { orderId, refundReference, note, actorUserId, actorName, req }) {
  const credits = await client.query(
    `SELECT seller_id, shop_id, amount_xof
       FROM teko_seller_balance_ledger
      WHERE source_type = 'order_credit' AND source_id = $1
      ORDER BY shop_id, seller_id
      FOR UPDATE`,
    [orderId],
  );
  const requestContext = req ? getClientContext(req) : {};
  for (const credit of credits.rows) {
    const creditedAmount = Number(credit.amount_xof);
    if (!Number.isFinite(creditedAmount) || creditedAmount <= 0) continue;
    await client.query('SELECT id FROM teko_shops WHERE id = $1 FOR UPDATE', [credit.shop_id]);
    const balance = await client.query(
      `SELECT COALESCE(sum(amount_xof), 0)::numeric AS amount
         FROM teko_seller_balance_ledger
        WHERE seller_id = $1 AND shop_id = $2`,
      [credit.seller_id, credit.shop_id],
    );
    const balanceBefore = Number(balance.rows[0]?.amount) || 0;
    const balanceAfter = balanceBefore - creditedAmount;
    const inserted = await client.query(
      `INSERT INTO teko_seller_balance_ledger
         (id, seller_id, shop_id, source_type, source_id, amount_xof,
          balance_before_xof, balance_after_xof, reason, actor_user_id,
          actor_name, ip_address, city, country, user_agent, created_at)
       VALUES ($1, $2, $3, 'order_refund', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
       ON CONFLICT (source_type, source_id, seller_id, shop_id) DO NOTHING
       RETURNING id`,
      [
        `balance-${randomUUID()}`, credit.seller_id, credit.shop_id, orderId,
        -creditedAmount, balanceBefore, balanceAfter,
        `Remboursement confirmé (${refundReference}) : ${note}`.slice(0, 500),
        actorUserId || null, actorName || 'Gumbo+',
        requestContext.ipAddress || null, requestContext.city || null,
        requestContext.country || null, requestContext.userAgent || null,
      ],
    );
    if (!inserted.rowCount) continue;
    await enqueueTelegramMessage(
      client,
      'seller.balance.refund',
      [
        '[TEKO] Crédit vendeur annulé après remboursement confirmé',
        `Vendeur : ${credit.seller_id}`,
        `Commande : ${orderId}`,
        `Remboursement : ${refundReference}`,
        `Montant : -${creditedAmount.toLocaleString('fr-FR')} F CFA`,
        `Solde : ${balanceBefore.toLocaleString('fr-FR')} → ${balanceAfter.toLocaleString('fr-FR')} F CFA`,
      ].join('\n'),
      `seller-balance-refund:${credit.seller_id}:${credit.shop_id}:${orderId}`,
    );
  }
}

async function finalizeOrderRefund(client, {
  order,
  refundReference,
  payout,
  providerReference,
  actorUserId = null,
  actorName = 'Gumbo+',
  source = 'provider',
  note = 'Payout confirmé par le prestataire.',
  req = null,
}) {
  if (order.payment_status === 'refunded' || order.refund_status === 'completed') return false;
  const completedAt = new Date().toISOString();
  const nextPayout = {
    ...(payout || {}),
    providerStatus: 'completed',
    providerReference: providerReference || payout?.providerReference || null,
    completedAt,
    lastError: null,
    note: String(note || '').slice(0, 500),
  };
  const nextData = { ...(order.data || {}), refundPayout: nextPayout };
  await client.query(
    `UPDATE teko_orders
        SET payment_status = 'refunded',
            refund_status = 'completed',
            refund_reference = $2,
            provider_refund_reference = NULLIF($3, ''),
            data = $4::jsonb,
            updated_at = now()
      WHERE id = $1`,
    [order.id, refundReference, providerReference || '', JSON.stringify(nextData)],
  );
  await client.query(
    `INSERT INTO teko_payment_events
       (id, order_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
     VALUES ($1, $2, $3, 'refund', $4, 'refunded', $5, NULLIF($6, ''))`,
    [
      `refund-${randomUUID()}`, order.id, actorUserId,
      order.payment_status || 'paid',
      `Payout ${source} confirmé (${refundReference}) · ${note}`.slice(0, 500),
      providerReference || payout?.requestReference || refundReference,
    ],
  );
  await reverseSellerCreditsForRefund(client, {
    orderId: order.id,
    refundReference,
    note,
    actorUserId,
    actorName,
    req,
  });
  if (actorUserId) {
    await writeAdminAudit(client, actorUserId, 'order_refund_payout_completed', 'order', order.id, {
      source,
      refundReference,
      providerId: payout?.providerId || 'manual',
      providerReference: providerReference || null,
      amountXof: Number(order.total),
    });
  } else {
    await writeProviderSystemAudit(client, 'order_refund_payout_completed', 'order', order.id, {
      source,
      refundReference,
      providerId: payout?.providerId || 'gomboplus',
      providerReference: providerReference || null,
      amountXof: Number(order.total),
    }, payout?.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+');
  }
  await createAdminNotification(client, {
    category: 'refund',
    title: 'Remboursement effectué',
      body: `${order.order_reference} · ${Number(order.total).toLocaleString('fr-FR')} F CFA · ${payout?.providerId === 'gomboplus' ? 'Gumbo+' : payout?.providerId === 'feexpay' ? 'FeexPay' : 'virement manuel'}`,
    entityType: 'order',
    entityId: order.id,
    data: {
      orderReference: order.order_reference,
      paymentReference: order.payment_reference,
      refundReference,
      providerId: payout?.providerId || 'manual',
      providerReference: providerReference || null,
      amountXof: Number(order.total),
      refundStatus: 'completed',
    },
  });
  return {
    userId: order.buyer_id,
    title: 'Remboursement effectué',
    body: `Le payout de ${Number(order.total).toLocaleString('fr-FR')} F CFA pour la commande ${order.order_reference} a été confirmé.`,
    data: {
      type: 'buyer_payment_status',
      route: 'Notifications',
      orderId: order.id,
      orderReference: order.order_reference,
      paymentReference: order.payment_reference,
      refundReference,
      paymentStatus: 'refunded',
      refundStatus: 'completed',
      icon: 'card-outline',
    },
  };
}

async function applyGomboRefundStatus(orderId, update, {
  actorUserId = null,
  actorName = null,
  source = 'callback',
  req = null,
  providerId = 'gomboplus',
  providerName = 'Gumbo+',
} = {}) {
  const client = await pool.connect();
  let buyerPush = null;
  let result;
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT id, buyer_id, order_reference, payment_reference, payment_status,
              refund_status, refund_reference, provider_refund_reference, total, data
         FROM teko_orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    if (!current.rowCount) throw fail(404, 'REFUND_NOT_FOUND', 'Refund order was not found.');
    const order = current.rows[0];
    const data = order.data || {};
    const payout = data.refundPayout || {};
    if (
      payout.providerId !== providerId
      || payout.requestReference !== update.transactionReference
    ) {
      throw fail(409, 'REFUND_REFERENCE_MISMATCH', 'This provider transaction does not match the refund request.');
    }
    const previousStatus = String(order.refund_status || 'manual_pending');
    const previousProviderStatus = String(payout.providerStatus || '');
    const terminal = order.payment_status === 'refunded' || previousStatus === 'completed';
    const initiationOutOfOrder = source === 'initiation' && terminal;
    const providerStatus = initiationOutOfOrder
      ? previousProviderStatus
      : update.providerStatus || update.status;
    const nextStatus = terminal
      ? 'completed'
      : refundStatusFromProvider(update.status, update.forcePendingReview);
    const providerCheckAt = new Date().toISOString();
    const nextPayout = {
      ...payout,
      providerStatus,
      providerReference: update.providerReference || payout.providerReference || null,
      providerTransactionId: update.providerTransactionId || payout.providerTransactionId || null,
      checkedAt: providerCheckAt,
      ...(source === 'status_check' ? { lastStatusCheckAt: providerCheckAt } : {}),
      lastError: update.errorMessage || update.failureCode || null,
      failureCode: update.failureCode || null,
      providerDiagnostics: buildProviderDiagnostics(payout.providerDiagnostics, {
        ...update,
        checkedAt: providerCheckAt,
      }),
    };
    if (nextStatus === 'completed' && !terminal) {
      buyerPush = await finalizeOrderRefund(client, {
        order,
        refundReference: payout.requestReference,
        payout: nextPayout,
        providerReference: nextPayout.providerReference,
        actorUserId,
        actorName: actorName || providerName,
        source,
        note: update.errorMessage || `Payout confirmé par ${providerName}.`,
        req,
      });
    } else {
      await client.query(
        `UPDATE teko_orders
            SET refund_status = $2,
                provider_refund_reference = COALESCE(NULLIF($3, ''), provider_refund_reference),
                data = $4::jsonb,
                updated_at = now()
          WHERE id = $1`,
        [
          order.id,
          nextStatus,
          nextPayout.providerReference || '',
          JSON.stringify({ ...data, refundPayout: nextPayout }),
        ],
      );
      const changed = previousStatus !== nextStatus || previousProviderStatus !== providerStatus;
      if (changed) {
        await client.query(
          `INSERT INTO teko_payment_events
             (id, order_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
           VALUES ($1, $2, $3, 'refund_status', $4, $5, $6, NULLIF($7, ''))`,
          [
            `refund-${randomUUID()}`, order.id, actorUserId,
            previousStatus, nextStatus,
             `Payout ${providerName} ${source}: ${update.status}${update.failureCode ? ` · ${update.failureCode}` : ''}`.slice(0, 500),
            nextPayout.providerReference || payout.requestReference,
          ],
        );
        const auditData = {
          source,
          previousStatus,
          nextStatus,
          providerStatus,
          refundReference: payout.requestReference,
          providerReference: nextPayout.providerReference,
          error: nextPayout.lastError,
        };
        if (actorUserId) {
          await writeAdminAudit(client, actorUserId, 'order_refund_payout_checked', 'order', order.id, auditData);
        } else {
          await writeProviderSystemAudit(client, 'order_refund_payout_status_updated', 'order', order.id, auditData, providerName);
        }
        if (nextStatus === 'pending_review') {
          const alert = {
            userId: order.buyer_id,
            title: 'Remboursement en vérification',
            body: `Le payout de la commande ${order.order_reference} nécessite une vérification par TEKO.`,
            data: {
              type: 'buyer_payment_status',
              route: 'Notifications',
              orderId: order.id,
              orderReference: order.order_reference,
              refundReference: payout.requestReference,
              refundStatus: 'pending_review',
            },
          };
          await client.query(
            `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
             VALUES ($1, $2, 'payments', $3, $4, $5::jsonb)`,
            [`notification-${randomUUID()}`, alert.userId, alert.title, alert.body, JSON.stringify(alert.data)],
          );
          buyerPush = alert;
          await createAdminNotification(client, {
            category: 'refund',
            title: 'Payout de remboursement à vérifier',
            body: `${order.order_reference} · ${providerStatus} · aucune nouvelle tentative automatique`,
            entityType: 'order',
            entityId: order.id,
            data: {
              orderReference: order.order_reference,
              paymentReference: order.payment_reference,
              refundReference: payout.requestReference,
              providerId,
              providerReference: nextPayout.providerReference,
              providerStatus,
              refundStatus: nextStatus,
              amountXof: Number(order.total),
            },
          });
        }
      }
    }
    await client.query('COMMIT');
    result = {
      orderId: order.id,
      paymentStatus: nextStatus === 'completed' ? 'refunded' : order.payment_status,
      refundStatus: nextStatus,
      providerId,
      providerStatus,
      refundReference: payout.requestReference,
      providerReference: nextPayout.providerReference,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  if (buyerPush) dispatchPushNotification(buyerPush.userId, buyerPush);
  return result;
}

async function applyGomboPaymentStatus(orderId, update, {
  actorUserId = null,
  source = 'callback',
  providerId = 'gomboplus',
  providerName = 'Gumbo+',
} = {}) {
  const client = await pool.connect();
  let paymentPush = null;
  const sellerOrderPushes = [];
  let result;
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT id, buyer_id, payment_status, payment_reference, provider_payment_reference,
              order_reference, transaction_reference, total, data
         FROM teko_orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    if (!current.rowCount) throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'Payment transaction was not found.');
    const order = current.rows[0];
    const data = order.data || {};
    const requestReference = data.providerRequestReference || data.providerReference;
    if (data.providerId !== providerId || requestReference !== update.transactionReference) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'The provider transaction does not match this TEKO order.');
    }
    const previousStatus = String(order.payment_status || 'pending');
    const previousProviderStatus = String(data.providerStatus || '');
    const initiationOutOfOrder = source === 'initiation' && ['paid', 'failed', 'refunded'].includes(previousStatus);
    const providerStatus = initiationOutOfOrder
      ? previousProviderStatus
      : update.providerStatus || update.status;
    let nextStatus = previousStatus;
    if (!initiationOutOfOrder) {
      if (update.status === 'completed' && previousStatus !== 'refunded') nextStatus = 'paid';
      else if (update.status === 'failed' && !['paid', 'refunded'].includes(previousStatus)) nextStatus = 'failed';
      if (update.status === 'pending' && previousStatus === 'pending') nextStatus = 'pending';
      else if (update.status === 'pending' && source === 'status_check' && previousStatus === 'failed') nextStatus = 'pending';
    }
    const nextData = {
      ...data,
      providerStatus,
      providerReference: update.providerReference || data.providerReference || null,
      providerTransactionId: update.providerTransactionId || data.providerTransactionId || null,
      providerLastCheckedAt: new Date().toISOString(),
      providerError: update.errorMessage || update.failureCode || null,
      providerFailureCode: update.failureCode || null,
      providerDiagnostics: buildProviderDiagnostics(data.providerDiagnostics, {
        ...update,
        checkedAt: new Date().toISOString(),
      }),
    };
    await client.query(
      `UPDATE teko_orders
          SET payment_status = $2,
              provider_payment_reference = COALESCE(NULLIF($3, ''), provider_payment_reference),
              data = $4::jsonb,
              updated_at = now()
        WHERE id = $1`,
      [order.id, nextStatus, update.providerReference || data.providerReference || '', JSON.stringify(nextData)],
    );
    const changed = previousStatus !== nextStatus || previousProviderStatus !== providerStatus;
    if (changed) {
      await client.query(
        `INSERT INTO teko_payment_events
           (id, order_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
         VALUES ($1, $2, $3, 'verification', $4, $5, $6, $7)`,
        [
          `payment-provider-${randomUUID()}`, order.id, actorUserId,
          previousStatus, nextStatus,
          `${providerName} ${source}: ${update.status}${update.failureCode ? ` · ${update.failureCode}` : ''}`.slice(0, 500),
          update.providerReference || update.transactionReference,
        ],
      );
      if (actorUserId) {
        await writeAdminAudit(client, actorUserId, 'payment.provider_status_checked', 'order', order.id, {
          source,
          previousStatus,
          nextStatus,
          providerStatus,
          providerReference: update.providerReference || null,
          providerRequestReference: update.transactionReference,
          providerId,
          providerTransactionId: update.providerTransactionId || null,
        });
      } else {
        await writeProviderSystemAudit(client, 'payment.provider_status_updated', 'order', order.id, {
          source,
          previousStatus,
          nextStatus,
          providerStatus,
          providerReference: update.providerReference || null,
          providerRequestReference: update.transactionReference,
          providerId,
          providerTransactionId: update.providerTransactionId || null,
        }, providerName);
      }
      if (nextStatus !== previousStatus && ['paid', 'failed'].includes(nextStatus)) {
        const title = nextStatus === 'paid' ? 'Paiement confirmé' : 'Paiement non confirmé';
        const body = nextStatus === 'paid'
          ? `Le paiement de la commande ${order.order_reference} a été confirmé par ${providerName}.`
          : `Le paiement de la commande ${order.order_reference} a échoué selon ${providerName}.`;
        const notificationData = {
          type: 'buyer_payment_status',
          route: 'Notifications',
          orderId: order.id,
          orderReference: order.order_reference,
          transactionReference: order.transaction_reference,
          paymentReference: order.payment_reference,
          paymentStatus: nextStatus,
          icon: 'card-outline',
        };
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'payments', $3, $4, $5::jsonb)`,
          [`notification-${randomUUID()}`, order.buyer_id, title, body, JSON.stringify(notificationData)],
        );
        await createAdminNotification(client, {
          category: 'payment',
          title: nextStatus === 'paid' ? 'Paiement prestataire confirmé' : 'Échec du paiement prestataire',
          body: `${order.order_reference} · ${nextStatus} · ${providerName}`,
          entityType: 'order',
          entityId: order.id,
          data: {
            paymentReference: order.payment_reference,
            providerReference: update.providerReference || null,
            providerRequestReference: update.transactionReference,
            providerId,
            providerStatus,
            amountXof: Number(order.total),
          },
        });
        paymentPush = { userId: order.buyer_id, title, body, data: notificationData };
      }
      if (previousStatus !== 'paid' && nextStatus === 'paid') {
        const sellers = await client.query(
          `SELECT DISTINCT oi.seller_id, oi.shop_id, shop.name AS shop_name
             FROM teko_order_items oi
             JOIN teko_shops shop ON shop.id = oi.shop_id
            WHERE oi.order_id = $1
            ORDER BY oi.seller_id, oi.shop_id`,
          [order.id],
        );
        for (const seller of sellers.rows) {
          const title = 'Nouvelle commande';
          const body = `Le paiement de la commande ${order.order_reference} a été confirmé.`;
          const notificationData = {
            type: 'seller_order_received',
            route: 'Vendeur',
            orderId: order.id,
            orderReference: order.order_reference,
            transactionReference: order.transaction_reference,
            paymentReference: order.payment_reference,
            paymentStatus: 'paid',
            shopId: seller.shop_id,
            icon: 'receipt-outline',
          };
          await client.query(
            `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
             VALUES ($1, $2, 'orders', $3, $4, $5::jsonb)`,
            [`notification-${randomUUID()}`, seller.seller_id, title, body, JSON.stringify(notificationData)],
          );
          sellerOrderPushes.push({
            userId: seller.seller_id,
            title,
            body: `${body} · ${seller.shop_name}`,
            data: notificationData,
          });
        }
      }
    }
    await client.query('COMMIT');
    result = { orderId: order.id, paymentStatus: nextStatus, providerStatus, changed };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  if (paymentPush) dispatchPushNotification(paymentPush.userId, paymentPush);
  for (const sellerPush of sellerOrderPushes) {
    dispatchPushNotification(sellerPush.userId, {
      title: sellerPush.title,
      body: sellerPush.body,
      data: sellerPush.data,
    });
  }
  return result;
}

async function applyGomboWithdrawalStatus(withdrawalId, update, {
  actorUserId = null,
  source = 'callback',
  providerId = 'gomboplus',
  providerName = 'Gumbo+',
} = {}) {
  const client = await pool.connect();
  let sellerPush = null;
  let result;
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT id, owner_id, shop_id, payout_amount, status, data
         FROM teko_withdrawals WHERE id = $1 FOR UPDATE`,
      [withdrawalId],
    );
    if (!current.rowCount) throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'Withdrawal transaction was not found.');
    const withdrawal = current.rows[0];
    const data = withdrawal.data || {};
    const requestReference = data.providerRequestReference || data.providerReference;
    if (data.providerId !== providerId || requestReference !== update.transactionReference) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'The provider transaction does not match this TEKO withdrawal.');
    }
    const previousStatus = String(withdrawal.status || 'requested');
    const previousProviderStatus = String(data.providerStatus || '');
    const initiationOutOfOrder = source === 'initiation' && ['completed', 'rejected'].includes(previousStatus);
    const providerStatus = initiationOutOfOrder
      ? previousProviderStatus
      : update.providerStatus || update.status;
    let nextStatus = previousStatus;
    if (!initiationOutOfOrder) {
      if (update.status === 'completed' && previousStatus !== 'rejected') nextStatus = 'completed';
      else if ((update.status === 'failed' || update.forcePendingReview) && !['completed', 'rejected'].includes(previousStatus)) nextStatus = 'pending_review';
      else if (update.status === 'pending' && previousStatus === 'requested') nextStatus = 'processing';
    }
    const nextData = {
      ...data,
      providerStatus,
      providerReference: update.providerReference || data.providerReference || null,
      providerTransactionId: update.providerTransactionId || data.providerTransactionId || null,
      providerLastCheckedAt: new Date().toISOString(),
      providerError: update.errorMessage || update.failureCode || null,
      providerFailureCode: update.failureCode || null,
      providerDiagnostics: buildProviderDiagnostics(data.providerDiagnostics, {
        ...update,
        checkedAt: new Date().toISOString(),
      }),
    };
    await client.query(
      `UPDATE teko_withdrawals
          SET status = $2, data = $3::jsonb, updated_at = now()
        WHERE id = $1`,
      [withdrawal.id, nextStatus, JSON.stringify(nextData)],
    );
    const changed = previousStatus !== nextStatus || previousProviderStatus !== providerStatus;
    if (changed) {
      if (actorUserId) {
        await writeAdminAudit(client, actorUserId, 'withdrawal.provider_status_checked', 'withdrawal', withdrawal.id, {
          source,
          previousStatus,
          nextStatus,
          providerStatus,
          providerReference: update.providerReference || null,
          providerRequestReference: update.transactionReference,
          providerTransactionId: update.providerTransactionId || null,
        });
      } else {
        await writeProviderSystemAudit(
          client,
          previousStatus === 'rejected' && providerStatus === 'completed'
            ? 'withdrawal.provider_status_conflict'
            : 'withdrawal.provider_status_updated',
          'withdrawal',
          withdrawal.id,
          {
            source,
            previousStatus,
            nextStatus,
            providerStatus,
            providerReference: update.providerReference || null,
            providerRequestReference: update.transactionReference,
            providerId,
            providerTransactionId: update.providerTransactionId || null,
          },
          providerName,
        );
      }
      if (nextStatus !== previousStatus) {
        const title = nextStatus === 'completed'
          ? 'Retrait effectué'
          : nextStatus === 'pending_review'
            ? 'Retrait en attente de vérification'
            : 'Retrait en traitement';
        const body = nextStatus === 'completed'
          ? `Votre retrait de ${Number(withdrawal.payout_amount).toLocaleString('fr-FR')} F CFA a été confirmé par ${providerName}.`
          : nextStatus === 'pending_review'
            ? 'Le statut du prestataire est incertain ou en échec. Le montant reste réservé jusqu’à la vérification de l’administrateur.'
            : 'Votre demande de retrait est en cours chez le prestataire.';
        const notificationData = {
          type: 'seller_withdrawal_status',
          route: 'Vendeur',
          withdrawalId: withdrawal.id,
          status: nextStatus,
          providerStatus,
        };
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'withdrawals', $3, $4, $5::jsonb)`,
          [`notification-${randomUUID()}`, withdrawal.owner_id, title, body, JSON.stringify(notificationData)],
        );
        await createAdminNotification(client, {
          category: 'withdrawal',
          title: nextStatus === 'pending_review' ? 'Retrait prestataire à vérifier' : 'Statut du retrait actualisé',
          body: `${withdrawal.id} · ${nextStatus} · ${providerName}`,
          entityType: 'withdrawal',
          entityId: withdrawal.id,
          data: {
            providerReference: update.providerReference || null,
            providerRequestReference: update.transactionReference,
            providerId,
            providerStatus,
            amountXof: Number(withdrawal.payout_amount),
          },
        });
        sellerPush = { userId: withdrawal.owner_id, title, body, data: notificationData };
      }
    }
    await client.query('COMMIT');
    result = { withdrawalId: withdrawal.id, status: nextStatus, providerStatus, changed };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  if (sellerPush) dispatchPushNotification(sellerPush.userId, sellerPush);
  return result;
}

async function providerTransactionRow(id) {
  if (id.startsWith('payment-attempt-')) {
    const attemptId = id.slice('payment-attempt-'.length);
    const result = await pool.query(
      `SELECT a.*, o.order_reference
         FROM teko_payment_attempts a
         LEFT JOIN teko_orders o ON o.id = a.order_id
        WHERE a.id = $1`,
      [attemptId],
    );
    const row = result.rows[0];
    if (!row || !['gomboplus', 'feexpay'].includes(row.data?.providerId)) return null;
    return {
      id,
      type: 'payment',
      sourceType: 'payment_attempt_payin',
      localReference: row.payment_reference,
      relatedReference: row.order_reference || null,
      providerId: row.data.providerId,
      providerReference: row.provider_payment_reference || row.data.providerReference || null,
      providerTransactionId: row.data.providerTransactionId || null,
      providerStatus: row.data.providerStatus || null,
      localStatus: row.payment_status,
      operatorId: row.payment_method || '',
      countryCode: row.data.paymentCountryCode || 'TG',
      amountXof: Number(row.total) || 0,
      maskedPhone: maskPaymentPhone(row.payment_phone),
      lastError: row.data.providerError || null,
      lastErrorCode: row.data.providerFailureCode || row.data.providerDiagnostics?.failureCode || null,
      lastCheckedAt: row.data.providerLastCheckedAt || row.data.providerDiagnostics?.checkedAt || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
  if (id.startsWith('payment-')) {
    const orderId = id.slice('payment-'.length);
    const result = await pool.query(
      `SELECT o.id, o.payment_reference, o.order_reference, o.payment_method, o.payment_phone,
              o.payment_status, o.provider_payment_reference, o.total, o.created_at, o.updated_at, o.data
         FROM teko_orders o WHERE o.id = $1`,
      [orderId],
    );
    const row = result.rows[0];
    if (!row || !['gomboplus', 'feexpay'].includes(row.data?.providerId)) return null;
    return {
      id,
      type: 'payment',
      sourceType: 'order_payin',
      localReference: row.payment_reference || row.id,
      relatedReference: row.order_reference || null,
      providerId: row.data.providerId,
      providerReference: row.data.providerReference || row.provider_payment_reference || null,
      providerTransactionId: row.data.providerTransactionId || null,
      providerStatus: row.data.providerStatus || null,
      localStatus: row.payment_status,
      operatorId: row.payment_method || '',
      countryCode: row.data.paymentCountryCode || 'TG',
      amountXof: Number(row.total) || 0,
      maskedPhone: maskPaymentPhone(row.payment_phone),
      lastError: row.data.providerError || null,
      lastErrorCode: row.data.providerFailureCode || row.data.providerDiagnostics?.failureCode || null,
      lastCheckedAt: row.data.providerLastCheckedAt || row.data.providerDiagnostics?.checkedAt || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
  if (id.startsWith('withdrawal-')) {
    const withdrawalId = id.slice('withdrawal-'.length);
    const result = await pool.query(
      `SELECT w.id, s.name AS shop_name, w.status, w.payout_amount, w.phone_snapshot,
              w.operator_id_snapshot, w.created_at, w.updated_at, w.data
         FROM teko_withdrawals w
         LEFT JOIN teko_shops s ON s.id = w.shop_id
        WHERE w.id = $1`,
      [withdrawalId],
    );
    const row = result.rows[0];
    if (!row || !['gomboplus', 'feexpay'].includes(row.data?.providerId)) return null;
    return {
      id,
      type: 'withdrawal',
      sourceType: 'seller_payout',
      localReference: row.data.transactionReference || row.id,
      relatedReference: row.shop_name || null,
      providerId: row.data.providerId,
      providerReference: row.data.providerReference || null,
      providerTransactionId: row.data.providerTransactionId || null,
      providerStatus: row.data.providerStatus || null,
      localStatus: row.status,
      operatorId: row.operator_id_snapshot || row.data.operatorId || '',
      countryCode: row.data.countryCode || 'TG',
      amountXof: Number(row.payout_amount) || 0,
      maskedPhone: maskPaymentPhone(row.phone_snapshot),
      lastError: row.data.providerError || null,
      lastErrorCode: row.data.providerFailureCode || row.data.providerDiagnostics?.failureCode || null,
      lastCheckedAt: row.data.providerLastCheckedAt || row.data.providerDiagnostics?.checkedAt || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
  return null;
}

async function providerRequestReference(id) {
  if (id.startsWith('payment-attempt-')) {
    const result = await pool.query(
      `SELECT COALESCE(data->>'providerRequestReference', data->>'providerReference', payment_reference) AS reference
         FROM teko_payment_attempts WHERE id = $1`,
      [id.slice('payment-attempt-'.length)],
    );
    return result.rows[0]?.reference || null;
  }
  if (id.startsWith('payment-')) {
    const result = await pool.query(
      `SELECT COALESCE(data->>'providerRequestReference', data->>'providerReference', payment_reference) AS reference
         FROM teko_orders WHERE id = $1`,
      [id.slice('payment-'.length)],
    );
    return result.rows[0]?.reference || null;
  }
  if (id.startsWith('withdrawal-')) {
    const result = await pool.query(
      `SELECT COALESCE(data->>'providerRequestReference', data->>'providerReference') AS reference
         FROM teko_withdrawals WHERE id = $1`,
      [id.slice('withdrawal-'.length)],
    );
    return result.rows[0]?.reference || null;
  }
  return null;
}

async function feexPayInitiationContext(id) {
  if (id.startsWith('payment-attempt-')) {
    const result = await pool.query(
      `SELECT id, payment_method, payment_phone, total, payment_reference, created_at, data
         FROM teko_payment_attempts WHERE id = $1`,
      [id.slice('payment-attempt-'.length)],
    );
    const row = result.rows[0];
    if (!row || row.data?.providerId !== 'feexpay') return null;
    return {
      type: 'payment',
      id: row.id,
      amount: Number(row.total),
      countryCode: row.data.paymentCountryCode || 'TG',
      operatorId: row.payment_method,
      phoneNumber: row.payment_phone,
      localReference: row.data.providerRequestReference || row.payment_reference,
      idempotencyKey: row.data.providerIdempotencyKey,
      callbackInfo: row.data.providerCallbackInfo,
      mode: row.data.providerMode,
      shopId: row.data.providerShopId,
      createdAt: row.created_at,
    };
  }
  if (id.startsWith('payment-')) {
    const result = await pool.query(
      `SELECT id, payment_method, payment_phone, total, payment_reference, created_at, data
         FROM teko_orders WHERE id = $1`,
      [id.slice('payment-'.length)],
    );
    const row = result.rows[0];
    if (!row || row.data?.providerId !== 'feexpay') return null;
    return {
      type: 'payment',
      id: row.id,
      amount: Number(row.total),
      countryCode: row.data.paymentCountryCode || 'TG',
      operatorId: row.payment_method,
      phoneNumber: row.payment_phone,
      localReference: row.data.providerRequestReference || row.payment_reference,
      idempotencyKey: row.data.providerIdempotencyKey,
      callbackInfo: row.data.providerCallbackInfo,
      mode: row.data.providerMode,
      shopId: row.data.providerShopId,
      createdAt: row.created_at,
    };
  }
  if (id.startsWith('withdrawal-')) {
    const result = await pool.query(
      `SELECT id, payout_amount, phone_snapshot, operator_id_snapshot, created_at, data
         FROM teko_withdrawals WHERE id = $1`,
      [id.slice('withdrawal-'.length)],
    );
    const row = result.rows[0];
    if (!row || row.data?.providerId !== 'feexpay') return null;
    return {
      type: 'withdrawal',
      id: row.id,
      amount: Number(row.payout_amount),
      countryCode: row.data.countryCode || 'TG',
      operatorId: row.operator_id_snapshot || row.data.operatorId,
      phoneNumber: row.phone_snapshot,
      localReference: row.data.providerRequestReference,
      idempotencyKey: row.data.providerIdempotencyKey,
      mode: row.data.providerMode,
      shopId: row.data.providerShopId,
      createdAt: row.created_at,
    };
  }
  return null;
}

function assertFeexPayEnvironment(expectedMode, expectedShopId) {
  const current = getFeexPayReadiness();
  const currentShopId = String(process.env.FEEXPAY_SHOP_ID || '').trim();
  if (
    !current.configured
    || !expectedMode
    || current.mode !== expectedMode
    || !expectedShopId
    || currentShopId !== expectedShopId
  ) {
    throw fail(409, 'FEEXPAY_ENVIRONMENT_CHANGED', 'The FeexPay environment or shop has changed since this transaction was created. Verify it in the original FeexPay environment before taking action.');
  }
}

async function verifyProviderTransaction(id, user) {
  const transaction = await providerTransactionRow(id);
  if (!transaction) throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'Provider transaction was not found.');
  const localRequestReference = await providerRequestReference(id);
  if (!localRequestReference) {
    throw fail(400, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'This transaction does not have a provider reference to check.');
  }
  let checked;
  try {
    if (transaction.providerId === 'gomboplus') {
      checked = await checkGomboTransactionStatus(localRequestReference);
      checked = {
        reference: String(checked.content?.reference || '').slice(0, 160) || null,
        amount: Number(checked.content?.amount),
        providerTransactionId: String(checked.content?.id || checked.content?.transaction_id || '').slice(0, 160) || null,
        status: checked.status,
        body: checked.body,
        requestBody: checked.requestBody,
        responseBody: checked.responseBody || checked.body,
        httpStatus: checked.httpStatus,
      };
    } else if (transaction.providerId === 'feexpay') {
      const context = await feexPayInitiationContext(id);
      if (!context) {
        throw fail(409, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'The FeexPay transaction could not be reconciled with its original request.');
      }
      assertFeexPayEnvironment(context.mode, context.shopId);
      if (transaction.providerReference) {
        checked = transaction.type === 'payment'
          ? await checkFeexPayinStatus(transaction.providerReference)
          : await checkFeexPayoutStatus(transaction.providerReference);
      } else {
        if (!context?.idempotencyKey || !context.localReference) {
          throw fail(409, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'FeexPay did not return a reference; this operation cannot be safely replayed.');
        }
        const ageMs = Date.now() - new Date(context.createdAt).getTime();
        if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 47 * 60 * 60 * 1000) {
          throw fail(409, 'PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED', 'The safe FeexPay replay window has expired. Verify this transaction in the FeexPay dashboard before acting.');
        }
        checked = context.type === 'payment'
          ? await createFeexPayin({
            amount: context.amount,
            countryCode: context.countryCode,
            operatorId: context.operatorId,
            phoneNumber: context.phoneNumber,
            callbackInfo: context.callbackInfo,
            idempotencyKey: context.idempotencyKey,
          })
          : await createFeexPayout({
            amount: context.amount,
            countryCode: context.countryCode,
            operatorId: context.operatorId,
            phoneNumber: context.phoneNumber,
            localReference: context.localReference,
            idempotencyKey: context.idempotencyKey,
          });
      }
    } else {
      throw fail(400, 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'This provider does not support status verification.');
    }
  } catch (error) {
    if (['PROVIDER_AMOUNT_MISMATCH', 'PROVIDER_CURRENCY_MISMATCH', 'PROVIDER_REFERENCE_MISMATCH', 'PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED', 'PROVIDER_STATUS_CHECK_UNAVAILABLE', 'FEEXPAY_ENVIRONMENT_CHANGED'].includes(error.code)) {
      throw error;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const isPaymentAttempt = id.startsWith('payment-attempt-');
      const table = transaction.type === 'payment'
        ? isPaymentAttempt ? 'teko_payment_attempts' : 'teko_orders'
        : 'teko_withdrawals';
      const entityId = id.slice(isPaymentAttempt ? 'payment-attempt-'.length : `${transaction.type}-`.length);
      const checkedAt = new Date().toISOString();
      await client.query(
        `UPDATE ${table}
            SET data = COALESCE(data, '{}'::jsonb) || $2::jsonb, updated_at = now()
          WHERE id = $1`,
        [entityId, JSON.stringify({
          providerError: String(error.message || 'Status check failed.').slice(0, 300),
          providerFailureCode: String(error.failureCode || error.code || '').slice(0, 100) || null,
          providerLastCheckedAt: checkedAt,
          providerDiagnostics: buildProviderDiagnostics(null, {
            requestBody: error.requestBody,
            responseBody: error.responseBody,
            httpStatus: error.httpStatus,
            failureCode: error.failureCode || error.code,
            errorMessage: error.message,
            checkedAt,
          }),
        })],
      );
      await client.query('COMMIT');
    } catch (writeError) {
      await client.query('ROLLBACK').catch(() => {});
      throw writeError;
    } finally {
      client.release();
    }
    throw fail(502, 'PROVIDER_STATUS_CHECK_FAILED', `${transaction.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+'} could not confirm the status. The local transaction remains unchanged.`);
  }
  const amount = Number(checked.amount);
  if (Number.isFinite(amount) && amount > 0 && amount !== transaction.amountXof) {
    throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', `${transaction.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+'} returned an amount that does not match the TEKO transaction.`);
  }
  if (
    transaction.providerId === 'feexpay'
    && transaction.providerReference
    && checked.reference !== transaction.providerReference
  ) {
    throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'FeexPay returned a reference that does not match the TEKO transaction.');
  }
  const checkedCurrency = String(checked.body?.currency || checked.body?.currency_code || '').trim().toUpperCase();
  if (transaction.providerId === 'feexpay' && checkedCurrency && checkedCurrency !== 'XOF') {
    throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'FeexPay returned a currency that does not match the TEKO transaction.');
  }
  const update = {
    transactionReference: localRequestReference,
    providerReference: checked.reference || null,
    providerTransactionId: checked.providerTransactionId || null,
    status: checked.status,
    failureCode: String(checked.body?.code || checked.body?.failure_code || '').slice(0, 80) || null,
    errorMessage: String(checked.body?.reason || checked.body?.message || checked.body?.error_message || '').replace(/\s+/g, ' ').slice(0, 300) || null,
    requestBody: checked.requestBody || null,
    responseBody: checked.responseBody || checked.body || null,
    httpStatus: checked.httpStatus || null,
  };
  if (transaction.type === 'payment') {
    const isPaymentAttempt = id.startsWith('payment-attempt-');
    const applyPaymentStatus = isPaymentAttempt ? applyGomboPaymentAttemptStatus : applyGomboPaymentStatus;
    await applyPaymentStatus(id.slice(isPaymentAttempt ? 'payment-attempt-'.length : 'payment-'.length), update, {
      actorUserId: user.id,
      source: 'status_check',
      providerId: transaction.providerId,
      providerName: transaction.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+',
    });
  } else {
    await applyGomboWithdrawalStatus(id.slice('withdrawal-'.length), update, {
      actorUserId: user.id,
      source: 'status_check',
      providerId: transaction.providerId,
      providerName: transaction.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+',
    });
  }
  return {
    transaction: await providerTransactionRow(id),
    checkedAt: new Date().toISOString(),
    message: `${transaction.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+'} a retourné le statut « ${checked.status} ».`,
  };
}

async function processGomboCallback(req) {
  const rawBody = await readRawBody(req, 64_000);
  if (!verifyCallbackSignature(rawBody, req.headers)) {
    throw fail(401, 'INVALID_PROVIDER_SIGNATURE', 'GumboPlus callback signature is invalid or expired.');
  }
  let body;
  try {
    body = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw fail(400, 'INVALID_PROVIDER_CALLBACK', 'GumboPlus callback body must be valid JSON.');
  }
  const event = normalizeCallbackEvent(body);
  if (!Number.isFinite(event.amount) || event.amount <= 0) {
    throw fail(400, 'INVALID_PROVIDER_CALLBACK', 'GumboPlus callback must include the transaction amount.');
  }
  if (event.currency && event.currency !== 'XOF') {
    throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'GumboPlus callback currency does not match TEKO.');
  }
  if (event.type === 'CASHIN') {
    const attemptResult = await pool.query(
      `SELECT id, total, payment_reference, data
         FROM teko_payment_attempts
        WHERE payment_reference = $1
           OR COALESCE(data->>'providerRequestReference', data->>'providerReference') = $1
        LIMIT 1`,
      [event.transactionReference],
    );
    const attempt = attemptResult.rows[0];
    if (attempt) {
      if (
        attempt.data?.providerId !== 'gomboplus'
        || (attempt.data?.providerRequestReference || attempt.data?.providerReference || attempt.payment_reference) !== event.transactionReference
      ) {
        throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'GumboPlus callback does not match a TEKO payment attempt.');
      }
      if (Number(attempt.total) !== event.amount) {
        throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'GumboPlus callback amount does not match the TEKO payment attempt.');
      }
      await applyGomboPaymentAttemptStatus(attempt.id, { ...event, responseBody: body }, { source: 'callback' });
      return { received: true };
    }
    const result = await pool.query(
      `SELECT id, total, data FROM teko_orders
        WHERE payment_reference = $1`,
      [event.transactionReference],
    );
    const order = result.rows[0];
    if (
      !order
      || order.data?.providerId !== 'gomboplus'
      || (order.data?.providerRequestReference || order.data?.providerReference) !== event.transactionReference
    ) {
      throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'GumboPlus callback does not match a TEKO payment.');
    }
    if (Number(order.total) !== event.amount) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'GumboPlus callback amount does not match the TEKO order.');
    }
    await applyGomboPaymentStatus(order.id, { ...event, responseBody: body }, { source: 'callback' });
    return { received: true };
  }
  const result = await pool.query(
    `SELECT id, payout_amount, data FROM teko_withdrawals
      WHERE COALESCE(data->>'providerRequestReference', data->>'providerReference') = $1`,
    [event.transactionReference],
  );
  const withdrawal = result.rows[0];
  if (withdrawal?.data?.providerId === 'gomboplus') {
    if (Number(withdrawal.payout_amount) !== event.amount) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'GumboPlus callback amount does not match the TEKO withdrawal.');
    }
    await applyGomboWithdrawalStatus(withdrawal.id, { ...event, responseBody: body }, { source: 'callback' });
    return { received: true };
  }
  const refundResult = await pool.query(
    `SELECT id, total, data FROM teko_orders
      WHERE data->'refundPayout'->>'requestReference' = $1`,
    [event.transactionReference],
  );
  const refundOrder = refundResult.rows[0];
  if (refundOrder?.data?.refundPayout?.providerId !== 'gomboplus') {
    throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'GumboPlus callback does not match a TEKO withdrawal or refund payout.');
  }
  if (Number(refundOrder.total) !== event.amount) {
    throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'GumboPlus callback amount does not match the TEKO refund.');
  }
  await applyGomboRefundStatus(refundOrder.id, { ...event, responseBody: body }, { source: 'callback' });
  return { received: true };
}

async function processFeexPayCallback(req) {
  const rawBody = await readRawBody(req, 64_000);
  if (!verifyFeexWebhookSignature(rawBody, req.headers)) {
    throw fail(401, 'INVALID_PROVIDER_SIGNATURE', 'FeexPay callback signature is invalid or expired.');
  }
  let body;
  try {
    body = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw fail(400, 'INVALID_PROVIDER_CALLBACK', 'FeexPay callback body must be valid JSON.');
  }
  const event = normalizeFeexWebhookEvent(body, req.headers);
  if (event.currency && event.currency !== 'XOF') {
    throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'FeexPay callback currency does not match TEKO.');
  }
  const callbackInfo = event.callbackInfo && typeof event.callbackInfo === 'object'
    ? event.callbackInfo
    : {};
  const callbackPaymentReference = String(
    callbackInfo.teko_payment_reference
      || callbackInfo.payment_reference
      || (typeof event.callbackInfo === 'string' && event.callbackInfo.startsWith('teko_')
        ? event.callbackInfo.slice('teko_'.length)
        : ''),
  ).trim();
  const callbackOrderId = String(callbackInfo.teko_order_id || callbackInfo.order_id || '').trim();
  const attemptPaymentResult = await pool.query(
    `SELECT id, total, payment_reference, provider_payment_reference, data
       FROM teko_payment_attempts
      WHERE data->>'providerId' = 'feexpay'
        AND (
          provider_payment_reference = $1
          OR data->>'providerReference' = $1
          OR ($2 <> '' AND payment_reference = $2)
          OR ($3 <> '' AND id = $3)
        )
      ORDER BY CASE WHEN provider_payment_reference = $1 OR data->>'providerReference' = $1 THEN 0 ELSE 1 END
      LIMIT 1`,
    [event.reference, callbackPaymentReference, callbackOrderId],
  );
  const attempt = attemptPaymentResult.rows[0];
  if (attempt) {
    if (
      (attempt.provider_payment_reference || attempt.data.providerReference)
      && (attempt.provider_payment_reference || attempt.data.providerReference) !== event.reference
    ) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'FeexPay callback reference does not match the saved TEKO payment attempt.');
    }
    if (Number(attempt.total) !== event.amount) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay callback amount does not match the TEKO payment attempt.');
    }
    assertFeexPayEnvironment(attempt.data.providerMode, attempt.data.providerShopId);
    const checked = await checkFeexPayinStatus(event.reference);
    if (checked.reference !== event.reference || checked.amount !== Number(attempt.total)) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay status does not match the TEKO payment attempt or provider reference.');
    }
    const checkedCurrency = String(checked.body?.currency || checked.body?.currency_code || '').trim().toUpperCase();
    if (checkedCurrency && checkedCurrency !== 'XOF') {
      throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'FeexPay status currency does not match TEKO.');
    }
    await applyGomboPaymentAttemptStatus(attempt.id, {
      transactionReference: attempt.data.providerRequestReference || attempt.payment_reference,
      providerReference: checked.reference,
      providerTransactionId: checked.providerTransactionId,
      status: checked.status,
      providerStatus: checked.status,
      errorMessage: checked.status === 'failed' ? checked.message : null,
      failureCode: String(checked.body?.code || '').slice(0, 80) || null,
      requestBody: checked.requestBody,
      responseBody: checked.responseBody || checked.body,
      httpStatus: checked.httpStatus,
    }, { source: 'callback', providerId: 'feexpay', providerName: 'FeexPay' });
    return { received: true };
  }
  const paymentResult = await pool.query(
    `SELECT id, total, payment_reference, data FROM teko_orders
      WHERE data->>'providerId' = 'feexpay'
        AND (
          data->>'providerReference' = $1
          OR ($2 <> '' AND payment_reference = $2)
          OR ($3 <> '' AND id = $3)
        )
      ORDER BY CASE WHEN data->>'providerReference' = $1 THEN 0 ELSE 1 END
      LIMIT 1`,
    [event.reference, callbackPaymentReference, callbackOrderId],
  );
  const order = paymentResult.rows[0];
  if (order) {
    if (order.data.providerReference && order.data.providerReference !== event.reference) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'FeexPay callback reference does not match the saved TEKO payment.');
    }
    if (Number(order.total) !== event.amount) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay callback amount does not match the TEKO order.');
    }
    assertFeexPayEnvironment(order.data.providerMode, order.data.providerShopId);
    const checked = await checkFeexPayinStatus(event.reference);
    if (checked.reference !== event.reference || checked.amount !== Number(order.total)) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay status does not match the TEKO order or provider reference.');
    }
    const checkedCurrency = String(checked.body?.currency || checked.body?.currency_code || '').trim().toUpperCase();
    if (checkedCurrency && checkedCurrency !== 'XOF') {
      throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'FeexPay status currency does not match TEKO.');
    }
    await applyGomboPaymentStatus(order.id, {
      transactionReference: order.data.providerRequestReference || order.payment_reference,
      providerReference: checked.reference,
      providerTransactionId: checked.providerTransactionId,
      status: checked.status,
      providerStatus: checked.status,
      errorMessage: checked.status === 'failed' ? checked.message : null,
      failureCode: String(checked.body?.code || '').slice(0, 80) || null,
      requestBody: checked.requestBody,
      responseBody: checked.responseBody || checked.body,
      httpStatus: checked.httpStatus,
    }, { source: 'callback', providerId: 'feexpay', providerName: 'FeexPay' });
    return { received: true };
  }
  const withdrawalResult = await pool.query(
    `SELECT id, payout_amount, data FROM teko_withdrawals
      WHERE data->>'providerId' = 'feexpay'
        AND data->>'providerReference' = $1
      LIMIT 1`,
    [event.reference],
  );
  const withdrawal = withdrawalResult.rows[0];
  if (withdrawal) {
    if (Number(withdrawal.payout_amount) !== event.amount) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay callback amount does not match the TEKO withdrawal.');
    }
    assertFeexPayEnvironment(withdrawal.data.providerMode, withdrawal.data.providerShopId);
    const checked = await checkFeexPayoutStatus(event.reference);
    if (checked.reference !== event.reference || checked.amount !== Number(withdrawal.payout_amount)) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay status does not match the TEKO withdrawal or provider reference.');
    }
    const checkedCurrency = String(checked.body?.currency || checked.body?.currency_code || '').trim().toUpperCase();
    if (checkedCurrency && checkedCurrency !== 'XOF') {
      throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'FeexPay status currency does not match TEKO.');
    }
    await applyGomboWithdrawalStatus(withdrawal.id, {
      transactionReference: withdrawal.data.providerRequestReference,
      providerReference: checked.reference,
      providerTransactionId: checked.providerTransactionId,
      status: checked.status,
      providerStatus: checked.status,
      errorMessage: checked.status === 'failed' ? checked.message : null,
      failureCode: String(checked.body?.code || '').slice(0, 80) || null,
      requestBody: checked.requestBody,
      responseBody: checked.responseBody || checked.body,
      httpStatus: checked.httpStatus,
    }, { source: 'callback', providerId: 'feexpay', providerName: 'FeexPay' });
    return { received: true };
  }
  const refundResult = await pool.query(
    `SELECT id, total, data FROM teko_orders
      WHERE data->'refundPayout'->>'providerId' = 'feexpay'
        AND data->'refundPayout'->>'providerReference' = $1
      LIMIT 1`,
    [event.reference],
  );
  const refundOrder = refundResult.rows[0];
  if (!refundOrder) {
    throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'FeexPay callback does not match a TEKO payment, withdrawal, or refund payout.');
  }
  if (Number(refundOrder.total) !== event.amount) {
    throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay callback amount does not match the TEKO refund.');
  }
  const payout = refundOrder.data?.refundPayout || {};
  assertFeexPayEnvironment(payout.providerMode, payout.providerShopId);
  const checked = await checkFeexPayoutStatus(event.reference);
  if (checked.reference !== event.reference || checked.amount !== Number(refundOrder.total)) {
    throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', 'FeexPay status does not match the TEKO refund or provider reference.');
  }
  const checkedCurrency = String(checked.body?.currency || checked.body?.currency_code || '').trim().toUpperCase();
  if (checkedCurrency && checkedCurrency !== 'XOF') {
    throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', 'FeexPay status currency does not match TEKO.');
  }
  await applyGomboRefundStatus(refundOrder.id, {
    transactionReference: payout.requestReference,
    providerReference: checked.reference,
    providerTransactionId: checked.providerTransactionId,
    status: checked.status,
    providerStatus: checked.status,
    errorMessage: checked.status === 'failed' ? checked.message : null,
    failureCode: String(checked.body?.code || '').slice(0, 80) || null,
    requestBody: checked.requestBody,
    responseBody: checked.responseBody || checked.body,
    httpStatus: checked.httpStatus,
  }, {
    source: 'callback',
    providerId: 'feexpay',
    providerName: 'FeexPay',
  });
  return { received: true };
}

function refundPayoutResponse(result) {
  const message = result.refundStatus === 'completed'
    ? 'Le payout du remboursement est confirmé.'
    : result.refundStatus === 'pending_review'
      ? 'Le statut du payout doit être vérifié avant toute nouvelle opération.'
      : 'Le payout du remboursement est en cours.';
  return {
    ok: true,
    message,
    paymentStatus: result.paymentStatus,
    refundStatus: result.refundStatus,
    providerId: result.providerId,
    providerStatus: result.providerStatus,
    refundReference: result.refundReference,
    providerReference: result.providerReference,
  };
}

async function executeAdminRefundPayout(orderId, user, req, body) {
  const note = String(body.note || '').trim().slice(0, 500);
  if (note.length < 3) throw fail(400, 'REFUND_NOTE_REQUIRED', 'Add a note for this refund payout.');
  let providerId;
  let refundReference;
  let countryCode;
  let operatorId;
  let paymentPhone;
  let amount;
  let refundOrderId;
  let manualResult = null;
  let manualPush = null;
  let requestData;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT id, buyer_id, order_reference, payment_reference, payment_status,
              refund_status, refund_reference, payment_method, payment_phone,
              total, status, cancelled_by, data
         FROM teko_orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    if (!current.rowCount) throw fail(404, 'REFUND_NOT_FOUND', 'Refund order was not found.');
    const order = current.rows[0];
    refundOrderId = order.id;
    const data = order.data || {};
    const priorPayout = data.refundPayout || null;
    const digits = String(order.payment_phone || '').replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      throw fail(409, 'REFUND_PHONE_UNAVAILABLE', 'The order does not contain a valid mobile money number for this payout.');
    }
    countryCode = String(data.paymentCountryCode || 'TG').trim().toUpperCase();
    operatorId = String(order.payment_method || '').trim().toLowerCase();
    paymentPhone = String(order.payment_phone || '').trim();
    amount = Number(order.total);
    const providerSettings = await readPaymentProviderConfig(client);
    providerId = findPaymentProvider(providerSettings.config, countryCode, operatorId, 'withdrawal');
    if (!['manual', 'gomboplus', 'feexpay'].includes(providerId)) {
      throw fail(503, 'REFUND_PROVIDER_UNSUPPORTED', 'The configured payout provider has no TEKO refund adapter yet.');
    }
    const eligibility = assessRefundPayoutEligibility(order, priorPayout, providerId);
    if (!eligibility.allowed && eligibility.reason === 'not_eligible') {
      throw fail(409, 'REFUND_NOT_ELIGIBLE', 'Only a seller-cancelled, paid electronic order can be refunded.');
    }
    if (!eligibility.allowed && eligibility.reason === 'completed') {
      throw fail(409, 'REFUND_ALREADY_COMPLETED', 'This order has already been refunded.');
    }
    if (!eligibility.allowed) {
      throw fail(409, 'REFUND_PAYOUT_IN_PROGRESS', 'Check the existing provider payout before starting another operation.');
    }
    refundReference = await nextTekoReference(client, 'REF');
    const history = Array.isArray(data.refundPayoutHistory) ? data.refundPayoutHistory : [];
    requestData = {
      ...data,
      ...(priorPayout ? { refundPayoutHistory: [...history, priorPayout].slice(-10) } : {}),
      refundPayout: {
        providerId,
        providerStatus: providerId === 'manual' ? 'submitting' : 'submitting',
        requestReference: refundReference,
        ...(providerId === 'feexpay' ? {
          idempotencyKey: randomUUID(),
          providerMode: getFeexPayReadiness().mode,
          providerShopId: String(process.env.FEEXPAY_SHOP_ID || '').trim(),
        } : {}),
        paymentProviderId: data.paymentProviderId || data.providerId || 'manual',
        countryCode,
        operatorId,
        phoneSnapshot: paymentPhone,
        amountXof: amount,
        note,
        startedAt: new Date().toISOString(),
      },
    };
    if (providerId === 'manual') {
      const transferReference = String(body.transferReference || '').trim().slice(0, 160);
      if (body.transferConfirmed !== true || transferReference.length < 3) {
        throw fail(400, 'MANUAL_REFUND_CONFIRMATION_REQUIRED', 'Confirm the completed transfer and enter its external reference.');
      }
      const payout = {
        ...requestData.refundPayout,
        providerStatus: 'completed',
        providerReference: transferReference,
      };
      requestData.refundPayout = payout;
      order.data = requestData;
      manualPush = await finalizeOrderRefund(client, {
        order,
        refundReference,
        payout,
        providerReference: transferReference,
        actorUserId: user.id,
        actorName: user.full_name,
        source: 'manual',
        note,
        req,
      });
      manualResult = {
        orderId: order.id,
        paymentStatus: 'refunded',
        refundStatus: 'completed',
        providerId: 'manual',
        providerStatus: 'completed',
        refundReference,
        providerReference: transferReference,
      };
    } else {
      const providerReady = providerId === 'gomboplus'
        ? getGomboPlusReadiness().ready
        : getFeexPayReadiness().ready;
      if (!providerReady) {
        throw fail(503, 'REFUND_PROVIDER_NOT_READY', `${providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+'} payout is not fully configured on the payment server.`);
      }
      await client.query(
        `UPDATE teko_orders
            SET refund_status = 'payout_pending',
                refund_reference = $2,
                provider_refund_reference = NULL,
                data = $3::jsonb,
                updated_at = now()
          WHERE id = $1`,
        [order.id, refundReference, JSON.stringify(requestData)],
      );
      await client.query(
        `INSERT INTO teko_payment_events
           (id, order_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
         VALUES ($1, $2, $3, 'refund_payout_requested', $4, 'payout_pending', $5, $6)`,
        [`refund-${randomUUID()}`, order.id, user.id, order.refund_status, note, refundReference],
      );
      await writeAdminAudit(client, user.id, 'order_refund_payout_requested', 'order', order.id, {
        providerId,
        refundReference,
        amountXof: amount,
        operatorId,
      });
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  if (manualResult) {
    if (manualPush) dispatchPushNotification(manualPush.userId, manualPush);
    return refundPayoutResponse(manualResult);
  }
  let providerUpdate;
  try {
    if (providerId === 'feexpay') {
      const providerResult = await createFeexPayout({
        amount,
        countryCode,
        operatorId,
        phoneNumber: paymentPhone,
        localReference: refundReference,
        idempotencyKey: requestData.refundPayout.idempotencyKey,
      });
      const amountMismatch = Number.isFinite(providerResult.amount)
        && providerResult.amount > 0
        && providerResult.amount !== amount;
      const currency = String(providerResult.body?.currency || providerResult.body?.currency_code || '').trim().toUpperCase();
      const currencyMismatch = Boolean(currency && currency !== 'XOF');
      if (amountMismatch || currencyMismatch) {
        providerUpdate = {
          transactionReference: refundReference,
          status: 'pending',
          providerStatus: 'unknown',
          providerReference: providerResult.reference,
          providerTransactionId: providerResult.providerTransactionId,
          requestBody: providerResult.requestBody,
          responseBody: providerResult.responseBody || providerResult.body,
          httpStatus: providerResult.httpStatus,
          forcePendingReview: true,
          errorMessage: 'FeexPay returned a different payout amount or currency.',
          forcePendingReview: true,
        };
      } else {
        providerUpdate = {
          transactionReference: refundReference,
          providerReference: providerResult.reference,
          providerTransactionId: providerResult.providerTransactionId,
          status: providerResult.status,
          providerStatus: providerResult.status,
          failureCode: String(providerResult.body?.code || '').slice(0, 80) || null,
          errorMessage: providerResult.status === 'failed' ? providerResult.message : null,
          requestBody: providerResult.requestBody,
          responseBody: providerResult.responseBody || providerResult.body,
          httpStatus: providerResult.httpStatus,
        };
      }
    } else {
      const providerResult = await createGomboWithdrawal({
        amount,
        country: countryCode,
        operator: operatorId,
        number: paymentPhone,
        transactionReference: refundReference,
      });
      const echoedReference = String(
        providerResult.content.transaction_reference || providerResult.content.transaction_ref || '',
      ).trim();
      const echoedAmount = Number(providerResult.content.amount);
      const echoedCurrency = String(providerResult.content.currency || providerResult.content.currency_code || '').trim().toUpperCase();
      if (echoedCurrency && echoedCurrency !== 'XOF') {
        providerUpdate = {
          transactionReference: refundReference,
          status: 'pending',
          providerStatus: 'unknown',
          errorMessage: 'Gumbo+ returned an unsupported payout currency.',
          requestBody: providerResult.requestBody,
          responseBody: providerResult.responseBody || providerResult.body,
          httpStatus: providerResult.httpStatus,
          forcePendingReview: true,
        };
      } else if (echoedReference && echoedReference !== refundReference) {
        providerUpdate = {
          transactionReference: refundReference,
          status: 'pending',
          providerStatus: 'unknown',
          errorMessage: 'Gumbo+ returned a different transaction reference.',
          requestBody: providerResult.requestBody,
          responseBody: providerResult.responseBody || providerResult.body,
          httpStatus: providerResult.httpStatus,
          forcePendingReview: true,
        };
      } else if (Number.isFinite(echoedAmount) && echoedAmount > 0 && echoedAmount !== amount) {
        providerUpdate = {
          transactionReference: refundReference,
          status: 'pending',
          providerStatus: 'unknown',
          errorMessage: 'Gumbo+ returned a different transaction amount.',
          requestBody: providerResult.requestBody,
          responseBody: providerResult.responseBody || providerResult.body,
          httpStatus: providerResult.httpStatus,
          forcePendingReview: true,
        };
      } else {
        providerUpdate = {
          transactionReference: refundReference,
          providerReference: String(providerResult.content.reference || '').slice(0, 160) || null,
          providerTransactionId: String(providerResult.content.id || providerResult.content.transaction_id || '').slice(0, 160) || null,
          status: providerResult.status,
          providerStatus: providerResult.status,
          failureCode: String(providerResult.content.failure_code || '').slice(0, 80) || null,
          errorMessage: providerResult.status === 'failed' ? providerResult.message : null,
          requestBody: providerResult.requestBody,
          responseBody: providerResult.responseBody || providerResult.body,
          httpStatus: providerResult.httpStatus,
        };
      }
    }
  } catch (error) {
    providerUpdate = {
      transactionReference: refundReference,
      status: error.providerStatus === 'rejected' ? 'failed' : 'pending',
      providerStatus: error.providerStatus === 'rejected' ? 'failed' : 'unknown',
      errorMessage: String(error.message || 'Gumbo+ response could not be confirmed.').slice(0, 300),
      failureCode: error.failureCode || null,
      requestBody: error.requestBody,
      responseBody: error.responseBody,
      httpStatus: error.httpStatus,
      forcePendingReview: true,
    };
  }
  const result = await applyGomboRefundStatus(
    refundOrderId,
    providerUpdate,
    {
      actorUserId: user.id,
      actorName: user.full_name,
      source: 'initiation',
      req,
      providerId,
      providerName: providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+',
    },
  );
  return refundPayoutResponse(result);
}

async function checkAdminRefundPayout(orderId, user, req) {
  ensureAdmin(user, 'finance.manage');
  const result = await pool.query(
    `SELECT id, total, refund_status, payment_status, refund_reference, data
       FROM teko_orders WHERE id = $1`,
    [orderId],
  );
  const order = result.rows[0];
  if (!order) throw fail(404, 'REFUND_NOT_FOUND', 'Refund order was not found.');
  const payout = order.data?.refundPayout || {};
  if (!['gomboplus', 'feexpay'].includes(payout.providerId) || !payout.requestReference) {
    throw fail(409, 'REFUND_PROVIDER_CHECK_UNAVAILABLE', 'This refund does not have an automatic provider payout to check.');
  }
  if (order.refund_status === 'completed' || order.payment_status === 'refunded') {
    throw fail(409, 'REFUND_ALREADY_COMPLETED', 'This refund payout is already complete.');
  }
  try {
    if (payout.providerId === 'feexpay') {
      assertFeexPayEnvironment(payout.providerMode, payout.providerShopId);
    }
    let checked;
    if (payout.providerId === 'gomboplus') {
      const gombo = await checkGomboTransactionStatus(payout.requestReference);
      checked = {
        reference: String(gombo.content?.reference || '').slice(0, 160) || null,
        amount: Number(gombo.content?.amount),
        currency: String(gombo.content?.currency || gombo.content?.currency_code || '').trim().toUpperCase(),
        status: gombo.status,
        providerTransactionId: String(gombo.content?.id || gombo.content?.transaction_id || '').slice(0, 160) || null,
        failureCode: String(gombo.content?.failure_code || '').slice(0, 80) || null,
        errorMessage: String(gombo.content?.error_message || '').replace(/\s+/g, ' ').slice(0, 300) || null,
        body: gombo.body,
        requestBody: gombo.requestBody,
        responseBody: gombo.responseBody || gombo.body,
        httpStatus: gombo.httpStatus,
      };
    } else if (payout.providerReference) {
      const feex = await checkFeexPayoutStatus(payout.providerReference);
      checked = {
        reference: feex.reference,
        amount: feex.amount,
        currency: String(feex.body?.currency || feex.body?.currency_code || '').trim().toUpperCase(),
        status: feex.status,
        providerTransactionId: feex.providerTransactionId,
        failureCode: String(feex.body?.code || '').slice(0, 80) || null,
        errorMessage: String(feex.body?.reason || feex.body?.message || '').replace(/\s+/g, ' ').slice(0, 300) || null,
        requestBody: feex.requestBody,
        responseBody: feex.responseBody || feex.body,
        httpStatus: feex.httpStatus,
      };
    } else {
      const ageMs = Date.now() - new Date(payout.startedAt).getTime();
      if (
        !payout.idempotencyKey
        || !Number.isFinite(ageMs)
        || ageMs < 0
        || ageMs > 47 * 60 * 60 * 1000
      ) {
        throw fail(409, 'PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED', 'The safe FeexPay replay window is unavailable or has expired. Verify this payout in the FeexPay dashboard before acting.');
      }
      const feex = await createFeexPayout({
        amount: Number(payout.amountXof),
        countryCode: payout.countryCode,
        operatorId: payout.operatorId,
        phoneNumber: payout.phoneSnapshot,
        localReference: payout.requestReference,
        idempotencyKey: payout.idempotencyKey,
      });
      checked = {
        reference: feex.reference,
        amount: feex.amount,
        currency: String(feex.body?.currency || feex.body?.currency_code || '').trim().toUpperCase(),
        status: feex.status,
        providerTransactionId: feex.providerTransactionId,
        failureCode: String(feex.body?.code || '').slice(0, 80) || null,
        errorMessage: String(feex.body?.reason || feex.body?.message || '').replace(/\s+/g, ' ').slice(0, 300) || null,
        requestBody: feex.requestBody,
        responseBody: feex.responseBody || feex.body,
        httpStatus: feex.httpStatus,
      };
    }
    const amount = Number(checked.amount);
    const echoedReference = payout.providerId === 'gomboplus'
      ? String(checked.body?.transaction_reference || checked.body?.transaction_ref || '').trim()
      : '';
    const payoutProviderName = payout.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+';
    if (
      payout.providerId === 'feexpay'
      && payout.providerReference
      && checked.reference
      && checked.reference !== payout.providerReference
    ) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'FeexPay returned a reference that does not match the refund payout.');
    }
    const currency = checked.currency;
    if (echoedReference && echoedReference !== payout.requestReference) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'Gumbo+ returned a reference that does not match the refund.');
    }
    if (currency && currency !== 'XOF') {
      throw fail(409, 'PROVIDER_CURRENCY_MISMATCH', `${payoutProviderName} returned a currency that does not match the refund.`);
    }
    if (
      (payout.providerId === 'feexpay' && (!Number.isFinite(amount) || amount !== Number(order.total)))
      || (Number.isFinite(amount) && amount > 0 && amount !== Number(order.total))
    ) {
      throw fail(409, 'PROVIDER_AMOUNT_MISMATCH', `${payoutProviderName} returned an amount that does not match the refund.`);
    }
    const update = {
      transactionReference: payout.requestReference,
      providerReference: checked.reference,
      providerTransactionId: checked.providerTransactionId,
      status: checked.status,
      providerStatus: checked.status,
      failureCode: checked.failureCode,
      errorMessage: checked.errorMessage,
      requestBody: checked.requestBody,
      responseBody: checked.responseBody || checked.body || null,
      httpStatus: checked.httpStatus,
    };
    const checkedResult = await applyGomboRefundStatus(order.id, update, {
      actorUserId: user.id,
      actorName: user.full_name,
      source: 'status_check',
      req,
      providerId: payout.providerId,
      providerName: payout.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+',
    });
    return refundPayoutResponse(checkedResult);
  } catch (error) {
    if (['PROVIDER_AMOUNT_MISMATCH', 'PROVIDER_REFERENCE_MISMATCH', 'PROVIDER_CURRENCY_MISMATCH', 'PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED', 'FEEXPAY_ENVIRONMENT_CHANGED'].includes(error.code)) {
      throw error;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query(
        `SELECT data FROM teko_orders WHERE id = $1 FOR UPDATE`,
        [order.id],
      );
      if (current.rowCount) {
        const currentData = current.rows[0].data || {};
        const currentPayout = currentData.refundPayout || {};
        const checkedAt = new Date().toISOString();
        await client.query(
          `UPDATE teko_orders
              SET data = $2::jsonb, updated_at = now()
            WHERE id = $1`,
          [
            order.id,
            JSON.stringify({
              ...currentData,
              refundPayout: {
                ...currentPayout,
                checkedAt,
                lastError: String(error.message || `${payout.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+'} status check failed.`).slice(0, 300),
                failureCode: String(error.failureCode || error.code || '').slice(0, 100) || null,
                providerDiagnostics: buildProviderDiagnostics(currentPayout.providerDiagnostics, {
                  requestBody: error.requestBody,
                  responseBody: error.responseBody,
                  httpStatus: error.httpStatus,
                  failureCode: error.failureCode || error.code,
                  errorMessage: error.message,
                  checkedAt,
                }),
              },
            }),
          ],
        );
      }
      await client.query('COMMIT');
    } catch (writeError) {
      await client.query('ROLLBACK').catch(() => {});
      throw writeError;
    } finally {
      client.release();
    }
    throw fail(502, 'REFUND_PROVIDER_STATUS_FAILED', `${payout.providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+'} could not confirm the payout status. The refund remains blocked from retrying.`);
  }
}

function asOrder(row, includePaymentPhone) {
  const data = row.data || {};
  const result = {
    ...data,
    id: row.id,
    orderReference: row.order_reference,
    transactionReference: row.transaction_reference,
    refundReference: row.refund_reference,
    buyerId: row.buyer_id,
    status: row.status,
    paymentStatus: row.payment_status,
    refundStatus: row.refund_status,
    pay: row.payment_method,
    paymentReference: row.payment_reference,
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    protectionFee: Number(row.protection_fee),
    discount: Number(row.discount),
    total: Number(row.total),
    address: row.delivery_address,
    deliveryCoordinates: row.delivery_latitude == null || row.delivery_longitude == null
      ? null
      : { latitude: row.delivery_latitude, longitude: row.delivery_longitude },
    receivedConfirmedAt: row.received_confirmed_at,
    cancellationReason: row.cancellation_reason,
    cancelledBy: row.cancelled_by,
    cancelledAt: row.cancelled_at,
    statusHistory: row.status_history || [],
    items: row.items || [],
    createdAt: row.created_at,
    date: new Date(row.created_at).toLocaleDateString('fr-FR'),
  };
  if (includePaymentPhone) result.paymentPhone = row.payment_phone || '';
  return result;
}

function asPaymentAttempt(row, includePaymentPhone = false) {
  const data = row.data || {};
  const items = Array.isArray(data.items)
    ? data.items.map((item) => ({
      p: item.snapshot || {},
      q: Number(item.quantity) || 0,
      variantKey: item.variantKey || '',
    }))
    : [];
  const result = {
    ...data,
    id: row.id,
    buyerId: row.buyer_id,
    orderId: row.order_id || null,
    orderReference: row.order_reference || data.orderReference || null,
    transactionReference: row.transaction_reference,
    paymentReference: row.payment_reference,
    providerReference: row.provider_payment_reference || data.providerReference || null,
    providerId: data.providerId || null,
    providerStatus: data.providerStatus || null,
    paymentStatus: row.payment_status,
    refundStatus: row.refund_status || null,
    fulfillmentStatus: data.fulfillmentStatus || (row.order_id ? 'ordered' : 'not_created'),
    pay: row.payment_method,
    payment: { provider: data.providerId || row.payment_method, status: row.payment_status },
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    protectionFee: Number(row.protection_fee),
    discount: Number(row.discount),
    total: Number(row.total),
    address: row.delivery_address,
    deliveryCoordinates: row.delivery_latitude == null || row.delivery_longitude == null
      ? null
      : { latitude: row.delivery_latitude, longitude: row.delivery_longitude },
    items,
    createdAt: row.created_at,
    date: new Date(row.created_at).toLocaleDateString('fr-FR'),
  };
  if (includePaymentPhone) result.paymentPhone = row.payment_phone || '';
  return result;
}

async function getPaymentAttemptForUser(attemptId, user, queryable = pool) {
  const result = await queryable.query(
    `SELECT a.*, o.order_reference
       FROM teko_payment_attempts a
       LEFT JOIN teko_orders o ON o.id = a.order_id
      WHERE a.id = $1 AND (a.buyer_id = $2 OR $3 = 'Admin')
      LIMIT 1`,
    [attemptId, user.id, user.role],
  );
  return result.rows[0] || null;
}

async function listPaymentAttempts(user) {
  if (user.role !== 'Client') return [];
  const result = await pool.query(
    `SELECT a.*, o.order_reference
       FROM teko_payment_attempts a
       LEFT JOIN teko_orders o ON o.id = a.order_id
      WHERE a.buyer_id = $1
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 200`,
    [user.id],
  );
  return result.rows.map((row) => asPaymentAttempt(row));
}

async function listConnectedDevices(user) {
  const [registeredDevices, unidentifiedSessions] = await Promise.all([
    pool.query(
      `SELECT d.id AS device_id,
              d.platform,
              d.manufacturer,
              d.brand,
              d.model_name,
              d.os_version,
              d.app_version,
              l.first_seen_at,
              MAX(GREATEST(s.last_seen_at, l.last_seen_at)) AS last_seen_at,
              l.trusted_at,
              BOOL_OR(s.token_hash = $2) AS is_current,
              COUNT(s.token_hash)::int AS active_session_count
         FROM teko_device_user_links l
         JOIN teko_device_installations d ON d.id = l.device_id
         JOIN teko_sessions s
           ON s.user_id = l.user_id
          AND s.device_id = l.device_id
          AND s.expires_at > now()
        WHERE l.user_id = $1
        GROUP BY d.id, d.platform, d.manufacturer, d.brand, d.model_name,
                 d.os_version, d.app_version, l.first_seen_at, l.last_seen_at, l.trusted_at
        ORDER BY MAX(GREATEST(s.last_seen_at, l.last_seen_at)) DESC`,
      [user.id, user.token_hash],
    ),
    pool.query(
      `SELECT token_hash, created_at, last_seen_at
         FROM teko_sessions
        WHERE user_id = $1 AND device_id IS NULL AND expires_at > now()
        ORDER BY last_seen_at DESC`,
      [user.id],
    ),
  ]);
  const devices = registeredDevices.rows.map((row) => ({
    deviceId: row.device_id,
    platform: row.platform,
    manufacturer: row.manufacturer,
    brand: row.brand,
    modelName: row.model_name,
    osVersion: row.os_version,
    appVersion: row.app_version,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    trusted: Boolean(row.trusted_at),
    isCurrent: Boolean(row.is_current),
    canTrust: true,
    activeSessionCount: Number(row.active_session_count) || 0,
  }));
  for (const row of unidentifiedSessions.rows) {
    devices.push({
      deviceId: legacyDeviceSessionReference(user.id, row.token_hash),
      platform: null,
      manufacturer: null,
      brand: null,
      modelName: 'Appareil non identifié',
      osVersion: null,
      appVersion: null,
      firstSeenAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      trusted: false,
      isCurrent: row.token_hash === user.token_hash,
      canTrust: false,
      activeSessionCount: 1,
    });
  }
  return devices.sort((a, b) => new Date(b.lastSeenAt || 0).getTime() - new Date(a.lastSeenAt || 0).getTime());
}

async function createOrderFromPaymentAttempt(client, attempt) {
  const attemptData = attempt.data || {};
  const itemLines = Array.isArray(attemptData.items) ? attemptData.items : [];
  if (!itemLines.length) return { created: false, reason: 'missing_items' };
  const productIds = [...new Set(itemLines.map((item) => String(item.productId || '')).filter(Boolean))];
  const productsResult = await client.query(
    `SELECT p.id, p.shop_id, p.owner_id, p.name, p.category, p.stock, p.product_type, p.status, p.data,
            s.name AS shop_name, s.status AS shop_status, s.visibility AS shop_visibility, s.data AS shop_data
       FROM teko_products p
       JOIN teko_shops s ON s.id = p.shop_id
      WHERE p.id = ANY($1::text[])
      FOR UPDATE OF p, s`,
    [productIds],
  );
  if (productsResult.rowCount !== productIds.length) return { created: false, reason: 'product_unavailable' };
  const products = new Map(productsResult.rows.map((product) => [product.id, product]));
  for (const product of productsResult.rows) {
    if (product.status !== 'published' || product.shop_status !== 'published' || product.shop_visibility === 'private') {
      return { created: false, reason: 'product_unavailable' };
    }
  }
  for (const line of itemLines) {
    const product = products.get(String(line.productId || ''));
    const quantity = Number(line.quantity);
    if (!product || !Number.isInteger(quantity) || quantity < 1) {
      return { created: false, reason: 'invalid_items' };
    }
    const inventory = Array.isArray(product.data?.variants?.inventory) ? product.data.variants.inventory : [];
    if (inventory.length) {
      const variant = getProductVariant(product.data, line.variantKey);
      if (!variant || quantity > Number(variant.stock)) return { created: false, reason: 'insufficient_stock' };
    } else if (line.variantKey || (product.stock !== null && quantity > Number(product.stock))) {
      return { created: false, reason: line.variantKey ? 'invalid_variant' : 'insufficient_stock' };
    }
  }
  const orderId = `TK${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString('hex').toUpperCase()}`;
  const orderReference = await nextTekoReference(client, 'CMD');
  if (attemptData.negotiationOfferId) {
    const consumed = await client.query(
      `UPDATE teko_negotiation_offers
          SET status = 'used', order_id = $2, responded_at = COALESCE(responded_at, now())
        WHERE id = $1 AND buyer_id = $3 AND status = 'accepted' AND order_id IS NULL`,
      [attemptData.negotiationOfferId, orderId, attempt.buyer_id],
    );
    if (!consumed.rowCount) return { created: false, reason: 'negotiation_offer_unavailable' };
  }
  const orderData = { ...attemptData };
  delete orderData.items;
  orderData.fulfillmentStatus = 'ordered';
  orderData.orderReference = orderReference;
  const insertedOrder = await client.query(
    `INSERT INTO teko_orders
      (id, buyer_id, status, payment_status, payment_method, payment_reference, order_reference,
       transaction_reference, payment_phone, subtotal, delivery_fee, protection_fee, discount, total,
       delivery_address, delivery_latitude, delivery_longitude, data)
     VALUES ($1, $2, 'Commande reçue', 'paid', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)
     RETURNING id`,
    [
      orderId, attempt.buyer_id, attempt.payment_method, attempt.payment_reference, orderReference,
      attempt.transaction_reference, attempt.payment_phone, attempt.subtotal, attempt.delivery_fee,
      attempt.protection_fee, attempt.discount, attempt.total, attempt.delivery_address,
      attempt.delivery_latitude, attempt.delivery_longitude, JSON.stringify(orderData),
    ],
  );
  await client.query(
    `INSERT INTO teko_order_status_history (order_id, status, actor_user_id)
     VALUES ($1, 'Commande reçue', $2)`,
    [insertedOrder.rows[0].id, attempt.buyer_id],
  );
  const sellerRecipients = new Map();
  for (const line of itemLines) {
    const product = products.get(String(line.productId));
    const quantity = Number(line.quantity);
    let selectedVariant = null;
    const inventory = Array.isArray(product.data?.variants?.inventory) ? product.data.variants.inventory : [];
    if (inventory.length) {
      selectedVariant = getProductVariant(product.data, line.variantKey);
      const updatedInventory = inventory.map((variant) => (
        variant.key === line.variantKey ? { ...variant, stock: Number(variant.stock) - quantity } : variant
      ));
      const updatedData = {
        ...product.data,
        qty: updatedInventory.reduce((sum, variant) => sum + Number(variant.stock || 0), 0),
        variants: { ...product.data.variants, inventory: updatedInventory },
      };
      const updatedStock = updatedData.qty;
      await client.query(
        'UPDATE teko_products SET stock = $2, data = $3::jsonb, updated_at = now() WHERE id = $1',
        [product.id, updatedStock, JSON.stringify(updatedData)],
      );
      product.stock = updatedStock;
      product.data = updatedData;
    } else if (product.stock !== null) {
      const stockUpdate = await client.query(
        `UPDATE teko_products SET stock = stock - $2, updated_at = now()
          WHERE id = $1 AND stock IS NOT NULL AND stock >= $2`,
        [product.id, quantity],
      );
      if (!stockUpdate.rowCount) throw fail(409, 'INSUFFICIENT_STOCK', 'Product stock changed while the payment was being completed.');
      product.stock = Number(product.stock) - quantity;
    }
    const snapshot = {
      ...(line.snapshot || {}),
      id: product.id,
      shopId: product.shop_id,
      shopName: product.shop_name,
      sellerId: product.owner_id,
      name: product.name,
      cat: product.category,
      price: Number(line.unitPrice),
      productType: product.product_type,
      shop: {
        id: product.shop_id,
        name: product.shop_name,
        deliveryAreas: product.shop_data?.deliveryAreas || [],
        deliveryRates: product.shop_data?.deliveryRates || [],
      },
      ...(selectedVariant ? {
        selectedVariant: {
          key: selectedVariant.key,
          color: selectedVariant.color,
          size: selectedVariant.size,
          label: selectedVariant.label,
        },
      } : {}),
    };
    await client.query(
      `INSERT INTO teko_order_items (order_id, product_id, shop_id, seller_id, quantity, unit_price, item_snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [orderId, product.id, product.shop_id, product.owner_id, quantity, Number(line.unitPrice), JSON.stringify(snapshot)],
    );
    sellerRecipients.set(product.owner_id, product.shop_name);
  }
  for (const [sellerId, shopName] of sellerRecipients) {
    const notificationData = {
      type: 'seller_order_received',
      route: 'Vendeur',
      orderId,
      orderReference,
      transactionReference: attempt.transaction_reference,
      paymentReference: attempt.payment_reference,
      paymentStatus: 'paid',
      icon: 'receipt-outline',
    };
    const body = `Le paiement de la commande ${orderReference} a été confirmé.`;
    await client.query(
      `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
       VALUES ($1, $2, 'orders', 'Nouvelle commande', $3, $4::jsonb)`,
      [`notification-${randomUUID()}`, sellerId, `${body} · ${shopName}`, JSON.stringify(notificationData)],
    );
    sellerRecipients.set(sellerId, { shopName, body, data: notificationData });
  }
  await createAdminNotification(client, {
    category: 'order',
    title: 'Nouvelle commande payée',
    body: `${orderReference} · paiement confirmé`,
    entityType: 'order',
    entityId: orderId,
    data: {
      orderReference,
      transactionReference: attempt.transaction_reference,
      paymentReference: attempt.payment_reference,
      buyerId: attempt.buyer_id,
      amountXof: Number(attempt.total),
      paymentMethod: attempt.payment_method,
    },
  });
  for (const line of itemLines) {
    await client.query(
      `UPDATE teko_cart_items
          SET quantity = quantity - $4, updated_at = now()
        WHERE user_id = $1 AND product_id = $2 AND variant_key = $3 AND quantity > $4`,
      [attempt.buyer_id, String(line.productId), String(line.variantKey || ''), Number(line.quantity)],
    );
    await client.query(
      `DELETE FROM teko_cart_items
        WHERE user_id = $1 AND product_id = $2 AND variant_key = $3 AND quantity <= $4`,
      [attempt.buyer_id, String(line.productId), String(line.variantKey || ''), Number(line.quantity)],
    );
  }
  return {
    created: true,
    orderId,
    orderReference,
    sellerPushes: [...sellerRecipients.entries()].map(([userId, value]) => ({
      userId,
      title: 'Nouvelle commande',
      body: typeof value === 'string' ? `Le paiement de la commande ${orderReference} a été confirmé. · ${value}` : `${value.body} · ${value.shopName}`,
      data: typeof value === 'string' ? {
        type: 'seller_order_received', route: 'Vendeur', orderId, orderReference,
        transactionReference: attempt.transaction_reference, paymentReference: attempt.payment_reference,
        paymentStatus: 'paid', icon: 'receipt-outline',
      } : value.data,
    })),
  };
}

async function applyGomboPaymentAttemptStatus(attemptId, update, {
  actorUserId = null,
  source = 'callback',
  providerId = 'gomboplus',
  providerName = 'Gumbo+',
} = {}) {
  const client = await pool.connect();
  let buyerPush = null;
  let sellerPushes = [];
  let result;
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT * FROM teko_payment_attempts WHERE id = $1 FOR UPDATE`,
      [attemptId],
    );
    if (!current.rowCount) throw fail(404, 'PROVIDER_TRANSACTION_NOT_FOUND', 'Payment transaction was not found.');
    const attempt = current.rows[0];
    const data = attempt.data || {};
    const requestReference = data.providerRequestReference || data.providerReference || attempt.payment_reference;
    if (data.providerId !== providerId || requestReference !== update.transactionReference) {
      throw fail(409, 'PROVIDER_REFERENCE_MISMATCH', 'The provider transaction does not match this TEKO payment attempt.');
    }
    const previousStatus = String(attempt.payment_status || 'pending');
    const previousProviderStatus = String(data.providerStatus || '');
    const initiationOutOfOrder = source === 'initiation' && ['paid', 'failed'].includes(previousStatus);
    const providerStatus = initiationOutOfOrder ? previousProviderStatus : update.providerStatus || update.status;
    let nextStatus = previousStatus;
    if (!initiationOutOfOrder) {
      if (update.status === 'completed' && previousStatus !== 'paid') nextStatus = 'paid';
      else if (update.status === 'failed' && previousStatus !== 'paid') nextStatus = 'failed';
      if (update.status === 'pending' && previousStatus === 'pending') nextStatus = 'pending';
      else if (update.status === 'pending' && source === 'status_check' && previousStatus === 'failed') nextStatus = 'pending';
    }
    const nextData = {
      ...data,
      providerStatus,
      providerReference: update.providerReference || data.providerReference || null,
      providerTransactionId: update.providerTransactionId || data.providerTransactionId || null,
      providerLastCheckedAt: new Date().toISOString(),
      providerError: update.errorMessage || update.failureCode || null,
      providerFailureCode: update.failureCode || null,
      providerDiagnostics: buildProviderDiagnostics(data.providerDiagnostics, {
        ...update,
        checkedAt: new Date().toISOString(),
      }),
    };
    let fulfillmentStatus = nextData.fulfillmentStatus || 'not_created';
    let orderId = attempt.order_id;
    if (previousStatus !== 'paid' && nextStatus === 'paid' && !attempt.order_id) {
      const orderResult = await createOrderFromPaymentAttempt(client, attempt);
      if (orderResult.created) {
        orderId = orderResult.orderId;
        fulfillmentStatus = 'ordered';
        nextData.orderReference = orderResult.orderReference;
        nextData.fulfillmentStatus = fulfillmentStatus;
        sellerPushes = orderResult.sellerPushes || [];
      } else {
        fulfillmentStatus = 'stock_unavailable';
        nextData.fulfillmentStatus = fulfillmentStatus;
        nextData.fulfillmentIssue = orderResult.reason;
      }
    }
    const refundStatus = fulfillmentStatus === 'stock_unavailable' ? 'manual_pending' : attempt.refund_status;
    await client.query(
      `UPDATE teko_payment_attempts
          SET payment_status = $2,
              refund_status = $3,
              order_id = $4,
              provider_payment_reference = COALESCE(NULLIF($5, ''), provider_payment_reference),
              data = $6::jsonb,
              updated_at = now()
        WHERE id = $1`,
      [
        attempt.id, nextStatus, refundStatus, orderId,
        update.providerReference || data.providerReference || '', JSON.stringify(nextData),
      ],
    );
    const changed = previousStatus !== nextStatus || previousProviderStatus !== providerStatus || fulfillmentStatus !== (data.fulfillmentStatus || 'not_created');
    if (changed) {
      const note = `${providerName} ${source}: ${update.status}${update.failureCode ? ` · ${update.failureCode}` : ''}`.slice(0, 500);
      await client.query(
        `INSERT INTO teko_payment_attempt_events
           (id, payment_attempt_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          `payment-attempt-event-${randomUUID()}`, attempt.id, actorUserId,
          fulfillmentStatus === 'stock_unavailable' ? 'manual_review_required' : 'provider_status',
          previousStatus, nextStatus, note,
          update.providerReference || update.transactionReference,
        ],
      );
      if (actorUserId) {
        await writeAdminAudit(client, actorUserId, 'payment.provider_status_checked', 'payment_attempt', attempt.id, {
          source, previousStatus, nextStatus, providerStatus,
          providerReference: update.providerReference || null,
          providerRequestReference: update.transactionReference,
          providerId, providerTransactionId: update.providerTransactionId || null,
          fulfillmentStatus,
        });
      } else {
        await writeProviderSystemAudit(client, 'payment.provider_status_updated', 'payment_attempt', attempt.id, {
          source, previousStatus, nextStatus, providerStatus,
          providerReference: update.providerReference || null,
          providerRequestReference: update.transactionReference,
          providerId, providerTransactionId: update.providerTransactionId || null,
          fulfillmentStatus,
        }, providerName);
      }
      if (nextStatus !== previousStatus && ['paid', 'failed'].includes(nextStatus)) {
        const stockReview = nextStatus === 'paid' && fulfillmentStatus === 'stock_unavailable';
        const title = stockReview
          ? 'Paiement confirmé · traitement nécessaire'
          : nextStatus === 'paid' ? 'Paiement confirmé' : 'Paiement non confirmé';
        const body = stockReview
          ? 'Le paiement est confirmé, mais le stock n’est plus disponible. TEKO vérifie la suite de la transaction.'
          : nextStatus === 'paid'
            ? `Le paiement de la transaction ${attempt.transaction_reference} a été confirmé par ${providerName}.`
            : `Le paiement de la transaction ${attempt.transaction_reference} n’a pas été confirmé par ${providerName}.`;
        const notificationData = {
          type: 'buyer_payment_status',
          route: 'Transactions',
          paymentAttemptId: attempt.id,
          orderId: orderId || undefined,
          orderReference: nextData.orderReference || undefined,
          transactionReference: attempt.transaction_reference,
          paymentReference: attempt.payment_reference,
          paymentStatus: nextStatus,
          fulfillmentStatus,
          icon: stockReview ? 'alert-circle-outline' : 'card-outline',
        };
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'payments', $3, $4, $5::jsonb)`,
          [`notification-${randomUUID()}`, attempt.buyer_id, title, body, JSON.stringify(notificationData)],
        );
        await createAdminNotification(client, {
          category: stockReview ? 'payment' : 'payment',
          title: stockReview ? 'Paiement confirmé sans stock disponible' : nextStatus === 'paid' ? 'Paiement prestataire confirmé' : 'Échec du paiement prestataire',
          body: stockReview
            ? `${attempt.transaction_reference} · paiement encaissé à examiner`
            : `${attempt.transaction_reference} · ${nextStatus} · ${providerName}`,
          entityType: 'payment_attempt',
          entityId: attempt.id,
          data: {
            paymentReference: attempt.payment_reference,
            transactionReference: attempt.transaction_reference,
            providerReference: update.providerReference || null,
            providerRequestReference: update.transactionReference,
            providerId,
            providerStatus,
            amountXof: Number(attempt.total),
            fulfillmentStatus,
            refundStatus,
            orderId: orderId || null,
            manualReviewRequired: stockReview,
          },
        });
        buyerPush = { userId: attempt.buyer_id, title, body, data: notificationData };
      }
    }
    await client.query('COMMIT');
    result = {
      paymentAttemptId: attempt.id,
      paymentStatus: nextStatus,
      providerStatus,
      fulfillmentStatus,
      orderId,
      changed,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  if (buyerPush) dispatchPushNotification(buyerPush.userId, buyerPush);
  for (const sellerPush of sellerPushes) dispatchPushNotification(sellerPush.userId, sellerPush);
  return result;
}

async function submitAutomaticPaymentAttempt({
  attemptId,
  total,
  paymentMethod,
  paymentCountryCode,
  paymentPhone,
  paymentReference,
  providerId,
  providerIdempotencyKey,
  providerCallbackInfo,
}) {
  const providerName = providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+';
  try {
    let update;
    if (providerId === 'feexpay') {
      const providerResult = await createFeexPayin({
        amount: total,
        countryCode: paymentCountryCode,
        operatorId: paymentMethod,
        phoneNumber: paymentPhone,
        callbackInfo: providerCallbackInfo,
        idempotencyKey: providerIdempotencyKey,
      });
      const amountMismatch = Number.isFinite(providerResult.amount)
        && providerResult.amount > 0
        && providerResult.amount !== total;
      const currency = String(providerResult.body?.currency || providerResult.body?.currency_code || '').trim().toUpperCase();
      const currencyMismatch = Boolean(currency && currency !== 'XOF');
      update = {
        transactionReference: paymentReference,
        providerReference: providerResult.reference,
        providerTransactionId: providerResult.providerTransactionId,
        status: amountMismatch || currencyMismatch ? 'pending' : providerResult.status,
        providerStatus: amountMismatch || currencyMismatch ? 'unknown' : providerResult.status,
        errorMessage: amountMismatch || currencyMismatch
          ? 'FeexPay returned a different payment amount or currency.'
          : providerResult.status === 'failed' ? providerResult.message : null,
        failureCode: String(providerResult.body?.code || '').slice(0, 80) || null,
        requestBody: providerResult.requestBody,
        responseBody: providerResult.responseBody || providerResult.body,
        httpStatus: providerResult.httpStatus,
      };
    } else {
      const providerResult = await createGomboDeposit({
        amount: total,
        country: paymentCountryCode,
        operator: paymentMethod,
        number: paymentPhone,
        transactionReference: paymentReference,
      });
      const echoedReference = String(
        providerResult.content.transaction_reference || providerResult.content.transaction_ref || '',
      ).trim();
      if (echoedReference && echoedReference !== paymentReference) {
        throw Object.assign(new Error('GumboPlus returned a different transaction reference.'), { providerStatus: 'unknown' });
      }
      const echoedAmount = Number(providerResult.content.amount);
      if (Number.isFinite(echoedAmount) && echoedAmount > 0 && echoedAmount !== total) {
        throw Object.assign(new Error('GumboPlus returned a different transaction amount.'), { providerStatus: 'unknown' });
      }
      update = {
        transactionReference: paymentReference,
        providerReference: String(providerResult.content.reference || '').slice(0, 160) || null,
        providerTransactionId: String(providerResult.content.id || providerResult.content.transaction_id || '').slice(0, 160) || null,
        status: providerResult.status,
        providerStatus: providerResult.status,
        errorMessage: providerResult.status === 'failed' ? providerResult.message : null,
        failureCode: String(providerResult.content.failure_code || '').slice(0, 80) || null,
        requestBody: providerResult.requestBody,
        responseBody: providerResult.responseBody || providerResult.body,
        httpStatus: providerResult.httpStatus,
      };
    }
    await applyGomboPaymentAttemptStatus(attemptId, update, {
      source: 'initiation',
      providerId,
      providerName,
    });
  } catch (error) {
    const rejected = error.providerStatus === 'rejected';
    try {
      await applyGomboPaymentAttemptStatus(attemptId, {
        transactionReference: paymentReference,
        status: rejected ? 'failed' : 'pending',
        providerStatus: rejected ? 'failed' : 'unknown',
        errorMessage: String(error.message || `${providerName} response could not be confirmed.`).slice(0, 300),
        failureCode: error.failureCode || null,
        requestBody: error.requestBody,
        responseBody: error.responseBody,
        httpStatus: error.httpStatus,
      }, {
        source: 'initiation',
        providerId,
        providerName,
      });
    } catch {
      console.error(`${providerName} payment-attempt status could not be saved; the attempt remains queryable by reference.`);
    }
  }
}

async function listOrders(user) {
  const result = await pool.query(
    `SELECT DISTINCT o.id
       FROM teko_orders o
       LEFT JOIN teko_order_items oi ON oi.order_id = o.id
      WHERE o.buyer_id = $1
         OR $2 = 'Admin'
         OR (
           oi.seller_id = $1
           AND (
             COALESCE(o.data->>'providerId', o.data->>'paymentProviderId', 'manual') NOT IN ('gomboplus', 'feexpay')
             OR o.payment_status IN ('paid', 'refunded')
           )
         )
      ORDER BY o.id DESC
      LIMIT 200`,
    [user.id, user.role],
  );
  const orders = [];
  for (const { id } of result.rows) {
    const row = await getOrderForUser(id, user);
    if (row) orders.push(asOrder(row, user.role === 'Admin' || row.buyer_id === user.id));
  }
  return orders;
}

function statusIndex(status) {
  const value = normalizeArea(status);
  if (value.includes('annul')) return -1;
  if (value.includes('livree')) return 3;
  if (value.includes('livraison') || value.includes('route')) return 2;
  if (value.includes('prepar')) return 1;
  if (value.includes('commande recue') || value.includes('confirmee') || value.includes('enregistr')) return 0;
  return -1;
}

async function handleRequest(req, res) {
  applyApiSecurityHeaders(res);
  if (!applyCors(req, res)) {
    await recordSecurityEvent(pool, req, {
      eventType: 'request.origin_denied',
      severity: 'medium',
      directTelegram: true,
    }).catch(() => {});
    return sendJson(res, 403, { error: 'ORIGIN_NOT_ALLOWED' });
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Content-Length': '0' });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let route = url.pathname.replace(/\/+$/, '') || '/';
  const adminProxyPrefix = '/api/admin-proxy';
  const adminPanel = getConfiguredAdminPanel();

  if (route !== '/health' && route !== TELEGRAM_WEBHOOK_PATH) {
    const requestContext = getClientContext(req);
    const activeBlock = await findActiveIpBlock(pool, requestContext.ipAddress);
    if (activeBlock) {
      await recordSecurityEvent(pool, req, {
        eventType: 'ip.blocked_request',
        severity: 'high',
        data: { blockId: activeBlock.id },
        directTelegram: true,
      });
      return sendJson(res, 403, {
        error: 'IP_BLOCKED',
        message: 'Vous ne pouvez pas vous connecter pour le moment. Pour toute question, contactez le support.',
      });
    }
  }

  const adminSurfaceRequest = route.startsWith('/v1/admin/')
    || route.startsWith(`${adminProxyPrefix}/`);
  if (adminSurfaceRequest && !isTogoRequest(req)) {
    return sendJson(res, 404, { error: 'NOT_FOUND' });
  }

  const isApiRequest = route.startsWith('/v1/') || route.startsWith(`${adminProxyPrefix}/`);
  if (
    isApiRequest
    && route !== '/health'
    && route !== '/v1/health'
    && route !== `${adminProxyPrefix}/health`
  ) {
    await assertRateLimit(pool, req, {
      action: 'api:ip',
      ipLimit: { max: 600, windowMs: 60_000 },
      blockMs: 30_000,
    });
  }

  if (await serveAdminPanelAsset(req, res, url.pathname, adminPanel)) return;

  if (
    route.startsWith(`${adminProxyPrefix}/`)
    && !matchesConfiguredAdminRequest(req, adminPanel, { requirePanelPath: true })
  ) {
    return sendJson(res, 404, { error: 'NOT_FOUND' });
  }

  if (req.method === 'GET' && route === `${adminProxyPrefix}/panel-access`) {
    return sendJson(res, 200, {
      allowed: true,
    });
  }

  if (req.method === 'GET' && route === `${adminProxyPrefix}/health`) {
    if (!matchesConfiguredAdminRequest(req, adminPanel, { requirePanelPath: true })) {
      return sendJson(res, 404, { error: 'NOT_FOUND' });
    }
    try {
      await pool.query('SELECT 1');
      const schemaVersion = await pool.query('SELECT COALESCE(MAX(version), 0)::int AS version FROM teko_schema_migrations');
      if (Number(schemaVersion.rows[0]?.version) < 11) {
        return sendJson(res, 503, { status: 'unavailable', error: 'SCHEMA_MIGRATION_REQUIRED' });
      }
      return sendJson(res, 200, { status: 'ok' });
    } catch {
      return sendJson(res, 503, { status: 'unavailable', error: 'PLESK_API_UNAVAILABLE' });
    }
  }

  if (route.startsWith(`${adminProxyPrefix}/`)) {
    route = mapAdminProxyRoute(route);
  }
  setAdminRequestRoute(route);

  if (req.method === 'GET' && route === '/health') {
    try {
      await pool.query('SELECT 1');
      const schemaVersion = await pool.query('SELECT COALESCE(MAX(version), 0)::int AS version FROM teko_schema_migrations');
      if (Number(schemaVersion.rows[0]?.version) < 11) {
        return sendJson(res, 503, { ok: false, error: 'SCHEMA_MIGRATION_REQUIRED', requiredVersion: 11 });
      }
      return sendJson(res, 200, { ok: true, database: 'connected', apiVersion: 1 });
    } catch (error) {
      return sendJson(res, 503, {
        ok: false,
        error: error.code === '42P01' ? 'SCHEMA_MIGRATION_REQUIRED' : 'DATABASE_UNAVAILABLE',
        requiredVersion: error.code === '42P01' ? 11 : undefined,
      });
    }
  }

  if (req.method === 'GET' && route === '/v1/app/update-policy') {
    const platform = String(url.searchParams.get('platform') || req.headers['x-teko-platform'] || '').toLowerCase();
    const policy = await getPublicUpdatePolicy(pool, platform, {
      appVersion: req.headers['x-teko-app-version'],
      appBuild: req.headers['x-teko-app-build'],
    });
    return sendJson(res, 200, policy);
  }

  if (req.method === 'GET' && route === '/v1/app/visual-identity') {
    const platform = String(url.searchParams.get('platform') || req.headers['x-teko-platform'] || '').toLowerCase();
    if (platform !== 'android' && platform !== 'ios') {
      throw fail(400, 'VISUAL_IDENTITY_PLATFORM_REQUIRED', 'A supported mobile platform is required.');
    }
    const config = await activateDueIdentitySchedule(pool);
    return sendJson(res, 200, {
      configurationVersion: config.configurationVersion,
      enabled: config.enabled && (platform === 'android' ? config.platformAndroid : config.platformIos),
      platform,
      currentIconId: config.currentIconId,
      previousIconId: config.previousIconId,
      activationDate: config.activationDate,
      scheduledActivation: config.scheduledActivation,
      theme: config.theme,
      updatedAt: config.updatedAt,
    });
  }

  if (req.method === 'POST' && route === '/v1/app/visual-identity/report') {
    const body = await readJson(req);
    const report = normalizeClientVisualReport(body);
    await recordIdentityDeviceReport(pool, report);
    return sendJson(res, 202, { accepted: true, status: report.status });
  }

  if (await serveAdminPanelPage(req, res, url, adminPanel)) return;
  if (
    (route === '/'
      || /^\/boutique\/[^/]+$/.test(route)
      || /^\/installer\/(android|ios)\/[^/]+$/.test(route)
      || route === '/.well-known/assetlinks.json'
      || route === '/.well-known/apple-app-site-association'
      || route === '/apple-app-site-association')
    && await handleShareHttpRequest(pool, req, res, url, getRequestHost(req))
  ) return;

  if (route === '/' && ['GET', 'HEAD'].includes(req.method)) {
    if (req.method === 'HEAD') {
      res.writeHead(404, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      });
      res.end();
    } else {
      sendJson(res, 404, { error: 'NOT_FOUND' });
    }
    return;
  }

  if (req.method === 'POST' && route === TELEGRAM_WEBHOOK_PATH) {
    const result = await handleTelegramWebhook(pool, req, readJson);
    sendJson(res, 200, result);
    return;
  }

  if (req.method === 'GET' && route === '/v1/catalog') {
    const [shops, products, ads] = await Promise.all([
      pool.query(
        `SELECT s.id, s.owner_id, s.name, s.status, s.visibility, s.city, s.data, s.admin_certified_at, s.created_at, s.updated_at,
                u.profile->>'kycStatus' AS seller_kyc_status,
                (s.admin_certified_at IS NOT NULL OR EXISTS (
                   SELECT 1 FROM teko_seller_certification_subscriptions c
                    WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
                )) AS active_certification,
                (
                  SELECT max(c.expires_at) FROM teko_seller_certification_subscriptions c
                   WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
                ) AS active_certification_expires_at
           FROM teko_shops s
           JOIN teko_users u ON u.id = s.owner_id
          WHERE s.status = 'published' AND s.visibility <> 'private'
          ORDER BY s.updated_at DESC LIMIT 500`,
      ),
      pool.query(
        `SELECT p.id, p.shop_id, p.owner_id, p.name, p.category, p.price, p.stock, p.product_type, p.status, p.data, p.created_at, p.updated_at,
                s.name AS shop_name, s.city AS shop_city, s.data AS shop_data
           FROM teko_products p
           JOIN teko_shops s ON s.id = p.shop_id
          WHERE p.status = 'published' AND s.status = 'published' AND s.visibility <> 'private'
          ORDER BY p.updated_at DESC LIMIT 1000`,
      ),
      pool.query(
        `SELECT id, shop_id, owner_id, product_id, starts_at, ends_at, data
           FROM teko_ads WHERE status = 'active' AND ends_at > now()
          ORDER BY starts_at DESC LIMIT 100`,
      ),
    ]);
    const catalogProducts = products.rows.map((row) => asProduct({
      ...row,
      data: {
        ...(row.data || {}),
        shop: {
          id: row.shop_id,
          name: row.shop_name,
          city: row.shop_city,
          deliveryAreas: row.shop_data?.deliveryAreas || [],
          deliveryRates: row.shop_data?.deliveryRates || [],
        },
      },
    }));
    return sendJson(res, 200, {
      shops: shops.rows.map(asShop),
      products: catalogProducts,
      ads: ads.rows.map((row) => ({ ...(row.data || {}), id: row.id, targetType: sellerAdTargetType(row), shopId: row.shop_id, ownerId: row.owner_id, productId: row.product_id, startsAt: row.starts_at, endsAt: row.ends_at, status: 'active' })),
    });
  }

  if (req.method === 'GET' && route === '/v1/home-banners') {
    const result = await listHomeBanners(pool, { publicOnly: true });
    const hasConfiguredBanners = await hasConfiguredHomeBanners(pool);
    return sendJson(res, 200, { items: result.items, hasConfiguredBanners });
  }

  const homeBannerEventMatch = route.match(/^\/v1\/home-banners\/(banner-[A-Za-z0-9-]{16,100})\/events$/);
  if (req.method === 'POST' && homeBannerEventMatch) {
    const body = await readJson(req);
    const eventId = String(body.eventId || '').trim();
    const eventType = String(body.eventType || '');
    if (!/^[A-Za-z0-9_-]{10,100}$/.test(eventId) || !['impression', 'click'].includes(eventType)) {
      throw fail(400, 'INVALID_HOME_BANNER_EVENT', 'The banner event is invalid.');
    }
    const client = await pool.connect();
    let recorded = false;
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO teko_home_banner_event_keys (event_id, banner_id)
         SELECT $1, b.id
           FROM teko_home_banners b
          WHERE b.id = $2 AND b.is_active = true
            AND (b.starts_at IS NULL OR b.starts_at <= now())
            AND (b.ends_at IS NULL OR b.ends_at > now())
            AND ($3::text <> 'click' OR b.clickable = true)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING event_id`,
        [eventId, homeBannerEventMatch[1], eventType],
      );
      if (inserted.rowCount) {
        const impressions = eventType === 'impression' ? 1 : 0;
        const clicks = eventType === 'click' ? 1 : 0;
        await client.query(
          `INSERT INTO teko_home_banner_daily_stats (banner_id, day, impressions, clicks)
           VALUES ($1, CURRENT_DATE, $2, $3)
           ON CONFLICT (banner_id, day)
           DO UPDATE SET impressions = teko_home_banner_daily_stats.impressions + EXCLUDED.impressions,
                         clicks = teko_home_banner_daily_stats.clicks + EXCLUDED.clicks`,
          [homeBannerEventMatch[1], impressions, clicks],
        );
        recorded = true;
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return sendJson(res, 200, { ok: true, recorded });
  }

  if (req.method === 'GET' && route === '/v1/share/config') {
    const config = await loadShareConfig(pool);
    return sendJson(res, 200, {
      enabled: config.enabled,
      shareDomain: config.shareDomain,
      defaultDestination: config.defaultDestination,
    });
  }

  if (req.method === 'GET' && route === '/v1/platform-controls') {
    return sendJson(res, 200, publicPlatformControls(await readPlatformControls(pool)));
  }

  if (req.method === 'POST' && route === '/v1/client-errors') {
    rateLimitClientErrorReport(req);
    const report = normalizeClientErrorReport(await readJson(req, 12_000));
    const data = {
      ...report,
      incidentId: `client-${randomUUID()}`,
    };
    try {
      await recordSecurityEvent(pool, req, {
        eventType: 'system.client_error',
        severity: report.status >= 500 || report.status === 0 ? 'high' : 'medium',
        data,
        dedupeKey: clientErrorDedupeKey(report),
        directTelegram: true,
      });
    } catch (error) {
      await sendDirectSecurityAlert({
        eventType: 'system.client_error',
        severity: 'high',
        data: {
          ...data,
          technicalMessage: [
            report.technicalMessage,
            `Enregistrement de l’alerte impossible : ${sanitizeDiagnosticText(error.message, 400)}`,
          ].filter(Boolean).join('\n'),
        },
        context: getClientContext(req),
      }).catch(() => {});
    }
    return sendJson(res, 202, { ok: true });
  }

  const publicShareShopMatch = route.match(/^\/v1\/share\/shops\/([A-Za-z0-9_-]{1,100})$/);
  if (req.method === 'GET' && publicShareShopMatch) {
    const shop = await getPublicShareShop(pool, publicShareShopMatch[1]);
    if (!shop) throw fail(404, 'PUBLIC_SHOP_NOT_FOUND', 'This public shop is not available.');
    return sendJson(res, 200, { shop });
  }

  if (req.method === 'POST' && route === '/v1/share/events') {
    const shareConfig = await loadShareConfig(pool);
    if (!shareConfig.enabled) throw fail(410, 'SHOP_SHARING_DISABLED', 'Shop sharing is currently disabled.');
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    const eventType = String(body.eventType || '');
    const platform = String(body.platform || '');
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(shopId)) {
      throw fail(400, 'INVALID_SHARE_SHOP', 'A valid shop identifier is required.');
    }
    if (!['link_generated', 'app_open'].includes(eventType)) {
      throw fail(400, 'INVALID_SHARE_EVENT', 'The share event is not supported.');
    }
    if (!['android', 'ios', 'web', 'other'].includes(platform)) {
      throw fail(400, 'INVALID_SHARE_PLATFORM', 'The platform is not supported.');
    }
    const shop = await getPublicShareShop(pool, shopId);
    if (!shop) throw fail(404, 'PUBLIC_SHOP_NOT_FOUND', 'This public shop is not available.');
    await recordShareMetric(pool, shop.id, eventType);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && route === '/v1/auth/register') {
    req.authAction = 'registration';
    await rateLimitAuth(req, null, 'register');
    const body = await readJson(req);
    const currentLocation = normalizeCurrentLocation(body.location);
    const email = normalizedEmail(body.email);
    assertAllowedAccountEmail(email);
    await rateLimitAuth(req, email, 'register', { includeIp: false });
    const currentControls = await readPlatformControls(pool);
    const registrationsError = serviceUnavailableError(currentControls, 'registrations');
    if (registrationsError) throw registrationsError;
    const fullName = String(body.fullName || body.name || '').trim().slice(0, 120);
    const password = String(body.password || '');
    const phone = String(body.phone || '').trim().slice(0, 40) || null;
    const role = body.role === 'Vendeur' ? 'Vendeur' : 'Client';
    if (fullName.length < 2) throw fail(400, 'INVALID_NAME', 'Enter your name.');
    if (password.length < 8) throw fail(400, 'WEAK_PASSWORD', 'Use a password with at least 8 characters.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const controls = await readPlatformControls(client);
      const registrationsError = serviceUnavailableError(controls, 'registrations');
      if (registrationsError) throw registrationsError;
      const existing = await client.query('SELECT id FROM teko_users WHERE lower(email) = $1 LIMIT 1', [email]);
      if (existing.rowCount) throw fail(409, 'EMAIL_IN_USE', 'An account already uses this email.');
      let referredBy = null;
      const referralCode = String(body.referralCode || '').trim();
      if (referralCode) {
        const referralsError = serviceUnavailableError(controls, 'referrals');
        if (referralsError) throw referralsError;
        const referral = await client.query('SELECT id FROM teko_users WHERE lower(invite_code) = lower($1) LIMIT 1', [referralCode]);
        if (!referral.rowCount) throw fail(400, 'INVALID_REFERRAL_CODE', 'The referral code was not found.');
        referredBy = referral.rows[0].id;
      }
      const id = randomUUID();
      const inviteCode = await generateUniqueReferralCode(client, fullName);
      const passwordHash = await hashPassword(password);
      const created = await client.query(
        `INSERT INTO teko_users (id, email, full_name, phone, role, password_hash, invite_code, referred_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [id, email, fullName, phone, role, passwordHash, inviteCode, referredBy],
      );
      await client.query('INSERT INTO teko_user_settings (user_id) VALUES ($1)', [id]);
      const deviceActivity = await recordDeviceActivity(client, req, {
        user: created.rows[0],
        device: body.device,
        eventType: 'registration',
      });
      await persistCurrentLocation(client, id, currentLocation);
      const locationLabel = currentLocationAlertLabel(currentLocation);
      const registrationAlertData = {
        role,
        ...(created.rows[0].provider ? { provider: created.rows[0].provider } : {}),
        ...(locationLabel ? { locationLabel } : {}),
      };
      const registrationEvent = await recordSecurityEvent(client, req, {
        eventType: 'user.registration.success',
        severity: 'info',
        actorUserId: id,
        actorName: fullName,
        data: registrationAlertData,
        skipTelegram: true,
        returnDetails: true,
      });
      await createAdminNotification(client, {
        category: role === 'Vendeur' ? 'seller' : 'user',
        title: role === 'Vendeur' ? 'Nouveau vendeur inscrit' : 'Nouvelle inscription',
        body: `Un nouveau compte ${role.toLocaleLowerCase('fr')} a été créé.`,
        entityType: 'user',
        entityId: id,
        data: { userId: id, userName: fullName, role },
        telegram: false,
      });
      if (role === 'Vendeur') {
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'seller', $3, $4, $5::jsonb)`,
          [
            `notification-${randomUUID()}`,
            id,
            'Bienvenue dans votre espace vendeur',
            'Votre compte vendeur est créé. Finalisez votre vérification et créez votre première boutique.',
            JSON.stringify({
              type: 'seller_account_created',
              recipientRole: 'Vendeur',
              route: 'Vendeur',
              icon: 'storefront-outline',
            }),
          ],
        );
      }
      const session = await persistSession(client, id, deviceActivity.deviceId);
      await client.query('COMMIT');
      if (registrationEvent) {
        void deliverSecurityAlert(pool, req, {
          eventType: 'user.registration.success',
          severity: 'info',
          actorName: fullName,
          data: registrationAlertData,
          occurredAt: registrationEvent.occurredAt,
        }, `security-event:${registrationEvent.id}`).catch(() => {});
      }
      return sendJson(res, 201, { user: publicUser(created.rows[0]), ...session });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === '23505') throw fail(409, 'ACCOUNT_CONFLICT', 'Email, phone, or referral code is already in use.');
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === '/v1/auth/login') {
    req.authAction = 'login';
    await rateLimitAuth(req, null, 'login');
    const body = await readJson(req);
    const currentLocation = normalizeCurrentLocation(body.location);
    const email = normalizedEmail(body.email);
    assertAllowedAccountEmail(email);
    await rateLimitAuth(req, email, 'login', { includeIp: false });
    const currentControls = await readPlatformControls(pool);
    const loginError = serviceUnavailableError(currentControls, 'logins');
    if (loginError) throw loginError;
    const password = String(body.password || '');
    const result = await pool.query('SELECT * FROM teko_users WHERE lower(email) = $1 LIMIT 1', [email]);
    const account = result.rows[0];
    if (!account || account.disabled_at || !(await verifyPassword(password, account.password_hash))) {
      await recordDeviceActivity(pool, req, {
        device: body.device,
        eventType: 'login_failed',
      }).catch(() => {});
      throw fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const controls = await readPlatformControls(client);
      const loginError = serviceUnavailableError(controls, 'logins');
      if (loginError) throw loginError;
      const deviceActivity = await recordDeviceActivity(client, req, {
        user: account,
        device: body.device,
        eventType: 'login_success',
      });
      await persistCurrentLocation(client, account.id, currentLocation);
      const locationLabel = currentLocationAlertLabel(currentLocation);
      const loginAlertData = { role: account.role, ...(locationLabel ? { locationLabel } : {}) };
      const loginEvent = await recordSecurityEvent(client, req, {
        eventType: 'user.login.success',
        severity: 'info',
        actorUserId: account.id,
        actorName: account.full_name,
        data: loginAlertData,
        skipTelegram: true,
        returnDetails: true,
      });
      const session = await persistSession(client, account.id, deviceActivity.deviceId);
      await client.query('COMMIT');
      if (loginEvent) {
        void deliverSecurityAlert(pool, req, {
          eventType: 'user.login.success',
          severity: 'info',
          actorName: account.full_name,
          data: loginAlertData,
          occurredAt: loginEvent.occurredAt,
        }, `security-event:${loginEvent.id}`).catch(() => {});
      }
      return sendJson(res, 200, { user: publicUser(account), ...session });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === '/v1/admin/auth/login') {
    await rateLimitAuth(req, null, 'admin-login');
    const body = await readJson(req);
    const email = normalizedEmail(body.email);
    await rateLimitAuth(req, email, 'admin-login', { includeIp: false });
    const password = String(body.password || '');
    try {
      await verifyTurnstile({
        token: body.turnstileToken,
        action: 'admin_login',
        expectedHostname: adminPanel ? new URL(adminPanel.origin).hostname : null,
      });
    } catch (error) {
      if (error instanceof TurnstileError) throw fail(error.status, error.code, error.message);
      throw error;
    }
    const viaPanelProxy = url.pathname.startsWith(`${adminProxyPrefix}/`);
    if (viaPanelProxy && !matchesConfiguredAdminRequest(req, adminPanel, { requireLoginPath: true })) {
      return sendJson(res, 404, { error: 'NOT_FOUND' });
    }
    if (viaPanelProxy) {
      const configuredCredentialsMatch = matchesConfiguredAdminCredentials(email, password);
      if (configuredCredentialsMatch === null) {
        return sendJson(res, 503, { error: 'ADMIN_CREDENTIALS_NOT_CONFIGURED' });
      }
      if (!configuredCredentialsMatch) {
        await recordSecurityEvent(pool, req, {
          eventType: 'admin.login.failed',
          severity: 'high',
          data: { reason: 'configured_credentials_mismatch' },
        directTelegram: true,
        }).catch(() => {});
        return sendJson(res, 401, {
          error: 'INVALID_CREDENTIALS',
          message: 'Email ou mot de passe incorrect.',
        });
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 200) {
      if (!viaPanelProxy) return sendJson(res, 404, { error: 'NOT_FOUND' });
      await recordSecurityEvent(pool, req, {
        eventType: 'admin.login.failed',
        severity: 'high',
        data: { reason: 'invalid_credentials_format', errorCode: 'INVALID_CREDENTIALS_FORMAT', status: 400 },
        directTelegram: true,
      }).catch(() => {});
      throw fail(400, 'INVALID_CREDENTIALS_FORMAT', 'Enter a valid email address and password.');
    }
    const result = await pool.query(
      `SELECT u.*, a.admin_role, a.custom_permissions AS admin_custom_permissions
         FROM teko_admin_accounts a
         JOIN teko_users u ON u.id = a.user_id
        WHERE lower(u.email) = $1
          AND a.active = true
          AND u.disabled_at IS NULL
          AND u.role = 'Admin'
        LIMIT 1`,
      [email],
    );
    const account = result.rows[0];
    if (!account || !(await verifyPassword(password, account.password_hash))) {
      if (!viaPanelProxy) return sendJson(res, 404, { error: 'NOT_FOUND' });
      await recordSecurityEvent(pool, req, {
        eventType: 'admin.login.failed',
        severity: 'high',
        data: { attemptedEmail: email },
        directTelegram: true,
      });
      throw fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const session = await persistAdminSession(client, account.id);
      setAdminAuditActor({
        ...account,
        admin_role: account.admin_custom_permissions != null ? 'custom' : account.admin_role,
        session_scope: 'admin',
      });
      await writeAdminAudit(client, account.id, 'admin_session_created', 'admin_account', account.id, {
        adminRole: account.admin_custom_permissions != null ? 'custom' : account.admin_role,
      });
      await client.query('COMMIT');
      await recordSecurityEvent(pool, req, {
        eventType: 'admin.login.success',
        severity: 'info',
        actorUserId: account.id,
        actorName: account.full_name,
        data: { adminRole: account.admin_role },
        directTelegram: true,
      });
      if (viaPanelProxy) {
        const sessionCookie = serializeAdminSessionCookie(session.token, session.expiresAt);
        if (sessionCookie) res.setHeader('Set-Cookie', sessionCookie);
      }
      return sendJson(res, 200, { user: publicAdminUser(account), ...session });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'GET' && route === '/v1/admin/auth/turnstile-config') {
    try {
      res.setHeader('Cache-Control', 'no-store, private');
      return sendJson(res, 200, getPublicTurnstileConfig());
    } catch (error) {
      if (error instanceof TurnstileError) throw fail(error.status, error.code, error.message);
      throw error;
    }
  }

  if (req.method === 'POST' && route === '/v1/auth/google') {
    req.authAction = 'google';
    await rateLimitAuth(req, null, 'google');
    const body = await readJson(req);
    const currentLocation = normalizeCurrentLocation(body.location);
    let identity;
    try {
      identity = await verifyGoogleIdToken(body.idToken);
    } catch (error) {
      throw fail(
        error.status || 401,
        error.code || 'GOOGLE_TOKEN_INVALID',
        error.message || 'Google sign-in could not be verified.',
      );
    }
    assertAllowedAccountEmail(identity.email);
    await rateLimitAuth(req, identity.email, 'google-account', { includeIp: false });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const bySubject = await client.query(
        'SELECT * FROM teko_users WHERE google_sub = $1 LIMIT 1',
        [identity.sub],
      );
      const byEmail = await client.query(
        'SELECT * FROM teko_users WHERE lower(email) = $1 LIMIT 1',
        [identity.email],
      );
      const subjectAccount = bySubject.rows[0] || null;
      const emailAccount = byEmail.rows[0] || null;
      if (subjectAccount && emailAccount && subjectAccount.id !== emailAccount.id) {
        throw fail(409, 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account cannot be linked to the existing TEKO account.');
      }
      let account = subjectAccount || emailAccount;
      req.authAction = account ? 'login' : 'registration';
      if (account?.disabled_at) {
        throw fail(403, 'ACCOUNT_DISABLED', 'This account is unavailable.');
      }
      if (account?.role === 'Admin') {
        throw fail(403, 'GOOGLE_ADMIN_SIGN_IN_UNAVAILABLE', 'Administrator accounts use the administrator sign-in page.');
      }
      if (account?.google_sub && account.google_sub !== identity.sub) {
        throw fail(409, 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account cannot be linked to the existing TEKO account.');
      }

      const requestedRole = body.role === 'Vendeur' || body.role === 'Client' ? body.role : null;
      const phone = String(body.phone || '').trim().slice(0, 40);
      if (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) {
        throw fail(400, 'INVALID_PHONE', 'Enter a valid international phone number.');
      }
      const referralCode = String(body.referralCode || '').trim().slice(0, 12);
      const completeProfile = Boolean(phone && (account || requestedRole));

      if (!account || !account.phone) {
        const controls = await readPlatformControls(client);
        const registrationsError = serviceUnavailableError(controls, 'registrations');
        if (registrationsError) throw registrationsError;
      }

      if (account?.phone) {
        const controls = await readPlatformControls(client);
        const loginError = serviceUnavailableError(controls, 'logins');
        if (loginError) throw loginError;
        const linked = await client.query(
          `UPDATE teko_users
              SET google_sub = COALESCE(google_sub, $1),
                  provider = 'google',
                  updated_at = now()
            WHERE id = $2
              AND (google_sub IS NULL OR google_sub = $1)
            RETURNING *`,
          [identity.sub, account.id],
        );
        if (!linked.rowCount) {
          throw fail(409, 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account cannot be linked to the existing TEKO account.');
        }
        account = linked.rows[0];
        const deviceActivity = await recordDeviceActivity(client, req, {
          user: account,
          device: body.device,
          eventType: 'login_success',
        });
        await persistCurrentLocation(client, account.id, currentLocation);
        const locationLabel = currentLocationAlertLabel(currentLocation);
        const loginAlertData = {
          role: account.role,
          provider: 'google',
          ...(locationLabel ? { locationLabel } : {}),
        };
        const loginEvent = await recordSecurityEvent(client, req, {
          eventType: 'user.login.success',
          severity: 'info',
          actorUserId: account.id,
          actorName: account.full_name,
          data: loginAlertData,
          skipTelegram: true,
          returnDetails: true,
        });
        const session = await persistSession(client, account.id, deviceActivity.deviceId);
        await client.query('COMMIT');
        if (loginEvent) {
          void deliverSecurityAlert(pool, req, {
            eventType: 'user.login.success',
            severity: 'info',
            actorName: account.full_name,
            data: loginAlertData,
            occurredAt: loginEvent.occurredAt,
          }, `security-event:${loginEvent.id}`).catch(() => {});
        }
        return sendJson(res, 200, { user: publicUser(account), ...session });
      }

      if (!completeProfile) {
        await client.query('COMMIT');
        return sendJson(res, 200, {
          requiresProfileCompletion: true,
          profile: {
            name: account?.full_name || identity.fullName,
            email: account?.email || identity.email,
            role: account?.role || null,
          },
        });
      }

      const controls = await readPlatformControls(client);
      const registrationsError = serviceUnavailableError(controls, 'registrations');
      if (registrationsError) throw registrationsError;
      let referredBy = account?.referred_by || null;
      if (referralCode && !referredBy) {
        const referralsError = serviceUnavailableError(controls, 'referrals');
        if (referralsError) throw referralsError;
        const referral = await client.query(
          'SELECT id FROM teko_users WHERE lower(invite_code) = lower($1) LIMIT 1',
          [referralCode],
        );
        if (!referral.rowCount) throw fail(400, 'INVALID_REFERRAL_CODE', 'The referral code was not found.');
        referredBy = referral.rows[0].id;
      }

      let deviceEvent = 'registration';
      if (account) {
        const updated = await client.query(
          `UPDATE teko_users
              SET google_sub = COALESCE(google_sub, $1),
                  provider = 'google',
                  phone = COALESCE(NULLIF(phone, ''), $2),
                  referred_by = COALESCE(referred_by, $3),
                  updated_at = now()
            WHERE id = $4
              AND (google_sub IS NULL OR google_sub = $1)
            RETURNING *`,
          [identity.sub, phone, referredBy, account.id],
        );
        if (!updated.rowCount) {
          throw fail(409, 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account cannot be linked to the existing TEKO account.');
        }
        account = updated.rows[0];
        deviceEvent = 'login_success';
      } else {
        const id = randomUUID();
        const inviteCode = await generateUniqueReferralCode(client, identity.fullName);
        const passwordHash = await hashPassword(randomBytes(48).toString('hex'));
        const created = await client.query(
          `INSERT INTO teko_users
            (id, email, full_name, phone, role, password_hash, provider, google_sub, invite_code, referred_by)
           VALUES ($1, $2, $3, $4, $5, $6, 'google', $7, $8, $9)
           RETURNING *`,
          [id, identity.email, identity.fullName, phone, requestedRole, passwordHash, identity.sub, inviteCode, referredBy],
        );
        account = created.rows[0];
        await client.query('INSERT INTO teko_user_settings (user_id) VALUES ($1)', [id]);
        await createAdminNotification(client, {
          category: requestedRole === 'Vendeur' ? 'seller' : 'user',
          title: requestedRole === 'Vendeur' ? 'Nouveau vendeur inscrit' : 'Nouvelle inscription',
          body: `Un nouveau compte ${requestedRole.toLocaleLowerCase('fr')} a été créé.`,
          entityType: 'user',
          entityId: id,
          data: { userId: id, userName: identity.fullName, role: requestedRole, provider: 'google' },
          telegram: false,
        });
        if (requestedRole === 'Vendeur') {
          await client.query(
            `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
             VALUES ($1, $2, 'seller', $3, $4, $5::jsonb)`,
            [
              `notification-${randomUUID()}`,
              id,
              'Bienvenue dans votre espace vendeur',
              'Votre compte vendeur est créé. Finalisez votre vérification et créez votre première boutique.',
              JSON.stringify({
                type: 'seller_account_created',
                recipientRole: 'Vendeur',
                route: 'Vendeur',
                icon: 'storefront-outline',
              }),
            ],
          );
        }
      }

      const deviceActivity = await recordDeviceActivity(client, req, {
        user: account,
        device: body.device,
        eventType: deviceEvent,
      });
      await persistCurrentLocation(client, account.id, currentLocation);
      const authEventType = deviceEvent === 'login_success'
        ? 'user.login.success'
        : 'user.registration.success';
      const locationLabel = currentLocationAlertLabel(currentLocation);
      const authAlertData = {
        role: account.role,
        provider: 'google',
        ...(locationLabel ? { locationLabel } : {}),
      };
      const authEvent = await recordSecurityEvent(client, req, {
        eventType: authEventType,
        severity: 'info',
        actorUserId: account.id,
        actorName: account.full_name,
        data: authAlertData,
        skipTelegram: true,
        returnDetails: true,
      });
      const session = await persistSession(client, account.id, deviceActivity.deviceId);
      await client.query('COMMIT');
      if (authEvent) {
        void deliverSecurityAlert(pool, req, {
          eventType: authEventType,
          severity: 'info',
          actorName: account.full_name,
          data: authAlertData,
          occurredAt: authEvent.occurredAt,
        }, `security-event:${authEvent.id}`).catch(() => {});
      }
      return sendJson(res, deviceEvent === 'registration' ? 201 : 200, { user: publicUser(account), ...session });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === '23505') throw fail(409, 'ACCOUNT_CONFLICT', 'Email, phone, or referral code is already in use.');
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === GOMBO_CALLBACK_PATH) {
    await assertRateLimit(pool, req, {
      action: 'provider:gombo-callback',
      ipLimit: { max: 300, windowMs: 60_000 },
      blockMs: 30_000,
    });
    return sendJson(res, 200, await processGomboCallback(req));
  }
  if (req.method === 'POST' && route === FEEXPAY_CALLBACK_PATH) {
    await assertRateLimit(pool, req, {
      action: 'provider:feexpay-callback',
      ipLimit: { max: 300, windowMs: 60_000 },
      blockMs: 30_000,
    });
    return sendJson(res, 200, await processFeexPayCallback(req));
  }

  const user = await authenticatedUser(req);
  if (
    url.pathname.startsWith('/v1/admin/')
    && route !== '/v1/admin/auth/login'
    && user?.session_scope !== 'admin'
  ) {
    if (
      url.pathname.startsWith(`${adminProxyPrefix}/`)
      && route === '/v1/admin/auth/me'
    ) {
      res.setHeader('Set-Cookie', clearAdminSessionCookie());
    }
    return sendJson(res, 404, { error: 'NOT_FOUND' });
  }
  if (!user && route.startsWith('/v1/')) {
    await assertRateLimit(pool, req, {
      action: 'public:api',
      ipLimit: { max: 600, windowMs: 60_000 },
      blockMs: 30_000,
    });
  }
  if (user?.session_scope === 'admin') {
    req.adminActor = user;
    setAdminAuditActor(user);
  }
  const requestMethod = String(req.method || '').toUpperCase();
  const mutatingRequest = !['GET', 'HEAD', 'OPTIONS'].includes(requestMethod);
  if (user?.session_scope === 'user' && route.startsWith('/v1/')) {
    await assertRateLimit(pool, req, {
      action: 'user:api',
      userId: user.id,
      ipLimit: { max: 600, windowMs: 60_000 },
      identityLimit: { max: 300, windowMs: 60_000 },
      blockMs: 30_000,
    });
  }
  if (route.startsWith('/v1/admin/') && route !== '/v1/admin/auth/login') {
    await assertRateLimit(pool, req, {
      action: 'admin:api',
      userId: user?.session_scope === 'admin' ? user.id : null,
      ipLimit: { max: 240, windowMs: 60_000 },
      identityLimit: { max: 180, windowMs: 60_000 },
      blockMs: 30_000,
    });
    if (mutatingRequest) {
      await assertRateLimit(pool, req, {
        action: 'admin:write',
        userId: user?.session_scope === 'admin' ? user.id : null,
        ipLimit: { max: 60, windowMs: 60_000 },
        identityLimit: { max: 30, windowMs: 60_000 },
        blockMs: 30_000,
      });
      if (/^\/v1\/admin\/(orders\/[^/]+\/payment|withdrawals\/[^/]+\/status|refunds\/[^/]+\/(payout|check))$/.test(route)) {
        await assertRateLimit(pool, req, {
          action: 'admin:financial-write',
          userId: user?.session_scope === 'admin' ? user.id : null,
          ipLimit: { max: 20, windowMs: 60_000 },
          identityLimit: { max: 10, windowMs: 60_000 },
          blockMs: 30_000,
        });
      }
    }
  } else if (user?.session_scope === 'user' && route.startsWith('/v1/') && mutatingRequest) {
    await assertRateLimit(pool, req, {
      action: 'user:write',
      userId: user.id,
      ipLimit: { max: 300, windowMs: 60_000 },
      identityLimit: { max: 180, windowMs: 60_000 },
      blockMs: 30_000,
    });
    if (
      requestMethod === 'POST'
      && (
        route === '/v1/orders'
        || route === '/v1/referrals/convert'
        || route === '/v1/referrals/withdrawals'
        || route === '/v1/seller/withdrawals'
      )
    ) {
      const isWithdrawal = route.endsWith('/withdrawals');
      await assertRateLimit(pool, req, {
        action: isWithdrawal ? `transaction:${route.endsWith('/seller/withdrawals') ? 'seller-withdrawal' : 'referral-withdrawal'}` : `transaction:${route.endsWith('/orders') ? 'order' : 'referral-conversion'}`,
        userId: user.id,
        ipLimit: { max: isWithdrawal ? 4 : 10, windowMs: 30_000 },
        identityLimit: { max: isWithdrawal ? 2 : 5, windowMs: 30_000 },
        blockMs: 30_000,
      });
    }
  }

  if (req.method === 'POST' && route === '/v1/app/update-events') {
    await readJson(req);
    const identity = await updateIdentityForRequest(req, user);
    if (!identity) throw fail(400, 'APP_UPDATE_IDENTITY_REQUIRED', 'A supported TEKO installation is required.');
    const policy = await getPublicUpdatePolicy(pool, identity.platform, identity);
    await recordAppUpdateStatus(pool, {
      identity,
      state: policy.status,
      userId: user?.session_scope === 'user' ? user.id : null,
    });
    return sendJson(res, 200, { ok: true, status: policy.status });
  }

  const updateIdentity = await updateIdentityForRequest(req, user);
  if (
    updateIdentity
    && user?.session_scope !== 'admin'
    && !(req.method === 'POST' && route === '/v1/auth/logout')
  ) {
    const updateConfig = await loadAppUpdateConfig(pool);
    const decision = decideUpdate(updateConfig[updateIdentity.platform], updateIdentity);
    if (decision.status === 'required') {
      const policy = await getPublicUpdatePolicy(pool, updateIdentity.platform, updateIdentity);
      return sendJson(res, 426, {
        error: 'APP_UPDATE_REQUIRED',
        message: policy.message,
        updatePolicy: policy,
      });
    }
  }

  if (req.method === 'POST' && route === '/v1/me/device') {
    ensureAuth(user);
    const body = await readJson(req);
    const deviceActivity = body.device
      ? await recordDeviceActivity(pool, req, {
        user,
        device: body.device,
        eventType: 'device_refresh',
      })
      : { deviceId: null };
    await persistCurrentLocation(pool, user.id, body.location);
    if (deviceActivity.deviceId) {
      await pool.query(
        'UPDATE teko_sessions SET device_id = $2 WHERE token_hash = $1',
        [user.token_hash, deviceActivity.deviceId],
      );
    }
    return sendJson(res, 200, { ok: true, registered: Boolean(deviceActivity.deviceId) });
  }

  if (req.method === 'GET' && route === '/v1/me/devices') {
    ensureDeviceManagementAccess(user);
    return sendJson(res, 200, { devices: await listConnectedDevices(user) });
  }

  const connectedDeviceTrustMatch = route.match(/^\/v1\/me\/devices\/([A-Za-z0-9_-]{1,180})\/trust$/);
  if (connectedDeviceTrustMatch && req.method === 'PATCH') {
    ensureDeviceManagementAccess(user);
    const deviceId = connectedDeviceTrustMatch[1];
    const body = await readJson(req);
    if (typeof body.trusted !== 'boolean') {
      throw fail(400, 'DEVICE_TRUST_VALUE_REQUIRED', 'Choose whether this device is trusted.');
    }
    if (deviceId.startsWith('legacy-session-')) {
      throw fail(404, 'DEVICE_NOT_FOUND', 'This device is not available for trust settings.');
    }
    const updated = await pool.query(
      `UPDATE teko_device_user_links
          SET trusted_at = CASE
            WHEN $3 THEN COALESCE(trusted_at, now())
            ELSE NULL
          END
        WHERE user_id = $1
          AND device_id = $2
          AND EXISTS (
            SELECT 1 FROM teko_sessions
             WHERE user_id = $1
               AND device_id = $2
               AND expires_at > now()
          )`,
      [user.id, deviceId, body.trusted],
    );
    if (!updated.rowCount) throw fail(404, 'DEVICE_NOT_FOUND', 'This device is not connected to the account.');
    return sendJson(res, 200, { ok: true, devices: await listConnectedDevices(user) });
  }

  const connectedDeviceDisconnectMatch = route.match(/^\/v1\/me\/devices\/([A-Za-z0-9_-]{1,180})$/);
  if (connectedDeviceDisconnectMatch && req.method === 'DELETE') {
    ensureDeviceManagementAccess(user);
    if (!canManageOtherDevices(user.session_created_at)) {
      throw fail(
        403,
        'DEVICE_MANAGEMENT_UNAVAILABLE',
        'Pour des raisons de sécurité, cette action n’est pas disponible pour le moment.',
      );
    }
    const deviceId = connectedDeviceDisconnectMatch[1];
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let revokedCount = 0;
      if (deviceId.startsWith('legacy-session-')) {
        const legacySessions = await client.query(
          `SELECT token_hash
             FROM teko_sessions
            WHERE user_id = $1 AND device_id IS NULL AND expires_at > now()`,
          [user.id],
        );
        const session = legacySessions.rows.find(
          (row) => legacyDeviceSessionReference(user.id, row.token_hash) === deviceId,
        );
        if (!session) throw fail(404, 'DEVICE_NOT_FOUND', 'This device is not connected to the account.');
        if (session.token_hash === user.token_hash) {
          throw fail(409, 'CURRENT_DEVICE_CANNOT_BE_DISCONNECTED', 'Déconnectez-vous de cet appareil depuis le compte.');
        }
        const deleted = await client.query(
          'DELETE FROM teko_sessions WHERE user_id = $1 AND token_hash = $2 AND device_id IS NULL',
          [user.id, session.token_hash],
        );
        revokedCount = deleted.rowCount;
      } else {
        const linkedDevice = await client.query(
          `SELECT 1
             FROM teko_device_user_links l
            WHERE l.user_id = $1
              AND l.device_id = $2
              AND EXISTS (
                SELECT 1 FROM teko_sessions
                 WHERE user_id = $1
                   AND device_id = $2
                   AND expires_at > now()
              )
            LIMIT 1`,
          [user.id, deviceId],
        );
        if (!linkedDevice.rowCount) throw fail(404, 'DEVICE_NOT_FOUND', 'This device is not connected to the account.');
        const currentDevice = await client.query(
          `SELECT 1
             FROM teko_sessions
            WHERE user_id = $1 AND device_id = $2
              AND token_hash = $3 AND expires_at > now()
            LIMIT 1`,
          [user.id, deviceId, user.token_hash],
        );
        if (currentDevice.rowCount) {
          throw fail(409, 'CURRENT_DEVICE_CANNOT_BE_DISCONNECTED', 'Déconnectez-vous de cet appareil depuis le compte.');
        }
        const deleted = await client.query(
          `DELETE FROM teko_sessions
            WHERE user_id = $1 AND device_id = $2 AND expires_at > now()`,
          [user.id, deviceId],
        );
        revokedCount = deleted.rowCount;
        await client.query(
          'DELETE FROM teko_push_tokens WHERE user_id = $1 AND device_id = $2',
          [user.id, deviceId],
        );
      }
      if (!revokedCount) throw fail(404, 'DEVICE_NOT_FOUND', 'This device is not connected to the account.');
      await client.query('COMMIT');
      return sendJson(res, 200, { ok: true, revokedSessions: revokedCount });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === '/v1/seller/ai/product-content') {
    ensureSeller(user);
    const body = await readJson(req);
    const input = normalizeProductAiRequest(body);
    await assertRateLimit(pool, req, {
      action: 'seller:ai-product',
      userId: user.id,
      ipLimit: { max: 24, windowMs: 15 * 60_000 },
      identityLimit: { max: 8, windowMs: 15 * 60_000 },
      blockMs: 30_000,
    });
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted' LIMIT 1",
      [input.shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Create or select your shop first.');
    const images = await readSellerProductImagesForAi(pool, {
      ownerId: user.id,
      shopId: input.shopId,
      assetIds: input.mediaAssetIds,
    });
    if (!String(process.env.GEMINI_API_KEY || '').trim()) {
      throw fail(503, 'TEKO_AI_NOT_CONFIGURED', 'TEKO AI n’est pas encore configuré sur le serveur.');
    }
    const limit = dailySellerLimit();
    const requestCount = await recordSellerAiRequest(pool, user.id, limit);
    const content = await generateProductContent({
      mode: input.mode,
      details: input.details,
      images,
    });
    return sendJson(res, 200, {
      content,
      usage: { requestCount, dailyLimit: limit },
    });
  }

  if (req.method === 'POST' && route === '/v1/seller/media') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '').trim();
    if (!shopId) throw fail(400, 'SHOP_REQUIRED', 'Choose a shop before uploading product photos.');
    const purpose = String(url.searchParams.get('purpose') || 'product_image');
    if (!['product_image', 'shop_logo', 'shop_banner'].includes(purpose)) {
      throw fail(400, 'INVALID_MEDIA_PURPOSE', 'Choose a supported image purpose.');
    }
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted' LIMIT 1",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const asset = await uploadSellerPublicImage(req, pool, { ownerId: user.id, shopId, purpose });
    return sendJson(res, 201, { asset });
  }

  if (req.method === 'POST' && route === '/v1/seller/kyc/files') {
    ensureSeller(user);
    try {
      const fileKind = String(url.searchParams.get('kind') || '');
      if (!['documentFront', 'documentBack', 'selfieWithDocument'].includes(fileKind)) {
        throw fail(400, 'INVALID_KYC_FILE_KIND', 'Choose a valid identity document photo type.');
      }
      const asset = await uploadKycImage(req, pool, { ownerId: user.id, fileKind });
      return sendJson(res, 201, { asset });
    } catch (error) {
      await reportKycOperationalFailure(error, { userId: user.id, operation: 'photo_upload' });
      throw error;
    }
  }

  if (req.method === 'GET' && route === '/v1/admin/auth/me') {
    ensureAdmin(user);
    return sendJson(res, 200, {
      user: publicAdminUser(user),
      expiresAt: user.session_expires_at,
    });
  }

  if (req.method === 'POST' && route === '/v1/admin/auth/logout') {
    ensureAdmin(user);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM teko_admin_sessions WHERE token_hash = $1', [user.token_hash]);
      await writeAdminAudit(client, user.id, 'admin_session_revoked', 'admin_account', user.id, { adminRole: user.admin_role });
      await client.query('COMMIT');
      if (url.pathname.startsWith(`${adminProxyPrefix}/`)) {
        res.setHeader('Set-Cookie', clearAdminSessionCookie());
      }
      return sendJson(res, 200, { ok: true });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === '/v1/auth/logout') {
    ensureAuth(user);
    const token = String(req.headers.authorization || '').slice(7).trim();
    await pool.query('DELETE FROM teko_sessions WHERE token_hash = $1', [hashToken(token)]);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && route === '/v1/auth/me') {
    ensureAuth(user);
    return sendJson(res, 200, { user: publicUser(user) });
  }

  const refundPayoutMatch = route.match(/^\/v1\/admin\/refunds\/([A-Za-z0-9_-]{1,100})\/(payout|check)$/);
  if (refundPayoutMatch && req.method === 'POST') {
    ensureAdmin(user, 'finance.manage');
    const orderId = refundPayoutMatch[1];
    if (refundPayoutMatch[2] === 'payout') {
      const body = await readJson(req);
      return sendJson(res, 200, await executeAdminRefundPayout(orderId, user, req, body));
    }
    return sendJson(res, 200, await checkAdminRefundPayout(orderId, user, req));
  }

  await handleAdminRoute(req, res, url, route, user);
  if (res.headersSent) return;

  if (req.method === 'PATCH' && route === '/v1/me') {
    ensureAuth(user);
    const body = await readJson(req);
    const suppliedProfile = body.profile && typeof body.profile === 'object' ? body.profile : {};
    const profilePatch = sanitizeSelfProfilePatch(suppliedProfile);
    const result = await pool.query(
      `UPDATE teko_users
          SET profile = (profile - ARRAY['__proto__', 'constructor', 'prototype']::text[]) || $2::jsonb,
              updated_at = now()
       WHERE id = $1 RETURNING *`,
      [user.id, JSON.stringify(profilePatch)],
    );
    return sendJson(res, 200, { user: publicUser(result.rows[0]) });
  }

  if (req.method === 'POST' && route === '/v1/auth/password') {
    ensureAuth(user);
    const body = await readJson(req);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (newPassword.length < 8) throw fail(400, 'WEAK_PASSWORD', 'Use a password with at least 8 characters.');
    if (!(await verifyPassword(currentPassword, user.password_hash))) throw fail(401, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
    const passwordHash = await hashPassword(newPassword);
    const token = String(req.headers.authorization || '').slice(7).trim();
    const currentTokenHash = hashToken(token);
    await pool.query('UPDATE teko_users SET password_hash = $2, updated_at = now() WHERE id = $1', [user.id, passwordHash]);
    await pool.query('DELETE FROM teko_sessions WHERE user_id = $1 AND token_hash <> $2', [user.id, currentTokenHash]);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && route === '/v1/payment-config') {
    const { config } = await readPaymentConfig(pool);
    res.setHeader('Cache-Control', 'no-store');
    return sendJson(res, 200, publicPaymentConfig(config));
  }

  if (req.method === 'GET' && route === '/v1/support/contact') {
    res.setHeader('Cache-Control', 'no-store');
    return sendJson(res, 200, publicSupportContact(await readSupportContact(pool)));
  }

  if (req.method === 'GET' && route === '/v1/bootstrap') {
    ensureAuth(user);
    const productPageOptions = sellerProductPageOptions(url);
    const cursorPredicate = productPageOptions.updatedAt
      ? 'AND (p.updated_at, p.id) < ($2::timestamptz, $3::text)'
      : '';
    const limitParameter = productPageOptions.updatedAt ? '$4' : '$2';
    const productQueryParams = productPageOptions.updatedAt
      ? [user.id, productPageOptions.updatedAt, productPageOptions.id, productPageOptions.limit + 1]
      : [user.id, productPageOptions.limit + 1];
    const [settings, shops, products, orders, paymentAttempts, favorites, follows, notifications, cart, reports, referrals, codes, ads, withdrawalAccounts, withdrawals] = await Promise.all([
      pool.query('SELECT settings FROM teko_user_settings WHERE user_id = $1', [user.id]),
      pool.query("SELECT * FROM teko_shops WHERE owner_id = $1 AND status <> 'deleted' ORDER BY updated_at DESC", [user.id]),
      pool.query(
        `SELECT ${SELLER_PRODUCT_LIST_COLUMNS}
           FROM teko_products p
          JOIN teko_shops s ON s.id = p.shop_id
         WHERE p.owner_id = $1 AND s.status <> 'deleted'
           ${cursorPredicate}
         ORDER BY p.updated_at DESC, p.id DESC
         LIMIT ${limitParameter}`,
        productQueryParams,
      ),
      listOrders(user),
      listPaymentAttempts(user),
      pool.query('SELECT product_id FROM teko_favorites WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
      pool.query('SELECT shop_id FROM teko_shop_follows WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
      pool.query('SELECT id, category, title, body, data, read_at, created_at FROM teko_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200', [user.id]),
      pool.query(
        `SELECT c.product_id, c.variant_key, c.quantity, c.data, p.name, p.category, p.price, p.stock, p.data AS product_data, p.product_type
           FROM teko_cart_items c LEFT JOIN teko_products p ON p.id = c.product_id
          WHERE c.user_id = $1 ORDER BY c.updated_at DESC`,
        [user.id],
      ),
      pool.query('SELECT id, order_id, issues, details, status, created_at, updated_at FROM teko_order_reports WHERE reporter_id = $1 ORDER BY created_at DESC LIMIT 200', [user.id]),
      pool.query('SELECT id, type, coins_delta, amount_xof, status, data, created_at FROM teko_referral_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 500', [user.id]),
      listSellerCodes(pool, user.id),
      pool.query(
        `SELECT a.id, a.shop_id, a.product_id, a.status, a.starts_at, a.ends_at, a.data, a.created_at, a.updated_at
           FROM teko_ads a JOIN teko_shops s ON s.id = a.shop_id
          WHERE a.owner_id = $1 AND s.status <> 'deleted'
          ORDER BY a.created_at DESC LIMIT 200`,
        [user.id],
      ),
      pool.query(
        `SELECT a.id, a.shop_id, a.operator_id, a.owner_name, a.phone, a.data, a.created_at, a.updated_at
           FROM teko_withdrawal_accounts a JOIN teko_shops s ON s.id = a.shop_id
          WHERE a.owner_id = $1 AND s.status <> 'deleted'
          ORDER BY a.created_at DESC`,
        [user.id],
      ),
      pool.query('SELECT id, shop_id, account_id, amount, fee_amount, payout_amount, status, data, created_at, updated_at FROM teko_withdrawals WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 200', [user.id]),
    ]);
    const productPage = sellerProductPage(products, productPageOptions.limit);
    return sendJson(res, 200, {
      user: publicUser(user),
      settings: settings.rows[0]?.settings || { notifications: true, promotions: true },
      shops: shops.rows.map(asShop),
      products: productPage.products,
      productsPagination: productPage.pagination,
      orders,
      paymentAttempts,
      cart: cart.rows.map((row) => ({
        p: {
          ...(row.product_data || {}),
          id: row.product_id,
          name: row.name,
          cat: row.category,
          price: Number(row.price),
          stock: row.stock,
          productType: row.product_type,
        },
        q: row.quantity,
        ...row.data,
        variantKey: row.variant_key || '',
      })),
      favorites: favorites.rows.map((row) => row.product_id),
      followedShops: follows.rows.map((row) => row.shop_id),
      notifications: notifications.rows,
      orderReports: reports.rows,
      referralTransactions: referrals.rows.map((row) => ({ ...row.data, id: row.id, userId: user.id, type: row.type, coinsDelta: row.coins_delta, xofDelta: Number(row.amount_xof), status: row.status, createdAt: row.created_at })),
      sellerCodes: codes,
      ads: ads.rows.map((row) => ({ ...row.data, id: row.id, targetType: sellerAdTargetType(row), shopId: row.shop_id, productId: row.product_id, status: row.status, startsAt: row.starts_at, endsAt: row.ends_at, createdAt: row.created_at, updatedAt: row.updated_at })),
      withdrawalAccounts: withdrawalAccounts.rows.map((row) => ({ ...row.data, id: row.id, shopId: row.shop_id, operatorId: row.operator_id, ownerName: row.owner_name, phone: row.phone, createdAt: row.created_at, updatedAt: row.updated_at })),
      withdrawals: withdrawals.rows.map((row) => ({ ...row.data, id: row.id, shopId: row.shop_id, accountId: row.account_id, amount: Number(row.amount), feeAmount: Number(row.fee_amount), payoutAmount: Number(row.payout_amount), status: row.status, createdAt: row.created_at, updatedAt: row.updated_at })),
    });
  }

  if (route === '/v1/seller/kyc' && req.method === 'GET') {
    ensureSeller(user);
    const result = await pool.query(
      `SELECT id, document_type, status, review_note, consent_at, created_at, updated_at
         FROM teko_seller_kyc_submissions
        WHERE owner_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [user.id],
    );
    return sendJson(res, 200, { submission: result.rows[0] || null });
  }

  if (route === '/v1/seller/kyc' && req.method === 'POST') {
    ensureSeller(user);
    try {
    const body = await readJson(req, MAX_KYC_BODY_BYTES);
    const documentType = String(body.documentType || '');
    const fullName = String(body.fullName || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    const dateOfBirth = normalizeKycDateOfBirth(body.dateOfBirth);
    const phone = String(body.phone || '').trim().replace(/[^\d+]/g, '');
    const address = String(body.address || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (fullName.length < 3 || fullName.length > 120) throw fail(400, 'INVALID_KYC_NAME', 'Enter the full name shown on your identity document.');
    if (!/^\+?\d{8,15}$/.test(phone)) throw fail(400, 'INVALID_KYC_PHONE', 'Enter a valid phone number.');
    if (address.length < 5 || address.length > 250) throw fail(400, 'INVALID_KYC_ADDRESS', 'Enter a complete address of up to 250 characters.');
    if (body.consent !== true) throw fail(400, 'KYC_CONSENT_REQUIRED', 'Confirm how TEKO will use your verification information.');
    const documentNumberHash = documentNumberFingerprint(body.documentNumber);
    const stagedUpload = body.files
      && typeof body.files === 'object'
      && !Array.isArray(body.files)
      && Object.values(body.files).every((value) => typeof value === 'string');
    const stagedFiles = stagedUpload
      ? await getStagedKycFiles(user.id, documentType, body.files)
      : null;
    const files = stagedUpload ? null : parseKycFiles(documentType, body.files);
    const activeForOwner = await pool.query(
      `SELECT id, status FROM teko_seller_kyc_submissions
        WHERE owner_id = $1 AND status IN ('pending', 'approved')
        ORDER BY created_at DESC LIMIT 1`,
      [user.id],
    );
    if (activeForOwner.rowCount) {
      return sendJson(res, 409, {
        error: 'KYC_ALREADY_SUBMITTED',
        message: activeForOwner.rows[0].status === 'approved'
          ? 'Your identity is already verified.'
          : 'Your verification is already awaiting review.',
        status: activeForOwner.rows[0].status,
      });
    }
    const duplicateDocument = await pool.query(
      `SELECT owner_id FROM teko_seller_kyc_fingerprints
        WHERE document_number_hmac = $1
        LIMIT 1`,
      [documentNumberHash],
    );
    if (duplicateDocument.rowCount && duplicateDocument.rows[0].owner_id !== user.id) {
      await recordDuplicateKycDocumentAttempt(pool, {
        attemptedOwnerId: user.id,
        existingOwnerId: duplicateDocument.rows[0].owner_id,
        documentType,
      });
      return sendJson(res, 409, {
        error: 'DUPLICATE_KYC_DOCUMENT',
        message: 'This identity document has already been used for verification. Contact TEKO support if you believe this is an error.',
      });
    }

    const id = `kyc-${randomUUID()}`;
    const storedFiles = stagedFiles || await storeKycFiles(id, files);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const activeCheck = await client.query(
        `SELECT id, status FROM teko_seller_kyc_submissions
          WHERE owner_id = $1 AND status IN ('pending', 'approved')
          FOR UPDATE`,
        [user.id],
      );
      if (activeCheck.rowCount) throw fail(409, 'KYC_ALREADY_SUBMITTED', 'A verification is already active for this seller.');
      await client.query(
        `INSERT INTO teko_seller_kyc_fingerprints (document_number_hmac, owner_id)
         VALUES ($1, $2)
         ON CONFLICT (document_number_hmac) DO NOTHING`,
        [documentNumberHash, user.id],
      );
      const fingerprint = await client.query(
        'SELECT owner_id FROM teko_seller_kyc_fingerprints WHERE document_number_hmac = $1 FOR UPDATE',
        [documentNumberHash],
      );
      if (!fingerprint.rowCount || fingerprint.rows[0].owner_id !== user.id) {
        throw fail(409, 'DUPLICATE_KYC_DOCUMENT', 'This identity document has already been used for verification.');
      }
      await client.query(
        `INSERT INTO teko_seller_kyc_submissions
          (id, owner_id, document_type, document_number_hmac, full_name, date_of_birth, phone, address, status, consent_at, consent_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', now(), 'seller-kyc-v1')`,
        [id, user.id, documentType, documentNumberHash, fullName, dateOfBirth, phone, address],
      );
      for (const file of storedFiles) {
        await client.query(
          `INSERT INTO teko_seller_kyc_files
             (id, submission_id, owner_id, file_kind, storage_key, mime_type, byte_size, storage_provider, checksum_sha256)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            `kyc-file-${randomUUID()}`,
            id,
            user.id,
            file.kind,
            file.storageKey,
            file.mimeType,
            file.byteSize,
            file.storageProvider || 'local',
            file.checksumSha256 || null,
          ],
        );
      }
      if (stagedFiles) {
        await client.query(
          'DELETE FROM teko_media_assets WHERE id = ANY($1::text[]) AND owner_id = $2 AND is_private = true',
          [stagedFiles.map((file) => file.uploadId), user.id],
        );
      }
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'seller_kyc_submitted', 'seller_kyc', $3, $4::jsonb)`,
        [`audit-${randomUUID()}`, user.id, id, JSON.stringify({ documentType, fileCount: storedFiles.length })],
      );
      await createAdminNotification(client, {
        category: 'kyc',
        title: 'Nouvelle demande de vérification',
        body: `Un dossier KYC est prêt à examiner pour ${user.full_name}.`,
        entityType: 'seller_kyc',
        entityId: id,
        data: { ownerId: user.id, documentType },
      });
      await client.query('COMMIT');
      return sendJson(res, 201, {
        submission: { id, documentType, status: 'pending', createdAt: new Date().toISOString() },
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (!stagedFiles) await removeKycFiles(storedFiles).catch(() => {});
      if (error.code === 'DUPLICATE_KYC_DOCUMENT'
        || error.constraint === 'teko_seller_kyc_active_document_uq'
        || error.constraint === 'teko_seller_kyc_fingerprints_pkey') {
        const duplicateOwner = await pool.query(
          `SELECT owner_id FROM teko_seller_kyc_fingerprints
            WHERE document_number_hmac = $1
            LIMIT 1`,
          [documentNumberHash],
        );
        if (duplicateOwner.rowCount && duplicateOwner.rows[0].owner_id !== user.id) {
          await recordDuplicateKycDocumentAttempt(pool, {
            attemptedOwnerId: user.id,
            existingOwnerId: duplicateOwner.rows[0].owner_id,
            documentType,
          });
        }
        throw fail(409, 'DUPLICATE_KYC_DOCUMENT', 'This identity document has already been used for verification. Contact TEKO support if you believe this is an error.');
      }
      if (error.code === '23505') {
        throw fail(409, 'KYC_ALREADY_SUBMITTED', 'A verification is already active for this seller.');
      }
      throw error;
    } finally {
      client.release();
    }
    } catch (error) {
      await reportKycOperationalFailure(error, { userId: user.id, operation: 'submission' });
      throw error;
    }
  }

  const shopCollection = route === '/v1/shops';
  const shopMatch = route.match(/^\/v1\/shops\/([A-Za-z0-9_-]{1,100})$/);
  if (shopCollection && req.method === 'GET') {
    ensureSeller(user);
    const result = await pool.query(
      `SELECT s.*, u.profile->>'kycStatus' AS seller_kyc_status,
              EXISTS (
                SELECT 1 FROM teko_seller_certification_subscriptions c
                 WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
              ) AS active_certification,
              (
                SELECT max(c.expires_at) FROM teko_seller_certification_subscriptions c
                 WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
              ) AS active_certification_expires_at
         FROM teko_shops s
         JOIN teko_users u ON u.id = s.owner_id
        WHERE s.owner_id = $1 AND s.status <> 'deleted'
        ORDER BY s.updated_at DESC`,
      [user.id],
    );
    return sendJson(res, 200, { shops: result.rows.map(asShop) });
  }
  if (shopCollection && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const name = String(body.name || '').trim().slice(0, 120);
    if (name.length < 2) throw fail(400, 'INVALID_SHOP_NAME', 'Enter a shop name.');
    const id = `shop-${randomUUID()}`;
    const sourceData = body.data && typeof body.data === 'object' ? body.data : body;
    const data = {
      ...sanitizeSellerShopDataPatch(sourceData),
      kycStatus: user.profile?.kycStatus || 'pending',
    };
    if (data.logo) {
      data.logo = await validateShopLogoAsset(pool, { ownerId: user.id, shopId: null, logo: data.logo });
    }
    if (data.banner) {
      data.banner = await validateShopBannerAsset(pool, { ownerId: user.id, shopId: null, banner: data.banner });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO teko_shops (id, owner_id, name, status, visibility, city, data)
         VALUES ($1, $2, $3, 'draft', 'private', $4, $5::jsonb)
         RETURNING *`,
        [id, user.id, name, String(body.city || data.city || '').trim(), JSON.stringify(data)],
      );
      const notificationData = {
        type: 'seller_shop_created',
        recipientRole: 'Vendeur',
        route: 'SellerShop',
        shopId: id,
        icon: 'storefront-outline',
      };
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'seller', $3, $4, $5::jsonb)`,
        [
          `notification-${randomUUID()}`,
          user.id,
          'Boutique créée',
          `Votre boutique « ${name} » a été créée. Ajoutez vos produits pour commencer à vendre.`,
          JSON.stringify(notificationData),
        ],
      );
      await client.query('COMMIT');
      const savedShop = await getShopWithCertification(pool, id);
      return sendJson(res, 201, { shop: asShop(savedShop || result.rows[0]) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  if (shopMatch && ['PATCH', 'PUT'].includes(req.method)) {
    ensureSeller(user);
    const body = await readJson(req);
    const existing = await pool.query('SELECT * FROM teko_shops WHERE id = $1 AND owner_id = $2 LIMIT 1', [shopMatch[1], user.id]);
    if (!existing.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const row = existing.rows[0];
    if (row.status === 'deleted' || row.data?.deletedAt) {
      throw fail(410, 'SHOP_DELETED', 'This shop is no longer available.');
    }
    const currentData = row.data || {};
    const sourcePatch = body.data && typeof body.data === 'object' ? body.data : body;
    const requestedVisibility = body.visibility ?? sourcePatch.visibility;
    const patch = sanitizeSellerShopDataPatch(sourcePatch);
    if (patch.logo) {
      patch.logo = await validateShopLogoAsset(pool, { ownerId: user.id, shopId: row.id, logo: patch.logo });
    }
    if (patch.banner) {
      patch.banner = await validateShopBannerAsset(pool, { ownerId: user.id, shopId: row.id, banner: patch.banner });
    }
    const data = {
      ...sanitizeStoredShopData(currentData),
      ...patch,
      kycStatus: user.profile?.kycStatus || 'pending',
    };
    const name = String(body.name || data.name || row.name).trim().slice(0, 120);
    let status = row.status || 'draft';
    const visibility = requestedVisibility === undefined
      ? (row.visibility === 'public' ? 'public' : 'private')
      : String(requestedVisibility);
    if (!['public', 'private'].includes(visibility)) throw fail(400, 'INVALID_SHOP_VISIBILITY', 'Shop visibility must be public or private.');
    if (visibility === 'public') {
      if (row.admin_private_at != null) {
        throw fail(409, 'SHOP_PRIVATE_BY_ADMIN', 'This shop is private following an administrator review. Contact TEKO support for assistance.');
      }
      if (['paused', 'rejected'].includes(status)) {
        throw fail(409, 'SHOP_NOT_AVAILABLE', 'This shop cannot be made public in its current status.');
      }
      const approvedKyc = await sellerHasApprovedKyc(pool, user.id, user.profile);
      if (!approvedKyc) throw fail(403, 'KYC_REQUIRED', 'An approved seller identity verification is required before making the shop public.');
      status = 'published';
    }
    await pool.query(
      `UPDATE teko_shops
          SET name = $3, city = $4, status = $5, visibility = $6, data = $7::jsonb, updated_at = now()
        WHERE id = $1 AND owner_id = $2`,
      [row.id, user.id, name, String(data.city || row.city || '').trim(), status, visibility, JSON.stringify(data)],
    );
    const savedShop = await getShopWithCertification(pool, row.id);
    return sendJson(res, 200, { shop: asShop(savedShop || { ...row, name, data, status, visibility }) });
  }
  if (shopMatch && req.method === 'DELETE') {
    ensureSeller(user);
    const body = await readJson(req);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        'SELECT id, name, status, data FROM teko_shops WHERE id = $1 AND owner_id = $2 FOR UPDATE',
        [shopMatch[1], user.id],
      );
      if (!existing.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      const shop = existing.rows[0];
      if (shop.status === 'deleted' || shop.data?.deletedAt) {
        throw fail(410, 'SHOP_DELETED', 'This shop is no longer available.');
      }
      const normalizeConfirmation = (value) => String(value || '').trim().normalize('NFC').toLocaleLowerCase('fr');
      const requestedConfirmationName = body?.confirmationName || url.searchParams.get('confirmationName') || '';
      if (normalizeConfirmation(requestedConfirmationName) !== normalizeConfirmation(shop.name)) {
        throw fail(400, 'SHOP_NAME_CONFIRMATION_MISMATCH', 'The confirmation name does not match this shop.');
      }
      const blockingOrders = await client.query(
        `SELECT count(DISTINCT o.id)::int AS count
           FROM teko_order_items oi
           JOIN teko_orders o ON o.id = oi.order_id
          WHERE oi.shop_id = $1 AND oi.seller_id = $2
            AND (
              o.status NOT IN ('Livrée', 'Annulée')
              OR o.payment_status IN ('pending', 'pending_manual_review')
              OR o.refund_status = 'manual_pending'
              OR (o.status = 'Livrée' AND (o.payment_status <> 'paid' OR o.received_confirmed_at IS NULL))
              OR (o.status = 'Annulée' AND o.payment_status = 'paid'
                  AND o.refund_status IS DISTINCT FROM 'completed'
                  AND o.refund_status IS DISTINCT FROM 'refunded')
            )`,
        [shop.id, user.id],
      );
      const blockingOrderCount = Number(blockingOrders.rows[0]?.count || 0);
      if (blockingOrderCount > 0) {
        throw fail(409, 'SHOP_HAS_OPEN_ORDERS', 'Resolve active orders, unpaid payments, and pending refunds before deleting this shop.');
      }
      const deleted = await client.query(
        `UPDATE teko_shops
            SET status = 'deleted',
                visibility = 'private',
                data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('deletedAt', now()::text),
                updated_at = now()
          WHERE id = $1 AND owner_id = $2
          RETURNING data->>'deletedAt' AS deleted_at`,
        [shop.id, user.id],
      );
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'seller_shop_archived', 'shop', $3, $4::jsonb)`,
        [
          `audit-${randomUUID()}`,
          user.id,
          shop.id,
          JSON.stringify({ shopName: shop.name, blockingOrderCount: 0 }),
        ],
      );
      await client.query('COMMIT');
      return sendJson(res, 200, { ok: true, shopId: shop.id, deletedAt: deleted.rows[0]?.deleted_at });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  const productCollection = route === '/v1/products';
  const productMatch = route.match(/^\/v1\/products\/([A-Za-z0-9_-]{1,100})$/);
  if (productCollection && req.method === 'GET') {
    ensureSeller(user);
    const pageOptions = sellerProductPageOptions(url);
    const cursorPredicate = pageOptions.updatedAt
      ? 'AND (p.updated_at, p.id) < ($2::timestamptz, $3::text)'
      : '';
    const limitParameter = pageOptions.updatedAt ? '$4' : '$2';
    const queryParams = pageOptions.updatedAt
      ? [user.id, pageOptions.updatedAt, pageOptions.id, pageOptions.limit + 1]
      : [user.id, pageOptions.limit + 1];
    const result = await pool.query(
      `SELECT ${SELLER_PRODUCT_LIST_COLUMNS}
         FROM teko_products p
        JOIN teko_shops s ON s.id = p.shop_id
       WHERE p.owner_id = $1 AND s.status <> 'deleted'
         ${cursorPredicate}
       ORDER BY p.updated_at DESC, p.id DESC
       LIMIT ${limitParameter}`,
      queryParams,
    );
    return sendJson(res, 200, sellerProductPage(result, pageOptions.limit));
  }
  if (productMatch && req.method === 'GET') {
    ensureSeller(user);
    const result = await pool.query(
      `SELECT p.*
         FROM teko_products p
         JOIN teko_shops s ON s.id = p.shop_id
        WHERE p.id = $1 AND p.owner_id = $2 AND s.status <> 'deleted'
        LIMIT 1`,
      [productMatch[1], user.id],
    );
    if (!result.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    return sendJson(res, 200, { product: asProduct(result.rows[0]) });
  }
  if (productCollection && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    const shop = await pool.query(
      "SELECT id, data FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Create or select your shop first.');
    const name = String(body.name || '').trim().slice(0, 140);
    const price = Number(body.price);
    if (name.length < 2 || !Number.isFinite(price) || price < 0) throw fail(400, 'INVALID_PRODUCT', 'Product name and a non-negative price are required.');
    const id = `product-${randomUUID()}`;
    const data = body.data && typeof body.data === 'object' ? body.data : body;
    const deliveryAreas = validateProductDeliveryAreas(data.deliveryAreas, shop.rows[0].data || {});
      const variantInventory = normalizeProductVariantInventory(
        data,
        Number.isInteger(body.stock) ? body.stock : null,
      );
      if (!variantInventory.ok) throw fail(400, variantInventory.code, variantInventory.message);
    const mediaAssetIds = validateProductMediaIds(data.mediaAssetIds, { min: 2, max: 3 });
    const client = await pool.connect();
    let removedStorageKeys = [];
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO teko_products (id, shop_id, owner_id, name, category, price, status, product_type, stock, data)
         VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7, $8, '{}'::jsonb)`,
        [id, shopId, user.id, name, String(body.category || body.cat || ''), price, body.productType === 'digital' ? 'digital' : 'physical', variantInventory.stock],
      );
      const media = await attachProductMedia(client, {
        ownerId: user.id,
        shopId,
        productId: id,
        assetIds: mediaAssetIds,
      });
      removedStorageKeys = media.removedStorageKeys;
      const productData = {
        ...productDataWithMedia(variantInventory.data, media),
        deliveryAreas,
      };
      const result = await client.query(
        'UPDATE teko_products SET stock = $2, data = $3::jsonb WHERE id = $1 RETURNING *',
        [id, variantInventory.stock, JSON.stringify(productData)],
      );
      await client.query('COMMIT');
      await removeProductMediaFiles(removedStorageKeys).catch((error) => {
        console.warn('Removed product media file cleanup failed:', String(error.message || 'unknown error').slice(0, 160));
      });
      return sendJson(res, 201, { product: asProduct(result.rows[0]) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  const productVisibilityMatch = route.match(/^\/v1\/products\/([A-Za-z0-9_-]{1,100})\/visibility$/);
  if (productVisibilityMatch && req.method === 'PATCH') {
    ensureSeller(user);
    const body = await readJson(req);
    const visibility = String(body.visibility || '');
    if (!['public', 'private'].includes(visibility)) throw fail(400, 'INVALID_PRODUCT_VISIBILITY', 'Product visibility must be public or private.');
    const client = await pool.connect();
    let followedShopUserIds = [];
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        `SELECT p.*, s.status AS shop_status, s.visibility AS shop_visibility, s.data AS shop_data
           FROM teko_products p
           JOIN teko_shops s ON s.id = p.shop_id
           WHERE p.id = $1 AND p.owner_id = $2 AND s.status <> 'deleted'
          FOR UPDATE OF p, s`,
        [productVisibilityMatch[1], user.id],
      );
      if (!existing.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      const product = existing.rows[0];
      if (product.shop_status === 'deleted') throw fail(410, 'SHOP_DELETED', 'This shop is no longer available.');
      let status = 'private';
      if (visibility === 'public') {
        if (product.shop_status !== 'published' || product.shop_visibility === 'private') {
          throw fail(409, 'SHOP_REVIEW_REQUIRED', 'The shop must be approved and public before publishing this product.');
        }
        const approvedKyc = await sellerHasApprovedKyc(client, user.id, user.profile);
        if (!approvedKyc) throw fail(403, 'KYC_REQUIRED', 'An approved seller identity verification is required before publishing.');
        status = 'published';
      }
      const result = await client.query(
        'UPDATE teko_products SET status = $3, updated_at = now() WHERE id = $1 AND owner_id = $2 RETURNING *',
        [product.id, user.id, status],
      );
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'seller_product_visibility_changed', 'product', $3, $4::jsonb)`,
        [`audit-${randomUUID()}`, user.id, product.id, JSON.stringify({ visibility })],
      );
      if (product.status !== 'published' && status === 'published') {
        followedShopUserIds = await createFollowedShopProductNotifications(client, {
          ownerId: user.id,
          shopId: product.shop_id,
          productId: product.id,
        });
      }
      await client.query('COMMIT');
      if (followedShopUserIds.length) {
        dispatchPushNotificationToUsers(followedShopUserIds, {
          title: FOLLOWED_SHOP_PRODUCT_TITLE,
          body: FOLLOWED_SHOP_PRODUCT_BODY,
          data: {
            type: 'followed_shop_new_product',
            route: 'SellerProfile',
            recipientRole: 'Client',
            shopId: product.shop_id,
            productId: product.id,
          },
        });
      }
      return sendJson(res, 200, { product: asProduct(result.rows[0]) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  if (productMatch && ['PATCH', 'PUT'].includes(req.method)) {
    ensureSeller(user);
    const body = await readJson(req);
    const client = await pool.connect();
    let removedStorageKeys = [];
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        `SELECT p.*, s.data AS shop_data FROM teko_products p
          JOIN teko_shops s ON s.id = p.shop_id
         WHERE p.id = $1 AND p.owner_id = $2 AND s.status <> 'deleted'
         FOR UPDATE OF p`,
        [productMatch[1], user.id],
      );
      if (!existing.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      const row = existing.rows[0];
      const data = { ...(row.data || {}), ...(body.data && typeof body.data === 'object' ? body.data : body) };
      const name = String(body.name || data.name || row.name).trim().slice(0, 140);
      const price = body.price === undefined ? Number(row.price) : Number(body.price);
      if (!Number.isFinite(price) || price < 0) throw fail(400, 'INVALID_PRICE', 'Price must be non-negative.');
      const deliveryAreas = validateProductDeliveryAreas(data.deliveryAreas, row.shop_data || {});
      const mediaAssetIds = validateProductMediaIds(data.mediaAssetIds, { min: 2, max: 3 });
      const variantInventory = normalizeProductVariantInventory(
        data,
        Number.isInteger(body.stock) ? body.stock : row.stock,
      );
      if (!variantInventory.ok) throw fail(400, variantInventory.code, variantInventory.message);
      const media = await attachProductMedia(client, {
        ownerId: user.id,
        shopId: row.shop_id,
        productId: row.id,
        assetIds: mediaAssetIds,
      });
      removedStorageKeys = media.removedStorageKeys;
      const productData = {
        ...productDataWithMedia(variantInventory.data, media),
        deliveryAreas,
      };
      const result = await client.query(
        `UPDATE teko_products SET name = $3, category = $4, price = $5, stock = $6,
           data = $7::jsonb, status = 'draft', updated_at = now()
         WHERE id = $1 AND owner_id = $2 RETURNING *`,
        [row.id, user.id, name, String(body.category || body.cat || row.category || ''), price, variantInventory.stock, JSON.stringify(productData)],
      );
      await client.query('COMMIT');
      await removeProductMediaFiles(removedStorageKeys).catch((error) => {
        console.warn('Removed product media file cleanup failed:', String(error.message || 'unknown error').slice(0, 160));
      });
      return sendJson(res, 200, { product: asProduct(result.rows[0]) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  if (productMatch && req.method === 'DELETE') {
    ensureSeller(user);
    const result = await pool.query(
      `UPDATE teko_products SET status = 'private', updated_at = now()
        WHERE id = $1 AND owner_id = $2
          AND EXISTS (
            SELECT 1 FROM teko_shops s
             WHERE s.id = teko_products.shop_id AND s.status <> 'deleted'
          )
        RETURNING id`,
      [productMatch[1], user.id],
    );
    if (!result.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    return sendJson(res, 200, { ok: true, archivedId: result.rows[0].id });
  }

  if (route === '/v1/seller/reviews' && req.method === 'GET') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '').trim();
    if (!shopId) throw fail(400, 'SHOP_REQUIRED', 'Choose a shop to view its reviews.');
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted' LIMIT 1",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const result = await pool.query(
      `SELECT review.id, review.order_id, review.product_id, review.rating, review.comment,
              review.is_hidden, review.hidden_at, review.created_at,
              buyer.full_name AS reviewer_name, product.name AS product_name
         FROM teko_reviews AS review
         JOIN teko_products AS product ON product.id = review.product_id
         JOIN teko_users AS buyer ON buyer.id = review.buyer_id
        WHERE product.shop_id = $1
        ORDER BY review.created_at DESC
        LIMIT 300`,
      [shopId],
    );
    return sendJson(res, 200, { reviews: result.rows });
  }

  const sellerReviewVisibilityMatch = route.match(/^\/v1\/seller\/reviews\/([A-Za-z0-9_-]{1,120})\/visibility$/);
  if (sellerReviewVisibilityMatch && req.method === 'PATCH') {
    ensureSeller(user);
    const body = await readJson(req);
    if (typeof body.hidden !== 'boolean') throw fail(400, 'INVALID_REVIEW_VISIBILITY', 'Choose whether this review should be hidden.');
    const result = await pool.query(
      `UPDATE teko_reviews AS review
          SET is_hidden = $2,
              hidden_at = CASE WHEN $2 THEN now() ELSE NULL END,
              hidden_by = CASE WHEN $2 THEN $3 ELSE NULL END
         FROM teko_products AS product
         JOIN teko_shops AS shop ON shop.id = product.shop_id
        WHERE review.id = $1
          AND review.product_id = product.id
          AND shop.owner_id = $3
        RETURNING review.id, review.is_hidden, review.hidden_at`,
      [sellerReviewVisibilityMatch[1], body.hidden, user.id],
    );
    if (!result.rowCount) throw fail(404, 'REVIEW_NOT_FOUND', 'Review not found for this seller.');
    return sendJson(res, 200, { review: result.rows[0] });
  }

  const reviewsMatch = route.match(/^\/v1\/products\/([A-Za-z0-9_-]{1,100})\/reviews$/);
  if (reviewsMatch && req.method === 'GET') {
    const result = await pool.query(
      `SELECT r.id, r.order_id, r.product_id, r.rating, r.comment, r.created_at, u.full_name AS reviewer_name
         FROM teko_reviews r JOIN teko_users u ON u.id = r.buyer_id
        WHERE r.product_id = $1 AND r.is_hidden = false
        ORDER BY r.created_at DESC LIMIT 200`,
      [reviewsMatch[1]],
    );
    return sendJson(res, 200, { reviews: result.rows });
  }
  if (reviewsMatch && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const orderId = String(body.orderId || '').trim();
    const rating = Number(body.rating);
    const comment = String(body.comment || '').trim().slice(0, 1000);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw fail(400, 'INVALID_RATING', 'Choose a rating from 1 to 5.');
    const eligible = await pool.query(
      `SELECT oi.seller_id, oi.shop_id, p.name AS product_name
         FROM teko_orders o
        JOIN teko_order_items oi ON oi.order_id = o.id
        JOIN teko_products p ON p.id = oi.product_id
       WHERE o.id = $1 AND o.buyer_id = $2 AND oi.product_id = $3
         AND o.status = 'Livrée' AND o.payment_status = 'paid' AND o.received_confirmed_at IS NOT NULL
        LIMIT 1`,
      [orderId, user.id, reviewsMatch[1]],
    );
    if (!eligible.rowCount) throw fail(403, 'REVIEW_NOT_ELIGIBLE', 'A verified, delivered order with confirmed receipt is required.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO teko_reviews (id, order_id, product_id, buyer_id, rating, comment)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, order_id, product_id, rating, comment, created_at`,
        [`review-${randomUUID()}`, orderId, reviewsMatch[1], user.id, rating, comment],
      );
      const seller = eligible.rows[0];
      const notificationData = {
        type: 'seller_product_review',
        route: 'SellerReviews',
        shopId: seller.shop_id,
        productId: reviewsMatch[1],
        reviewId: result.rows[0].id,
        rating,
        icon: 'star-outline',
      };
      const notificationTitle = 'Nouvel avis client';
      const notificationBody = `Un acheteur a laissé un avis de ${rating}/5 pour « ${seller.product_name} ».`;
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'reviews', $3, $4, $5::jsonb)`,
        [
          `notification-review-${result.rows[0].id}`,
          seller.seller_id,
          notificationTitle,
          notificationBody,
          JSON.stringify(notificationData),
        ],
      );
      await client.query('COMMIT');
      await sendPushToUser(pool, seller.seller_id, {
        title: notificationTitle,
        body: notificationBody,
        channelId: 'teko-notifications',
        data: notificationData,
      }).catch(() => {});
      return sendJson(res, 201, { review: { ...result.rows[0], reviewer_name: user.full_name } });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === '23505') throw fail(409, 'REVIEW_ALREADY_EXISTS', 'This order already has a review for the product.');
      throw error;
    } finally {
      client.release();
    }
  }

  if (route === '/v1/cart' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query(
      `SELECT c.product_id, c.variant_key, c.quantity, c.data, p.name, p.category, p.price, p.stock, p.data AS product_data
         FROM teko_cart_items c LEFT JOIN teko_products p ON p.id = c.product_id
        WHERE c.user_id = $1 ORDER BY c.updated_at DESC`,
      [user.id],
    );
    return sendJson(res, 200, {
      items: result.rows.map((row) => ({
        p: {
          ...(row.product_data || {}),
          id: row.product_id,
          name: row.name,
          cat: row.category,
          price: Number(row.price),
          stock: row.stock,
        },
        q: row.quantity,
        ...row.data,
        variantKey: row.variant_key || '',
      })),
    });
  }
  const cartItemMatch = route.match(/^\/v1\/cart\/([A-Za-z0-9_-]{1,100})$/);
  if (cartItemMatch && req.method === 'PUT') {
    ensureAuth(user);
    const body = await readJson(req);
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw fail(400, 'INVALID_QUANTITY', 'Quantity must be from 1 to 100.');
    const variantKey = String(body.variantKey || '').trim().slice(0, 200);
    const product = await pool.query(
      'SELECT id, stock, data FROM teko_products WHERE id = $1 AND status = $2',
      [cartItemMatch[1], 'published'],
    );
    if (!product.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    const inventory = Array.isArray(product.rows[0].data?.variants?.inventory)
      ? product.rows[0].data.variants.inventory
      : [];
    let selectedVariant = null;
    if (inventory.length) {
      if (!variantKey) throw fail(400, 'PRODUCT_VARIANT_REQUIRED', 'Choose a product variant before adding it to the cart.');
      selectedVariant = getProductVariant(product.rows[0].data, variantKey);
      if (!selectedVariant) throw fail(400, 'INVALID_PRODUCT_VARIANT', 'The selected product variant is not available.');
      if (quantity > Number(selectedVariant.stock)) {
        throw fail(409, 'INSUFFICIENT_STOCK', `Only ${Number(selectedVariant.stock) || 0} unit(s) of this variant are available.`);
      }
    } else {
      if (variantKey) throw fail(400, 'INVALID_PRODUCT_VARIANT', 'This product does not have selectable variants.');
      if (product.rows[0].stock != null && quantity > Number(product.rows[0].stock)) {
        throw fail(409, 'INSUFFICIENT_STOCK', `Only ${Number(product.rows[0].stock) || 0} unit(s) are available.`);
      }
    }
    const cartData = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? { ...body.data }
      : {};
    delete cartData.variant;
    if (selectedVariant) {
      cartData.variant = {
        key: selectedVariant.key,
        color: selectedVariant.color,
        size: selectedVariant.size,
        label: selectedVariant.label,
      };
    }
    await pool.query(
      `INSERT INTO teko_cart_items (user_id, product_id, variant_key, quantity, data)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (user_id, product_id, variant_key)
       DO UPDATE SET quantity = EXCLUDED.quantity, data = EXCLUDED.data, updated_at = now()`,
      [user.id, cartItemMatch[1], variantKey, quantity, JSON.stringify(cartData)],
    );
    return sendJson(res, 200, { ok: true });
  }
  if (cartItemMatch && req.method === 'DELETE') {
    ensureAuth(user);
    const body = await readJson(req);
    const variantKey = String(body.variantKey || '').trim().slice(0, 200);
    await pool.query(
      'DELETE FROM teko_cart_items WHERE user_id = $1 AND product_id = $2 AND variant_key = $3',
      [user.id, cartItemMatch[1], variantKey],
    );
    return sendJson(res, 200, { ok: true });
  }

  if (route === '/v1/orders' && req.method === 'GET') {
    ensureAuth(user);
    const [orders, paymentAttempts] = await Promise.all([
      listOrders(user),
      listPaymentAttempts(user),
    ]);
    return sendJson(res, 200, { orders, paymentAttempts });
  }
  if (route === '/v1/orders' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const clientRequestId = normalizeIdempotencyKey(body.clientRequestId);
    const deliveryRecipient = body.deliveryRecipient && typeof body.deliveryRecipient === 'object'
      ? {
        firstName: String(body.deliveryRecipient.firstName || '').trim().slice(0, 80),
        lastName: String(body.deliveryRecipient.lastName || '').trim().slice(0, 80),
        phone: String(body.deliveryRecipient.phone || '').trim().replace(/[^\d+]/g, '').slice(0, 24),
      }
      : null;
    const requestFingerprint = clientRequestId
      ? fingerprintPayload({
        items: (Array.isArray(body.items) ? body.items : [])
          .map((item) => ({
            productId: String(item.productId || item.p?.id || '').trim(),
            quantity: Number(item.quantity ?? item.q),
            variantKey: String(item.variantKey || item.variant?.key || '').trim(),
          }))
          .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
        address: String(body.address || '').trim(),
        deliveryArea: String(body.deliveryArea || body.address || '').trim(),
        deliveryRecipient,
        deliveryCoordinates: body.deliveryCoordinates && typeof body.deliveryCoordinates === 'object'
          ? {
            latitude: Number(body.deliveryCoordinates.latitude),
            longitude: Number(body.deliveryCoordinates.longitude),
          }
          : null,
        paymentMethod: String(body.pay || body.paymentMethod || 'mixx').toLowerCase(),
        paymentCountryCode: String(body.paymentCountryCode || 'TG').trim().toUpperCase(),
        paymentPhone: String(body.paymentPhone || '').trim(),
        promoCode: String(body.promoCode || '').trim().toUpperCase(),
        promoShopId: String(body.promoShopId || '').trim(),
        negotiationOfferId: String(body.negotiationOfferId || '').trim(),
      })
      : null;
    if (clientRequestId) {
      const previous = await pool.query(
        `SELECT id, data FROM teko_orders
          WHERE buyer_id = $1 AND data->>'clientRequestId' = $2
          LIMIT 1`,
        [user.id, clientRequestId],
      );
      if (previous.rowCount) {
        assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
        const existingOrder = await getOrderForUser(previous.rows[0].id, user);
        if (!existingOrder) throw fail(409, 'ORDER_RELOAD_REQUIRED', 'The previous order could not be loaded. Contact support before retrying payment.');
        return sendJson(res, 200, { order: asOrder(existingOrder, true) });
      }
      const previousAttempt = await pool.query(
        `SELECT id, data FROM teko_payment_attempts
          WHERE buyer_id = $1 AND client_request_id = $2
          LIMIT 1`,
        [user.id, clientRequestId],
      );
      if (previousAttempt.rowCount) {
        assertMatchingFingerprint(previousAttempt.rows[0].data, requestFingerprint);
        const existingAttempt = await getPaymentAttemptForUser(previousAttempt.rows[0].id, user);
        if (!existingAttempt) throw fail(409, 'PAYMENT_ATTEMPT_RELOAD_REQUIRED', 'The previous payment attempt could not be loaded. Do not submit another payment until it is checked.');
        if (existingAttempt.order_id) {
          const existingOrder = await getOrderForUser(existingAttempt.order_id, user);
          if (existingOrder) return sendJson(res, 200, { order: asOrder(existingOrder, true) });
        }
        return sendJson(res, 200, { paymentAttempt: asPaymentAttempt(existingAttempt) });
      }
    }
    const requestControls = await readPlatformControls(pool);
    const purchasesError = serviceUnavailableError(requestControls, 'purchases');
    if (purchasesError) throw purchasesError;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const quantities = new Map();
    const orderLines = new Map();
    for (const item of rawItems) {
      const productId = String(item.productId || item.p?.id || '').trim();
      const quantity = Number(item.quantity ?? item.q);
      if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw fail(400, 'INVALID_ORDER_ITEM', 'Each order item needs a product and quantity from 1 to 100.');
      quantities.set(productId, (quantities.get(productId) || 0) + quantity);
      const variantKey = String(item.variantKey || item.variant?.key || '').trim().slice(0, 200);
      const lineKey = JSON.stringify([productId, variantKey]);
      const currentLine = orderLines.get(lineKey);
      orderLines.set(lineKey, {
        productId,
        variantKey,
        quantity: (currentLine?.quantity || 0) + quantity,
      });
    }
    if (!quantities.size || quantities.size > 50 || orderLines.size > 100) {
      throw fail(400, 'INVALID_ORDER_ITEMS', 'An order must contain between 1 and 50 distinct products and no more than 100 product variants.');
    }
    const ids = [...quantities.keys()];
    const records = await pool.query(
      `SELECT p.id, p.shop_id, p.owner_id, p.name, p.category, p.price, p.stock, p.product_type, p.status, p.data,
              s.name AS shop_name, s.status AS shop_status, s.visibility AS shop_visibility, s.data AS shop_data
         FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
        WHERE p.id = ANY($1::text[])`,
      [ids],
    );
    if (records.rowCount !== ids.length) throw fail(400, 'PRODUCT_UNAVAILABLE', 'One or more products are no longer available.');
    const itemRows = records.rows;
    for (const product of itemRows) {
      if (product.status !== 'published' || product.shop_status !== 'published' || product.shop_visibility === 'private') {
        throw fail(400, 'PRODUCT_UNAVAILABLE', 'One or more products are no longer available.');
      }
    }
    const productById = new Map(itemRows.map((product) => [product.id, product]));
    for (const line of orderLines.values()) {
      const product = productById.get(line.productId);
      const inventory = Array.isArray(product?.data?.variants?.inventory)
        ? product.data.variants.inventory
        : [];
      if (inventory.length) {
        if (!line.variantKey) throw fail(400, 'PRODUCT_VARIANT_REQUIRED', 'Choose a variant for every product before placing the order.');
        if (!getProductVariant(product.data, line.variantKey)) {
          throw fail(400, 'INVALID_PRODUCT_VARIANT', 'One of the selected product variants is no longer available.');
        }
      } else if (line.variantKey) {
        throw fail(400, 'INVALID_PRODUCT_VARIANT', 'One of the selected products does not have variants.');
      }
    }
    const negotiationOfferId = String(body.negotiationOfferId || '').trim();
    let acceptedOffer = null;
    if (negotiationOfferId) {
      const offerResult = await pool.query(
        `SELECT id, conversation_id, product_id, buyer_id, seller_id, proposed_price, original_price, status, expires_at, order_id
           FROM teko_negotiation_offers
          WHERE id = $1`,
        [negotiationOfferId],
      );
      const candidateOffer = offerResult.rows[0];
      if (!candidateOffer || !quantities.has(candidateOffer.product_id) || !isOfferUsableForCheckout(candidateOffer, {
        buyerId: user.id,
        productId: candidateOffer.product_id,
      })) {
        throw fail(409, 'NEGOTIATION_OFFER_UNAVAILABLE', 'Cette offre négociée n’est plus valable ou a déjà été utilisée.');
      }
      acceptedOffer = candidateOffer;
      for (const product of itemRows) {
        if (product.id === acceptedOffer.product_id) {
          product.price = Number(acceptedOffer.proposed_price);
        }
      }
    }
    const address = String(body.address || '').trim().slice(0, 500);
    if (!address) throw fail(400, 'DELIVERY_ADDRESS_REQUIRED', 'A delivery address is required.');
    const deliveryArea = String(body.deliveryArea || address).trim();
    const deliveryByShop = new Map();
    for (const product of itemRows) {
      if (!deliveryByShop.has(product.shop_id)) {
        deliveryByShop.set(product.shop_id, shopDeliveryFee(product.shop_data, deliveryArea));
      }
    }
    const subtotal = itemRows.reduce((sum, product) => sum + Number(product.price) * quantities.get(product.id), 0);
    const deliveryFee = [...deliveryByShop.values()].reduce((sum, fee) => sum + fee, 0);
    let discount = 0;
    const promoCode = String(body.promoCode || '').trim().toUpperCase();
    let promoCodeId = null;
    let promoShopId = null;
    if (promoCode) {
      const shopIds = [...new Set(itemRows.map((product) => product.shop_id))];
      const codeResult = await pool.query(
        `SELECT id, shop_id, code, data
           FROM teko_seller_codes
          WHERE lower(code) = lower($1) AND status = 'active'
            AND shop_id = ANY($2::text[])
            AND ($3 = '' OR shop_id = $3)
          ORDER BY shop_id LIMIT 1`,
        [promoCode, shopIds, String(body.promoShopId || '')],
      );
      if (!codeResult.rowCount) throw fail(400, 'PROMO_CODE_INVALID', 'This discount code is not active for your cart.');
      const coupon = codeResult.rows[0];
      promoCodeId = coupon.id;
      promoShopId = coupon.shop_id;
      const couponData = coupon.data || {};
      const eligibleProducts = itemRows.filter((product) => {
        if (product.shop_id !== coupon.shop_id) return false;
        if (couponData.scope === 'products') {
          return Array.isArray(couponData.productIds) && couponData.productIds.map(String).includes(String(product.id));
        }
        return couponData.scope === 'shop' || !couponData.scope;
      });
      const eligibleSubtotal = eligibleProducts.reduce((sum, product) => sum + Number(product.price) * quantities.get(product.id), 0);
      if (!eligibleSubtotal) throw fail(400, 'PROMO_CODE_NOT_APPLICABLE', 'This discount code does not apply to the products in your cart.');
      const fixed = couponData.type === 'fixed';
      const amount = fixed
        ? Number(couponData.value)
        : Math.round(eligibleSubtotal * Number(couponData.pct ?? couponData.value) / 100);
      if (!Number.isFinite(amount) || amount <= 0) throw fail(400, 'PROMO_CODE_INVALID', 'This discount code is not configured correctly.');
      discount = Math.min(eligibleSubtotal, amount);
    }
    const paymentMethod = String(body.pay || body.paymentMethod || 'mixx').toLowerCase();
    if (paymentMethod !== 'cash') {
      const paymentsError = serviceUnavailableError(requestControls, 'payments');
      if (paymentsError) throw paymentsError;
    }
    const paymentCountryCode = String(body.paymentCountryCode || 'TG').trim().toUpperCase();
    const paymentSettings = await readPaymentConfig(pool);
    const paymentCountry = findPaymentCountry(paymentSettings.config, paymentCountryCode);
    if (!paymentCountry || paymentCountry.status !== 'active') {
      throw fail(400, 'PAYMENT_COUNTRY_UNAVAILABLE', 'Les paiements ne sont pas disponibles dans ce pays.');
    }
    if (paymentCountry.currency !== 'XOF') {
      throw fail(400, 'PAYMENT_CURRENCY_UNSUPPORTED', 'Cette devise n’est pas encore prise en charge pour les paiements et retraits TEKO.');
    }
    let selectedPaymentOperator = null;
    if (paymentMethod === 'cash') {
      if (!paymentCountry.cashOnDeliveryEnabled) {
        throw fail(400, 'CASH_ON_DELIVERY_UNAVAILABLE', 'Le paiement à la livraison n’est pas disponible dans ce pays.');
      }
    } else {
      selectedPaymentOperator = findUsablePaymentOperator(
        paymentSettings.config,
        paymentCountryCode,
        paymentMethod,
        'payment',
      ).operator;
    }
    const hasDigital = itemRows.some((product) => product.product_type === 'digital');
    if (hasDigital && paymentMethod === 'cash') throw fail(400, 'DIGITAL_CASH_NOT_ALLOWED', 'Digital products require an electronic payment method.');
    const protectionBase = paymentMethod === 'cash' ? 0 : subtotal - discount + deliveryFee;
    const protectionFee = Math.round(protectionBase * paymentSettings.config.protectionFeePercent / 100);
    const total = subtotal - discount + deliveryFee + protectionFee;
    if (selectedPaymentOperator) assertAmountLimits(total, selectedPaymentOperator, 'payment');
    const id = `TK${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString('hex').toUpperCase()}`;
    const paymentPhone = paymentMethod === 'cash' ? null : String(body.paymentPhone || '').trim().slice(0, 40);
    if (paymentCountryCode === 'TG' && selectedPaymentOperator) {
      const phonePrefixError = getTogoPaymentPhonePrefixError(paymentPhone, selectedPaymentOperator.id);
      if (phonePrefixError) throw fail(400, 'INVALID_PAYMENT_PHONE_PREFIX', phonePrefixError);
    }
    const coordinates = body.deliveryCoordinates || null;
    const latitude = Number(coordinates?.latitude);
    const longitude = Number(coordinates?.longitude);
    if (coordinates && (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)) {
      throw fail(400, 'INVALID_DELIVERY_COORDINATES', 'Delivery coordinates are invalid.');
    }
    const client = await pool.connect();
    const orderPushRecipients = new Map();
    let orderReference;
    let transactionReference;
    let paymentReference;
    let selectedPaymentProvider = 'manual';
    let providerIdempotencyKey = null;
    let providerCallbackInfo = null;
    try {
      await client.query('BEGIN');
      if (clientRequestId) {
        await lockIdempotencyScope(client, 'order', user.id, clientRequestId);
        const previous = await client.query(
          `SELECT id, data FROM teko_orders
            WHERE buyer_id = $1 AND data->>'clientRequestId' = $2
            LIMIT 1
            FOR UPDATE`,
          [user.id, clientRequestId],
        );
        if (previous.rowCount) {
          assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
          await client.query('COMMIT');
          const existingOrder = await getOrderForUser(previous.rows[0].id, user, client);
          if (!existingOrder) throw fail(409, 'ORDER_RELOAD_REQUIRED', 'The previous order could not be loaded. Contact support before retrying payment.');
          return sendJson(res, 200, { order: asOrder(existingOrder, true) });
        }
        const previousAttempt = await client.query(
          `SELECT id, data FROM teko_payment_attempts
            WHERE buyer_id = $1 AND client_request_id = $2
            LIMIT 1
            FOR UPDATE`,
          [user.id, clientRequestId],
        );
        if (previousAttempt.rowCount) {
          assertMatchingFingerprint(previousAttempt.rows[0].data, requestFingerprint);
          await client.query('COMMIT');
          const existingAttempt = await getPaymentAttemptForUser(previousAttempt.rows[0].id, user);
          if (!existingAttempt) throw fail(409, 'PAYMENT_ATTEMPT_RELOAD_REQUIRED', 'The previous payment attempt could not be loaded. Do not submit another payment until it is checked.');
          if (existingAttempt.order_id) {
            const existingOrder = await getOrderForUser(existingAttempt.order_id, user);
            if (existingOrder) return sendJson(res, 200, { order: asOrder(existingOrder, true) });
          }
          return sendJson(res, 200, { paymentAttempt: asPaymentAttempt(existingAttempt) });
        }
      }
      const currentControls = await readPlatformControls(client);
      const purchaseError = serviceUnavailableError(currentControls, 'purchases');
      if (purchaseError) throw purchaseError;
      if (paymentMethod !== 'cash') {
        const paymentError = serviceUnavailableError(currentControls, 'payments');
        if (paymentError) throw paymentError;
      }
      if (selectedPaymentOperator) {
        const providerSettings = await readPaymentProviderConfig(client);
        selectedPaymentProvider = findPaymentProvider(
          providerSettings.config,
          paymentCountryCode,
          paymentMethod,
          'payment',
        );
        if (selectedPaymentProvider === 'gomboplus') {
          const readiness = getGomboPlusReadiness();
          if (!readiness.ready) {
            throw fail(503, 'PAYMENT_PROVIDER_NOT_READY', 'GumboPlus is not fully configured on the payment server.');
          }
          if (!paymentPhone) {
            throw fail(400, 'PAYMENT_PHONE_REQUIRED', 'A mobile money phone number is required for automatic payment.');
          }
        } else if (selectedPaymentProvider === 'feexpay') {
          if (!getFeexPayReadiness().ready) {
            throw fail(503, 'PAYMENT_PROVIDER_NOT_READY', 'FeexPay is not fully configured on the payment server.');
          }
          if (!paymentPhone) {
            throw fail(400, 'PAYMENT_PHONE_REQUIRED', 'A mobile money phone number is required for automatic payment.');
          }
          feexPayPhoneNumber(paymentPhone);
        }
      }
      const orderShopIds = [...new Set(itemRows.map((product) => String(product.shop_id)))];
      const activeShops = await client.query(
        `SELECT id FROM teko_shops
          WHERE id = ANY($1::text[]) AND status = 'published' AND visibility = 'public'
          FOR SHARE`,
        [orderShopIds],
      );
      if (activeShops.rowCount !== orderShopIds.length) {
        throw fail(409, 'PRODUCT_UNAVAILABLE', 'One or more products are no longer available.');
      }
      const lockedProducts = await client.query(
        'SELECT id, stock, data, status FROM teko_products WHERE id = ANY($1::text[]) FOR UPDATE',
        [ids],
      );
      if (lockedProducts.rowCount !== ids.length) {
        throw fail(409, 'PRODUCT_UNAVAILABLE', 'One or more products are no longer available.');
      }
      for (const locked of lockedProducts.rows) {
        const product = productById.get(locked.id);
        product.stock = locked.stock;
        product.data = locked.data || {};
        if (locked.status !== 'published') {
          throw fail(409, 'PRODUCT_UNAVAILABLE', 'One or more products are no longer available.');
        }
      }
      for (const line of orderLines.values()) {
        const product = productById.get(line.productId);
        const inventory = Array.isArray(product.data?.variants?.inventory)
          ? product.data.variants.inventory
          : [];
        if (inventory.length) {
          if (!line.variantKey) throw fail(400, 'PRODUCT_VARIANT_REQUIRED', 'Choose a variant for every product before placing the order.');
          const variant = getProductVariant(product.data, line.variantKey);
          if (!variant) throw fail(409, 'INVALID_PRODUCT_VARIANT', 'One of the selected product variants is no longer available.');
          if (line.quantity > Number(variant.stock)) {
            throw fail(409, 'INSUFFICIENT_STOCK', `${product.name} · ${variant.label} is no longer available in that quantity.`);
          }
        } else if (line.variantKey) {
          throw fail(409, 'INVALID_PRODUCT_VARIANT', 'One of the selected products does not have variants.');
        } else if (product.stock !== null && quantities.get(product.id) > Number(product.stock)) {
          throw fail(409, 'INSUFFICIENT_STOCK', `${product.name} is no longer available in that quantity.`);
        }
      }
      if (['gomboplus', 'feexpay'].includes(selectedPaymentProvider)) {
        const attemptId = randomUUID();
        transactionReference = await nextTekoReference(client, 'TXN');
        paymentReference = await nextTekoReference(client, 'PAY');
        if (selectedPaymentProvider === 'feexpay') {
          providerIdempotencyKey = randomUUID();
          providerCallbackInfo = `teko_${paymentReference}`;
        }
        const itemSnapshots = [...orderLines.values()].map((line) => {
          const product = productById.get(line.productId);
          const selectedVariant = line.variantKey ? getProductVariant(product.data, line.variantKey) : null;
          const snapshotVariants = product.data?.variants
            ? { colors: product.data.variants.colors || [], sizes: product.data.variants.sizes || [] }
            : undefined;
          const snapshot = {
            ...(product.data || {}),
            ...(snapshotVariants ? { variants: snapshotVariants } : {}),
            id: product.id,
            shopId: product.shop_id,
            shopName: product.shop_name,
            sellerId: product.owner_id,
            name: product.name,
            cat: product.category,
            price: Number(product.price),
            productType: product.product_type,
            shop: {
              id: product.shop_id,
              name: product.shop_name,
              deliveryAreas: product.shop_data?.deliveryAreas || [],
              deliveryRates: product.shop_data?.deliveryRates || [],
            },
            ...(selectedVariant ? {
              selectedVariant: {
                key: selectedVariant.key,
                color: selectedVariant.color,
                size: selectedVariant.size,
                label: selectedVariant.label,
              },
            } : {}),
          };
          return {
            productId: product.id,
            shopId: product.shop_id,
            sellerId: product.owner_id,
            quantity: line.quantity,
            variantKey: line.variantKey || '',
            unitPrice: Number(product.price),
            snapshot,
          };
        });
        const attemptData = {
          ...(clientRequestId ? {
            clientRequestId,
            clientRequestFingerprint: requestFingerprint,
          } : {}),
          items: itemSnapshots,
          deliveryRequired: !hasDigital || itemRows.some((product) => product.product_type !== 'digital'),
          deliveryRecipient,
          promoCode: promoCode || null,
          promoCodeId,
          promoShopId,
          negotiationOfferId: acceptedOffer?.id || null,
          paymentCountryCode,
          paymentProviderId: selectedPaymentProvider,
          paymentConfigVersion: paymentSettings.config.configurationVersion,
          protectionFeePercent: paymentSettings.config.protectionFeePercent,
          sellerCollectionFeePercent: paymentSettings.config.sellerCollectionFeePercent,
          stockCheckedAt: new Date().toISOString(),
          providerId: selectedPaymentProvider,
          providerRequestReference: paymentReference,
          providerStatus: 'submitting',
          ...(selectedPaymentProvider === 'feexpay' ? {
            providerIdempotencyKey,
            providerCallbackInfo,
            providerMode: getFeexPayReadiness().mode,
            providerShopId: String(process.env.FEEXPAY_SHOP_ID || '').trim(),
          } : {}),
        };
        await client.query(
          `INSERT INTO teko_payment_attempts
            (id, buyer_id, client_request_id, request_fingerprint, payment_status, payment_method,
             payment_reference, transaction_reference, payment_phone, subtotal, delivery_fee,
             protection_fee, discount, total, delivery_address, delivery_latitude, delivery_longitude, data)
           VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb)`,
          [
            attemptId, user.id, clientRequestId, requestFingerprint || '', paymentMethod,
            paymentReference, transactionReference, paymentPhone, subtotal, deliveryFee,
            protectionFee, discount, total, address,
            coordinates ? latitude : null, coordinates ? longitude : null, JSON.stringify(attemptData),
          ],
        );
        await client.query(
          `INSERT INTO teko_payment_attempt_events
             (id, payment_attempt_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
           VALUES ($1, $2, $3, 'payment_requested', NULL, 'pending', $4, $5)`,
          [
            `payment-attempt-event-${randomUUID()}`, attemptId, user.id,
            `Demande de paiement transmise à ${selectedPaymentProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+'}.`,
            paymentReference,
          ],
        );
        await client.query('COMMIT');
        await submitAutomaticPaymentAttempt({
          attemptId,
          total,
          paymentMethod,
          paymentCountryCode,
          paymentPhone,
          paymentReference,
          providerId: selectedPaymentProvider,
          providerIdempotencyKey,
          providerCallbackInfo,
        });
        const updatedAttempt = await getPaymentAttemptForUser(attemptId, user);
        if (!updatedAttempt) throw fail(500, 'PAYMENT_ATTEMPT_RELOAD_REQUIRED', 'The payment attempt could not be reloaded after provider submission.');
        if (updatedAttempt.order_id) {
          const createdOrder = await getOrderForUser(updatedAttempt.order_id, user);
          if (createdOrder) return sendJson(res, 201, { order: asOrder(createdOrder, true) });
        }
        return sendJson(res, 201, { paymentAttempt: asPaymentAttempt(updatedAttempt) });
      }
      orderReference = await nextTekoReference(client, 'CMD');
      transactionReference = await nextTekoReference(client, 'TXN');
      paymentReference = await nextTekoReference(client, 'PAY');
      if (selectedPaymentProvider === 'feexpay') {
        providerIdempotencyKey = randomUUID();
        providerCallbackInfo = `teko_${paymentReference}`;
      }
      await client.query(
        `INSERT INTO teko_orders
          (id, buyer_id, status, payment_status, payment_method, payment_reference, order_reference,
           transaction_reference, payment_phone,
           subtotal, delivery_fee, protection_fee, discount, total, delivery_address, delivery_latitude, delivery_longitude, data)
         VALUES ($1, $2, 'Commande reçue', 'pending', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)`,
        [
          id, user.id, paymentMethod, paymentReference, orderReference, transactionReference, paymentPhone,
          subtotal, deliveryFee, protectionFee, discount, total, address,
          coordinates ? latitude : null, coordinates ? longitude : null,
          JSON.stringify({
            ...(clientRequestId ? {
              clientRequestId,
              clientRequestFingerprint: requestFingerprint,
            } : {}),
            deliveryRequired: !hasDigital || itemRows.some((product) => product.product_type !== 'digital'),
            deliveryRecipient,
            promoCode: promoCode || null,
            promoCodeId,
            promoShopId,
            paymentCountryCode,
            paymentProviderId: selectedPaymentProvider,
            paymentConfigVersion: paymentSettings.config.configurationVersion,
            protectionFeePercent: paymentSettings.config.protectionFeePercent,
            sellerCollectionFeePercent: paymentSettings.config.sellerCollectionFeePercent,
            ...(selectedPaymentProvider === 'gomboplus' ? {
              providerId: 'gomboplus',
              providerRequestReference: paymentReference,
              providerStatus: 'submitting',
            } : {}),
            ...(selectedPaymentProvider === 'feexpay' ? {
              providerId: 'feexpay',
              providerRequestReference: paymentReference,
              providerIdempotencyKey,
              providerCallbackInfo,
              providerMode: getFeexPayReadiness().mode,
              providerShopId: String(process.env.FEEXPAY_SHOP_ID || '').trim(),
              providerStatus: 'submitting',
            } : {}),
          }),
        ],
      );
      await client.query(
        `INSERT INTO teko_order_status_history (order_id, status, actor_user_id)
         VALUES ($1, 'Commande reçue', $2)`,
        [id, user.id],
      );
      const notifiedSellerProducts = new Set();
      for (const line of orderLines.values()) {
        const product = productById.get(line.productId);
        const quantity = line.quantity;
        let selectedVariant = null;
        const inventory = Array.isArray(product.data?.variants?.inventory)
          ? product.data.variants.inventory
          : [];
        if (inventory.length) {
          selectedVariant = getProductVariant(product.data, line.variantKey);
          if (!selectedVariant || quantity > Number(selectedVariant.stock)) {
            throw fail(409, 'INSUFFICIENT_STOCK', `${product.name} is no longer available in that quantity.`);
          }
          const updatedInventory = inventory.map((variant) => (
            variant.key === line.variantKey
              ? { ...variant, stock: Number(variant.stock) - quantity }
              : variant
          ));
          const updatedData = {
            ...product.data,
            qty: updatedInventory.reduce((sum, variant) => sum + Number(variant.stock || 0), 0),
            variants: { ...product.data.variants, inventory: updatedInventory },
          };
          const updatedStock = updatedInventory.reduce((sum, variant) => sum + Number(variant.stock || 0), 0);
          await client.query(
            'UPDATE teko_products SET stock = $2, data = $3::jsonb, updated_at = now() WHERE id = $1',
            [product.id, updatedStock, JSON.stringify(updatedData)],
          );
          product.stock = updatedStock;
          product.data = updatedData;
        } else if (product.stock !== null) {
          const stockUpdate = await client.query(
            `UPDATE teko_products SET stock = stock - $2, updated_at = now()
              WHERE id = $1 AND stock IS NOT NULL AND stock >= $2`,
            [product.id, quantity],
          );
          if (!stockUpdate.rowCount) throw fail(409, 'INSUFFICIENT_STOCK', `${product.name} is no longer available in that quantity.`);
        }
        const snapshotVariants = product.data?.variants
          ? {
            colors: product.data.variants.colors || [],
            sizes: product.data.variants.sizes || [],
          }
          : undefined;
        const snapshot = {
          ...(product.data || {}),
          ...(snapshotVariants ? { variants: snapshotVariants } : {}),
          id: product.id,
          shopId: product.shop_id,
          shopName: product.shop_name,
          sellerId: product.owner_id,
          name: product.name,
          cat: product.category,
          price: Number(product.price),
          productType: product.product_type,
          shop: {
            id: product.shop_id,
            name: product.shop_name,
            deliveryAreas: product.shop_data?.deliveryAreas || [],
            deliveryRates: product.shop_data?.deliveryRates || [],
          },
          ...(selectedVariant ? {
            selectedVariant: {
              key: selectedVariant.key,
              color: selectedVariant.color,
              size: selectedVariant.size,
              label: selectedVariant.label,
            },
          } : {}),
        };
        await client.query(
          `INSERT INTO teko_order_items (order_id, product_id, shop_id, seller_id, quantity, unit_price, item_snapshot)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
          [id, product.id, product.shop_id, product.owner_id, quantity, product.price, JSON.stringify(snapshot)],
        );
        const sellerProductKey = `${product.owner_id}:${product.id}`;
        if (selectedPaymentProvider === 'manual' && !notifiedSellerProducts.has(sellerProductKey)) {
          await client.query(
            `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
             VALUES ($1, $2, 'orders', 'Nouvelle commande', $3, $4::jsonb)`,
            [
              `notification-${randomUUID()}`,
              product.owner_id,
              `Commande ${orderReference} · paiement ${paymentReference}`,
              JSON.stringify({
                type: 'seller_order_received',
                route: 'Vendeur',
                orderId: id,
                orderReference,
                transactionReference,
                paymentReference,
                status: 'Commande reçue',
                shopId: product.shop_id,
                icon: 'receipt-outline',
              }),
            ],
          );
          notifiedSellerProducts.add(sellerProductKey);
        }
        if (selectedPaymentProvider === 'manual') {
          orderPushRecipients.set(product.owner_id, product.shop_name);
        }
      }
      const orderRisk = await recordOrderRiskAssessment(client, req, {
        orderId: id,
        user,
        deviceId: user.session_device_id || null,
      });
      await createAdminNotification(client, {
        category: 'order',
        title: 'Nouvelle commande',
        body: `${orderReference} · paiement en attente`,
        entityType: 'order',
        entityId: id,
        data: {
          orderReference, transactionReference, paymentReference,
          buyerId: user.id, userName: user.full_name, amountXof: total, paymentMethod,
          riskScore: orderRisk.riskScore, riskLevel: orderRisk.riskLevel,
        },
      });
      if (acceptedOffer) {
        const consumedOffer = await client.query(
          `UPDATE teko_negotiation_offers
              SET status = 'used', order_id = $2, responded_at = COALESCE(responded_at, now())
            WHERE id = $1 AND buyer_id = $3 AND status = 'accepted' AND order_id IS NULL AND expires_at > now()`,
          [acceptedOffer.id, id, user.id],
        );
        if (!consumedOffer.rowCount) {
          throw fail(409, 'NEGOTIATION_OFFER_UNAVAILABLE', 'Cette offre négociée a déjà été utilisée ou a expiré.');
        }
      }
      await client.query('DELETE FROM teko_cart_items WHERE user_id = $1', [user.id]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    for (const [sellerId, shopName] of orderPushRecipients) {
      dispatchPushNotification(sellerId, {
        title: 'Nouvelle commande',
        body: `La commande ${orderReference} concerne votre boutique ${shopName}.`,
        data: {
          type: 'seller_order_received', route: 'Vendeur', orderId: id,
          orderReference, transactionReference, paymentReference,
        },
      });
    }
    if (selectedPaymentProvider !== 'manual') {
      try {
        let update;
        if (selectedPaymentProvider === 'feexpay') {
          const providerResult = await createFeexPayin({
            amount: total,
            countryCode: paymentCountryCode,
            operatorId: paymentMethod,
            phoneNumber: paymentPhone,
            callbackInfo: providerCallbackInfo,
            idempotencyKey: providerIdempotencyKey,
          });
          const amountMismatch = Number.isFinite(providerResult.amount)
            && providerResult.amount > 0
            && providerResult.amount !== total;
          const currency = String(providerResult.body?.currency || providerResult.body?.currency_code || '').trim().toUpperCase();
          const currencyMismatch = Boolean(currency && currency !== 'XOF');
          update = {
            transactionReference: paymentReference,
            providerReference: providerResult.reference,
            providerTransactionId: providerResult.providerTransactionId,
            status: amountMismatch || currencyMismatch ? 'pending' : providerResult.status,
            providerStatus: amountMismatch || currencyMismatch ? 'unknown' : providerResult.status,
            errorMessage: amountMismatch || currencyMismatch
              ? 'FeexPay returned a different payment amount or currency.'
              : providerResult.status === 'failed' ? providerResult.message : null,
            failureCode: String(providerResult.body?.code || '').slice(0, 80) || null,
            requestBody: providerResult.requestBody,
            responseBody: providerResult.responseBody || providerResult.body,
            httpStatus: providerResult.httpStatus,
          };
        } else {
          const providerResult = await createGomboDeposit({
            amount: total,
            country: paymentCountryCode,
            operator: paymentMethod,
            number: paymentPhone,
            transactionReference: paymentReference,
          });
          const echoedReference = String(
            providerResult.content.transaction_reference || providerResult.content.transaction_ref || '',
          ).trim();
          if (echoedReference && echoedReference !== paymentReference) {
            throw Object.assign(new Error('GumboPlus returned a different transaction reference.'), {
              providerStatus: 'unknown',
            });
          }
          const echoedAmount = Number(providerResult.content.amount);
          if (Number.isFinite(echoedAmount) && echoedAmount > 0 && echoedAmount !== total) {
            throw Object.assign(new Error('GumboPlus returned a different transaction amount.'), {
              providerStatus: 'unknown',
            });
          }
          update = {
            transactionReference: paymentReference,
            providerReference: String(providerResult.content.reference || '').slice(0, 160) || null,
            providerTransactionId: String(providerResult.content.id || providerResult.content.transaction_id || '').slice(0, 160) || null,
            status: providerResult.status,
            providerStatus: providerResult.status,
            errorMessage: providerResult.status === 'failed' ? providerResult.message : null,
            failureCode: String(providerResult.content.failure_code || '').slice(0, 80) || null,
            requestBody: providerResult.requestBody,
            responseBody: providerResult.responseBody || providerResult.body,
            httpStatus: providerResult.httpStatus,
          };
        }
        await applyGomboPaymentStatus(id, update, {
          source: 'initiation',
          providerId: selectedPaymentProvider,
          providerName: selectedPaymentProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+',
        });
      } catch (error) {
        const rejected = error.providerStatus === 'rejected';
        try {
          await applyGomboPaymentStatus(id, {
            transactionReference: paymentReference,
            status: rejected ? 'failed' : 'pending',
            providerStatus: rejected ? 'failed' : 'unknown',
            errorMessage: String(error.message || `${selectedPaymentProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+'} response could not be confirmed.`).slice(0, 300),
            failureCode: error.failureCode || null,
            requestBody: error.requestBody,
            responseBody: error.responseBody,
            httpStatus: error.httpStatus,
          }, {
            source: 'initiation',
            providerId: selectedPaymentProvider,
            providerName: selectedPaymentProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+',
          });
        } catch {
          console.error(`${selectedPaymentProvider} payment status could not be saved; the transaction remains queryable by reference.`);
        }
      }
    }
    const created = await getOrderForUser(id, user);
    return sendJson(res, 201, { order: asOrder(created, true) });
  }

  const orderStatusMatch = route.match(/^\/v1\/orders\/([A-Za-z0-9_-]{1,100})\/status$/);
  if (orderStatusMatch && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const order = await getOrderForUser(orderStatusMatch[1], user);
    if (!order) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.');
    if (!order.items.some((item) => item.p?.sellerId === user.id)) throw fail(403, 'ORDER_NOT_OWNED', 'This order does not belong to your shop.');
    const currentIndex = statusIndex(order.status);
    const requested = String(body.status || '').trim();
    const isCancel = normalizeArea(requested) === 'annulee' || normalizeArea(requested) === 'annule';
    if (isCancel) {
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (reason.length < 3) throw fail(400, 'CANCELLATION_REASON_REQUIRED', 'Enter a reason for cancelling the order.');
      if (currentIndex < 0 || currentIndex >= 3) throw fail(409, 'INVALID_ORDER_TRANSITION', 'This order cannot be cancelled now.');
      const refundNotRequired = order.payment_status !== 'paid';
      const refundStatus = refundNotRequired ? 'not_required' : 'manual_pending';
      const paymentStatus = order.payment_method === 'cash' && refundNotRequired ? 'not_due' : order.payment_status;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const update = await client.query(
          `UPDATE teko_orders SET status = 'Annulée', cancellation_reason = $3, cancelled_by = 'seller',
             cancelled_at = now(), refund_status = $4, payment_status = $5, updated_at = now()
           WHERE id = $1 AND status = $6
             AND EXISTS (SELECT 1 FROM teko_order_items WHERE order_id = $1 AND seller_id = $2)
           RETURNING id`,
          [order.id, user.id, reason, refundStatus, paymentStatus, order.status],
        );
        if (!update.rowCount) throw fail(409, 'ORDER_CHANGED', 'The order changed. Reload it before trying again.');
        await client.query(
          `INSERT INTO teko_order_status_history (order_id, status, actor_user_id, reason)
           VALUES ($1, 'Annulée', $2, $3)`,
          [order.id, user.id, reason],
        );
        const orderStockItems = await client.query(
          `SELECT oi.product_id, oi.quantity, oi.item_snapshot, p.stock, p.data
             FROM teko_order_items oi
             JOIN teko_products p ON p.id = oi.product_id
            WHERE oi.order_id = $1
            FOR UPDATE OF p`,
          [order.id],
        );
        const productStockState = new Map();
        for (const item of orderStockItems.rows) {
          let state = productStockState.get(item.product_id);
          if (!state) {
            state = { stock: item.stock, data: item.data || {} };
            productStockState.set(item.product_id, state);
          }
          const inventory = Array.isArray(state.data?.variants?.inventory)
            ? state.data.variants.inventory
            : [];
          const selectedVariantKey = String(item.item_snapshot?.selectedVariant?.key || '');
          if (selectedVariantKey && inventory.length) {
            const selectedVariant = getProductVariant(state.data, selectedVariantKey);
            if (!selectedVariant) continue;
            const updatedInventory = inventory.map((variant) => (
              variant.key === selectedVariantKey
                ? { ...variant, stock: Number(variant.stock || 0) + Number(item.quantity) }
                : variant
            ));
            state.data = {
              ...state.data,
              qty: updatedInventory.reduce((sum, variant) => sum + Number(variant.stock || 0), 0),
              variants: { ...state.data.variants, inventory: updatedInventory },
            };
            state.stock = updatedInventory.reduce((sum, variant) => sum + Number(variant.stock || 0), 0);
            await client.query(
              'UPDATE teko_products SET stock = $2, data = $3::jsonb, updated_at = now() WHERE id = $1',
              [item.product_id, state.stock, JSON.stringify(state.data)],
            );
          } else if (!inventory.length && state.stock !== null) {
            state.stock = Number(state.stock) + Number(item.quantity);
            await client.query(
              'UPDATE teko_products SET stock = $2, updated_at = now() WHERE id = $1',
              [item.product_id, state.stock],
            );
          }
        }
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'orders', 'Commande annulée', $3, $4::jsonb)`,
          [
            `notification-${randomUUID()}`,
            order.buyer_id,
            reason,
            JSON.stringify({
              type: 'order_status_updated',
              route: 'Notifications',
              orderId: order.id,
              status: 'Annulée',
              cancellationReason: reason,
            }),
          ],
        );
        await createAdminNotification(client, {
          category: refundNotRequired ? 'order' : 'refund',
          title: refundNotRequired ? 'Commande annulée' : 'Payout client à traiter',
          body: refundNotRequired
            ? `${order.order_reference} · annulation vendeur`
            : `${order.order_reference} · paiement encaissé · payout client à vérifier`,
          entityType: 'order',
          entityId: order.id,
          data: {
            orderReference: order.order_reference,
            transactionReference: order.transaction_reference,
            paymentReference: order.payment_reference,
            refundReference: order.refund_reference,
            refundStatus,
            cancellationReason: reason,
            paymentStatus: order.paymentStatus,
            paymentMethod: order.pay,
            paymentProviderId: order.paymentProviderId || order.providerId || 'manual',
            paymentProviderReference: order.providerReference || null,
            paymentPhone: maskPaymentPhone(order.paymentPhone),
            amountXof: order.total,
          },
        });
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    } else {
      if (['gomboplus', 'feexpay'].includes(order.providerId) && order.paymentStatus !== 'paid') {
        throw fail(409, 'PAYMENT_NOT_CONFIRMED', `${order.providerId === 'feexpay' ? 'FeexPay' : 'GumboPlus'} must confirm the payment before the seller can prepare or deliver this order.`);
      }
      const nextIndex = currentIndex + 1;
      if (nextIndex < 1 || nextIndex >= ORDER_STATUSES.length || requested !== ORDER_STATUSES[nextIndex]) {
        throw fail(409, 'INVALID_ORDER_TRANSITION', 'Order statuses must advance one step at a time.');
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const update = await client.query(
          `UPDATE teko_orders SET status = $3, updated_at = now()
            WHERE id = $1 AND status = $4
              AND EXISTS (SELECT 1 FROM teko_order_items WHERE order_id = $1 AND seller_id = $2)
            RETURNING id`,
          [order.id, user.id, requested, order.status],
        );
        if (!update.rowCount) throw fail(403, 'ORDER_NOT_OWNED', 'This order does not belong to your shop.');
        await client.query(
          'INSERT INTO teko_order_status_history (order_id, status, actor_user_id) VALUES ($1, $2, $3)',
          [order.id, requested, user.id],
        );
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'orders', 'Mise à jour de commande', $3, $4::jsonb)`,
          [
            `notification-${randomUUID()}`,
            order.buyer_id,
            requested,
            JSON.stringify({
              type: 'order_status_updated',
              route: 'Notifications',
              orderId: order.id,
              status: requested,
              icon: 'receipt-outline',
            }),
          ],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }
    dispatchPushNotification(order.buyer_id, {
      title: isCancel ? 'Commande annulée' : 'Mise à jour de commande',
      body: isCancel
        ? `La commande ${order.id} a été annulée. Motif : ${String(body.reason || '').trim()}.`
        : `La commande ${order.id} est maintenant au statut « ${requested} ».`,
      data: {
        type: 'order_status_updated',
        route: 'Notifications',
        orderId: order.id,
        status: isCancel ? 'Annulée' : requested,
      },
    });
    const updated = await getOrderForUser(order.id, user);
    return sendJson(res, 200, { order: asOrder(updated, false) });
  }

  const receiptMatch = route.match(/^\/v1\/orders\/([A-Za-z0-9_-]{1,100})\/receipt$/);
  if (receiptMatch && req.method === 'POST') {
    ensureAuth(user);
    const client = await pool.connect();
    const sellerPushRecipients = [];
    let referralPush = null;
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `UPDATE teko_orders
            SET received_confirmed_at = now(), updated_at = now(), data = jsonb_set(data, '{sellerFundsStatus}', '"available_for_manual_payout"', true)
          WHERE id = $1 AND buyer_id = $2 AND status = 'Livrée' AND payment_status = 'paid' AND received_confirmed_at IS NULL
          RETURNING id, buyer_id, order_reference, received_confirmed_at, data`,
        [receiptMatch[1], user.id],
      );
      if (!result.rowCount) throw fail(409, 'RECEIPT_NOT_ALLOWED', 'Only the buyer can confirm receipt after delivery and verified payment.');
      const sellers = await client.query(
        `SELECT DISTINCT seller_id, shop_id
           FROM teko_order_items
          WHERE order_id = $1
          ORDER BY shop_id, seller_id`,
        [result.rows[0].id],
      );
      const requestContext = getClientContext(req);
      for (const seller of sellers.rows) {
        await client.query('SELECT id FROM teko_shops WHERE id = $1 FOR UPDATE', [seller.shop_id]);
        const [amount, balance] = await Promise.all([
          client.query(
            `SELECT COALESCE(sum(unit_price * quantity), 0)::numeric AS amount
               FROM teko_order_items WHERE order_id = $1 AND seller_id = $2 AND shop_id = $3`,
            [result.rows[0].id, seller.seller_id, seller.shop_id],
          ),
          client.query(
            `SELECT COALESCE(sum(amount_xof), 0)::numeric AS balance
               FROM teko_seller_balance_ledger WHERE seller_id = $1 AND shop_id = $2`,
            [seller.seller_id, seller.shop_id],
          ),
        ]);
        const balanceBefore = Number(balance.rows[0].balance);
        const grossCredit = Number(amount.rows[0].amount);
        const collectionFeePercent = Math.min(100, Math.max(0, Number(result.rows[0].data?.sellerCollectionFeePercent) || 0));
        const collectionFeeAmount = Math.round(grossCredit * collectionFeePercent / 100);
        const credit = grossCredit - collectionFeeAmount;
        const creditReason = collectionFeePercent > 0
          ? `Réception confirmée · frais d’encaissement ${collectionFeePercent}% (${collectionFeeAmount.toLocaleString('fr-FR')} FCFA)`
          : 'Réception de commande confirmée par le client';
        const ledgerCredit = await client.query(
          `INSERT INTO teko_seller_balance_ledger
             (id, seller_id, shop_id, source_type, source_id, amount_xof,
              balance_before_xof, balance_after_xof, reason, actor_user_id,
              actor_name, ip_address, city, country, user_agent, created_at)
           VALUES ($1, $2, $3, 'order_credit', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           ON CONFLICT (source_type, source_id, seller_id, shop_id) DO NOTHING`,
          [
            `ledger-${randomUUID()}`, seller.seller_id, seller.shop_id, result.rows[0].id,
            credit, balanceBefore, balanceBefore + credit, creditReason, user.id, user.full_name,
            requestContext.ipAddress, requestContext.city, requestContext.country,
            requestContext.userAgent, result.rows[0].received_confirmed_at,
          ],
        );
        if (ledgerCredit.rowCount) {
          await enqueueTelegramMessage(
            client,
            'seller.balance.credit',
            [
              '[TEKO] Solde vendeur crédité après réception confirmée',
              `Vendeur : ${seller.seller_id}`,
              `Commande : ${result.rows[0].order_reference || result.rows[0].id}`,
              `Vente : ${grossCredit.toLocaleString('fr-FR')} F CFA`,
              `Frais d’encaissement : ${collectionFeeAmount.toLocaleString('fr-FR')} F CFA (${collectionFeePercent} %)`,
              `Montant crédité : ${credit.toLocaleString('fr-FR')} F CFA`,
              `Solde : ${balanceBefore.toLocaleString('fr-FR')} → ${(balanceBefore + credit).toLocaleString('fr-FR')} F CFA`,
              `IP client : ${requestContext.ipAddress || 'indisponible'}${requestContext.city ? ` · ${requestContext.city}` : ''}`,
            ].join('\n'),
            `seller-balance-credit:${seller.seller_id}:${seller.shop_id}:${result.rows[0].id}`,
          );
        }
        const title = 'Réception confirmée';
        const message = `Le client a confirmé la réception de la commande ${result.rows[0].id}.`;
        const data = {
          type: 'buyer_confirmed_receipt',
          route: 'Vendeur',
          orderId: result.rows[0].id,
          shopId: seller.shop_id,
          icon: 'checkmark-circle-outline',
        };
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'orders', $3, $4, $5::jsonb)`,
          [`notification-receipt-${result.rows[0].id}-${seller.seller_id}`, seller.seller_id, title, message, JSON.stringify(data)],
        );
        sellerPushRecipients.push({ userId: seller.seller_id, title, body: message, data });
      }
      const referral = await client.query(
        `SELECT referred_by, full_name FROM teko_users WHERE id = $1`,
        [user.id],
      );
      const referrerId = referral.rows[0]?.referred_by;
      const referralControls = await readPlatformControls(client);
      if (referrerId && referralControls.services.referrals.enabled) {
        const referralProgram = (await readReferralConfig(client)).config;
        const reward = await client.query(
          `INSERT INTO teko_referral_transactions (id, user_id, type, coins_delta, amount_xof, status, data)
           VALUES ($1, $2, 'reward', $3, 0, 'available', $4::jsonb)
           ON CONFLICT DO NOTHING
           RETURNING id`,
          [
            `referral-reward-${user.id}`,
            referrerId,
            referralProgram.rewardCoins,
            JSON.stringify({
              referredUserId: user.id,
              referredUserName: referral.rows[0].full_name,
              orderId: result.rows[0].id,
              rewardCoins: referralProgram.rewardCoins,
            }),
          ],
        );
        if (reward.rowCount) {
          await enqueueTelegramMessage(
            client,
            'referral.reward',
            [
              '[TEKO] Récompense de parrainage ajoutée',
              `Compte bénéficiaire : ${referrerId}`,
              `Récompense : ${referralProgram.rewardCoins} coins TEKO`,
              `Commande : ${result.rows[0].order_reference || result.rows[0].id}`,
            ].join('\n'),
            `referral-reward:${reward.rows[0].id}`,
          );
          const title = 'Récompense de parrainage';
          const message = 'Votre ami a confirmé la réception de sa première commande.';
          const data = {
            type: 'referral_reward',
            route: 'Notifications',
            orderId: result.rows[0].id,
            coins: referralProgram.rewardCoins,
          };
          await client.query(
            `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
             VALUES ($1, $2, 'referrals', $3, $4, $5::jsonb)`,
            [`notification-${randomUUID()}`, referrerId, title, message, JSON.stringify(data)],
          );
          referralPush = { userId: referrerId, title, body: message, data };
        }
      }
      const loyaltySpin = await grantLoyaltySpinForOrder(client, {
        userId: user.id,
        orderId: result.rows[0].id,
        orderReference: result.rows[0].order_reference || result.rows[0].id,
      });
      await client.query('COMMIT');
      for (const notification of sellerPushRecipients) {
        dispatchPushNotification(notification.userId, notification);
      }
      if (referralPush) dispatchPushNotification(referralPush.userId, referralPush);
      return sendJson(res, 200, {
        ok: true,
        orderId: result.rows[0].id,
        loyaltySpinGranted: Boolean(loyaltySpin),
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && (route === '/api/sessions' || route === '/v1/tracking/sessions')) {
    ensureAuth(user);
    const body = await readJson(req);
    const orderId = String(body.orderId || '').trim();
    const destination = body.destination || null;
    if (!orderId || orderId.length > 100) throw fail(400, 'INVALID_ORDER', 'A valid order is required.');
    if (destination && (!Number.isFinite(Number(destination.latitude)) || !Number.isFinite(Number(destination.longitude))
      || Math.abs(Number(destination.latitude)) > 90 || Math.abs(Number(destination.longitude)) > 180)) {
      throw fail(400, 'INVALID_DELIVERY_LOCATION', 'Delivery coordinates are invalid.');
    }
    const orderResult = await pool.query(
      `SELECT id, delivery_address, delivery_latitude, delivery_longitude, data, payment_status
         FROM teko_orders
        WHERE id = $1 AND buyer_id = $2 AND status <> 'Annulée'
        LIMIT 1`,
      [orderId, user.id],
    );
    if (!orderResult.rowCount) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.');
    const orderData = orderResult.rows[0].data || {};
    const orderProvider = String(orderData.providerId || orderData.paymentProviderId || 'manual').toLowerCase();
    if (['gomboplus', 'feexpay'].includes(orderProvider) && orderResult.rows[0].payment_status !== 'paid') {
      throw fail(409, 'PAYMENT_NOT_CONFIRMED', 'La livraison ne peut pas être suivie avant la confirmation du paiement.');
    }
    const customerToken = randomBytes(24).toString('base64url');
    const courierToken = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 12 * 60 * 60_000);
    const existing = await pool.query(
      `UPDATE teko_tracking_sessions
          SET customer_token_hash = $2, courier_token_hash = $3, destination = $4::jsonb,
              courier_location = NULL, updated_at = NULL, expires_at = $5
        WHERE order_id = $1 RETURNING id`,
      [orderId, hashToken(customerToken), hashToken(courierToken), JSON.stringify(destination), expiresAt],
    );
    if (!existing.rowCount) {
      await pool.query(
        `INSERT INTO teko_tracking_sessions (id, order_id, customer_token_hash, courier_token_hash, destination, expires_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
        [`tracking-${randomUUID()}`, orderId, hashToken(customerToken), hashToken(courierToken), JSON.stringify(destination), expiresAt],
      );
    }
    return sendJson(res, 201, { customerToken, courierToken, expiresAt: expiresAt.getTime() });
  }

  const trackingSessionMatch = route.match(/^\/api\/sessions\/([A-Za-z0-9_-]{32})$/);
  if (trackingSessionMatch && req.method === 'GET') {
    const result = await pool.query(
      `SELECT t.order_id, o.delivery_address, t.destination, t.courier_location, t.updated_at, t.expires_at
         FROM teko_tracking_sessions t JOIN teko_orders o ON o.id = t.order_id
        WHERE t.customer_token_hash = $1 AND t.expires_at > now()
        LIMIT 1`,
      [hashToken(trackingSessionMatch[1])],
    );
    if (!result.rowCount) throw fail(404, 'TRACKING_UNAVAILABLE', 'Tracking session unavailable.');
    const session = result.rows[0];
    const active = session.updated_at && Date.now() - new Date(session.updated_at).getTime() < 15 * 60_000;
    return sendJson(res, 200, {
      orderId: session.order_id,
      address: session.delivery_address,
      destination: session.destination,
      courierLocation: active ? session.courier_location : null,
      updatedAt: active ? new Date(session.updated_at).getTime() : null,
      courierOnline: !!active && Date.now() - new Date(session.updated_at).getTime() < 20_000,
      expiresAt: new Date(session.expires_at).getTime(),
    });
  }

  const courierMatch = route.match(/^\/api\/courier\/([A-Za-z0-9_-]{32})\/(location|stop)$/);
  if (courierMatch && req.method === 'POST') {
    const body = await readJson(req);
    const tokenHash = hashToken(courierMatch[1]);
    if (courierMatch[2] === 'stop') {
      const stopped = await pool.query(
        `UPDATE teko_tracking_sessions
            SET courier_location = NULL, updated_at = NULL
          WHERE courier_token_hash = $1 AND expires_at > now()
          RETURNING id`,
        [tokenHash],
      );
      if (!stopped.rowCount) throw fail(404, 'TRACKING_UNAVAILABLE', 'Tracking session unavailable.');
      return sendJson(res, 200, { ok: true });
    }
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const accuracy = Number(body.accuracy);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw fail(400, 'INVALID_LOCATION', 'Courier location is invalid.');
    }
    const result = await pool.query(
      `UPDATE teko_tracking_sessions
          SET courier_location = $2::jsonb, updated_at = now()
        WHERE courier_token_hash = $1 AND expires_at > now()
          AND (updated_at IS NULL OR updated_at < now() - interval '3 seconds')
        RETURNING updated_at`,
      [tokenHash, JSON.stringify({ latitude, longitude, accuracy: Number.isFinite(accuracy) ? accuracy : null })],
    );
    if (!result.rowCount) throw fail(429, 'TRACKING_RATE_LIMIT', 'Please wait before sending another update.');
    return sendJson(res, 200, { ok: true, updatedAt: new Date(result.rows[0].updated_at).getTime() });
  }

  const paymentAdminMatch = route.match(/^\/v1\/admin\/orders\/([A-Za-z0-9_-]{1,100})\/payment$/);
  if (paymentAdminMatch && req.method === 'POST') {
    ensureAdmin(user, 'finance.manage');
    const body = await readJson(req);
    const nextStatus = String(body.paymentStatus || '');
    if (nextStatus === 'refunded') {
      throw fail(409, 'REFUND_PAYOUT_REQUIRED', 'Use the refund payout workflow to send and confirm the customer refund.');
    }
    if (!['paid', 'failed'].includes(nextStatus)) throw fail(400, 'INVALID_PAYMENT_STATUS', 'Unsupported manual payment status.');
    const note = String(body.note || '').trim().slice(0, 500);
    const providerReference = String(body.providerReference || '').trim().slice(0, 160);
    if (note.length < 3) throw fail(400, 'PAYMENT_NOTE_REQUIRED', 'Add an administrator note.');
    if (nextStatus === 'paid' && (body.paymentConfirmed !== true || providerReference.length < 3)) {
      throw fail(400, 'PAYMENT_CONFIRMATION_REQUIRED', 'Confirm the operator payment and record its provider reference.');
    }
    const client = await pool.connect();
    let paymentPush = null;
    try {
      await client.query('BEGIN');
      const current = await client.query(
        `SELECT id, status, cancelled_by, refund_status, payment_status, buyer_id,
                payment_reference, order_reference, transaction_reference,
                refund_reference, data
           FROM teko_orders WHERE id = $1 FOR UPDATE`,
        [paymentAdminMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (
        current.rows[0].status === 'Annulée'
        && current.rows[0].cancelled_by === 'seller'
        && current.rows[0].payment_status === 'paid'
        && ['manual_pending', 'payout_pending', 'pending_review'].includes(current.rows[0].refund_status)
      ) {
        throw fail(409, 'REFUND_PAYOUT_REQUIRED', 'Use the refund payout workflow for this seller-cancelled order.');
      }
      if (['gomboplus', 'feexpay'].includes(current.rows[0].data?.providerId) && ['paid', 'failed'].includes(nextStatus)) {
        const expectedProviderStatus = nextStatus === 'paid' ? 'completed' : 'failed';
        if (
          current.rows[0].data.providerStatus !== expectedProviderStatus
          || providerReference !== current.rows[0].data.providerReference
        ) {
          throw fail(409, 'PROVIDER_PAYMENT_REQUIRES_VERIFICATION', `Check the payment with ${current.rows[0].data.providerId === 'feexpay' ? 'FeexPay' : 'GumboPlus'} before changing its status.`);
        }
      }
      if (nextStatus === 'paid' && current.rows[0].payment_status === 'paid') {
        throw fail(409, 'PAYMENT_ALREADY_CONFIRMED', 'This payment has already been confirmed.');
      }
      const paymentReference = current.rows[0].payment_reference || await nextTekoReference(client, 'PAY');
      const result = await client.query(
        `UPDATE teko_orders SET payment_status = $2,
            payment_reference = $3,
            provider_payment_reference = CASE WHEN $2 = 'paid' AND $4 <> '' THEN $4 ELSE provider_payment_reference END,
            updated_at = now()
          WHERE id = $1 RETURNING id, payment_status, buyer_id, order_reference,
            transaction_reference, payment_reference, refund_reference, total`,
        [paymentAdminMatch[1], nextStatus, paymentReference, providerReference],
      );
      await client.query(
        `INSERT INTO teko_payment_events
           (id, order_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULLIF($8, ''))`,
        [
          `payment-${randomUUID()}`, paymentAdminMatch[1], user.id,
          'verification',
          current.rows[0].payment_status, nextStatus, note, providerReference,
        ],
      );
      await writeAdminAudit(
        client, user.id, 'order_payment_reviewed',
        'order', result.rows[0].id,
        {
          status: nextStatus,
          note,
          providerReference: providerReference || null,
          orderReference: result.rows[0].order_reference,
          transactionReference: result.rows[0].transaction_reference,
          paymentReference: result.rows[0].payment_reference,
          amountXof: Number(result.rows[0].total),
        },
      );
      const paymentTitle = 'État du paiement mis à jour';
      const paymentBody = nextStatus === 'paid'
        ? `Le paiement de la commande ${result.rows[0].order_reference} a été confirmé (${result.rows[0].payment_reference}).`
        : `Le paiement de la commande ${result.rows[0].order_reference} n’a pas été confirmé.`;
      const paymentData = {
        type: 'buyer_payment_status',
        route: 'Notifications',
        orderId: paymentAdminMatch[1],
        orderReference: result.rows[0].order_reference,
        transactionReference: result.rows[0].transaction_reference,
        paymentReference: result.rows[0].payment_reference,
        paymentStatus: nextStatus,
        icon: 'card-outline',
      };
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'payments', $3, $4, $5::jsonb)`,
        [`notification-${randomUUID()}`, current.rows[0].buyer_id, paymentTitle, paymentBody, JSON.stringify(paymentData)],
      );
      paymentPush = { userId: current.rows[0].buyer_id, title: paymentTitle, body: paymentBody, data: paymentData };
      await createAdminNotification(client, {
        category: 'payment',
        title: 'Paiement examiné',
        body: `${result.rows[0].order_reference} · ${nextStatus} · ${note}`,
        entityType: 'order',
        entityId: result.rows[0].id,
        data: {
          paymentReference: result.rows[0].payment_reference,
          providerReference,
          amountXof: Number(result.rows[0].total),
          status: nextStatus,
        },
      });
      await client.query('COMMIT');
      if (paymentPush) dispatchPushNotification(paymentPush.userId, paymentPush);
      return sendJson(res, 200, {
        ok: true, orderId: result.rows[0].id, paymentStatus: result.rows[0].payment_status,
        orderReference: result.rows[0].order_reference, transactionReference: result.rows[0].transaction_reference,
        paymentReference: result.rows[0].payment_reference, refundReference: result.rows[0].refund_reference,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  const certificationPaymentMatch = route.match(/^\/v1\/admin\/certifications\/([A-Za-z0-9_-]{1,100})\/confirm$/);
  if (certificationPaymentMatch && req.method === 'POST') {
    ensureAdmin(user, 'certifications.manage');
    const body = await readJson(req);
    const paymentMethod = String(body.paymentMethod || '').toLowerCase();
    const providerReference = String(body.providerReference || '').trim().slice(0, 160);
    const note = String(body.note || '').trim().slice(0, 500);
    if (!['mixx', 'moov', 'wallet'].includes(paymentMethod)
      || body.paymentVerified !== true
      || Number(body.amountXof) !== 5000
      || providerReference.length < 3
      || note.length < 5) {
      throw fail(400, 'CERTIFICATION_PAYMENT_CONFIRMATION_REQUIRED', 'Confirm the 5,000 F CFA payment, enter the operator reference and add a review note.');
    }
    const client = await pool.connect();
    let pushNotification;
    try {
      await client.query('BEGIN');
      const current = await client.query(
        `SELECT status, provider_reference FROM teko_seller_certification_subscriptions WHERE id = $1 FOR UPDATE`,
        [certificationPaymentMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'SUBSCRIPTION_NOT_FOUND', 'Certification subscription not found.');
      const alreadyActivated = current.rows[0].status === 'active'
        && current.rows[0].provider_reference === providerReference;
      const subscription = await activateCertificationSubscription(client, {
        subscriptionId: certificationPaymentMatch[1],
        paymentMethod,
        providerReference,
        confirmedAmountXof: Number(body.amountXof),
        actorUserId: user.id,
        adminNote: note,
      });
      if (!alreadyActivated) {
        await createAdminNotification(client, {
          category: 'certification',
          title: 'Abonnement vendeur activé',
          body: `${subscription.payment_reference} · paiement confirmé`,
          entityType: 'certification_subscription',
          entityId: subscription.id,
          data: {
            shopId: subscription.shop_id,
            providerReference,
            amountXof: Number(body.amountXof),
            paymentReference: subscription.payment_reference,
          },
        });
      }
      await client.query('COMMIT');
      if (!alreadyActivated) {
        pushNotification = {
          userId: subscription.owner_id,
          title: 'Certification activée',
          body: 'Votre certification TEKO est active pour un mois.',
          data: {
            type: 'seller_certification_activated',
            recipientRole: 'Vendeur',
            route: 'SellerCertification',
            subscriptionId: subscription.id,
            shopId: subscription.shop_id,
            paymentReference: subscription.payment_reference,
            expiresAt: subscription.expires_at,
          },
        };
        dispatchPushNotification(pushNotification.userId, pushNotification);
      }
      return sendJson(res, 200, { ok: true });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === 'SUBSCRIPTION_NOT_FOUND') throw fail(404, 'SUBSCRIPTION_NOT_FOUND', error.message);
      if (error.code === 'SUBSCRIPTION_NOT_FOUND') throw fail(404, 'SUBSCRIPTION_NOT_FOUND', error.message);
      if (error.code === 'SUBSCRIPTION_NOT_PAYABLE' || error.code === 'SUBSCRIPTION_STATE_CHANGED') {
        throw fail(409, error.code, error.message);
      }
      if (error.code === 'PAYMENT_AMOUNT_MISMATCH' || error.code === 'INVALID_PAYMENT_METHOD') {
        throw fail(400, error.code, error.message);
      }
      throw error;
    } finally {
      client.release();
    }
  }

  if (route === '/v1/admin/seller-kyc' && req.method === 'GET') {
    ensureAdmin(user, 'kyc.read');
    const requestedStatus = String(url.searchParams.get('status') || 'pending');
    if (!['pending', 'approved', 'rejected', 'all'].includes(requestedStatus)) {
      throw fail(400, 'INVALID_KYC_STATUS', 'Choose a valid verification status.');
    }
    const result = await pool.query(
      `SELECT k.id, k.owner_id, u.full_name AS account_name, u.email,
              k.document_type, k.full_name, k.date_of_birth, k.phone, k.address, k.status,
              k.review_note, k.consent_at, k.created_at, k.updated_at,
              COALESCE(array_agg(f.file_kind ORDER BY f.file_kind) FILTER (WHERE f.id IS NOT NULL AND f.deleted_at IS NULL), '{}') AS file_kinds
         FROM teko_seller_kyc_submissions k
         JOIN teko_users u ON u.id = k.owner_id
         LEFT JOIN teko_seller_kyc_files f ON f.submission_id = k.id
        WHERE $1 = 'all' OR k.status = $1
        GROUP BY k.id, u.full_name, u.email
        ORDER BY k.created_at DESC
        LIMIT 300`,
      [requestedStatus],
    );
    return sendJson(res, 200, { submissions: result.rows });
  }

  const adminKycFileMatch = route.match(/^\/v1\/admin\/seller-kyc\/([A-Za-z0-9_-]{1,100})\/files\/(documentFront|documentBack|selfieWithDocument)$/);
  if (adminKycFileMatch && req.method === 'GET') {
    ensureAdmin(user, 'kyc.manage');
    const result = await pool.query(
      `SELECT id, storage_key, mime_type, storage_provider
         FROM teko_seller_kyc_files
        WHERE submission_id = $1 AND file_kind = $2 AND deleted_at IS NULL
        LIMIT 1`,
      [adminKycFileMatch[1], adminKycFileMatch[2]],
    );
    if (!result.rowCount) throw fail(404, 'KYC_FILE_NOT_FOUND', 'Verification file not found.');
    await pool.query(
      `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
       VALUES ($1, $2, 'seller_kyc_file_accessed', 'seller_kyc', $3, $4::jsonb)`,
      [`audit-${randomUUID()}`, user.id, adminKycFileMatch[1], JSON.stringify({ fileKind: adminKycFileMatch[2] })],
    );
    const file = result.rows[0];
    const extension = result.rows[0].mime_type === 'image/png' ? 'png' : result.rows[0].mime_type === 'image/webp' ? 'webp' : 'jpg';
    res.writeHead(200, {
      'Content-Type': file.mime_type,
      'Content-Disposition': `inline; filename="identity-document.${extension}"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    const stream = file.storage_provider === 'r2'
      ? await getR2ObjectStream('kyc', file.storage_key)
      : fs.createReadStream(resolveKycFilePath(file.storage_key));
    stream.on('error', (error) => {
      if (!res.headersSent) sendJson(res, error.code === 'ENOENT' ? 404 : 500, { error: 'KYC_FILE_NOT_FOUND' });
      else res.destroy();
    });
    return stream.pipe(res);
  }

  const adminKycReviewMatch = route.match(/^\/v1\/admin\/seller-kyc\/([A-Za-z0-9_-]{1,100})\/review$/);
  if (adminKycReviewMatch && req.method === 'POST') {
    ensureAdmin(user, 'kyc.manage');
    const body = await readJson(req);
    const nextStatus = String(body.status || '');
    if (!['approved', 'rejected'].includes(nextStatus)) throw fail(400, 'INVALID_KYC_REVIEW', 'Choose approved or rejected.');
    let reviewNote = String(body.reviewNote || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (nextStatus === 'approved' && !reviewNote) reviewNote = DEFAULT_KYC_APPROVAL_NOTE;
    if (nextStatus === 'rejected' && reviewNote.length < 5) {
      throw fail(400, 'KYC_REVIEW_NOTE_REQUIRED', 'Add a rejection reason of at least five characters.');
    }
    const client = await pool.connect();
    let kycPush = null;
    try {
      await client.query('BEGIN');
      const current = await client.query(
        'SELECT id, owner_id, status FROM teko_seller_kyc_submissions WHERE id = $1 FOR UPDATE',
        [adminKycReviewMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'KYC_SUBMISSION_NOT_FOUND', 'Verification submission not found.');
      if (!['pending', 'pending_review'].includes(current.rows[0].status)) {
        throw fail(409, 'KYC_ALREADY_REVIEWED', 'This verification has already been reviewed.');
      }
      await client.query(
        `UPDATE teko_seller_kyc_submissions
            SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now()
          WHERE id = $1`,
        [adminKycReviewMatch[1], nextStatus, reviewNote, user.id],
      );
      await client.query(
        `UPDATE teko_users
            SET profile = jsonb_set(COALESCE(profile, '{}'::jsonb), '{kycStatus}', to_jsonb($2::text), true),
                updated_at = now()
          WHERE id = $1`,
        [current.rows[0].owner_id, nextStatus],
      );
      await client.query(
        `UPDATE teko_shops
            SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{kycStatus}', to_jsonb($2::text), true),
                updated_at = now()
          WHERE owner_id = $1`,
        [current.rows[0].owner_id, nextStatus],
      );
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'seller_kyc_reviewed', 'seller_kyc', $3, $4::jsonb)`,
        [`audit-${randomUUID()}`, user.id, adminKycReviewMatch[1], JSON.stringify({ status: nextStatus, reviewNote })],
      );
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'seller_kyc', $3, $4, $5::jsonb)`,
        [
          `notification-${randomUUID()}`,
          current.rows[0].owner_id,
          nextStatus === 'approved' ? 'Vérification d’identité approuvée' : 'Vérification d’identité à corriger',
          reviewNote,
          JSON.stringify({
            type: 'seller_kyc_reviewed',
            recipientRole: 'Vendeur',
            route: 'SellerKyc',
            submissionId: adminKycReviewMatch[1],
            status: nextStatus,
            icon: nextStatus === 'approved' ? 'shield-checkmark-outline' : 'alert-circle-outline',
          }),
        ],
      );
      kycPush = {
        userId: current.rows[0].owner_id,
        title: nextStatus === 'approved' ? 'Vérification d’identité approuvée' : 'Vérification d’identité à corriger',
        body: reviewNote,
        data: {
          type: 'seller_kyc_reviewed',
          recipientRole: 'Vendeur',
          route: 'SellerKyc',
          submissionId: adminKycReviewMatch[1],
          status: nextStatus,
        },
      };
      await client.query('COMMIT');
      if (kycPush) dispatchPushNotification(kycPush.userId, kycPush);
      return sendJson(res, 200, { ok: true, submissionId: adminKycReviewMatch[1], status: nextStatus });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === '23505' && error.constraint === 'teko_seller_kyc_active_document_uq') {
        throw fail(409, 'DUPLICATE_KYC_DOCUMENT', 'This identity document is already associated with another approved verification.');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  const adminShopPublish = route.match(/^\/v1\/admin\/shops\/([A-Za-z0-9_-]{1,100})\/publish$/);
  if (adminShopPublish && req.method === 'POST') {
    ensureAdmin(user, 'shops.manage');
    const body = await readJson(req);
    const note = String(body.reviewNote || '').trim().slice(0, 500);
    if (note.length < 5) throw fail(400, 'REVIEW_NOTE_REQUIRED', 'Record the administrator review note.');
    const client = await pool.connect();
    let shopPush = null;
    try {
      await client.query('BEGIN');
      const shop = await client.query(
        `SELECT s.id, s.owner_id, s.data, u.profile
           FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id
          WHERE s.id = $1 FOR UPDATE OF s`,
        [adminShopPublish[1]],
      );
      if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      const approvedKyc = await sellerHasApprovedKyc(client, shop.rows[0].owner_id, shop.rows[0].profile);
      if (!approvedKyc) throw fail(403, 'KYC_REQUIRED', 'An approved seller identity verification is required before publishing.');
      const result = await client.query(
        `UPDATE teko_shops
            SET status = 'published', visibility = 'public',
                admin_private_at = NULL, admin_private_by = NULL, updated_at = now()
          WHERE id = $1 RETURNING id, owner_id`,
        [adminShopPublish[1]],
      );
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'shop_approved', 'shop', $3, $4::jsonb)`,
        [`audit-${randomUUID()}`, user.id, result.rows[0].id, JSON.stringify({ reviewNote: note })],
      );
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'shops', 'Boutique approuvée', $3, $4::jsonb)`,
        [
          `notification-${randomUUID()}`,
          result.rows[0].owner_id,
          'Votre boutique est maintenant visible sur TEKO.',
          JSON.stringify({
            type: 'seller_shop_published',
            route: 'SellerShop',
            shopId: result.rows[0].id,
            status: 'published',
            icon: 'storefront-outline',
          }),
        ],
      );
      shopPush = {
        userId: result.rows[0].owner_id,
        title: 'Boutique approuvée',
        body: 'Votre boutique est maintenant visible sur TEKO.',
        data: { type: 'seller_shop_published', route: 'SellerShop', shopId: result.rows[0].id, status: 'published' },
      };
      await client.query('COMMIT');
      if (shopPush) dispatchPushNotification(shopPush.userId, shopPush);
      return sendJson(res, 200, { ok: true, shopId: result.rows[0].id, status: 'published' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  const adminProductPublish = route.match(/^\/v1\/admin\/products\/([A-Za-z0-9_-]{1,100})\/publish$/);
  if (adminProductPublish && req.method === 'POST') {
    ensureAdmin(user, 'products.manage');
    const client = await pool.connect();
    let followedShopUserIds = [];
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        `SELECT p.id, p.status, p.shop_id, p.owner_id
           FROM teko_products p
           JOIN teko_shops s ON s.id = p.shop_id
          WHERE p.id = $1
          FOR UPDATE OF p`,
        [adminProductPublish[1]],
      );
      const result = await client.query(
        `UPDATE teko_products p SET status = 'published', updated_at = now()
          WHERE p.id = $1
            AND EXISTS (
               SELECT 1 FROM teko_shops s
               JOIN teko_users u ON u.id = s.owner_id
                WHERE s.id = p.shop_id AND s.status = 'published'
                  AND (u.profile->>'kycStatus' = 'approved' OR EXISTS (
                    SELECT 1 FROM teko_seller_kyc_submissions k
                     WHERE k.owner_id = u.id AND k.status = 'approved'
                  ))
            )
          RETURNING p.id`,
        [adminProductPublish[1]],
      );
      if (!result.rowCount) throw fail(409, 'SHOP_REVIEW_REQUIRED', 'Approve the seller shop before publishing this product.');
      await client.query(
        `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
         VALUES ($1, $2, 'product_published', 'product', $3, '{}'::jsonb)`,
        [`audit-${randomUUID()}`, user.id, result.rows[0].id],
      );
      if (existing.rowCount && existing.rows[0].status !== 'published') {
        const product = existing.rows[0];
        followedShopUserIds = await createFollowedShopProductNotifications(client, {
          ownerId: product.owner_id,
          shopId: product.shop_id,
          productId: product.id,
        });
      }
      await client.query('COMMIT');
      if (followedShopUserIds.length) {
        dispatchPushNotificationToUsers(followedShopUserIds, {
          title: FOLLOWED_SHOP_PRODUCT_TITLE,
          body: FOLLOWED_SHOP_PRODUCT_BODY,
          data: {
            type: 'followed_shop_new_product',
            route: 'SellerProfile',
            recipientRole: 'Client',
            shopId: existing.rows[0].shop_id,
            productId: result.rows[0].id,
          },
        });
      }
      return sendJson(res, 200, { ok: true, productId: result.rows[0].id, status: 'published' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (route === '/v1/referrals' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query(
      `SELECT id, type, coins_delta, amount_xof, status, data, created_at
         FROM teko_referral_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 500`,
      [user.id],
    );
    const transactions = result.rows.map((row) => ({
      ...row.data,
      id: row.id,
      userId: user.id,
      type: row.type,
      coinsDelta: row.coins_delta,
      xofDelta: Number(row.amount_xof),
      status: row.status,
      createdAt: row.created_at,
    }));
    return sendJson(res, 200, {
      inviteCode: user.invite_code,
      coins: Math.max(0, transactions.reduce((sum, item) => sum + (Number(item.coinsDelta) || 0), 0)),
      commissionXof: Math.max(0, transactions.reduce((sum, item) => sum + (Number(item.xofDelta) || 0), 0)),
      transactions,
    });
  }
  if (route === '/v1/referrals/config' && req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    return sendJson(res, 200, publicReferralConfig(await readReferralConfig(pool)));
  }
  if (route === '/v1/loyalty/wheel' && req.method === 'GET') {
    ensureAuth(user);
    res.setHeader('Cache-Control', 'no-store');
    const [wheelSettings, spinsResult] = await Promise.all([
      readLoyaltyWheelConfig(pool),
      pool.query(
        `SELECT id, order_id, order_reference, status, segment_id, segment_index,
                coins_won, referral_transaction_id, spun_at, created_at
           FROM teko_loyalty_spins
          WHERE user_id = $1
          ORDER BY COALESCE(spun_at, created_at) DESC
          LIMIT 200`,
        [user.id],
      ),
    ]);
    const availableSpins = [];
    const history = [];
    let totalCoinsWon = 0;
    for (const row of spinsResult.rows) {
      const item = {
        id: row.id,
        orderId: row.order_id,
        orderReference: row.order_reference || row.order_id,
        status: row.status,
        segmentId: row.segment_id || null,
        segmentIndex: row.segment_index ?? null,
        coinsWon: Number(row.coins_won) || 0,
        referralTransactionId: row.referral_transaction_id || null,
        spunAt: row.spun_at || null,
        createdAt: row.created_at,
      };
      if (row.status === 'available') availableSpins.push(item);
      else {
        history.push(item);
        totalCoinsWon += item.coinsWon;
      }
    }
    return sendJson(res, 200, {
      config: publicLoyaltyWheelConfig(wheelSettings),
      availableSpinsCount: availableSpins.length,
      availableSpins,
      history,
      totalCoinsWon,
    });
  }
  if (route === '/v1/loyalty/wheel/spin' && req.method === 'POST') {
    ensureAuth(user);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const wheelConfig = (await readLoyaltyWheelConfig(client)).config;
      if (!wheelConfig.enabled) {
        throw fail(409, 'LOYALTY_WHEEL_DISABLED', 'La roue de fidélité est temporairement désactivée.');
      }
      const nextSpinResult = await client.query(
        `SELECT id, order_id, order_reference, created_at
           FROM teko_loyalty_spins
          WHERE user_id = $1 AND status = 'available'
          ORDER BY created_at ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED`,
        [user.id],
      );
      if (!nextSpinResult.rowCount) {
        throw fail(409, 'NO_LOYALTY_SPIN_AVAILABLE', 'Confirmez la réception d’une commande payée pour débloquer un tour de roue.');
      }
      const targetSpin = nextSpinResult.rows[0];
      const { segment, segmentIndex } = pickWeightedSegment(wheelConfig.segments);
      const transactionId = `loyalty-wheel-${targetSpin.id}`;
      const spunAt = new Date().toISOString();
      await client.query(
        `UPDATE teko_loyalty_spins
            SET status = 'spun',
                segment_id = $2,
                segment_index = $3,
                coins_won = $4,
                referral_transaction_id = $5,
                spun_at = $6
          WHERE id = $1`,
        [targetSpin.id, segment.id, segmentIndex, segment.coins, transactionId, spunAt],
      );
      await client.query(
        `INSERT INTO teko_referral_transactions (id, user_id, type, coins_delta, amount_xof, status, data)
         VALUES ($1, $2, 'loyalty_wheel', $3, 0, 'available', $4::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          transactionId,
          user.id,
          segment.coins,
          JSON.stringify({
            spinId: targetSpin.id,
            orderId: targetSpin.order_id,
            orderReference: targetSpin.order_reference || targetSpin.order_id,
            segmentId: segment.id,
            segmentLabel: segment.label,
            coinsWon: segment.coins,
          }),
        ],
      );
      const remaining = await client.query(
        `SELECT COUNT(*)::int AS count FROM teko_loyalty_spins WHERE user_id = $1 AND status = 'available'`,
        [user.id],
      );
      await client.query('COMMIT');
      return sendJson(res, 200, {
        spin: {
          id: targetSpin.id,
          orderId: targetSpin.order_id,
          orderReference: targetSpin.order_reference || targetSpin.order_id,
          status: 'spun',
          segmentId: segment.id,
          segmentIndex,
          coinsWon: segment.coins,
          referralTransactionId: transactionId,
          spunAt,
          createdAt: targetSpin.created_at,
        },
        segment,
        segmentIndex,
        coinsWon: segment.coins,
        availableSpinsCount: Number(remaining.rows[0]?.count) || 0,
        transaction: {
          id: transactionId,
          userId: user.id,
          type: 'loyalty_wheel',
          coinsDelta: segment.coins,
          xofDelta: 0,
          status: 'available',
          orderId: targetSpin.order_id,
          orderReference: targetSpin.order_reference || targetSpin.order_id,
          segmentLabel: segment.label,
          createdAt: spunAt,
        },
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  if (route === '/v1/referrals/code' && req.method === 'PATCH') {
    ensureAuth(user);
    const referralError = serviceUnavailableError(await readPlatformControls(pool), 'referrals');
    if (referralError) throw referralError;
    const body = await readJson(req);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const account = await client.query('SELECT full_name FROM teko_users WHERE id = $1 FOR UPDATE', [user.id]);
      if (!account.rowCount) throw fail(404, 'ACCOUNT_NOT_FOUND', 'Account not found.');
      const code = body.generate === true
        ? await generateUniqueReferralCode(client, account.rows[0].full_name)
        : String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!/^[A-Z0-9]{4,12}$/.test(code)) throw fail(400, 'INVALID_REFERRAL_CODE', 'Referral codes must contain 4 to 12 letters or numbers.');
      const result = await client.query(
        'UPDATE teko_users SET invite_code = $2, updated_at = now() WHERE id = $1 RETURNING invite_code',
        [user.id, code],
      );
      await client.query('COMMIT');
      return sendJson(res, 200, { inviteCode: result.rows[0].invite_code });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error.code === '23505') throw fail(409, 'REFERRAL_CODE_IN_USE', 'Choose another referral code.');
      throw error;
    } finally {
      client.release();
    }
  }
  if (route === '/v1/referrals/convert' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const referralError = serviceUnavailableError(await readPlatformControls(client), 'referrals');
      if (referralError) throw referralError;
      const referralProgram = (await readReferralConfig(client)).config;
      const conversion = calculateReferralConversion(
        body?.coins === undefined ? referralProgram.conversionCoins : body.coins,
        referralProgram,
      );
      if (!conversion) {
        throw fail(
          400,
          'INVALID_REFERRAL_CONVERSION_AMOUNT',
          `Saisissez un nombre entier de coins compris entre ${referralProgram.conversionCoins} et 1 000 000.`,
        );
      }
      await client.query('SELECT id FROM teko_users WHERE id = $1 FOR UPDATE', [user.id]);
      const balance = await client.query(
        `SELECT COALESCE(SUM(coins_delta), 0)::int AS coins FROM teko_referral_transactions WHERE user_id = $1`,
        [user.id],
      );
      if (balance.rows[0].coins < conversion.coins) {
        throw fail(409, 'INSUFFICIENT_REFERRAL_COINS', 'Le solde de Teko coins est insuffisant pour ce montant.');
      }
      const transaction = {
        id: `referral-conversion-${randomUUID()}`,
        type: 'conversion',
        coinsDelta: -conversion.coins,
        xofDelta: conversion.xof,
        status: 'available',
        createdAt: new Date().toISOString(),
      };
      await client.query(
        `INSERT INTO teko_referral_transactions (id, user_id, type, coins_delta, amount_xof, status, data)
         VALUES ($1, $2, 'conversion', $3, $4, 'available', $5::jsonb)`,
        [
          transaction.id,
          user.id,
          transaction.coinsDelta,
          transaction.xofDelta,
          JSON.stringify({
            conversionCoins: referralProgram.conversionCoins,
            conversionXof: referralProgram.conversionXof,
            requestedCoins: conversion.coins,
            appliedXof: conversion.xof,
          }),
        ],
      );
      await enqueueTelegramMessage(
        client,
        'referral.conversion',
        `[TEKO] Conversion de parrainage\nCompte : ${user.id}\nMontant : ${conversion.xof.toLocaleString('fr-FR')} F CFA\nCoins utilisés : ${conversion.coins}\nRéférence : ${transaction.id}`,
        `referral-transaction:${transaction.id}`,
      );
      await client.query('COMMIT');
      return sendJson(res, 201, { transaction });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  if (route === '/v1/referrals/withdrawals' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const amount = Number(body.amount);
    const phone = String(body.phone || '').trim();
    const clientRequestId = normalizeIdempotencyKey(body.clientRequestId);
    const requestFingerprint = clientRequestId
      ? fingerprintPayload({ amount, phone })
      : null;
    if (!Number.isSafeInteger(amount) || amount < 1) throw fail(400, 'INVALID_AMOUNT', 'Enter a positive whole-number withdrawal amount.');
    if (phone.replace(/\D/g, '').length < 8) throw fail(400, 'INVALID_PHONE', 'Enter a valid mobile money number.');
    if (clientRequestId) {
      const previous = await pool.query(
        `SELECT id, amount_xof, status, data FROM teko_referral_transactions
          WHERE user_id = $1 AND type = 'withdrawal' AND data->>'clientRequestId' = $2
          LIMIT 1`,
        [user.id, clientRequestId],
      );
      if (previous.rowCount) {
        assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
        return sendJson(res, 200, {
          id: previous.rows[0].id,
          type: 'withdrawal',
          amountXof: Number(previous.rows[0].amount_xof),
          status: previous.rows[0].status,
        });
      }
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (clientRequestId) {
        await lockIdempotencyScope(client, 'referral-withdrawal', user.id, clientRequestId);
        const previous = await client.query(
          `SELECT id, amount_xof, status, data FROM teko_referral_transactions
            WHERE user_id = $1 AND type = 'withdrawal' AND data->>'clientRequestId' = $2
            LIMIT 1
            FOR UPDATE`,
          [user.id, clientRequestId],
        );
        if (previous.rowCount) {
          assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
          await client.query('COMMIT');
          return sendJson(res, 200, {
            id: previous.rows[0].id,
            type: 'withdrawal',
            amountXof: Number(previous.rows[0].amount_xof),
            status: previous.rows[0].status,
          });
        }
      }
      const referralError = serviceUnavailableError(await readPlatformControls(client), 'referrals');
      if (referralError) throw referralError;
      await client.query('SELECT id FROM teko_users WHERE id = $1 FOR UPDATE', [user.id]);
      const balance = await client.query(
        `SELECT COALESCE(SUM(amount_xof), 0)::numeric AS xof FROM teko_referral_transactions WHERE user_id = $1`,
        [user.id],
      );
      if (amount > Number(balance.rows[0].xof)) throw fail(409, 'INSUFFICIENT_REFERRAL_BALANCE', 'The amount exceeds your available commission.');
      const id = `referral-withdrawal-${randomUUID()}`;
      await client.query(
        `INSERT INTO teko_referral_transactions (id, user_id, type, coins_delta, amount_xof, status, data)
         VALUES ($1, $2, 'withdrawal', 0, $3, 'pending', $4::jsonb)`,
        [id, user.id, -amount, JSON.stringify({
          phone,
          amountXof: amount,
          ...(clientRequestId ? {
            clientRequestId,
            clientRequestFingerprint: requestFingerprint,
          } : {}),
        })],
      );
      await enqueueTelegramMessage(
        client,
        'referral.withdrawal',
        `[TEKO] Demande de retrait de parrainage\nCompte : ${user.id}\nMontant : ${amount.toLocaleString('fr-FR')} F CFA\nRéférence : ${id}\nÉtat : en attente`,
        `referral-transaction:${id}`,
      );
      await client.query('COMMIT');
      return sendJson(res, 201, { id, type: 'withdrawal', amountXof: amount, status: 'pending' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (route === '/v1/negotiations' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query(
      `SELECT c.id, c.product_id, c.shop_id, c.buyer_id, c.seller_id, c.status,
              c.last_message_at, c.created_at, c.updated_at,
              p.name AS product_name, p.price AS product_price, p.data AS product_data,
              s.name AS shop_name, s.data AS shop_data,
               (
                 EXISTS (SELECT 1 FROM teko_seller_kyc_submissions k
                          WHERE k.owner_id = c.seller_id AND k.status = 'approved')
                 OR EXISTS (SELECT 1 FROM teko_seller_certification_subscriptions cs
                             WHERE cs.shop_id = s.id AND cs.status = 'active' AND cs.expires_at > now())
                 OR s.admin_certified_at IS NOT NULL
               ) AS shop_verified,
              buyer.full_name AS buyer_name,
              seller.full_name AS seller_name,
              last_msg.body AS last_message_body,
              last_msg.kind AS last_message_kind,
              last_msg.created_at AS last_message_created_at,
              active_offer.id AS active_offer_id,
              active_offer.proposed_price AS active_offer_price,
              active_offer.status AS active_offer_status,
              active_offer.proposer_role AS active_offer_proposer_role,
              active_offer.expires_at AS active_offer_expires_at
         FROM teko_negotiation_conversations c
         JOIN teko_products p ON p.id = c.product_id
         JOIN teko_shops s ON s.id = c.shop_id
         JOIN teko_users buyer ON buyer.id = c.buyer_id
         JOIN teko_users seller ON seller.id = c.seller_id
         LEFT JOIN LATERAL (
           SELECT body, kind, created_at
             FROM teko_negotiation_messages
            WHERE conversation_id = c.id
            ORDER BY created_at DESC
            LIMIT 1
         ) last_msg ON true
         LEFT JOIN LATERAL (
           SELECT id, proposed_price, status, proposer_role, expires_at
             FROM teko_negotiation_offers
            WHERE conversation_id = c.id
              AND status IN ('pending', 'accepted')
              AND expires_at > now()
            ORDER BY created_at DESC
            LIMIT 1
         ) active_offer ON true
        WHERE c.buyer_id = $1 OR c.seller_id = $1
        ORDER BY c.last_message_at DESC
        LIMIT 100`,
      [user.id],
    );
    const conversations = result.rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      shopId: row.shop_id,
      buyerId: row.buyer_id,
      sellerId: row.seller_id,
      role: row.seller_id === user.id ? 'seller' : 'buyer',
      status: row.status,
      lastMessageAt: row.last_message_at,
      product: {
        id: row.product_id,
        name: row.product_name,
        price: Number(row.product_price),
        image: row.product_data?.image || (Array.isArray(row.product_data?.images) ? row.product_data.images[0] : null) || null,
        allowNegotiation: row.product_data?.allowNegotiation === true,
      },
      shop: {
        id: row.shop_id,
        name: row.shop_name,
        logo: row.shop_data?.logo || null,
        verified: row.shop_verified === true,
      },
      buyerName: row.buyer_name,
      sellerName: row.seller_name,
      lastMessage: row.last_message_created_at
        ? { body: row.last_message_body, kind: row.last_message_kind, createdAt: row.last_message_created_at }
        : null,
      activeOffer: row.active_offer_id
        ? {
            id: row.active_offer_id,
            proposedPrice: Number(row.active_offer_price),
            status: row.active_offer_status,
            proposerRole: row.active_offer_proposer_role,
            expiresAt: row.active_offer_expires_at,
          }
        : null,
    }));
    return sendJson(res, 200, { conversations });
  }

  if (route === '/v1/negotiations' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const productId = String(body.productId || '').trim();
    if (!productId) throw fail(400, 'PRODUCT_REQUIRED', 'Choisissez un produit à négocier.');
    const productResult = await pool.query(
      `SELECT p.id, p.shop_id, p.owner_id, p.name, p.price, p.status, p.data,
              s.name AS shop_name, s.status AS shop_status, s.visibility AS shop_visibility, s.data AS shop_data
         FROM teko_products p
         JOIN teko_shops s ON s.id = p.shop_id
        WHERE p.id = $1`,
      [productId],
    );
    const product = productResult.rows[0];
    if (!product || product.status !== 'published' || product.shop_status !== 'published' || product.shop_visibility === 'private') {
      throw fail(404, 'PRODUCT_UNAVAILABLE', 'Ce produit n’est plus disponible.');
    }
    if (product.data?.allowNegotiation !== true) {
      throw fail(403, 'NEGOTIATION_NOT_ENABLED', 'Ce vendeur n’a pas activé la négociation de prix pour ce produit.');
    }
    if (product.owner_id === user.id) {
      throw fail(400, 'SELF_NEGOTIATION_NOT_ALLOWED', 'Vous ne pouvez pas négocier votre propre produit.');
    }
    const existing = await pool.query(
      `SELECT id FROM teko_negotiation_conversations WHERE product_id = $1 AND buyer_id = $2`,
      [product.id, user.id],
    );
    let conversationId = existing.rows[0]?.id;
    if (!conversationId) {
      conversationId = `neg-${randomUUID()}`;
      await pool.query(
        `INSERT INTO teko_negotiation_conversations (id, product_id, shop_id, buyer_id, seller_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (product_id, buyer_id) DO NOTHING`,
        [conversationId, product.id, product.shop_id, user.id, product.owner_id],
      );
      const refetch = await pool.query(
        `SELECT id FROM teko_negotiation_conversations WHERE product_id = $1 AND buyer_id = $2`,
        [product.id, user.id],
      );
      conversationId = refetch.rows[0]?.id || conversationId;
    }
    return sendJson(res, 200, { conversationId });
  }

  const negDetailMatch = route.match(/^\/v1\/negotiations\/([^/]+)$/);
  if (negDetailMatch && req.method === 'GET') {
    ensureAuth(user);
    const conversationId = decodeURIComponent(negDetailMatch[1]);
    const convResult = await pool.query(
      `SELECT c.id, c.product_id, c.shop_id, c.buyer_id, c.seller_id, c.status,
              c.last_message_at, c.created_at,
              p.name AS product_name, p.price AS product_price, p.data AS product_data,
              s.name AS shop_name, s.data AS shop_data,
              (
                EXISTS (SELECT 1 FROM teko_seller_kyc_submissions k
                         WHERE k.owner_id = c.seller_id AND k.status = 'approved')
                OR EXISTS (SELECT 1 FROM teko_seller_certification_subscriptions cs
                            WHERE cs.shop_id = s.id AND cs.status = 'active' AND cs.expires_at > now())
                OR s.admin_certified_at IS NOT NULL
              ) AS shop_verified,
              buyer.full_name AS buyer_name,
              seller.full_name AS seller_name
         FROM teko_negotiation_conversations c
         JOIN teko_products p ON p.id = c.product_id
         JOIN teko_shops s ON s.id = c.shop_id
         JOIN teko_users buyer ON buyer.id = c.buyer_id
         JOIN teko_users seller ON seller.id = c.seller_id
        WHERE c.id = $1`,
      [conversationId],
    );
    const conv = convResult.rows[0];
    if (!conv || !canAccessConversation(conv, user.id)) {
      throw fail(404, 'CONVERSATION_NOT_FOUND', 'Discussion introuvable.');
    }
    const [messagesResult, offersResult] = await Promise.all([
      pool.query(
        `SELECT id, sender_id, sender_role, kind, body, offer_id, created_at
           FROM teko_negotiation_messages
          WHERE conversation_id = $1
          ORDER BY created_at ASC
          LIMIT 250`,
        [conversationId],
      ),
      pool.query(
        `SELECT id, product_id, buyer_id, seller_id, proposer_id, proposer_role,
                original_price, proposed_price, status, expires_at, responded_at, order_id, created_at
           FROM teko_negotiation_offers
          WHERE conversation_id = $1
          ORDER BY created_at DESC
          LIMIT 50`,
        [conversationId],
      ),
    ]);
    const now = new Date();
    const offers = offersResult.rows.map((row) => {
      const expired = (row.status === 'pending' || row.status === 'accepted') && new Date(row.expires_at) <= now;
      return {
        id: row.id,
        productId: row.product_id,
        buyerId: row.buyer_id,
        sellerId: row.seller_id,
        proposerId: row.proposer_id,
        proposerRole: row.proposer_role,
        originalPrice: Number(row.original_price),
        proposedPrice: Number(row.proposed_price),
        status: expired ? 'expired' : row.status,
        expiresAt: row.expires_at,
        respondedAt: row.responded_at,
        orderId: row.order_id,
        createdAt: row.created_at,
      };
    });
    return sendJson(res, 200, {
      conversation: {
        id: conv.id,
        productId: conv.product_id,
        shopId: conv.shop_id,
        buyerId: conv.buyer_id,
        sellerId: conv.seller_id,
        role: conv.seller_id === user.id ? 'seller' : 'buyer',
        status: conv.status,
        lastMessageAt: conv.last_message_at,
        buyerName: conv.buyer_name,
        sellerName: conv.seller_name,
        product: {
          id: conv.product_id,
          name: conv.product_name,
          price: Number(conv.product_price),
          image: conv.product_data?.image || (Array.isArray(conv.product_data?.images) ? conv.product_data.images[0] : null) || null,
          allowNegotiation: conv.product_data?.allowNegotiation === true,
        },
        shop: {
          id: conv.shop_id,
          name: conv.shop_name,
          logo: conv.shop_data?.logo || null,
          verified: conv.shop_verified === true,
        },
      },
      messages: messagesResult.rows.map((row) => ({
        id: row.id,
        senderId: row.sender_id,
        senderRole: row.sender_role,
        kind: row.kind,
        body: row.body,
        offerId: row.offer_id,
        createdAt: row.created_at,
      })),
      offers,
    });
  }

  const negMsgMatch = route.match(/^\/v1\/negotiations\/([^/]+)\/messages$/);
  if (negMsgMatch && req.method === 'POST') {
    ensureAuth(user);
    const conversationId = decodeURIComponent(negMsgMatch[1]);
    const body = await readJson(req);
    const text = validateMessageBody(body.body || body.text);
    const convResult = await pool.query(
      `SELECT c.id, c.buyer_id, c.seller_id, c.product_id, c.shop_id,
              p.name AS product_name, s.name AS shop_name
         FROM teko_negotiation_conversations c
         JOIN teko_products p ON p.id = c.product_id
         JOIN teko_shops s ON s.id = c.shop_id
        WHERE c.id = $1`,
      [conversationId],
    );
    const conv = convResult.rows[0];
    if (!conv || !canAccessConversation(conv, user.id)) {
      throw fail(404, 'CONVERSATION_NOT_FOUND', 'Discussion introuvable.');
    }
    const senderRole = conv.seller_id === user.id ? 'seller' : 'buyer';
    const moderation = inspectNegotiationContent(text);
    if (moderation.blocked) {
      const prior = await pool.query(
        `SELECT COUNT(*)::int AS count FROM teko_negotiation_moderation_logs WHERE sender_id = $1`,
        [user.id],
      );
      const attemptNumber = (Number(prior.rows[0]?.count) || 0) + 1;
      const warningLevel = computeWarningLevel(attemptNumber);
      await pool.query(
        `INSERT INTO teko_negotiation_moderation_logs
           (id, conversation_id, product_id, product_name, shop_id, shop_name, sender_id, sender_role, detected_types, warning_level, attempt_number, blocked_content)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10, $11, $12)`,
        [
          `neg-mod-${randomUUID()}`,
          conversationId,
          conv.product_id,
          conv.product_name || '',
          conv.shop_id,
          conv.shop_name || '',
          user.id,
          senderRole,
          moderation.detectedTypes,
          warningLevel,
          attemptNumber,
          text.slice(0, 1000),
        ],
      );
      return sendJson(res, 422, {
        error: BLOCKED_CONTACT_MESSAGE,
        message: BLOCKED_CONTACT_MESSAGE,
        code: 'CONTACT_SHARING_BLOCKED',
        detectedTypes: moderation.detectedTypes,
        attemptNumber,
        warningLevel,
      });
    }
    const recipientId = senderRole === 'seller' ? conv.buyer_id : conv.seller_id;
    const messageId = `neg-msg-${randomUUID()}`;
    const inserted = await pool.query(
      `INSERT INTO teko_negotiation_messages (id, conversation_id, sender_id, sender_role, kind, body)
       VALUES ($1, $2, $3, $4, 'text', $5)
       RETURNING id, sender_id, sender_role, kind, body, offer_id, created_at`,
      [messageId, conversationId, user.id, senderRole, text],
    );
    await pool.query(
      `UPDATE teko_negotiation_conversations SET last_message_at = now(), updated_at = now() WHERE id = $1`,
      [conversationId],
    );
    dispatchPushNotification(recipientId, {
      title: `Nouveau message · ${conv.product_name}`,
      body: text.slice(0, 120),
      data: { type: 'negotiation_message', route: 'NegotiationChat', conversationId },
    });
    const row = inserted.rows[0];
    return sendJson(res, 201, {
      message: {
        id: row.id,
        senderId: row.sender_id,
        senderRole: row.sender_role,
        kind: row.kind,
        body: row.body,
        offerId: row.offer_id,
        createdAt: row.created_at,
      },
    });
  }

  const negOfferMatch = route.match(/^\/v1\/negotiations\/([^/]+)\/offers$/);
  if (negOfferMatch && req.method === 'POST') {
    ensureAuth(user);
    const conversationId = decodeURIComponent(negOfferMatch[1]);
    const body = await readJson(req);
    const client = await pool.connect();
    let recipientId = null;
    let productName = '';
    let createdOffer = null;
    let createdMessage = null;
    try {
      await client.query('BEGIN');
      const convResult = await client.query(
        `SELECT c.id, c.product_id, c.shop_id, c.buyer_id, c.seller_id,
                p.name AS product_name, p.price AS product_price, s.name AS shop_name
           FROM teko_negotiation_conversations c
           JOIN teko_products p ON p.id = c.product_id
           JOIN teko_shops s ON s.id = c.shop_id
          WHERE c.id = $1
          FOR UPDATE OF c`,
        [conversationId],
      );
      const conv = convResult.rows[0];
      if (!conv || !canAccessConversation(conv, user.id)) {
        throw fail(404, 'CONVERSATION_NOT_FOUND', 'Discussion introuvable.');
      }
      const originalPrice = normalizeOfferOriginalPrice(conv.product_price);
      const proposedPrice = validateProposedPrice(body.proposedPrice ?? body.price, originalPrice);
      const proposerRole = conv.seller_id === user.id ? 'seller' : 'buyer';
      const rawNote = String(body.note || '').trim().slice(0, 300);
      if (rawNote) {
        const noteModeration = inspectNegotiationContent(rawNote);
        if (noteModeration.blocked) {
          const prior = await client.query(
            `SELECT COUNT(*)::int AS count FROM teko_negotiation_moderation_logs WHERE sender_id = $1`,
            [user.id],
          );
          const attemptNumber = (Number(prior.rows[0]?.count) || 0) + 1;
          const warningLevel = computeWarningLevel(attemptNumber);
          await client.query(
            `INSERT INTO teko_negotiation_moderation_logs
               (id, conversation_id, product_id, product_name, shop_id, shop_name, sender_id, sender_role, detected_types, warning_level, attempt_number, blocked_content)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10, $11, $12)`,
            [
              `neg-mod-${randomUUID()}`,
              conversationId,
              conv.product_id,
              conv.product_name || '',
              conv.shop_id,
              conv.shop_name || '',
              user.id,
              proposerRole,
              noteModeration.detectedTypes,
              warningLevel,
              attemptNumber,
              rawNote,
            ],
          );
          await client.query('COMMIT');
          return sendJson(res, 422, {
            error: BLOCKED_CONTACT_MESSAGE,
            message: BLOCKED_CONTACT_MESSAGE,
            code: 'CONTACT_SHARING_BLOCKED',
            detectedTypes: noteModeration.detectedTypes,
            attemptNumber,
            warningLevel,
          });
        }
      }
      recipientId = proposerRole === 'seller' ? conv.buyer_id : conv.seller_id;
      productName = conv.product_name;
      await client.query(
        `UPDATE teko_negotiation_offers
            SET status = 'superseded', responded_at = now()
          WHERE conversation_id = $1 AND status = 'pending'`,
        [conversationId],
      );
      const offerId = `neg-offer-${randomUUID()}`;
      const expiresAt = computeOfferExpiry();
      const offerInsert = await client.query(
        `INSERT INTO teko_negotiation_offers
           (id, conversation_id, product_id, buyer_id, seller_id, proposer_id, proposer_role, original_price, proposed_price, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', $10)
         RETURNING id, product_id, buyer_id, seller_id, proposer_id, proposer_role, original_price, proposed_price, status, expires_at, responded_at, order_id, created_at`,
         [offerId, conversationId, conv.product_id, conv.buyer_id, conv.seller_id, user.id, proposerRole, originalPrice, proposedPrice, expiresAt],
      );
      const messageBody = String(body.note || '').trim().slice(0, 300)
        || (proposerRole === 'seller'
          ? `Je vous propose ${proposedPrice.toLocaleString('fr-FR')} F CFA pour cet article.`
          : `Je propose ${proposedPrice.toLocaleString('fr-FR')} F CFA pour cet article.`);
      const msgInsert = await client.query(
        `INSERT INTO teko_negotiation_messages (id, conversation_id, sender_id, sender_role, kind, body, offer_id)
         VALUES ($1, $2, $3, $4, 'offer', $5, $6)
         RETURNING id, sender_id, sender_role, kind, body, offer_id, created_at`,
        [`neg-msg-${randomUUID()}`, conversationId, user.id, proposerRole, messageBody, offerId],
      );
      await client.query(
        `UPDATE teko_negotiation_conversations SET last_message_at = now(), updated_at = now() WHERE id = $1`,
        [conversationId],
      );
      await client.query('COMMIT');
      const o = offerInsert.rows[0];
      const m = msgInsert.rows[0];
      createdOffer = {
        id: o.id,
        productId: o.product_id,
        buyerId: o.buyer_id,
        sellerId: o.seller_id,
        proposerId: o.proposer_id,
        proposerRole: o.proposer_role,
        originalPrice: Number(o.original_price),
        proposedPrice: Number(o.proposed_price),
        status: o.status,
        expiresAt: o.expires_at,
        respondedAt: o.responded_at,
        orderId: o.order_id,
        createdAt: o.created_at,
      };
      createdMessage = {
        id: m.id,
        senderId: m.sender_id,
        senderRole: m.sender_role,
        kind: m.kind,
        body: m.body,
        offerId: m.offer_id,
        createdAt: m.created_at,
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    if (recipientId) {
      dispatchPushNotification(recipientId, {
        title: `Nouvelle offre · ${productName}`,
        body: `Offre à ${createdOffer.proposedPrice.toLocaleString('fr-FR')} F CFA (valable 24 h).`,
        data: { type: 'negotiation_offer', route: 'NegotiationChat', conversationId },
      });
    }
    return sendJson(res, 201, { offer: createdOffer, message: createdMessage });
  }

  const negRespondMatch = route.match(/^\/v1\/negotiations\/([^/]+)\/offers\/([^/]+)\/respond$/);
  if (negRespondMatch && req.method === 'POST') {
    ensureAuth(user);
    const conversationId = decodeURIComponent(negRespondMatch[1]);
    const offerId = decodeURIComponent(negRespondMatch[2]);
    const body = await readJson(req);
    const action = String(body.action || '').trim().toLowerCase();
    if (!['accept', 'decline'].includes(action)) {
      throw fail(400, 'INVALID_OFFER_ACTION', 'Action invalide (accept ou decline attendu).');
    }
    const client = await pool.connect();
    let updatedOffer = null;
    let recipientId = null;
    let productName = '';
    try {
      await client.query('BEGIN');
      const offerResult = await client.query(
        `SELECT o.id, o.conversation_id, o.product_id, o.buyer_id, o.seller_id, o.proposer_id, o.proposer_role,
                o.original_price, o.proposed_price, o.status, o.expires_at, o.responded_at, o.order_id, o.created_at,
                p.name AS product_name
           FROM teko_negotiation_offers o
           JOIN teko_products p ON p.id = o.product_id
          WHERE o.id = $1 AND o.conversation_id = $2
          FOR UPDATE OF o`,
        [offerId, conversationId],
      );
      const offer = offerResult.rows[0];
      if (!offer || !canAccessConversation(offer, user.id)) {
        throw fail(404, 'OFFER_NOT_FOUND', 'Offre introuvable.');
      }
      if (offer.proposer_id === user.id) {
        throw fail(403, 'CANNOT_RESPOND_OWN_OFFER', 'Seul votre interlocuteur peut répondre à cette offre.');
      }
      if (!isOfferActionable(offer)) {
        throw fail(409, 'OFFER_NOT_ACTIONABLE', 'Cette offre a expiré ou a déjà reçu une réponse.');
      }
      const nextStatus = action === 'accept' ? 'accepted' : 'declined';
      const nextExpiry = action === 'accept' ? computeOfferExpiry() : offer.expires_at;
      const updateResult = await client.query(
        `UPDATE teko_negotiation_offers
            SET status = $2, responded_at = now(), expires_at = $3
          WHERE id = $1
          RETURNING id, product_id, buyer_id, seller_id, proposer_id, proposer_role, original_price, proposed_price, status, expires_at, responded_at, order_id, created_at`,
        [offer.id, nextStatus, nextExpiry],
      );
      const responderRole = offer.seller_id === user.id ? 'seller' : 'buyer';
      const noticeText = action === 'accept'
        ? `Offre acceptée à ${Number(offer.proposed_price).toLocaleString('fr-FR')} F CFA (valable 24 h).`
        : `Offre de ${Number(offer.proposed_price).toLocaleString('fr-FR')} F CFA refusée.`;
      await client.query(
        `INSERT INTO teko_negotiation_messages (id, conversation_id, sender_id, sender_role, kind, body, offer_id)
         VALUES ($1, $2, $3, $4, 'text', $5, $6)`,
        [`neg-msg-${randomUUID()}`, conversationId, user.id, responderRole, noticeText, offer.id],
      );
      await client.query(
        `UPDATE teko_negotiation_conversations SET last_message_at = now(), updated_at = now() WHERE id = $1`,
        [conversationId],
      );
      await client.query('COMMIT');
      recipientId = offer.proposer_id;
      productName = offer.product_name;
      const o = updateResult.rows[0];
      updatedOffer = {
        id: o.id,
        productId: o.product_id,
        buyerId: o.buyer_id,
        sellerId: o.seller_id,
        proposerId: o.proposer_id,
        proposerRole: o.proposer_role,
        originalPrice: Number(o.original_price),
        proposedPrice: Number(o.proposed_price),
        status: o.status,
        expiresAt: o.expires_at,
        respondedAt: o.responded_at,
        orderId: o.order_id,
        createdAt: o.created_at,
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    if (recipientId) {
      dispatchPushNotification(recipientId, {
        title: action === 'accept' ? `Offre acceptée · ${productName}` : `Offre refusée · ${productName}`,
        body: action === 'accept'
          ? `Le prix de ${updatedOffer.proposedPrice.toLocaleString('fr-FR')} F CFA est validé pour 24 h.`
          : 'Vous pouvez envoyer une nouvelle proposition dans la discussion.',
        data: { type: 'negotiation_offer_response', route: 'NegotiationChat', conversationId },
      });
    }
    return sendJson(res, 200, { offer: updatedOffer });
  }

  const negCloseMatch = route.match(/^\/v1\/negotiations\/([^/]+)(?:\/close)?$/);
  if (negCloseMatch && (req.method === 'DELETE' || (req.method === 'POST' && route.endsWith('/close')))) {
    ensureAuth(user);
    const conversationId = decodeURIComponent(negCloseMatch[1]);
    const client = await pool.connect();
    let messagesDeleted = 0;
    try {
      await client.query('BEGIN');
      const convResult = await client.query(
        `SELECT id, buyer_id, seller_id FROM teko_negotiation_conversations WHERE id = $1 FOR UPDATE`,
        [conversationId],
      );
      const conv = convResult.rows[0];
      if (!conv || !canAccessConversation(conv, user.id)) {
        throw fail(404, 'CONVERSATION_NOT_FOUND', 'Discussion introuvable.');
      }
      const msgCount = await client.query(
        `SELECT COUNT(*)::int AS count FROM teko_negotiation_messages WHERE conversation_id = $1`,
        [conversationId],
      );
      messagesDeleted = Number(msgCount.rows[0]?.count) || 0;
      await client.query(`DELETE FROM teko_negotiation_conversations WHERE id = $1`, [conversationId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return sendJson(res, 200, { ok: true, conversationId, purged: true, messagesDeleted });
  }

  const negReportMatch = route.match(/^\/v1\/negotiations\/([^/]+)\/report$/);
  if (negReportMatch && req.method === 'POST') {
    ensureAuth(user);
    const conversationId = decodeURIComponent(negReportMatch[1]);
    const body = await readJson(req);
    const { reason, details } = validateReportPayload(body);
    const convResult = await pool.query(
      `SELECT c.id, c.buyer_id, c.seller_id, c.product_id, c.shop_id,
              p.name AS product_name, s.name AS shop_name
         FROM teko_negotiation_conversations c
         JOIN teko_products p ON p.id = c.product_id
         JOIN teko_shops s ON s.id = c.shop_id
        WHERE c.id = $1`,
      [conversationId],
    );
    const conv = convResult.rows[0];
    if (!conv || !canAccessConversation(conv, user.id)) {
      throw fail(404, 'CONVERSATION_NOT_FOUND', 'Discussion introuvable.');
    }
    const reportedUserId = conv.buyer_id === user.id ? conv.seller_id : conv.buyer_id;
    const reportId = `conv-report-${randomUUID()}`;
    await pool.query(
      `INSERT INTO teko_conversation_reports
         (id, conversation_id, product_id, product_name, shop_id, shop_name, reporter_id, reported_user_id, reason, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        reportId,
        conversationId,
        conv.product_id,
        conv.product_name || '',
        conv.shop_id,
        conv.shop_name || '',
        user.id,
        reportedUserId,
        reason,
        details,
      ],
    );
    return sendJson(res, 201, { ok: true, id: reportId });
  }

  if (route === '/v1/seller/codes' && req.method === 'GET') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '');
    return sendJson(res, 200, { codes: await listSellerCodes(pool, user.id, shopId) });
  }
  if (route === '/v1/seller/codes' && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    const code = String(body.code || '').trim().toUpperCase();
    const type = body.type === 'fixed' ? 'fixed' : 'percent';
    const value = Number(body.value ?? body.pct);
    const scope = body.scope === 'products' ? 'products' : 'shop';
    const productIds = Array.isArray(body.productIds) ? [...new Set(body.productIds.map(String))] : [];
    if (!/^[A-Z0-9]{3,20}$/.test(code) || !Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 100)) {
      throw fail(400, 'INVALID_SELLER_CODE', 'Enter a valid code and discount value.');
    }
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    if (scope === 'products') {
      const productsInShop = await pool.query(
        'SELECT id FROM teko_products WHERE owner_id = $1 AND shop_id = $2 AND id = ANY($3::text[])',
        [user.id, shopId, productIds],
      );
      if (!productIds.length || productsInShop.rowCount !== productIds.length) throw fail(400, 'INVALID_PRODUCT_SCOPE', 'Choose products belonging to this shop.');
    }
    const id = `code-${randomUUID()}`;
    const initialStatus = body.status === 'draft' ? 'draft' : 'active';
    const data = { type, value, pct: type === 'percent' ? value : null, scope, productIds, shopId };
    try {
      const result = await pool.query(
        `INSERT INTO teko_seller_codes (id, shop_id, owner_id, code, status, data)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb) RETURNING *`,
        [id, shopId, user.id, code, initialStatus, JSON.stringify(data)],
      );
      return sendJson(res, 201, { code: { ...data, id: result.rows[0].id, code, status: initialStatus } });
    } catch (error) {
      if (error.code === '23505') throw fail(409, 'SELLER_CODE_EXISTS', 'This code already exists for the shop.');
      throw error;
    }
  }
  const sellerCodeMatch = route.match(/^\/v1\/seller\/codes\/([A-Za-z0-9_-]{1,100})$/);
  if (sellerCodeMatch && req.method === 'PATCH') {
    ensureSeller(user);
    const body = await readJson(req);
    const existing = await pool.query(
      'SELECT * FROM teko_seller_codes WHERE id = $1 AND owner_id = $2',
      [sellerCodeMatch[1], user.id],
    );
    if (!existing.rowCount) throw fail(404, 'SELLER_CODE_NOT_FOUND', 'Discount code not found.');
    const row = existing.rows[0];
    const current = row.data || {};
    const code = String(body.code || row.code).trim().toUpperCase();
    const type = body.type === undefined ? current.type : body.type === 'fixed' ? 'fixed' : 'percent';
    const value = Number(body.value ?? body.pct ?? current.value);
    const scope = body.scope === undefined ? current.scope : body.scope === 'products' ? 'products' : 'shop';
    const productIds = Array.isArray(body.productIds) ? [...new Set(body.productIds.map(String))] : current.productIds || [];
    if (!/^[A-Z0-9]{3,20}$/.test(code) || !Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 100)) {
      throw fail(400, 'INVALID_SELLER_CODE', 'Enter a valid code and discount value.');
    }
    if (scope === 'products') {
      const productsInShop = await pool.query(
        'SELECT id FROM teko_products WHERE owner_id = $1 AND shop_id = $2 AND id = ANY($3::text[])',
        [user.id, row.shop_id, productIds],
      );
      if (!productIds.length || productsInShop.rowCount !== productIds.length) throw fail(400, 'INVALID_PRODUCT_SCOPE', 'Choose products belonging to this shop.');
    }
    const status = body.status === 'active'
      ? 'active'
      : body.status === 'draft'
        ? 'draft'
        : (row.status === 'draft' ? 'draft' : 'active');
    try {
      const data = { ...current, type, value, pct: type === 'percent' ? value : null, scope, productIds };
      const result = await pool.query(
        `UPDATE teko_seller_codes SET code = $3, status = $4, data = $5::jsonb, updated_at = now()
          WHERE id = $1 AND owner_id = $2 RETURNING *`,
        [row.id, user.id, code, status, JSON.stringify(data)],
      );
      return sendJson(res, 200, { code: { ...result.rows[0].data, id: result.rows[0].id, shopId: row.shop_id, code, status } });
    } catch (error) {
      if (error.code === '23505') throw fail(409, 'SELLER_CODE_EXISTS', 'This code already exists for the shop.');
      throw error;
    }
  }
  if (sellerCodeMatch && req.method === 'DELETE') {
    ensureSeller(user);
    const result = await pool.query(
      `DELETE FROM teko_seller_codes WHERE id = $1 AND owner_id = $2 RETURNING id`,
      [sellerCodeMatch[1], user.id],
    );
    if (!result.rowCount) throw fail(404, 'SELLER_CODE_NOT_FOUND', 'Discount code not found.');
    return sendJson(res, 200, { ok: true });
  }
  const adminCodeMatch = route.match(/^\/v1\/admin\/codes\/([A-Za-z0-9_-]{1,100})\/status$/);
  if (adminCodeMatch && req.method === 'POST') {
    ensureAdmin(user, 'shops.manage');
    const body = await readJson(req);
    const status = String(body.status || '');
    const note = String(body.note || '').trim().slice(0, 500);
    if (!['active', 'rejected', 'draft'].includes(status) || note.length < 3) {
      throw fail(400, 'INVALID_CODE_REVIEW', 'Choose a review status and add a note.');
    }
    const result = await pool.query(
      `UPDATE teko_seller_codes c SET status = $2, updated_at = now()
        WHERE c.id = $1
          AND ($2 <> 'active' OR EXISTS (
             SELECT 1 FROM teko_shops s
             JOIN teko_users u ON u.id = s.owner_id
              WHERE s.id = c.shop_id AND s.status = 'published'
                AND (u.profile->>'kycStatus' = 'approved' OR EXISTS (
                  SELECT 1 FROM teko_seller_kyc_submissions k
                   WHERE k.owner_id = u.id AND k.status = 'approved'
                ))
          ))
        RETURNING c.id, c.owner_id`,
      [adminCodeMatch[1], status],
    );
    if (!result.rowCount) throw fail(409, 'SELLER_REVIEW_REQUIRED', 'The seller must be approved before this code can be activated.');
    await pool.query(
      `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
       VALUES ($1, $2, 'seller_code_reviewed', 'seller_code', $3, $4::jsonb)`,
      [`audit-${randomUUID()}`, user.id, result.rows[0].id, JSON.stringify({ status, note })],
    );
    return sendJson(res, 200, { id: result.rows[0].id, status });
  }

  if (route === '/v1/seller/ads/pricing' && req.method === 'GET') {
    ensureSeller(user);
    const { config } = await readSellerAdsConfig(pool);
    return sendJson(res, 200, { config });
  }
  if (route === '/v1/seller/ads' && req.method === 'GET') {
    ensureSeller(user);
    const result = await pool.query(
      `SELECT a.id, a.shop_id, a.owner_id, a.product_id, a.status, a.starts_at, a.ends_at, a.data, a.created_at, a.updated_at
         FROM teko_ads a JOIN teko_shops s ON s.id = a.shop_id
        WHERE a.owner_id = $1 AND s.status <> 'deleted'
        ORDER BY a.created_at DESC LIMIT 200`,
      [user.id],
    );
    return sendJson(res, 200, { ads: result.rows.map((row) => ({ ...(row.data || {}), id: row.id, shopId: row.shop_id, ownerId: row.owner_id, productId: row.product_id, status: row.status, startsAt: row.starts_at, endsAt: row.ends_at, createdAt: row.created_at, updatedAt: row.updated_at })) });
  }
  if (route === '/v1/seller/ads' && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const { targetType, productId, shopId: requestedShopId } = normalizeSellerAdTarget(body);
    const days = Number(body.days);
    const paymentOperator = String(body.paymentOperator || '').trim();
    const payerPhone = String(body.payerPhone || '').replace(/\D/g, '').slice(0, 15);
    const clientRequestId = normalizeIdempotencyKey(body.clientRequestId);
    const requestFingerprint = clientRequestId
      ? fingerprintPayload({
        targetType,
        productId,
        shopId: requestedShopId,
        days,
        quotedPriceXof: body.quotedPriceXof ?? body.price,
        paymentOperator,
        payerPhone,
      })
      : null;
    if (clientRequestId) {
      const previous = await pool.query(
        `SELECT id, shop_id, owner_id, product_id, status, starts_at, ends_at, data, created_at, updated_at
           FROM teko_ads
          WHERE owner_id = $1 AND data->>'clientRequestId' = $2
          LIMIT 1`,
        [user.id, clientRequestId],
      );
      if (previous.rowCount) {
        assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
        return sendJson(res, 200, { ad: sellerAdResponse(previous.rows[0]) });
      }
    }
    const config = await readSellerAdsConfig(pool);
    const quotedPriceXof = body.quotedPriceXof ?? body.price;
    const plan = resolveSellerAdQuote(config.config, days, quotedPriceXof);
    const price = plan.priceXof;
    const hasPaymentDetails = Boolean(paymentOperator || payerPhone);
    if (hasPaymentDetails && (!['T-Money', 'Flooz'].includes(paymentOperator) || payerPhone.length < 8)) {
      throw fail(400, 'INVALID_AD_PAYMENT_DETAILS', 'Select a payment operator and enter the phone number used for the transfer.');
    }
    const targetResult = targetType === 'shop'
      ? await pool.query(
        `SELECT s.id AS shop_id, s.name AS shop_name, count(p.id)::int AS published_product_count
           FROM teko_shops s
           JOIN teko_users u ON u.id = s.owner_id
           LEFT JOIN teko_products p ON p.shop_id = s.id AND p.status = 'published'
          WHERE s.id = $1 AND s.owner_id = $2 AND s.status = 'published' AND s.visibility <> 'private'
            AND (u.profile->>'kycStatus' = 'approved' OR EXISTS (
              SELECT 1 FROM teko_seller_kyc_submissions k
               WHERE k.owner_id = u.id AND k.status = 'approved'
            ))
          GROUP BY s.id`,
        [requestedShopId, user.id],
      )
      : await pool.query(
        `SELECT p.id, p.name AS product_name, p.shop_id, s.name AS shop_name
           FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
           JOIN teko_users u ON u.id = s.owner_id
          WHERE p.id = $1 AND p.owner_id = $2 AND p.status = 'published'
            AND s.status = 'published' AND s.visibility <> 'private'
            AND (u.profile->>'kycStatus' = 'approved' OR EXISTS (
              SELECT 1 FROM teko_seller_kyc_submissions k
               WHERE k.owner_id = u.id AND k.status = 'approved'
            ))`,
        [productId, user.id],
      );
    if (!targetResult.rowCount) throw fail(403, 'AD_NOT_AVAILABLE', 'A published shop, product, and approved KYC are required.');
    const targetRecord = targetResult.rows[0];
    if (targetType === 'shop' && Number(targetRecord.published_product_count) < 3) {
      throw fail(400, 'AD_SHOP_PRODUCTS_REQUIRED', 'Publish at least three products before promoting a complete shop.');
    }
    const shopId = targetRecord.shop_id;
    const campaignName = targetType === 'shop'
      ? `Boutique entière · ${targetRecord.shop_name}`
      : targetRecord.product_name;
    const id = `ad-${randomUUID()}`;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (clientRequestId) {
        await lockIdempotencyScope(client, 'seller-ad', user.id, clientRequestId);
        const previous = await client.query(
          `SELECT id, shop_id, owner_id, product_id, status, starts_at, ends_at, data, created_at, updated_at
             FROM teko_ads
            WHERE owner_id = $1 AND data->>'clientRequestId' = $2
            LIMIT 1
            FOR UPDATE`,
          [user.id, clientRequestId],
        );
        if (previous.rowCount) {
          assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
          await client.query('COMMIT');
          return sendJson(res, 200, { ad: sellerAdResponse(previous.rows[0]) });
        }
      }
      const result = await client.query(
        `INSERT INTO teko_ads (id, shop_id, owner_id, product_id, status, data)
         VALUES ($1, $2, $3, $4, 'pending_payment', $5::jsonb)
         RETURNING id, shop_id, owner_id, product_id, status, data, created_at`,
        [id, shopId, user.id, productId, JSON.stringify({
          ...(clientRequestId ? {
            clientRequestId,
            clientRequestFingerprint: requestFingerprint,
          } : {}),
          targetType,
          name: campaignName,
          days,
          price,
          paymentStatus: 'pending_manual_review',
          paymentOperator,
          payerPhone,
        })],
      );
      await createAdminNotification(client, {
        category: 'advertising',
        title: 'Nouvelle demande de publicité',
        body: `Demande de publicité ${targetType === 'shop' ? 'pour toute la boutique' : `pour « ${targetRecord.product_name} »`} dans la boutique « ${targetRecord.shop_name} ». Paiement manuel à vérifier avant traitement.`,
        entityType: 'ad',
        entityId: id,
        data: {
          ownerId: user.id,
          ownerName: user.full_name,
          targetType,
          shopId,
          shopName: targetRecord.shop_name,
          productId,
          productName: targetType === 'shop' ? null : targetRecord.product_name,
          campaignName,
          amountXof: price,
          durationDays: days,
          paymentMethod: paymentOperator,
          status: 'Paiement à vérifier avant validation',
        },
      });
      await client.query('COMMIT');
      return sendJson(res, 201, { ad: { ...result.rows[0].data, id: result.rows[0].id, targetType, shopId: result.rows[0].shop_id, ownerId: result.rows[0].owner_id, productId: result.rows[0].product_id, status: result.rows[0].status, createdAt: result.rows[0].created_at } });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  const sellerAdStop = route.match(/^\/v1\/seller\/ads\/([A-Za-z0-9_-]{1,100})\/stop$/);
  if (sellerAdStop && req.method === 'POST') {
    ensureSeller(user);
    const result = await pool.query(
      `UPDATE teko_ads SET status = 'stopped', updated_at = now()
        WHERE id = $1 AND owner_id = $2 AND status IN ('active', 'pending_payment', 'pending_review')
        RETURNING id, status`,
      [sellerAdStop[1], user.id],
    );
    if (!result.rowCount) throw fail(404, 'AD_NOT_FOUND', 'Campaign not found.');
    return sendJson(res, 200, result.rows[0]);
  }
  const adminAdMatch = route.match(/^\/v1\/admin\/ads\/([A-Za-z0-9_-]{1,100})\/activate$/);
  if (adminAdMatch && req.method === 'POST') {
    ensureAdmin(user, 'finance.manage');
    const body = await readJson(req);
    const note = String(body.note || '').trim().slice(0, 500);
    if (body.paymentVerified !== true || note.length < 3) throw fail(400, 'AD_PAYMENT_REVIEW_REQUIRED', 'Confirm the manual payment and add an administrator note.');
    const client = await pool.connect();
    let result;
    let activated;
    try {
      await client.query('BEGIN');
      result = await client.query(
        `UPDATE teko_ads SET status = 'active', starts_at = now(),
            ends_at = now() + make_interval(days => (data->>'days')::int),
            data = data || jsonb_build_object('paymentStatus', 'manually_verified', 'reviewNote', $2, 'reviewedBy', $3),
            updated_at = now()
          WHERE id = $1 AND status IN ('pending_payment', 'pending_review')
          RETURNING id, shop_id, owner_id, product_id, starts_at, ends_at,
                    data->>'price' AS price, data->>'days' AS days`,
        [adminAdMatch[1], note, user.id],
      );
      if (!result.rowCount) throw fail(404, 'AD_NOT_FOUND', 'Campaign not found or already processed.');
      activated = result.rows[0];
      await writeAdminAudit(client, user.id, 'admin.seller_ad_payment_verified', 'ad', activated.id, {
        shopId: activated.shop_id,
        productId: activated.product_id,
        amountXof: Number(activated.price) || 0,
        durationDays: Number(activated.days) || 0,
        paymentVerified: true,
        note,
      });
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'ads', 'Publicité activée', 'Votre campagne sponsorisée est en ligne.', $3::jsonb)`,
        [
          `notification-${randomUUID()}`,
          activated.owner_id,
          JSON.stringify({
            type: 'seller_ad_activated',
            recipientRole: 'Vendeur',
            route: 'SellerAds',
            adId: activated.id,
            shopId: activated.shop_id,
            status: 'active',
            icon: 'megaphone-outline',
          }),
        ],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    dispatchPushNotification(result.rows[0].owner_id, {
      title: 'Publicité activée',
      body: 'Votre campagne sponsorisée est en ligne.',
      data: { type: 'seller_ad_activated', recipientRole: 'Vendeur', route: 'SellerAds', adId: activated.id, shopId: activated.shop_id, status: 'active' },
    });
    return sendJson(res, 200, { id: activated.id, status: 'active', startsAt: activated.starts_at, endsAt: activated.ends_at, payoutMethod: 'manual' });
  }

  if (route === '/v1/seller/withdrawal-accounts' && req.method === 'GET') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '');
    const result = await pool.query(
      `SELECT a.id, a.owner_id, a.shop_id, a.operator_id, a.owner_name, a.phone, a.data, a.created_at, a.updated_at
         FROM teko_withdrawal_accounts a
         JOIN teko_shops s ON s.id = a.shop_id
        WHERE a.owner_id = $1 AND s.status <> 'deleted' AND ($2 = '' OR a.shop_id = $2)
        ORDER BY a.created_at DESC`,
      [user.id, shopId],
    );
    return sendJson(res, 200, {
      accounts: result.rows.map((row) => ({
        ...(row.data || {}),
        id: row.id,
        ownerId: row.owner_id,
        shopId: row.shop_id,
        operatorId: row.operator_id,
        ownerName: row.owner_name,
        phone: row.phone,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    });
  }
  if (route === '/v1/seller/withdrawal-accounts' && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    const operatorId = String(body.operatorId || '');
    const countryCode = String(body.countryCode || 'TG').trim().toUpperCase();
    const ownerName = String(body.ownerName || '').trim().slice(0, 120);
    const phone = String(body.phone || '').trim().slice(0, 40);
    const phoneDigits = phone.replace(/\D/g, '');
    const { config } = await readPaymentConfig(pool);
    findUsablePaymentOperator(config, countryCode, operatorId, 'withdrawal');
    if (ownerName.length < 2 || phoneDigits.length < 8 || phoneDigits.length > 15) throw fail(400, 'INVALID_WITHDRAWAL_ACCOUNT', 'A holder name and valid mobile money number are required.');
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const id = `withdrawal-account-${randomUUID()}`;
    const result = await pool.query(
      `INSERT INTO teko_withdrawal_accounts (id, owner_id, shop_id, operator_id, owner_name, phone, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (shop_id, operator_id)
       DO UPDATE SET owner_name = EXCLUDED.owner_name, phone = EXCLUDED.phone,
                     data = EXCLUDED.data, updated_at = now()
       RETURNING id, owner_id, shop_id, operator_id, owner_name, phone, data, created_at, updated_at`,
      [id, user.id, shopId, operatorId, ownerName, phone, JSON.stringify({ countryCode })],
    );
    return sendJson(res, 200, { account: { ...result.rows[0], countryCode } });
  }
  if (route === '/v1/seller/withdrawals' && req.method === 'GET') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '');
    const platformControls = await readPlatformControls(pool);
    const withdrawalControl = platformControls.services.sellerWithdrawals;
    const withdrawalsEnabled = withdrawalControl.enabled;
    const [shopResult, withdrawals] = await Promise.all([
      pool.query(
        `SELECT id FROM teko_shops WHERE owner_id = $1 AND ($2 = '' OR id = $2)
         ORDER BY updated_at DESC LIMIT 1`,
        [user.id, shopId],
      ),
      pool.query(
        `SELECT id, owner_id, shop_id, account_id, amount, fee_amount, payout_amount, status, data, created_at, updated_at
           FROM teko_withdrawals
          WHERE owner_id = $1 AND ($2 = '' OR shop_id = $2)
          ORDER BY created_at DESC LIMIT 200`,
        [user.id, shopId],
      ),
    ]);
    const earnings = await pool.query(
      `SELECT COALESCE(SUM(oi.unit_price * oi.quantity), 0)::numeric AS gross
         FROM teko_order_items oi JOIN teko_orders o ON o.id = oi.order_id
        WHERE oi.seller_id = $1 AND o.status = 'Livrée' AND o.payment_status = 'paid' AND o.received_confirmed_at IS NOT NULL
          AND ($2 = '' OR oi.shop_id = $2)`,
      [user.id, shopId],
    );
    const ledgerBalance = await pool.query(
      `SELECT COALESCE(sum(amount_xof), 0)::numeric AS balance
         FROM teko_seller_balance_ledger
        WHERE seller_id = $1 AND ($2 = '' OR shop_id = $2)`,
      [user.id, shopId],
    );
    const reserved = withdrawals.rows
      .filter((row) => !['rejected', 'cancelled'].includes(row.status))
      .reduce((sum, row) => sum + Number(row.amount), 0);
    return sendJson(res, 200, {
      kycApproved: await sellerHasApprovedKyc(pool, user.id, user.profile),
      earned: Number(earnings.rows[0].gross),
      reserved,
      available: Math.max(0, Number(ledgerBalance.rows[0].balance) || 0),
      withdrawalsEnabled,
      withdrawalsReason: withdrawalsEnabled ? '' : withdrawalControl.reason,
      withdrawals: withdrawals.rows,
    });
  }
  if (route === '/v1/seller/withdrawals' && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    const accountId = String(body.accountId || '').trim();
    const amount = Number(body.amount);
    const clientRequestId = normalizeIdempotencyKey(body.clientRequestId);
    const requestFingerprint = clientRequestId
      ? fingerprintPayload({ shopId, accountId, amount })
      : null;
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw fail(400, 'INVALID_WITHDRAWAL_AMOUNT', 'Withdrawal amount must be a positive whole number of FCFA.');
    }
    if (clientRequestId) {
      const previous = await pool.query(
        `SELECT id, amount, fee_amount, payout_amount, status, data, operator_id_snapshot
           FROM teko_withdrawals
          WHERE owner_id = $1 AND data->>'clientRequestId' = $2
          LIMIT 1`,
        [user.id, clientRequestId],
      );
      if (previous.rowCount) {
        assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
        return sendJson(res, 200, { withdrawal: sellerWithdrawalResponse(previous.rows[0]) });
      }
    }
    const client = await pool.connect();
    let withdrawalProvider = 'manual';
    let providerReference = null;
    let providerExternalReference = null;
    let providerIdempotencyKey = null;
    let providerStatus = null;
    let withdrawalStatus = 'requested';
    let paymentSettings;
    let countryCode = 'TG';
    let account;
    let feeAmount = 0;
    let payoutAmount = 0;
    let id = '';
    try {
      await client.query('BEGIN');
      if (clientRequestId) {
        await lockIdempotencyScope(client, 'seller-withdrawal', user.id, clientRequestId);
        const previous = await client.query(
          `SELECT id, amount, fee_amount, payout_amount, status, data, operator_id_snapshot
             FROM teko_withdrawals
            WHERE owner_id = $1 AND data->>'clientRequestId' = $2
            LIMIT 1
            FOR UPDATE`,
          [user.id, clientRequestId],
        );
        if (previous.rowCount) {
          assertMatchingFingerprint(previous.rows[0].data, requestFingerprint);
          await client.query('COMMIT');
          return sendJson(res, 200, { withdrawal: sellerWithdrawalResponse(previous.rows[0]) });
        }
      }
      const shop = await client.query(
        "SELECT id, status FROM teko_shops WHERE id = $1 AND owner_id = $2 FOR UPDATE",
        [shopId, user.id],
      );
      if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      if (shop.rows[0].status === 'deleted') {
        throw fail(410, 'SHOP_DELETED', 'This shop is no longer available.');
      }
      if (!await sellerHasApprovedKyc(client, user.id, user.profile)) {
        throw fail(403, 'KYC_REQUIRED', 'Approved seller verification is required before withdrawals.');
      }
      const withdrawalError = serviceUnavailableError(
        await readPlatformControls(client),
        'sellerWithdrawals',
      );
      if (withdrawalError) throw withdrawalError;
      account = await client.query(
        'SELECT id, operator_id, owner_name, phone, data FROM teko_withdrawal_accounts WHERE id = $1 AND owner_id = $2 AND shop_id = $3',
        [accountId, user.id, shopId],
      );
      if (!account.rowCount) throw fail(400, 'WITHDRAWAL_ACCOUNT_REQUIRED', 'Choose a saved withdrawal account for this shop.');
      paymentSettings = await readPaymentConfig(client);
      countryCode = String(account.rows[0].data?.countryCode || 'TG').toUpperCase();
      const { operator } = findUsablePaymentOperator(
        paymentSettings.config,
        countryCode,
        account.rows[0].operator_id,
        'withdrawal',
      );
      const providerSettings = await readPaymentProviderConfig(client);
      withdrawalProvider = findPaymentProvider(
        providerSettings.config,
        countryCode,
        account.rows[0].operator_id,
        'withdrawal',
      );
      if (withdrawalProvider === 'gomboplus' || withdrawalProvider === 'feexpay') {
        const readiness = getGomboPlusReadiness();
        const providerReady = withdrawalProvider === 'gomboplus'
          ? readiness.ready
          : getFeexPayReadiness().ready;
        if (!providerReady) {
          throw fail(503, 'PAYMENT_PROVIDER_NOT_READY', `${withdrawalProvider === 'feexpay' ? 'FeexPay' : 'GumboPlus'} is not fully configured on the payment server.`);
        }
        if (!String(account.rows[0].phone || '').trim()) {
          throw fail(400, 'WITHDRAWAL_PHONE_REQUIRED', 'A mobile money phone number is required for automatic withdrawal.');
        }
        if (withdrawalProvider === 'feexpay') feexPayPhoneNumber(account.rows[0].phone);
        providerReference = await nextTekoReference(client, 'TXN');
      }
      assertAmountLimits(amount, operator, 'withdrawal');
      const currentBalance = await client.query(
        `SELECT COALESCE(sum(amount_xof), 0)::numeric AS balance
           FROM teko_seller_balance_ledger WHERE seller_id = $1 AND shop_id = $2`,
        [user.id, shopId],
      );
      const available = Number(currentBalance.rows[0].balance);
      if (amount > available) throw fail(409, 'INSUFFICIENT_BALANCE', 'Withdrawal amount exceeds the available balance.');
      feeAmount = Math.round(amount * paymentSettings.config.sellerWithdrawalFeePercent / 100);
      payoutAmount = amount - feeAmount;
      id = `withdrawal-${randomUUID()}`;
      if (withdrawalProvider === 'feexpay') providerIdempotencyKey = randomUUID();
      await client.query(
        `INSERT INTO teko_withdrawals
           (id, owner_id, shop_id, account_id, amount, fee_amount, payout_amount, status, data,
            operator_id_snapshot, owner_name_snapshot, phone_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'requested', $8::jsonb, $9, $10, $11)`,
        [
          id, user.id, shopId, accountId, amount, feeAmount, payoutAmount,
          JSON.stringify({
            ...(clientRequestId ? {
              clientRequestId,
              clientRequestFingerprint: requestFingerprint,
            } : {}),
            operatorId: account.rows[0].operator_id,
            countryCode,
            feePercent: paymentSettings.config.sellerWithdrawalFeePercent,
            paymentConfigVersion: paymentSettings.config.configurationVersion,
            ...(withdrawalProvider === 'gomboplus' ? {
              providerId: 'gomboplus',
              providerRequestReference: providerReference,
              transactionReference: providerReference,
              providerStatus: 'submitting',
            } : {}),
            ...(withdrawalProvider === 'feexpay' ? {
              providerId: 'feexpay',
              providerRequestReference: providerReference,
              providerIdempotencyKey,
              providerMode: getFeexPayReadiness().mode,
              providerShopId: String(process.env.FEEXPAY_SHOP_ID || '').trim(),
              providerStatus: 'submitting',
            } : {}),
          }),
          account.rows[0].operator_id, account.rows[0].owner_name, account.rows[0].phone,
        ],
      );
      const requestContext = getClientContext(req);
      await client.query(
        `INSERT INTO teko_seller_balance_ledger
           (id, seller_id, shop_id, source_type, source_id, amount_xof,
            balance_before_xof, balance_after_xof, reason, actor_user_id,
            actor_name, ip_address, city, country, user_agent)
         VALUES ($1, $2, $3, 'withdrawal_reserve', $4, $5, $6, $7,
                 'Réservation du solde pour une demande de retrait', $8, $9, $10, $11, $12, $13)`,
        [
          `ledger-${randomUUID()}`, user.id, shopId, id, -amount,
          available, available - amount, user.id, user.full_name,
          requestContext.ipAddress, requestContext.city, requestContext.country,
          requestContext.userAgent,
        ],
      );
      await createAdminNotification(client, {
        category: 'withdrawal',
        title: 'Nouvelle demande de retrait',
        body: `Demande de ${amount.toLocaleString('fr-FR')} F CFA en attente de traitement.`,
        entityType: 'withdrawal',
        entityId: id,
        data: {
          ownerId: user.id, ownerName: user.full_name, shopId,
          amountXof: amount, payoutXof: payoutAmount,
        },
      });
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    if (withdrawalProvider !== 'manual' && providerReference) {
      try {
        let update;
        if (withdrawalProvider === 'feexpay') {
          const providerResult = await createFeexPayout({
            amount: payoutAmount,
            countryCode,
            operatorId: account.rows[0].operator_id,
            phoneNumber: account.rows[0].phone,
            localReference: providerReference,
            idempotencyKey: providerIdempotencyKey,
          });
          providerExternalReference = providerResult.reference;
          const amountMismatch = Number.isFinite(providerResult.amount)
            && providerResult.amount > 0
            && providerResult.amount !== payoutAmount;
          const currency = String(providerResult.body?.currency || providerResult.body?.currency_code || '').trim().toUpperCase();
          const currencyMismatch = Boolean(currency && currency !== 'XOF');
          update = {
            transactionReference: providerReference,
            providerReference: providerResult.reference,
            providerTransactionId: providerResult.providerTransactionId,
            status: amountMismatch || currencyMismatch ? 'pending' : providerResult.status,
            providerStatus: amountMismatch || currencyMismatch ? 'unknown' : providerResult.status,
            forcePendingReview: amountMismatch || currencyMismatch,
            errorMessage: amountMismatch || currencyMismatch
              ? 'FeexPay returned a different payout amount or currency.'
              : providerResult.status === 'failed' ? providerResult.message : null,
            failureCode: String(providerResult.body?.code || '').slice(0, 80) || null,
            requestBody: providerResult.requestBody,
            responseBody: providerResult.responseBody || providerResult.body,
            httpStatus: providerResult.httpStatus,
          };
        } else {
          const providerResult = await createGomboWithdrawal({
            amount: payoutAmount,
            country: String(account.rows[0].data?.countryCode || 'TG').toUpperCase(),
            operator: account.rows[0].operator_id,
            number: account.rows[0].phone,
            transactionReference: providerReference,
          });
          providerExternalReference = String(providerResult.content.reference || '').slice(0, 160) || null;
          const echoedReference = String(
            providerResult.content.transaction_reference || providerResult.content.transaction_ref || '',
          ).trim();
          if (echoedReference && echoedReference !== providerReference) {
            throw Object.assign(new Error('GumboPlus returned a different transaction reference.'), {
              providerStatus: 'unknown',
            });
          }
          const echoedAmount = Number(providerResult.content.amount);
          if (Number.isFinite(echoedAmount) && echoedAmount > 0 && echoedAmount !== payoutAmount) {
            throw Object.assign(new Error('GumboPlus returned a different transaction amount.'), {
              providerStatus: 'unknown',
            });
          }
          update = {
            transactionReference: providerReference,
            providerReference: providerExternalReference,
            providerTransactionId: String(providerResult.content.id || providerResult.content.transaction_id || '').slice(0, 160) || null,
            status: providerResult.status,
            providerStatus: providerResult.status,
            errorMessage: providerResult.status === 'failed' ? providerResult.message : null,
            failureCode: String(providerResult.content.failure_code || '').slice(0, 80) || null,
            requestBody: providerResult.requestBody,
            responseBody: providerResult.responseBody || providerResult.body,
            httpStatus: providerResult.httpStatus,
          };
        }
        const saved = await applyGomboWithdrawalStatus(id, update, {
          source: 'initiation',
          providerId: withdrawalProvider,
          providerName: withdrawalProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+',
        });
        withdrawalStatus = saved.status;
        providerStatus = saved.providerStatus;
      } catch (error) {
        const rejected = error.providerStatus === 'rejected';
        try {
          const saved = await applyGomboWithdrawalStatus(id, {
            transactionReference: providerReference,
            status: rejected ? 'failed' : 'pending',
            providerStatus: rejected ? 'failed' : 'unknown',
            forcePendingReview: true,
            errorMessage: String(error.message || `${withdrawalProvider === 'feexpay' ? 'FeexPay' : 'GumboPlus'} response could not be confirmed.`).slice(0, 300),
            failureCode: error.failureCode || null,
            requestBody: error.requestBody,
            responseBody: error.responseBody,
            httpStatus: error.httpStatus,
          }, {
            source: 'initiation',
            providerId: withdrawalProvider,
            providerName: withdrawalProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+',
          });
          withdrawalStatus = saved.status;
          providerStatus = saved.providerStatus;
        } catch {
          console.error(`${withdrawalProvider} withdrawal status could not be saved; reserved funds remain in the admin queue.`);
          withdrawalStatus = 'pending_review';
          providerStatus = 'unknown';
        }
      }
    }
    if (withdrawalProvider !== 'manual' && !providerExternalReference) {
      try {
        const providerReferenceResult = await pool.query(
          `SELECT data->>'providerReference' AS reference FROM teko_withdrawals WHERE id = $1`,
          [id],
        );
        providerExternalReference = providerReferenceResult.rows[0]?.reference || null;
      } catch {
        // Keep the reserved withdrawal response available even if this optional read fails.
      }
    }
    return sendJson(res, 201, {
      withdrawal: {
        id, amount, feeAmount, feePercent: paymentSettings.config.sellerWithdrawalFeePercent,
        payoutAmount, countryCode: String(account.rows[0].data?.countryCode || 'TG').toUpperCase(),
        operatorId: account.rows[0].operator_id,
        status: withdrawalStatus,
        payoutMethod: withdrawalProvider,
        providerId: ['gomboplus', 'feexpay'].includes(withdrawalProvider) ? withdrawalProvider : undefined,
        providerReference: providerExternalReference,
        providerStatus,
      },
    });
  }
  const adminWithdrawalMatch = route.match(/^\/v1\/admin\/withdrawals\/([A-Za-z0-9_-]{1,100})\/status$/);
  if (adminWithdrawalMatch && req.method === 'POST') {
    ensureAdmin(user, 'withdrawals.manage');
    const body = await readJson(req);
    const status = String(body.status || '');
    const note = String(body.note || '').trim().slice(0, 500);
    if (!['processing', 'completed', 'rejected'].includes(status) || note.length < 3) {
      throw fail(400, 'INVALID_WITHDRAWAL_UPDATE', 'Select a status and add an administrator note.');
    }
    const transferReference = String(body.transferReference || '').trim().slice(0, 160);
    if (status === 'completed' && (body.transferConfirmed !== true || transferReference.length < 3)) {
      throw fail(400, 'TRANSFER_CONFIRMATION_REQUIRED', 'Confirm the completed transfer and record its operator reference.');
    }
    const client = await pool.connect();
    let sellerNotification = null;
    try {
      await client.query('BEGIN');
      const current = await client.query(
        `SELECT id, owner_id, shop_id, amount, payout_amount, status, data
           FROM teko_withdrawals WHERE id = $1 FOR UPDATE`,
        [adminWithdrawalMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.');
      if (!['requested', 'processing', 'pending_review'].includes(current.rows[0].status)) {
        throw fail(409, 'WITHDRAWAL_ALREADY_PROCESSED', 'This payout request has already been completed or rejected.');
      }
      if (['gomboplus', 'feexpay'].includes(current.rows[0].data?.providerId)) {
        const providerName = current.rows[0].data.providerId === 'feexpay' ? 'FeexPay' : 'GumboPlus';
        if (status === 'completed' && current.rows[0].data.providerStatus !== 'completed') {
          throw fail(409, 'PROVIDER_COMPLETION_NOT_CONFIRMED', `Check the payout with ${providerName} before marking it completed.`);
        }
        if (status === 'rejected' && current.rows[0].data.providerStatus !== 'failed') {
          throw fail(409, 'PROVIDER_FAILURE_NOT_CONFIRMED', `The payout must be confirmed as failed by ${providerName} before releasing reserved funds.`);
        }
      }
      await client.query('SELECT id FROM teko_shops WHERE id = $1 FOR UPDATE', [current.rows[0].shop_id]);
      const result = await client.query(
        `UPDATE teko_withdrawals SET status = $2,
           data = COALESCE(data, '{}'::jsonb) || $3::jsonb,
           updated_at = now()
         WHERE id = $1 RETURNING id, owner_id, status`,
        [
          adminWithdrawalMatch[1],
          status,
          JSON.stringify({
            adminNote: note,
            processedBy: user.id,
            transferReference: status === 'completed' ? transferReference : null,
            transferConfirmed: status === 'completed',
          }),
        ],
      );
      if (status === 'rejected') {
        const balance = await client.query(
          `SELECT COALESCE(sum(amount_xof), 0)::numeric AS balance
             FROM teko_seller_balance_ledger
            WHERE seller_id = $1 AND shop_id = $2`,
          [result.rows[0].owner_id, current.rows[0].shop_id],
        );
        const balanceBefore = Number(balance.rows[0].balance);
        const releaseAmount = Number(current.rows[0].amount);
        const requestContext = getClientContext(req);
        await client.query(
          `INSERT INTO teko_seller_balance_ledger
             (id, seller_id, shop_id, source_type, source_id, amount_xof,
              balance_before_xof, balance_after_xof, reason, actor_user_id,
              actor_name, ip_address, city, country, user_agent)
           VALUES ($1, $2, $3, 'withdrawal_release', $4, $5, $6, $7, $8,
                   $9, $10, $11, $12, $13, $14)
           ON CONFLICT (source_type, source_id, seller_id, shop_id) DO NOTHING`,
          [
            `ledger-${randomUUID()}`, result.rows[0].owner_id, current.rows[0].shop_id,
            result.rows[0].id, releaseAmount, balanceBefore, balanceBefore + releaseAmount,
            note, user.id, user.full_name, requestContext.ipAddress, requestContext.city,
            requestContext.country, requestContext.userAgent,
          ],
        );
      }
      await writeAdminAudit(
        client, user.id, 'withdrawal_status_updated', 'withdrawal', result.rows[0].id,
        { status, note, transferReference: status === 'completed' ? transferReference : null },
      );
      const message = status === 'completed'
        ? 'Votre retrait a été payé par l’opérateur.'
        : status === 'rejected'
          ? 'Votre demande de retrait a été rejetée.'
          : 'Votre demande de retrait est en cours de traitement.';
      const notificationData = { type: 'seller_withdrawal_status', route: 'Vendeur', withdrawalId: result.rows[0].id, status };
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'withdrawals', 'Mise à jour du retrait', $3, $4::jsonb)`,
        [`notification-${randomUUID()}`, result.rows[0].owner_id, message, JSON.stringify(notificationData)],
      );
      await client.query('COMMIT');
      sellerNotification = { userId: result.rows[0].owner_id, title: 'Mise à jour du retrait', body: message, data: notificationData };
      dispatchPushNotification(sellerNotification.userId, sellerNotification);
      return sendJson(res, 200, { id: result.rows[0].id, status: result.rows[0].status, payoutMethod: 'manual' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (route === '/v1/me/settings' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query('SELECT settings FROM teko_user_settings WHERE user_id = $1', [user.id]);
    return sendJson(res, 200, { settings: result.rows[0]?.settings || { notifications: true, promotions: true } });
  }
  if (route === '/v1/me/settings' && req.method === 'PUT') {
    ensureAuth(user);
    const body = await readJson(req);
    const safeSettings = {
      notifications: body.notifications !== false,
      promotions: body.notifications === false ? false : body.promotions !== false,
    };
    await pool.query(
      `INSERT INTO teko_user_settings (user_id, settings) VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = now()`,
      [user.id, JSON.stringify(safeSettings)],
    );
    return sendJson(res, 200, { settings: safeSettings });
  }

  if (route === '/v1/favorites' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query('SELECT product_id FROM teko_favorites WHERE user_id = $1 ORDER BY created_at DESC', [user.id]);
    return sendJson(res, 200, { favorites: result.rows.map((row) => row.product_id) });
  }
  const favoriteMatch = route.match(/^\/v1\/favorites\/([A-Za-z0-9_-]{1,100})$/);
  if (favoriteMatch && req.method === 'PUT') {
    ensureAuth(user);
    await pool.query('INSERT INTO teko_favorites (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, favoriteMatch[1]]);
    return sendJson(res, 200, { ok: true });
  }
  if (favoriteMatch && req.method === 'DELETE') {
    ensureAuth(user);
    await pool.query('DELETE FROM teko_favorites WHERE user_id = $1 AND product_id = $2', [user.id, favoriteMatch[1]]);
    return sendJson(res, 200, { ok: true });
  }

  if (route === '/v1/follows' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query('SELECT shop_id FROM teko_shop_follows WHERE user_id = $1 ORDER BY created_at DESC', [user.id]);
    return sendJson(res, 200, { followedShops: result.rows.map((row) => row.shop_id) });
  }
  const followMatch = route.match(/^\/v1\/follows\/([A-Za-z0-9_-]{1,100})$/);
  if (followMatch && req.method === 'PUT') {
    ensureAuth(user);
    await pool.query('INSERT INTO teko_shop_follows (user_id, shop_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, followMatch[1]]);
    return sendJson(res, 200, { ok: true });
  }
  if (followMatch && req.method === 'DELETE') {
    ensureAuth(user);
    await pool.query('DELETE FROM teko_shop_follows WHERE user_id = $1 AND shop_id = $2', [user.id, followMatch[1]]);
    return sendJson(res, 200, { ok: true });
  }

  if (route === '/v1/notifications' && req.method === 'GET') {
    ensureAuth(user);
    const result = await pool.query(
      'SELECT id, category, title, body, data, read_at, created_at FROM teko_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200',
      [user.id],
    );
    return sendJson(res, 200, { notifications: result.rows.map(sanitizeUserNotification) });
  }
  if (route === '/v1/notifications/popups/claim' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const excludedIds = Array.isArray(body.excludedIds)
      ? body.excludedIds.filter((id) => typeof id === 'string').slice(0, 50)
      : [];
    const notification = await claimNextNotificationPopup(pool, user.id, excludedIds);
    return sendJson(res, 200, { notification: sanitizeUserNotification(notification) });
  }
  if (route === '/v1/me/push-token' && (req.method === 'POST' || req.method === 'DELETE')) {
    ensureAuth(user);
    const body = await readJson(req);
    const token = String(body.token || '').trim();
    if (!/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{8,200}\]$/.test(token)) {
      throw fail(400, 'INVALID_PUSH_TOKEN', 'Expo push token is invalid.');
    }
    if (req.method === 'POST') {
      const platform = String(body.platform || '');
      if (!['ios', 'android'].includes(platform)) throw fail(400, 'INVALID_PUSH_PLATFORM', 'Unsupported push platform.');
      await pool.query(
        `INSERT INTO teko_push_tokens (token, user_id, platform, enabled, device_id)
         VALUES ($1, $2, $3, true, $4)
         ON CONFLICT (token) DO UPDATE
           SET user_id = EXCLUDED.user_id,
               platform = EXCLUDED.platform,
               enabled = true,
               device_id = EXCLUDED.device_id,
               updated_at = now()`,
        [token, user.id, platform, user.session_device_id || null],
      );
      return sendJson(res, 200, { ok: true });
    }
    await pool.query('DELETE FROM teko_push_tokens WHERE token = $1 AND user_id = $2', [token, user.id]);
    return sendJson(res, 200, { ok: true });
  }
  const notificationReadMatch = route.match(/^\/v1\/notifications\/([A-Za-z0-9_-]{1,100})\/read$/);
  if (notificationReadMatch && req.method === 'POST') {
    ensureAuth(user);
    const marked = await markNotificationRead(pool, user.id, notificationReadMatch[1]);
    if (!marked) throw fail(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    return sendJson(res, 200, { ok: true });
  }

  if (route === '/v1/seller/certification-subscriptions' && req.method === 'GET') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '').trim();
    if (!shopId) throw fail(400, 'SHOP_REQUIRED', 'Choose a shop.');
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const result = await pool.query(
      `SELECT id, owner_id, shop_id, amount_xof,
              CASE WHEN status = 'active' AND expires_at <= now() THEN 'expired' ELSE status END AS status,
              payment_status, payment_method, payment_reference, starts_at, expires_at, created_at, updated_at
         FROM teko_seller_certification_subscriptions
        WHERE owner_id = $1 AND shop_id = $2
        ORDER BY created_at DESC
        LIMIT 100`,
      [user.id, shopId],
    );
    const subscriptions = result.rows;
    return sendJson(res, 200, {
      monthlyFeeXof: 5000,
      paymentAvailable: false,
      subscriptions,
      active: subscriptions.find((subscription) => subscription.status === 'active') || null,
      pending: subscriptions.find((subscription) => subscription.status === 'pending_payment') || null,
    });
  }
  if (route === '/v1/seller/certification-subscriptions' && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    if (!shopId) throw fail(400, 'SHOP_REQUIRED', 'Choose a shop.');
    const shop = await pool.query(
      `SELECT s.id, COUNT(p.id)::int AS product_count
         FROM teko_shops AS s
         LEFT JOIN teko_products AS p ON p.shop_id = s.id
         WHERE s.id = $1 AND s.owner_id = $2 AND s.status <> 'deleted'
        GROUP BY s.id`,
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    if (Number(shop.rows[0].product_count) < 3) {
      throw fail(409, 'CERTIFICATION_PRODUCTS_REQUIRED', 'At least three products are required.');
    }
    const kyc = await pool.query(
      `SELECT id
         FROM teko_seller_kyc_submissions
        WHERE owner_id = $1 AND status = 'approved'
        ORDER BY reviewed_at DESC NULLS LAST
        LIMIT 1`,
      [user.id],
    );
    if (!kyc.rowCount) throw fail(403, 'CERTIFICATION_KYC_REQUIRED', 'Approved seller identity verification is required.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const lockedShop = await client.query(
        "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted' FOR UPDATE",
        [shopId, user.id],
      );
      if (!lockedShop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      const pending = await client.query(
        `SELECT id, owner_id, shop_id, amount_xof, status, payment_status, payment_reference, starts_at, expires_at, created_at
           FROM teko_seller_certification_subscriptions
          WHERE shop_id = $1 AND status = 'pending_payment'
          LIMIT 1
          FOR UPDATE`,
        [shopId],
      );
      if (pending.rowCount) {
        await client.query('COMMIT');
        return sendJson(res, 200, { subscription: pending.rows[0], monthlyFeeXof: 5000, paymentAvailable: false });
      }

      const id = `certsub-${randomUUID()}`;
      const paymentReference = await nextTekoReference(client, 'PAY');
      const created = await client.query(
        `INSERT INTO teko_seller_certification_subscriptions
           (id, owner_id, shop_id, amount_xof, status, payment_status, payment_reference, data)
         VALUES ($1, $2, $3, 5000, 'pending_payment', 'pending', $4, $5::jsonb)
         ON CONFLICT (shop_id) WHERE status = 'pending_payment' DO NOTHING
         RETURNING id, owner_id, shop_id, amount_xof, status, payment_status, payment_reference, starts_at, expires_at, created_at`,
        [id, user.id, shopId, paymentReference, JSON.stringify({ periodMonths: 1 })],
      );
      if (!created.rowCount) {
        const current = await client.query(
          `SELECT id, owner_id, shop_id, amount_xof, status, payment_status, payment_reference, starts_at, expires_at, created_at
             FROM teko_seller_certification_subscriptions
            WHERE shop_id = $1 AND status = 'pending_payment'
            LIMIT 1
            FOR UPDATE`,
          [shopId],
        );
        if (!current.rowCount) throw fail(409, 'SUBSCRIPTION_CREATE_CONFLICT', 'The subscription could not be prepared.');
        await client.query('COMMIT');
        return sendJson(res, 200, { subscription: current.rows[0], monthlyFeeXof: 5000, paymentAvailable: false });
      }
      await client.query(
        `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
         VALUES ($1, $2, 'certification', 'Abonnement préparé', $3, $4::jsonb)`,
        [
          `notification-cert-${id}`,
          user.id,
          `Le paiement de 5 000 F CFA par mois sera disponible après la connexion des opérateurs. Référence : ${paymentReference}.`,
          JSON.stringify({ subscriptionId: id, shopId, status: 'pending_payment', paymentReference }),
        ],
      );
      await createAdminNotification(client, {
        category: 'certification',
        title: 'Nouvelle demande de certification',
        body: `${paymentReference} · paiement manuel à vérifier`,
        entityType: 'certification_subscription',
        entityId: id,
        data: { ownerId: user.id, shopId, paymentReference, amountXof: 5000 },
      });
      await client.query('COMMIT');
      return sendJson(res, 201, { subscription: created.rows[0], monthlyFeeXof: 5000, paymentAvailable: false });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (route === '/v1/reports' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const order = await getOrderForUser(String(body.orderId || ''), user);
    if (!order || order.buyer_id !== user.id) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.');
    const allowedIssues = new Set([
      'Produit non reçu',
      'Produit différent du catalogue',
      'Produit différent de sa description',
      'Article endommagé ou défectueux',
      'Autre problème avec la commande',
    ]);
    const issues = [...new Set((Array.isArray(body.issues) ? body.issues : []).filter((item) => allowedIssues.has(item)))];
    if (!issues.length) throw fail(400, 'REPORT_ISSUE_REQUIRED', 'Choose at least one issue.');
    const id = `report-${randomUUID()}`;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO teko_order_reports (id, order_id, reporter_id, issues, details, status)
         VALUES ($1, $2, $3, $4::jsonb, $5, 'pending')`,
        [id, order.id, user.id, JSON.stringify(issues), String(body.details || '').trim().slice(0, 500)],
      );
      await createAdminNotification(client, {
        category: 'report',
        title: 'Nouveau signalement de commande',
        body: order.order_reference
          ? `Le client a signalé la commande ${order.order_reference}.`
          : 'Le client a signalé une commande.',
        entityType: 'order_report',
        entityId: id,
        data: { orderId: order.id, orderReference: order.order_reference, reporterId: user.id },
      });
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return sendJson(res, 201, { id, status: 'pending' });
  }

  if (route.startsWith('/v1/')) {
    await recordSecurityEvent(pool, req, { eventType: 'request.not_found', severity: 'low' }).catch(() => {});
  }
  return sendJson(res, 404, { error: 'NOT_FOUND' });
}

const server = http.createServer(async (req, res) => {
  await runWithAdminAuditContext(req, async () => {
    try {
      await handleRequest(req, res);
      if (
        req.adminActor
        && !['GET', 'HEAD', 'OPTIONS'].includes(String(req.method || '').toUpperCase())
        && res.statusCode >= 200
        && res.statusCode < 400
        && !hasAdminAuditRecord()
      ) {
        const path = getClientContext(req).path;
        await writeAdminAudit(
          pool,
          req.adminActor.id,
          'admin_action',
          'admin_route',
          `${req.method} ${path}`,
          { method: req.method, path },
        );
      }
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      const requestContext = getClientContext(req);
      if (Number.isInteger(error.retryAfterSeconds) && error.retryAfterSeconds > 0) {
        res.setHeader('Retry-After', String(error.retryAfterSeconds));
      }
      const authFailureEvents = {
        login: 'user.login.failed',
        registration: 'user.registration.failed',
        google: 'user.auth.failed',
      };
      const authFailureEvent = authFailureEvents[req.authAction];
      if (authFailureEvent && status < 500 && status !== 429) {
        await recordSecurityEvent(pool, req, {
          eventType: authFailureEvent,
          severity: 'medium',
          data: {
            category: 'authentication',
            errorCode: String(error.code || 'AUTHENTICATION_FAILED').slice(0, 100),
            status,
          },
          directTelegram: true,
        }).catch(() => {});
      }
      if (req.adminActor) {
        await recordSecurityEvent(pool, req, {
          eventType: 'admin.action.failed',
          severity: status >= 500 ? 'high' : status === 403 || status === 401 ? 'medium' : 'low',
          actorUserId: req.adminActor.id,
          actorName: req.adminActor.full_name,
          data: { status, errorCode: String(error.code || 'API_ERROR').slice(0, 100) },
          directTelegram: true,
        }).catch(() => {});
      }
      if (status >= 500) {
        const errorCode = String(error.code || 'API_ERROR').slice(0, 100);
        const reportData = {
          incidentId: `api-${randomUUID()}`,
          category: /\/v1\/auth\//.test(requestContext.path)
            ? 'authentication'
            : /\/v1\/(orders|withdrawals|payments?)(\/|$)|\/v1\/payment-config/.test(requestContext.path)
              ? 'payment'
              : 'api',
          errorCode,
          status,
          errorName: sanitizeDiagnosticText(error.name || 'Error', 100),
          technicalMessage: sanitizeDiagnosticText([
            error.message || 'Request failed.',
            error.providerDiagnostic ? `Provider: ${error.providerDiagnostic}` : '',
          ].filter(Boolean).join(' · '), 1200),
          errorStack: sanitizeDiagnosticText(error.stack || '', 1600),
          ...(authFailureEvents[req.authAction] ? { authAction: req.authAction } : {}),
          platform: sanitizeDiagnosticText(req.headers['x-teko-platform'], 20),
          appVersion: sanitizeDiagnosticText(req.headers['x-teko-app-version'], 40),
          appBuild: sanitizeDiagnosticText(req.headers['x-teko-app-build'], 40),
        };
        const dedupeKey = `${status}:${requestContext.method}:${requestContext.path}:${errorCode}`;
        try {
          await recordSecurityEvent(pool, req, {
            eventType: 'system.api_error',
            severity: 'high',
            actorUserId: req.adminActor?.id || null,
            actorName: req.adminActor?.full_name || null,
            data: reportData,
            dedupeKey,
            directTelegram: true,
          });
        } catch (loggingError) {
          await sendDirectSecurityAlert({
            eventType: 'system.api_error',
            severity: 'high',
            actorName: req.adminActor?.full_name || null,
            data: {
              ...reportData,
              technicalMessage: [
                reportData.technicalMessage,
                `Enregistrement de l’alerte impossible : ${sanitizeDiagnosticText(loggingError.message, 400)}`,
              ].filter(Boolean).join('\n'),
            },
            context: requestContext,
          }).catch(() => {});
        }
      } else if ([401, 403].includes(status) && requestContext.path.startsWith('/v1/') && !requestContext.path.endsWith('/auth/login')) {
        const errorCode = String(error.code || 'ACCESS_DENIED').slice(0, 100);
        if (shouldReportAccessDenied(status, errorCode)) {
          await recordSecurityEvent(pool, req, {
            eventType: 'request.access_denied',
            severity: 'medium',
            actorUserId: req.adminActor?.id || null,
            actorName: req.adminActor?.full_name || null,
            data: { status, errorCode },
            dedupeKey: `${status}:${requestContext.method}:${requestContext.path}:${errorCode}`,
            directTelegram: true,
          }).catch(() => {});
        }
      } else if (status === 404 && requestContext.path.startsWith('/v1/')) {
        await recordSecurityEvent(pool, req, {
          eventType: 'request.not_found',
          severity: 'low',
          data: { status },
        }).catch(() => {});
      }
      if (status >= 500) console.error(JSON.stringify({ code: error.code || 'API_ERROR', message: 'Request failed.' }));
      sendJson(res, status, {
        error: error.code || 'API_ERROR',
        message: status >= 500
          ? (typeof error.safeMessage === 'string' ? error.safeMessage : 'The request could not be completed.')
          : error.message,
      });
    }
  });
});

server.headersTimeout = 15_000;
server.requestTimeout = 90_000;
server.keepAliveTimeout = 5_000;

let kycCleanupRunning = false;
const kycCleanupInterval = setInterval(async () => {
  if (process.env.TEKO_BACKGROUND_JOBS_ENABLED === '0' || !process.env.KYC_STORAGE_DIR || kycCleanupRunning) return;
  kycCleanupRunning = true;
  try {
    await purgeRejectedKycPhotos(pool);
  } catch (error) {
    console.error(JSON.stringify({ code: error.code || 'KYC_CLEANUP_FAILED', message: 'Scheduled KYC photo cleanup failed.' }));
  } finally {
    kycCleanupRunning = false;
  }
}, 15 * 60_000);
kycCleanupInterval.unref();

let mediaCleanupRunning = false;
const mediaCleanupInterval = setInterval(async () => {
  if (process.env.TEKO_BACKGROUND_JOBS_ENABLED === '0' || mediaCleanupRunning) return;
  mediaCleanupRunning = true;
  try {
    await purgeExpiredStagedMedia(pool);
  } catch (error) {
    console.error(JSON.stringify({ code: error.code || 'MEDIA_CLEANUP_FAILED', message: 'Scheduled staged-media cleanup failed.' }));
  } finally {
    mediaCleanupRunning = false;
  }
}, 15 * 60_000);
mediaCleanupInterval.unref();

let telegramDispatchRunning = false;
const telegramDispatchInterval = setInterval(async () => {
  if (process.env.TEKO_BACKGROUND_JOBS_ENABLED === '0' || !hasTelegramDeliveryConfig() || telegramDispatchRunning) return;
  telegramDispatchRunning = true;
  try {
    await dispatchTelegramOutbox(pool);
  } catch (error) {
    console.warn(JSON.stringify({ code: error.code || 'TELEGRAM_DISPATCH_FAILED', message: 'Telegram outbox dispatch failed.' }));
  } finally {
    telegramDispatchRunning = false;
  }
}, 5_000);
telegramDispatchInterval.unref();

let dailyAdminReportRunning = false;
let dailyAdminReportCheckedFor = '';
async function checkDailyAdminReport() {
  if (process.env.TEKO_BACKGROUND_JOBS_ENABLED === '0' || !hasTelegramDeliveryConfig() || dailyAdminReportRunning) return;
  const currentDay = new Date().toISOString().slice(0, 10);
  if (dailyAdminReportCheckedFor === currentDay) return;
  dailyAdminReportRunning = true;
  try {
    await enqueueDailyAdminReport(pool, new Date());
    dailyAdminReportCheckedFor = currentDay;
  } catch (error) {
    console.warn(JSON.stringify({
      code: error.code || 'DAILY_ADMIN_REPORT_FAILED',
      message: 'Scheduled daily administrator report could not be queued.',
    }));
  } finally {
    dailyAdminReportRunning = false;
  }
}
const dailyAdminReportInterval = setInterval(checkDailyAdminReport, 30_000);
dailyAdminReportInterval.unref();
void checkDailyAdminReport();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`TEKO API listening on port ${PORT}`);
});

async function shutdown() {
  clearInterval(kycCleanupInterval);
  clearInterval(mediaCleanupInterval);
  clearInterval(telegramDispatchInterval);
  clearInterval(dailyAdminReportInterval);
  server.close(() => {});
  await pool.end().catch(() => {});
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
