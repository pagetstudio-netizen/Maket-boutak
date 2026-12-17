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
const { promisify } = require('node:util');
const { createDatabasePool } = require('./teko-api-db');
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
  hasAdminAuditRecord,
  pagedResponse,
  runWithAdminAuditContext,
  setAdminAuditActor,
  writeAdminAudit,
} = require('./teko-admin-utils');
const { createAdminRouteHandler } = require('./teko-admin-routes');
const { nextTekoReference } = require('./teko-reference-codes');
const { listSellerCodes } = require('./teko-seller-codes');
const { activateCertificationSubscription } = require('./teko-certification-subscriptions');
const {
  getPublicShareShop,
  handleShareHttpRequest,
  loadShareConfig,
  recordShareMetric,
} = require('./teko-share');
const { publicSupportContact, readSupportContact } = require('./teko-support-contact');
const { publicReferralConfig, readReferralConfig } = require('./teko-referral-config');
const { readSellerAdsConfig, resolveSellerAdQuote } = require('./teko-seller-ads');
const {
  documentNumberFingerprint,
  normalizeKycDateOfBirth,
  parseKycFiles,
  removeKycFiles,
  resolveKycFilePath,
  storeKycFiles,
} = require('./teko-kyc');
const { purgeRejectedKycPhotos } = require('./teko-kyc-retention');
const {
  attachProductMedia,
  productDataWithMedia,
  purgeExpiredStagedMedia,
  removeProductMediaFiles,
  uploadAppUpdateBanner,
  uploadAppIconAsset,
  uploadHomeBannerImage,
  uploadKycImage,
  uploadProductImage,
  validateProductMediaIds,
} = require('./teko-media');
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
const { sendPushToUser } = require('./teko-api-push');
const { findActiveIpBlock, getClientContext, recordSecurityEvent } = require('./teko-security');
const {
  recordDeviceActivity,
  recordOrderRiskAssessment,
  touchSessionDevice,
} = require('./teko-device-security');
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
const {
  clientErrorDedupeKey,
  normalizeClientErrorReport,
  sanitizeDiagnosticText,
} = require('./teko-diagnostics');

const PORT = Number(process.env.PORT || process.env.TEKO_API_PORT || process.env.TRACKING_API_PORT || 3000);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 1_000_000;
const MAX_KYC_BODY_BYTES = 14 * 1024 * 1024;
const ORDER_STATUSES = ['Commande reçue', 'En préparation', 'En livraison', 'Livrée'];
const scryptAsync = promisify(scrypt);
const authAttempts = new Map();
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

function dispatchPushNotification(userId, { title, body, data = {}, channelId = 'teko-notifications' } = {}) {
  if (!userId || !title) return;
  void sendPushToUser(pool, userId, { title, body, data, channelId })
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

function adminPanelNotFound(res) {
  sendHtml(
    res,
    404,
    '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>TEKO</title></head><body style="font:16px system-ui,sans-serif;background:#f7f8f7;color:#17231d;min-height:100vh;display:grid;place-items:center;margin:0"><main><h1 style="font-size:24px">Cet écran n’existe pas.</h1><a href="/">Retour à l’écran d’accueil</a></main></body></html>',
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
  if (
    !['GET', 'HEAD'].includes(String(req.method || '').toUpperCase())
    || url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/v1/')
    || url.pathname === '/health'
    || url.pathname === TELEGRAM_WEBHOOK_PATH
    || !matchesConfiguredAdminRequest(req, panel)
    || !isAdminPanelPagePath(url.pathname, panel)
  ) {
    return false;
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
    kycStatus: row.profile?.kycStatus || 'unverified',
    createdAt: row.created_at,
  };
}

function publicAdminUser(row) {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    role: row.role,
    adminRole: row.admin_role,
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

async function rateLimitAuth(req) {
  const now = Date.now();
  const ip = getClientContext(req).ipAddress || 'unknown';
  const attempts = (authAttempts.get(ip) || []).filter((timestamp) => now - timestamp < 15 * 60_000);
  attempts.push(now);
  authAttempts.set(ip, attempts);
  if (attempts.length > 20) {
    await recordSecurityEvent(pool, req, {
      eventType: 'auth.rate_limited',
      severity: 'high',
      data: { attemptWindowMinutes: 15, threshold: 20 },
    });
    throw fail(429, 'TOO_MANY_ATTEMPTS', 'Too many authentication attempts. Try again later.');
  }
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
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token || token.length < 32 || token.length > 128) return null;
  const result = await pool.query(
    `SELECT * FROM (
       SELECT u.*, s.token_hash, 'user'::text AS session_scope,
               NULL::text AS admin_role, s.expires_at AS session_expires_at,
               s.device_id AS session_device_id
         FROM teko_sessions s
         JOIN teko_users u ON u.id = s.user_id
        WHERE s.token_hash = $1
          AND s.expires_at > now()
          AND u.disabled_at IS NULL
       UNION ALL
       SELECT u.*, s.token_hash, 'admin'::text AS session_scope,
               a.admin_role, s.expires_at AS session_expires_at,
               NULL::text AS session_device_id
         FROM teko_admin_sessions s
         JOIN teko_admin_accounts a ON a.user_id = s.user_id AND a.active = true
         JOIN teko_users u ON u.id = s.user_id
        WHERE s.token_hash = $1
          AND s.expires_at > now()
          AND u.disabled_at IS NULL
          AND u.role = 'Admin'
     ) AS sessions
     LIMIT 1`,
    [hashToken(token)],
  );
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
    `SELECT id, storage_key, mime_type, byte_size, data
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
  const permissions = ADMIN_ROLE_PERMISSIONS[user.admin_role] || [];
  if (!permissions.includes('*') && !permissions.includes(permission)) {
    throw fail(403, 'ADMIN_PERMISSION_REQUIRED', 'Your administrator role cannot perform this action.');
  }
  return user;
}

const handleAdminRoute = createAdminRouteHandler({
  pool,
  ensureAdmin,
  readJson,
  fail,
  sendJson,
  dispatchPushNotification,
  uploadAppUpdateBanner,
  uploadAppIconAsset,
  uploadHomeBannerImage,
});

function asShop(row) {
  const data = { ...(row.data || {}) };
  const certificationExpiresAt = Date.parse(data.certificationExpiresAt);
  if (data.certificationExpiresAt && Number.isFinite(certificationExpiresAt) && certificationExpiresAt <= Date.now()) {
    data.cert = false;
  }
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
  if (!match) {
    throw fail(400, 'DELIVERY_AREA_UNAVAILABLE', 'A delivery area with a configured rate is required.');
  }
  const amount = Number(match.amount);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
}

async function getOrderForUser(orderId, user) {
  const result = await pool.query(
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
          OR EXISTS (SELECT 1 FROM teko_order_items own WHERE own.order_id = o.id AND own.seller_id = $2)
          OR $3 = 'Admin'
        )
      GROUP BY o.id
      LIMIT 1`,
    [orderId, user.id, user.role],
  );
  return result.rows[0] || null;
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

async function listOrders(user) {
  const result = await pool.query(
    `SELECT DISTINCT o.id
       FROM teko_orders o
       LEFT JOIN teko_order_items oi ON oi.order_id = o.id
      WHERE o.buyer_id = $1 OR oi.seller_id = $1 OR $2 = 'Admin'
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
  if (!applyCors(req, res)) {
    await recordSecurityEvent(pool, req, { eventType: 'request.origin_denied', severity: 'medium' }).catch(() => {});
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
      });
      return sendJson(res, 403, {
        error: 'IP_BLOCKED',
        message: 'Vous ne pouvez pas vous connecter pour le moment. Pour toute question, contactez le support.',
      });
    }
  }

  if (await serveAdminPanelAsset(req, res, url.pathname, adminPanel)) return;

  if (req.method === 'GET' && route === `${adminProxyPrefix}/panel-access`) {
    return sendJson(res, 200, {
      allowed: matchesConfiguredAdminRequest(req, adminPanel, { requirePanelPath: true }),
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
    route = `/v1/admin${route.slice(adminProxyPrefix.length)}`;
  }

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
        `SELECT id, owner_id, name, status, visibility, city, data, created_at, updated_at
           FROM teko_shops
          WHERE status = 'published' AND visibility <> 'private'
          ORDER BY updated_at DESC LIMIT 500`,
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
      ads: ads.rows.map((row) => ({ ...(row.data || {}), id: row.id, shopId: row.shop_id, ownerId: row.owner_id, productId: row.product_id, startsAt: row.starts_at, endsAt: row.ends_at, status: 'active' })),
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
    await rateLimitAuth(req);
    const currentControls = await readPlatformControls(pool);
    const registrationsError = serviceUnavailableError(currentControls, 'registrations');
    if (registrationsError) throw registrationsError;
    const body = await readJson(req);
    const email = normalizedEmail(body.email);
    const fullName = String(body.fullName || body.name || '').trim().slice(0, 120);
    const password = String(body.password || '');
    const phone = String(body.phone || '').trim().slice(0, 40) || null;
    const role = body.role === 'Vendeur' ? 'Vendeur' : 'Client';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'INVALID_EMAIL', 'Enter a valid email address.');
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
      const inviteCode = randomBytes(5).toString('hex').toUpperCase();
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
      await createAdminNotification(client, {
        category: role === 'Vendeur' ? 'seller' : 'user',
        title: role === 'Vendeur' ? 'Nouveau vendeur inscrit' : 'Nouvelle inscription',
        body: `Un nouveau compte ${role.toLocaleLowerCase('fr')} a été créé.`,
        entityType: 'user',
        entityId: id,
        data: { userId: id, userName: fullName, role },
      });
      const session = await persistSession(client, id, deviceActivity.deviceId);
      await client.query('COMMIT');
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
    await rateLimitAuth(req);
    const currentControls = await readPlatformControls(pool);
    const loginError = serviceUnavailableError(currentControls, 'logins');
    if (loginError) throw loginError;
    const body = await readJson(req);
    const email = normalizedEmail(body.email);
    const password = String(body.password || '');
    const result = await pool.query('SELECT * FROM teko_users WHERE lower(email) = $1 LIMIT 1', [email]);
    const account = result.rows[0];
    if (!account || account.disabled_at || !(await verifyPassword(password, account.password_hash))) {
      await recordDeviceActivity(pool, req, {
        device: body.device,
        eventType: 'login_failed',
      }).catch(() => {});
      await recordSecurityEvent(pool, req, {
        eventType: 'user.login.failed',
        severity: 'medium',
        data: { attemptedEmail: email, errorCode: 'INVALID_CREDENTIALS', status: 401 },
      });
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
      await recordSecurityEvent(client, req, {
        eventType: 'user.login.success',
        severity: 'info',
        actorUserId: account.id,
        actorName: account.full_name,
        data: { role: account.role },
      });
      const session = await persistSession(client, account.id, deviceActivity.deviceId);
      await client.query('COMMIT');
      return sendJson(res, 200, { user: publicUser(account), ...session });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === '/v1/admin/auth/login') {
    await rateLimitAuth(req);
    const body = await readJson(req);
    const email = normalizedEmail(body.email);
    const password = String(body.password || '');
    if (url.pathname.startsWith('/api/admin-proxy/')) {
      if (!matchesConfiguredAdminRequest(req, adminPanel, { requireLoginPath: true })) {
        return sendJson(res, 404, { error: 'NOT_FOUND' });
      }
      const configuredCredentialsMatch = matchesConfiguredAdminCredentials(email, password);
      if (configuredCredentialsMatch === null) {
        return sendJson(res, 503, { error: 'ADMIN_CREDENTIALS_NOT_CONFIGURED' });
      }
      if (!configuredCredentialsMatch) {
        await recordSecurityEvent(pool, req, {
          eventType: 'admin.login.failed',
          severity: 'high',
          data: { reason: 'configured_credentials_mismatch' },
        }).catch(() => {});
        return sendJson(res, 401, {
          error: 'INVALID_CREDENTIALS',
          message: 'Email ou mot de passe incorrect.',
        });
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 200) {
      throw fail(400, 'INVALID_CREDENTIALS_FORMAT', 'Enter a valid email address and password.');
    }
    const result = await pool.query(
      `SELECT u.*, a.admin_role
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
      await recordSecurityEvent(pool, req, {
        eventType: 'admin.login.failed',
        severity: 'high',
        data: { attemptedEmail: email },
      });
      throw fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const session = await persistAdminSession(client, account.id);
      setAdminAuditActor({ ...account, session_scope: 'admin' });
      await writeAdminAudit(client, account.id, 'admin_session_created', 'admin_account', account.id, { adminRole: account.admin_role });
      await client.query('COMMIT');
      await recordSecurityEvent(pool, req, {
        eventType: 'admin.login.success',
        severity: 'info',
        actorUserId: account.id,
        actorName: account.full_name,
        data: { adminRole: account.admin_role },
      });
      return sendJson(res, 200, { user: publicAdminUser(account), ...session });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  if (req.method === 'POST' && route === '/v1/auth/google') {
    throw fail(501, 'GOOGLE_AUTH_NOT_CONFIGURED', 'Google sign-in must be verified by a configured identity provider before it can be enabled.');
  }

  const user = await authenticatedUser(req);
  if (user?.session_scope === 'admin') {
    req.adminActor = user;
    setAdminAuditActor(user);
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
    const deviceActivity = await recordDeviceActivity(pool, req, {
      user,
      device: body.device,
      eventType: 'device_refresh',
    });
    if (deviceActivity.deviceId) {
      await pool.query(
        'UPDATE teko_sessions SET device_id = $2 WHERE token_hash = $1',
        [user.token_hash, deviceActivity.deviceId],
      );
    }
    return sendJson(res, 200, { ok: true, registered: Boolean(deviceActivity.deviceId) });
  }

  if (req.method === 'POST' && route === '/v1/seller/media') {
    ensureSeller(user);
    const shopId = String(url.searchParams.get('shopId') || '').trim();
    if (!shopId) throw fail(400, 'SHOP_REQUIRED', 'Choose a shop before uploading product photos.');
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted' LIMIT 1",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const asset = await uploadProductImage(req, pool, { ownerId: user.id, shopId });
    return sendJson(res, 201, { asset });
  }

  if (req.method === 'POST' && route === '/v1/seller/kyc/files') {
    ensureSeller(user);
    const fileKind = String(url.searchParams.get('kind') || '');
    if (!['documentFront', 'documentBack', 'selfieWithDocument'].includes(fileKind)) {
      throw fail(400, 'INVALID_KYC_FILE_KIND', 'Choose a valid identity document photo type.');
    }
    const asset = await uploadKycImage(req, pool, { ownerId: user.id, fileKind });
    return sendJson(res, 201, { asset });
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
    const token = String(req.headers.authorization || '').slice(7).trim();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM teko_admin_sessions WHERE token_hash = $1', [hashToken(token)]);
      await writeAdminAudit(client, user.id, 'admin_session_revoked', 'admin_account', user.id, { adminRole: user.admin_role });
      await client.query('COMMIT');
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

  await handleAdminRoute(req, res, url, route, user);
  if (res.headersSent) return;

  if (req.method === 'PATCH' && route === '/v1/me') {
    ensureAuth(user);
    const body = await readJson(req);
    const fullName = String(body.fullName || body.name || user.full_name).trim().slice(0, 120);
    const email = normalizedEmail(body.email || user.email);
    const phone = String(body.phone ?? user.phone ?? '').trim().slice(0, 40) || null;
    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw fail(400, 'INVALID_PROFILE', 'A valid name and email address are required.');
    }
    const suppliedProfile = body.profile && typeof body.profile === 'object' ? body.profile : {};
    const profilePatch = { ...suppliedProfile };
    delete profilePatch.kycStatus;
    delete profilePatch.kycApprovedAt;
    delete profilePatch.kycApprovedBy;
    try {
      const result = await pool.query(
        `UPDATE teko_users SET full_name = $2, email = $3, phone = $4,
           profile = profile || $5::jsonb, updated_at = now()
         WHERE id = $1 RETURNING *`,
        [user.id, fullName, email, phone, JSON.stringify(profilePatch)],
      );
      return sendJson(res, 200, { user: publicUser(result.rows[0]) });
    } catch (error) {
      if (error.code === '23505') throw fail(409, 'PROFILE_CONFLICT', 'Email or phone is already in use.');
      throw error;
    }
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
    const [settings, shops, products, orders, favorites, follows, notifications, cart, reports, referrals, codes, ads, withdrawalAccounts, withdrawals] = await Promise.all([
      pool.query('SELECT settings FROM teko_user_settings WHERE user_id = $1', [user.id]),
      pool.query("SELECT * FROM teko_shops WHERE owner_id = $1 AND status <> 'deleted' ORDER BY updated_at DESC", [user.id]),
      pool.query(
        `SELECT p.* FROM teko_products p
          JOIN teko_shops s ON s.id = p.shop_id
         WHERE p.owner_id = $1 AND s.status <> 'deleted'
         ORDER BY p.updated_at DESC`,
        [user.id],
      ),
      listOrders(user),
      pool.query('SELECT product_id FROM teko_favorites WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
      pool.query('SELECT shop_id FROM teko_shop_follows WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
      pool.query('SELECT id, category, title, body, data, read_at, created_at FROM teko_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200', [user.id]),
      pool.query(
        `SELECT c.product_id, c.quantity, c.data, p.name, p.category, p.price, p.data AS product_data, p.product_type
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
    return sendJson(res, 200, {
      user: publicUser(user),
      settings: settings.rows[0]?.settings || { notifications: true, promotions: true },
      shops: shops.rows.map(asShop),
      products: products.rows.map(asProduct),
      orders,
      cart: cart.rows.map((row) => ({ p: { ...(row.product_data || {}), id: row.product_id, name: row.name, cat: row.category, price: Number(row.price), productType: row.product_type }, q: row.quantity, ...row.data })),
      favorites: favorites.rows.map((row) => row.product_id),
      followedShops: follows.rows.map((row) => row.shop_id),
      notifications: notifications.rows,
      orderReports: reports.rows,
      referralTransactions: referrals.rows.map((row) => ({ ...row.data, id: row.id, type: row.type, coinsDelta: row.coins_delta, xofDelta: Number(row.amount_xof), status: row.status, createdAt: row.created_at })),
      sellerCodes: codes,
      ads: ads.rows.map((row) => ({ ...row.data, id: row.id, shopId: row.shop_id, productId: row.product_id, status: row.status, startsAt: row.starts_at, endsAt: row.ends_at, createdAt: row.created_at, updatedAt: row.updated_at })),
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
          `INSERT INTO teko_seller_kyc_files (id, submission_id, owner_id, file_kind, storage_key, mime_type, byte_size)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [`kyc-file-${randomUUID()}`, id, user.id, file.kind, file.storageKey, file.mimeType, file.byteSize],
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
      if (error.code === '23505') {
        if (error.constraint === 'teko_seller_kyc_active_document_uq') {
          throw fail(409, 'DUPLICATE_KYC_DOCUMENT', 'This identity document is already associated with an active verification.');
        }
        throw fail(409, 'KYC_ALREADY_SUBMITTED', 'A verification is already active for this seller.');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  const shopCollection = route === '/v1/shops';
  const shopMatch = route.match(/^\/v1\/shops\/([A-Za-z0-9_-]{1,100})$/);
  if (shopCollection && req.method === 'GET') {
    ensureSeller(user);
    const result = await pool.query(
      "SELECT * FROM teko_shops WHERE owner_id = $1 AND status <> 'deleted' ORDER BY updated_at DESC",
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
      ...sourceData,
      kycStatus: user.profile?.kycStatus === 'approved' ? 'approved' : 'pending',
    };
    const result = await pool.query(
      `INSERT INTO teko_shops (id, owner_id, name, status, visibility, city, data)
       VALUES ($1, $2, $3, 'draft', 'private', $4, $5::jsonb)
       RETURNING *`,
      [id, user.id, name, String(body.city || data.city || '').trim(), JSON.stringify(data)],
    );
    return sendJson(res, 201, { shop: asShop(result.rows[0]) });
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
    const patch = { ...sourcePatch };
    delete patch.visibility;
    const data = {
      ...currentData,
      ...patch,
      kycStatus: user.profile?.kycStatus === 'approved' || currentData.kycStatus === 'approved'
        ? 'approved'
        : 'pending',
    };
    const name = String(body.name || data.name || row.name).trim().slice(0, 120);
    const status = row.status === 'published' ? 'published' : 'draft';
    const visibility = requestedVisibility === undefined
      ? (row.visibility === 'public' ? 'public' : 'private')
      : String(requestedVisibility);
    if (!['public', 'private'].includes(visibility)) throw fail(400, 'INVALID_SHOP_VISIBILITY', 'Shop visibility must be public or private.');
    if (visibility === 'public') {
      if (status !== 'published') throw fail(409, 'SHOP_REVIEW_REQUIRED', 'TEKO must approve the shop before it can be made public.');
      const approvedKyc = user.profile?.kycStatus === 'approved'
        || currentData.kycStatus === 'approved'
        || (await pool.query(
          `SELECT 1 FROM teko_seller_kyc_submissions
            WHERE owner_id = $1 AND status = 'approved' LIMIT 1`,
          [user.id],
        )).rowCount > 0;
      if (!approvedKyc) throw fail(403, 'KYC_REQUIRED', 'An approved seller identity verification is required before making the shop public.');
    }
    const result = await pool.query(
      `UPDATE teko_shops
          SET name = $3, city = $4, status = $5, visibility = $6, data = $7::jsonb, updated_at = now()
        WHERE id = $1 AND owner_id = $2
        RETURNING *`,
      [row.id, user.id, name, String(data.city || row.city || '').trim(), status, visibility, JSON.stringify(data)],
    );
    return sendJson(res, 200, { shop: asShop(result.rows[0]) });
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
      if (normalizeConfirmation(body.confirmationName) !== normalizeConfirmation(shop.name)) {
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
    const result = await pool.query(
      `SELECT p.* FROM teko_products p
        JOIN teko_shops s ON s.id = p.shop_id
       WHERE p.owner_id = $1 AND s.status <> 'deleted'
       ORDER BY p.updated_at DESC`,
      [user.id],
    );
    return sendJson(res, 200, { products: result.rows.map(asProduct) });
  }
  if (productCollection && req.method === 'POST') {
    ensureSeller(user);
    const body = await readJson(req);
    const shopId = String(body.shopId || '').trim();
    const shop = await pool.query(
      "SELECT id FROM teko_shops WHERE id = $1 AND owner_id = $2 AND status <> 'deleted'",
      [shopId, user.id],
    );
    if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Create or select your shop first.');
    const name = String(body.name || '').trim().slice(0, 140);
    const price = Number(body.price);
    if (name.length < 2 || !Number.isFinite(price) || price < 0) throw fail(400, 'INVALID_PRODUCT', 'Product name and a non-negative price are required.');
    const id = `product-${randomUUID()}`;
    const data = body.data && typeof body.data === 'object' ? body.data : body;
    const mediaAssetIds = validateProductMediaIds(data.mediaAssetIds);
    const client = await pool.connect();
    let removedStorageKeys = [];
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO teko_products (id, shop_id, owner_id, name, category, price, status, product_type, stock, data)
         VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7, $8, '{}'::jsonb)`,
        [id, shopId, user.id, name, String(body.category || body.cat || ''), price, body.productType === 'digital' ? 'digital' : 'physical', Number.isInteger(body.stock) ? body.stock : null],
      );
      const media = await attachProductMedia(client, {
        ownerId: user.id,
        shopId,
        productId: id,
        assetIds: mediaAssetIds,
      });
      removedStorageKeys = media.removedStorageKeys;
      const productData = productDataWithMedia(data, media);
      const result = await client.query(
        'UPDATE teko_products SET data = $2::jsonb WHERE id = $1 RETURNING *',
        [id, JSON.stringify(productData)],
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
        const approvedKyc = user.profile?.kycStatus === 'approved'
          || product.shop_data?.kycStatus === 'approved'
          || (await client.query(
            `SELECT 1 FROM teko_seller_kyc_submissions
              WHERE owner_id = $1 AND status = 'approved' LIMIT 1`,
            [user.id],
          )).rowCount > 0;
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
      await client.query('COMMIT');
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
        `SELECT p.* FROM teko_products p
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
      const mediaAssetIds = validateProductMediaIds(data.mediaAssetIds);
      const media = await attachProductMedia(client, {
        ownerId: user.id,
        shopId: row.shop_id,
        productId: row.id,
        assetIds: mediaAssetIds,
      });
      removedStorageKeys = media.removedStorageKeys;
      const productData = productDataWithMedia(data, media);
      const result = await client.query(
        `UPDATE teko_products SET name = $3, category = $4, price = $5, stock = $6,
           data = $7::jsonb, status = 'draft', updated_at = now()
         WHERE id = $1 AND owner_id = $2 RETURNING *`,
        [row.id, user.id, name, String(body.category || body.cat || row.category || ''), price, Number.isInteger(body.stock) ? body.stock : row.stock, JSON.stringify(productData)],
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
      `SELECT c.product_id, c.quantity, c.data, p.name, p.category, p.price, p.data AS product_data
         FROM teko_cart_items c LEFT JOIN teko_products p ON p.id = c.product_id
        WHERE c.user_id = $1 ORDER BY c.updated_at DESC`,
      [user.id],
    );
    return sendJson(res, 200, { items: result.rows.map((row) => ({ p: { ...(row.product_data || {}), id: row.product_id, name: row.name, cat: row.category, price: Number(row.price) }, q: row.quantity, ...row.data })) });
  }
  const cartItemMatch = route.match(/^\/v1\/cart\/([A-Za-z0-9_-]{1,100})$/);
  if (cartItemMatch && req.method === 'PUT') {
    ensureAuth(user);
    const body = await readJson(req);
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw fail(400, 'INVALID_QUANTITY', 'Quantity must be from 1 to 100.');
    const product = await pool.query('SELECT id FROM teko_products WHERE id = $1 AND status = $2', [cartItemMatch[1], 'published']);
    if (!product.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    await pool.query(
      `INSERT INTO teko_cart_items (user_id, product_id, quantity, data) VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = EXCLUDED.quantity, data = EXCLUDED.data, updated_at = now()`,
      [user.id, cartItemMatch[1], quantity, JSON.stringify(body.data || {})],
    );
    return sendJson(res, 200, { ok: true });
  }
  if (cartItemMatch && req.method === 'DELETE') {
    ensureAuth(user);
    await pool.query('DELETE FROM teko_cart_items WHERE user_id = $1 AND product_id = $2', [user.id, cartItemMatch[1]]);
    return sendJson(res, 200, { ok: true });
  }

  if (route === '/v1/orders' && req.method === 'GET') {
    ensureAuth(user);
    return sendJson(res, 200, { orders: await listOrders(user) });
  }
  if (route === '/v1/orders' && req.method === 'POST') {
    ensureAuth(user);
    const body = await readJson(req);
    const requestControls = await readPlatformControls(pool);
    const purchasesError = serviceUnavailableError(requestControls, 'purchases');
    if (purchasesError) throw purchasesError;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const quantities = new Map();
    for (const item of rawItems) {
      const productId = String(item.productId || item.p?.id || '').trim();
      const quantity = Number(item.quantity ?? item.q);
      if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw fail(400, 'INVALID_ORDER_ITEM', 'Each order item needs a product and quantity from 1 to 100.');
      quantities.set(productId, (quantities.get(productId) || 0) + quantity);
    }
    if (!quantities.size || quantities.size > 50) throw fail(400, 'INVALID_ORDER_ITEMS', 'An order must contain between 1 and 50 distinct products.');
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
    try {
      await client.query('BEGIN');
      const currentControls = await readPlatformControls(client);
      const purchaseError = serviceUnavailableError(currentControls, 'purchases');
      if (purchaseError) throw purchaseError;
      if (paymentMethod !== 'cash') {
        const paymentError = serviceUnavailableError(currentControls, 'payments');
        if (paymentError) throw paymentError;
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
      orderReference = await nextTekoReference(client, 'CMD');
      transactionReference = await nextTekoReference(client, 'TXN');
      paymentReference = await nextTekoReference(client, 'PAY');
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
            deliveryRequired: !hasDigital || itemRows.some((product) => product.product_type !== 'digital'),
            promoCode: promoCode || null,
            promoCodeId,
            promoShopId,
            paymentCountryCode,
            paymentConfigVersion: paymentSettings.config.configurationVersion,
            protectionFeePercent: paymentSettings.config.protectionFeePercent,
            sellerCollectionFeePercent: paymentSettings.config.sellerCollectionFeePercent,
          }),
        ],
      );
      await client.query(
        `INSERT INTO teko_order_status_history (order_id, status, actor_user_id)
         VALUES ($1, 'Commande reçue', $2)`,
        [id, user.id],
      );
      for (const product of itemRows) {
        const quantity = quantities.get(product.id);
        if (product.stock !== null) {
          const stockUpdate = await client.query(
            `UPDATE teko_products SET stock = stock - $2, updated_at = now()
              WHERE id = $1 AND stock IS NOT NULL AND stock >= $2`,
            [product.id, quantity],
          );
          if (!stockUpdate.rowCount) throw fail(409, 'INSUFFICIENT_STOCK', `${product.name} is no longer available in that quantity.`);
        }
        const snapshot = {
          ...(product.data || {}),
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
        };
        await client.query(
          `INSERT INTO teko_order_items (order_id, product_id, shop_id, seller_id, quantity, unit_price, item_snapshot)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
          [id, product.id, product.shop_id, product.owner_id, quantity, product.price, JSON.stringify(snapshot)],
        );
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
        orderPushRecipients.set(product.owner_id, product.shop_name);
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
        await client.query(
          `UPDATE teko_products p
              SET stock = p.stock + oi.quantity, updated_at = now()
             FROM teko_order_items oi
            WHERE oi.order_id = $1 AND oi.product_id = p.id AND p.stock IS NOT NULL`,
          [order.id],
        );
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
          title: refundNotRequired ? 'Commande annulée' : 'Remboursement à traiter',
          body: refundNotRequired
            ? `${order.order_reference} · annulation vendeur`
            : `${order.order_reference} · remboursement manuel en attente`,
          entityType: 'order',
          entityId: order.id,
          data: {
            orderReference: order.order_reference,
            transactionReference: order.transaction_reference,
            paymentReference: order.payment_reference,
            refundReference: order.refund_reference,
            refundStatus,
            cancellationReason: reason,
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
          RETURNING id, buyer_id, received_confirmed_at, data`,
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
      await client.query('COMMIT');
      for (const notification of sellerPushRecipients) {
        dispatchPushNotification(notification.userId, notification);
      }
      if (referralPush) dispatchPushNotification(referralPush.userId, referralPush);
      return sendJson(res, 200, { ok: true, orderId: result.rows[0].id });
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
      `SELECT id, delivery_address, delivery_latitude, delivery_longitude, data
         FROM teko_orders
        WHERE id = $1 AND buyer_id = $2 AND status <> 'Annulée'
        LIMIT 1`,
      [orderId, user.id],
    );
    if (!orderResult.rowCount) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.');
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
    if (!['paid', 'failed', 'refunded'].includes(nextStatus)) throw fail(400, 'INVALID_PAYMENT_STATUS', 'Unsupported manual payment status.');
    const note = String(body.note || '').trim().slice(0, 500);
    const providerReference = String(body.providerReference || '').trim().slice(0, 160);
    if (note.length < 3) throw fail(400, 'PAYMENT_NOTE_REQUIRED', 'Add an administrator note.');
    if (nextStatus === 'paid' && (body.paymentConfirmed !== true || providerReference.length < 3)) {
      throw fail(400, 'PAYMENT_CONFIRMATION_REQUIRED', 'Confirm the operator payment and record its provider reference.');
    }
    if (nextStatus === 'refunded' && (body.refundExecuted !== true || providerReference.length < 3)) {
      throw fail(400, 'REFUND_CONFIRMATION_REQUIRED', 'Confirm the completed refund and record its provider reference.');
    }
    const client = await pool.connect();
    let paymentPush = null;
    try {
      await client.query('BEGIN');
      const current = await client.query(
        `SELECT id, payment_status, buyer_id, payment_reference, order_reference,
                transaction_reference, refund_reference
           FROM teko_orders WHERE id = $1 FOR UPDATE`,
        [paymentAdminMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (nextStatus === 'refunded' && current.rows[0].payment_status !== 'paid') {
        throw fail(409, 'REFUND_NOT_ALLOWED', 'Only a verified payment can be marked as refunded.');
      }
      if (nextStatus === 'paid' && current.rows[0].payment_status === 'paid') {
        throw fail(409, 'PAYMENT_ALREADY_CONFIRMED', 'This payment has already been confirmed.');
      }
      const paymentReference = current.rows[0].payment_reference || await nextTekoReference(client, 'PAY');
      const refundReference = nextStatus === 'refunded'
        ? (current.rows[0].refund_reference || await nextTekoReference(client, 'REF'))
        : current.rows[0].refund_reference;
      const result = await client.query(
        `UPDATE teko_orders SET payment_status = $2,
            refund_status = CASE WHEN $2 = 'refunded' THEN 'completed' ELSE refund_status END,
            payment_reference = $3,
            provider_payment_reference = CASE WHEN $2 = 'paid' AND $4 <> '' THEN $4 ELSE provider_payment_reference END,
            provider_refund_reference = CASE WHEN $2 = 'refunded' AND $4 <> '' THEN $4 ELSE provider_refund_reference END,
            refund_reference = $5,
            updated_at = now()
          WHERE id = $1 RETURNING id, payment_status, buyer_id, order_reference,
            transaction_reference, payment_reference, refund_reference, total`,
        [paymentAdminMatch[1], nextStatus, paymentReference, providerReference, refundReference],
      );
      await client.query(
        `INSERT INTO teko_payment_events
           (id, order_id, actor_user_id, event_type, previous_status, next_status, note, provider_reference)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULLIF($8, ''))`,
        [
          `payment-${randomUUID()}`, paymentAdminMatch[1], user.id,
          nextStatus === 'refunded' ? 'refund' : 'verification',
          current.rows[0].payment_status, nextStatus, note, providerReference,
        ],
      );
      if (nextStatus === 'refunded') {
        const credits = await client.query(
          `SELECT seller_id, shop_id, amount_xof
             FROM teko_seller_balance_ledger
            WHERE source_type = 'order_credit' AND source_id = $1
            ORDER BY shop_id, seller_id
            FOR UPDATE`,
          [paymentAdminMatch[1]],
        );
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
          const refundLedger = await client.query(
            `INSERT INTO teko_seller_balance_ledger
              (id, seller_id, shop_id, source_type, source_id, amount_xof,
               balance_before_xof, balance_after_xof, reason, actor_user_id,
               actor_name, ip_address, city, country, user_agent, created_at)
             VALUES ($1, $2, $3, 'order_refund', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
             RETURNING id`,
            [
              `balance-${randomUUID()}`, credit.seller_id, credit.shop_id, paymentAdminMatch[1],
              -creditedAmount, balanceBefore, balanceAfter,
              `Remboursement confirmé (${refundReference}) : ${note}`,
              user.id, user.full_name || 'Administration',
              req.requestContext?.ipAddress || null, req.requestContext?.city || null,
              req.requestContext?.country || null, req.requestContext?.userAgent || null,
            ],
          );
          if (refundLedger.rowCount) {
            const requestContext = getClientContext(req);
            await enqueueTelegramMessage(
              client,
              'seller.balance.refund',
              [
                '[TEKO] Crédit vendeur annulé après remboursement confirmé',
                `Administrateur : ${user.full_name || 'Administration'}`,
                `Vendeur : ${credit.seller_id}`,
                `Commande : ${result.rows[0].order_reference}`,
                `Remboursement : ${refundReference}`,
                `Montant : -${creditedAmount.toLocaleString('fr-FR')} F CFA`,
                `Solde : ${balanceBefore.toLocaleString('fr-FR')} → ${balanceAfter.toLocaleString('fr-FR')} F CFA`,
                `IP administrateur : ${requestContext.ipAddress || 'indisponible'}${requestContext.city ? ` · ${requestContext.city}` : ''}`,
              ].join('\n'),
              `seller-balance-refund:${credit.seller_id}:${credit.shop_id}:${paymentAdminMatch[1]}`,
            );
          }
        }
      }
      await writeAdminAudit(
        client, user.id, nextStatus === 'refunded' ? 'order_refund_confirmed' : 'order_payment_reviewed',
        'order', result.rows[0].id,
        {
          status: nextStatus,
          note,
          providerReference: providerReference || null,
          orderReference: result.rows[0].order_reference,
          transactionReference: result.rows[0].transaction_reference,
          paymentReference: result.rows[0].payment_reference,
          refundReference: result.rows[0].refund_reference,
          amountXof: Number(result.rows[0].total),
        },
      );
      const paymentTitle = 'État du paiement mis à jour';
      const paymentBody = nextStatus === 'paid'
        ? `Le paiement de la commande ${result.rows[0].order_reference} a été confirmé (${result.rows[0].payment_reference}).`
        : nextStatus === 'refunded'
          ? `Le remboursement de la commande ${result.rows[0].order_reference} a été enregistré (${result.rows[0].refund_reference}).`
          : `Le paiement de la commande ${result.rows[0].order_reference} n’a pas été confirmé.`;
      const paymentData = {
        type: 'buyer_payment_status',
        route: 'Notifications',
        orderId: paymentAdminMatch[1],
        orderReference: result.rows[0].order_reference,
        transactionReference: result.rows[0].transaction_reference,
        paymentReference: result.rows[0].payment_reference,
        refundReference: result.rows[0].refund_reference,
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
        category: nextStatus === 'refunded' ? 'refund' : 'payment',
        title: nextStatus === 'refunded' ? 'Remboursement enregistré' : 'Paiement examiné',
        body: `${result.rows[0].order_reference} · ${nextStatus} · ${note}`,
        entityType: 'order',
        entityId: result.rows[0].id,
        data: {
          paymentReference: result.rows[0].payment_reference,
          refundReference: result.rows[0].refund_reference,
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
      `SELECT id, storage_key, mime_type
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
    const filePath = resolveKycFilePath(result.rows[0].storage_key);
    const extension = result.rows[0].mime_type === 'image/png' ? 'png' : result.rows[0].mime_type === 'image/webp' ? 'webp' : 'jpg';
    res.writeHead(200, {
      'Content-Type': result.rows[0].mime_type,
      'Content-Disposition': `inline; filename="identity-document.${extension}"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    const stream = fs.createReadStream(filePath);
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
    const reviewNote = String(body.reviewNote || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (reviewNote.length < 5) throw fail(400, 'KYC_REVIEW_NOTE_REQUIRED', 'Add a review note of at least five characters.');
    const client = await pool.connect();
    let kycPush = null;
    try {
      await client.query('BEGIN');
      const current = await client.query(
        'SELECT id, owner_id, status FROM teko_seller_kyc_submissions WHERE id = $1 FOR UPDATE',
        [adminKycReviewMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'KYC_SUBMISSION_NOT_FOUND', 'Verification submission not found.');
      if (current.rows[0].status !== 'pending') throw fail(409, 'KYC_ALREADY_REVIEWED', 'This verification has already been reviewed.');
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
      const approvedKyc = shop.rows[0].data?.kycStatus === 'approved'
        || shop.rows[0].profile?.kycStatus === 'approved'
        || (await client.query(
          `SELECT 1 FROM teko_seller_kyc_submissions
            WHERE owner_id = $1 AND status = 'approved' LIMIT 1`,
          [shop.rows[0].owner_id],
        )).rowCount > 0;
      if (!approvedKyc) throw fail(403, 'KYC_REQUIRED', 'An approved seller identity verification is required before publishing.');
      const result = await client.query(
        `UPDATE teko_shops
            SET status = 'published', visibility = 'public', updated_at = now()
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
    const result = await pool.query(
      `UPDATE teko_products p SET status = 'published', updated_at = now()
        WHERE p.id = $1
          AND EXISTS (
            SELECT 1 FROM teko_shops s
             WHERE s.id = p.shop_id AND s.status = 'published' AND s.data->>'kycStatus' = 'approved'
          )
        RETURNING p.id`,
      [adminProductPublish[1]],
    );
    if (!result.rowCount) throw fail(409, 'SHOP_REVIEW_REQUIRED', 'Approve the seller shop before publishing this product.');
    await pool.query(
      `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
       VALUES ($1, $2, 'product_published', 'product', $3, '{}'::jsonb)`,
      [`audit-${randomUUID()}`, user.id, result.rows[0].id],
    );
    return sendJson(res, 200, { ok: true, productId: result.rows[0].id, status: 'published' });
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
  if (route === '/v1/referrals/code' && req.method === 'PATCH') {
    ensureAuth(user);
    const referralError = serviceUnavailableError(await readPlatformControls(pool), 'referrals');
    if (referralError) throw referralError;
    const body = await readJson(req);
    const code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z0-9]{4,12}$/.test(code)) throw fail(400, 'INVALID_REFERRAL_CODE', 'Referral codes must contain 4 to 12 letters or numbers.');
    try {
      const result = await pool.query(
        'UPDATE teko_users SET invite_code = $2, updated_at = now() WHERE id = $1 RETURNING invite_code',
        [user.id, code],
      );
      return sendJson(res, 200, { inviteCode: result.rows[0].invite_code });
    } catch (error) {
      if (error.code === '23505') throw fail(409, 'REFERRAL_CODE_IN_USE', 'Choose another referral code.');
      throw error;
    }
  }
  if (route === '/v1/referrals/convert' && req.method === 'POST') {
    ensureAuth(user);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const referralError = serviceUnavailableError(await readPlatformControls(client), 'referrals');
      if (referralError) throw referralError;
      const referralProgram = (await readReferralConfig(client)).config;
      await client.query('SELECT id FROM teko_users WHERE id = $1 FOR UPDATE', [user.id]);
      const balance = await client.query(
        `SELECT COALESCE(SUM(coins_delta), 0)::int AS coins FROM teko_referral_transactions WHERE user_id = $1`,
        [user.id],
      );
      if (balance.rows[0].coins < referralProgram.conversionCoins) {
        throw fail(409, 'INSUFFICIENT_REFERRAL_COINS', `At least ${referralProgram.conversionCoins} Teko coins are required.`);
      }
      const transaction = {
        id: `referral-conversion-${randomUUID()}`,
        type: 'conversion',
        coinsDelta: -referralProgram.conversionCoins,
        xofDelta: referralProgram.conversionXof,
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
          }),
        ],
      );
      await enqueueTelegramMessage(
        client,
        'referral.conversion',
        `[TEKO] Conversion de parrainage\nCompte : ${user.id}\nMontant : ${referralProgram.conversionXof.toLocaleString('fr-FR')} F CFA\nCoins utilisés : ${referralProgram.conversionCoins}\nRéférence : ${transaction.id}`,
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
    if (!Number.isSafeInteger(amount) || amount < 1) throw fail(400, 'INVALID_AMOUNT', 'Enter a positive whole-number withdrawal amount.');
    if (phone.replace(/\D/g, '').length < 8) throw fail(400, 'INVALID_PHONE', 'Enter a valid mobile money number.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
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
        [id, user.id, -amount, JSON.stringify({ phone, amountXof: amount })],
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
    const data = { type, value, pct: type === 'percent' ? value : null, scope, productIds, shopId };
    try {
      const result = await pool.query(
        `INSERT INTO teko_seller_codes (id, shop_id, owner_id, code, status, data)
         VALUES ($1, $2, $3, $4, 'draft', $5::jsonb) RETURNING *`,
        [id, shopId, user.id, code, JSON.stringify(data)],
      );
      return sendJson(res, 201, { code: { ...data, id: result.rows[0].id, code, status: 'draft' } });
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
    const status = body.status === 'pending_review' ? 'pending_review' : 'draft';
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
      `DELETE FROM teko_seller_codes WHERE id = $1 AND owner_id = $2 AND status <> 'active' RETURNING id`,
      [sellerCodeMatch[1], user.id],
    );
    if (!result.rowCount) throw fail(409, 'SELLER_CODE_CANNOT_DELETE', 'Only inactive codes can be deleted.');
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
            SELECT 1 FROM teko_shops s WHERE s.id = c.shop_id AND s.status = 'published' AND s.data->>'kycStatus' = 'approved'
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
    const productId = String(body.productId || '').trim();
    const days = Number(body.days);
    const paymentOperator = String(body.paymentOperator || '').trim();
    const payerPhone = String(body.payerPhone || '').replace(/\D/g, '').slice(0, 15);
    const config = await readSellerAdsConfig(pool);
    const quotedPriceXof = body.quotedPriceXof ?? body.price;
    const plan = resolveSellerAdQuote(config.config, days, quotedPriceXof);
    const price = plan.priceXof;
    const hasPaymentDetails = Boolean(paymentOperator || payerPhone);
    if (hasPaymentDetails && (!['T-Money', 'Flooz'].includes(paymentOperator) || payerPhone.length < 8)) {
      throw fail(400, 'INVALID_AD_PAYMENT_DETAILS', 'Select a payment operator and enter the phone number used for the transfer.');
    }
    const product = await pool.query(
      `SELECT p.id, p.name AS product_name, p.shop_id, s.name AS shop_name, s.data AS shop_data
         FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
        WHERE p.id = $1 AND p.owner_id = $2 AND p.status = 'published'
          AND s.status = 'published' AND s.data->>'kycStatus' = 'approved'`,
      [productId, user.id],
    );
    if (!product.rowCount) throw fail(403, 'AD_NOT_AVAILABLE', 'A published product and approved shop are required.');
    const id = `ad-${randomUUID()}`;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO teko_ads (id, shop_id, owner_id, product_id, status, data)
         VALUES ($1, $2, $3, $4, 'pending_payment', $5::jsonb)
         RETURNING id, shop_id, owner_id, product_id, status, data, created_at`,
        [id, product.rows[0].shop_id, user.id, productId, JSON.stringify({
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
        body: `Demande de publicité pour « ${product.rows[0].product_name} » dans la boutique « ${product.rows[0].shop_name} ». Paiement manuel à vérifier avant traitement.`,
        entityType: 'ad',
        entityId: id,
        data: {
          ownerId: user.id,
          ownerName: user.full_name,
          shopId: product.rows[0].shop_id,
          shopName: product.rows[0].shop_name,
          productId,
          productName: product.rows[0].product_name,
          amountXof: price,
          durationDays: days,
          paymentMethod: paymentOperator,
          status: 'Paiement à vérifier avant validation',
        },
      });
      await client.query('COMMIT');
      return sendJson(res, 201, { ad: { ...result.rows[0].data, id: result.rows[0].id, shopId: result.rows[0].shop_id, ownerId: result.rows[0].owner_id, productId: result.rows[0].product_id, status: result.rows[0].status, createdAt: result.rows[0].created_at } });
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
            route: 'SellerAds',
            adId: activated.id,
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
      data: { type: 'seller_ad_activated', route: 'SellerAds', adId: activated.id, status: 'active' },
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
        `SELECT id, data FROM teko_shops WHERE owner_id = $1 AND ($2 = '' OR id = $2)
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
      kycApproved: shopResult.rows[0]?.data?.kycStatus === 'approved',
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
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw fail(400, 'INVALID_WITHDRAWAL_AMOUNT', 'Withdrawal amount must be a positive whole number of FCFA.');
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const shop = await client.query(
        "SELECT id, status, data FROM teko_shops WHERE id = $1 AND owner_id = $2 FOR UPDATE",
        [shopId, user.id],
      );
      if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      if (shop.rows[0].status === 'deleted' || shop.rows[0].data?.deletedAt) {
        throw fail(410, 'SHOP_DELETED', 'This shop is no longer available.');
      }
      if (shop.rows[0].data?.kycStatus !== 'approved') throw fail(403, 'KYC_REQUIRED', 'Approved seller verification is required before withdrawals.');
      const withdrawalError = serviceUnavailableError(
        await readPlatformControls(client),
        'sellerWithdrawals',
      );
      if (withdrawalError) throw withdrawalError;
      const account = await client.query(
        'SELECT id, operator_id, owner_name, phone, data FROM teko_withdrawal_accounts WHERE id = $1 AND owner_id = $2 AND shop_id = $3',
        [accountId, user.id, shopId],
      );
      if (!account.rowCount) throw fail(400, 'WITHDRAWAL_ACCOUNT_REQUIRED', 'Choose a saved withdrawal account for this shop.');
      const paymentSettings = await readPaymentConfig(client);
      const countryCode = String(account.rows[0].data?.countryCode || 'TG').toUpperCase();
      const { operator } = findUsablePaymentOperator(
        paymentSettings.config,
        countryCode,
        account.rows[0].operator_id,
        'withdrawal',
      );
      assertAmountLimits(amount, operator, 'withdrawal');
      const currentBalance = await client.query(
        `SELECT COALESCE(sum(amount_xof), 0)::numeric AS balance
           FROM teko_seller_balance_ledger WHERE seller_id = $1 AND shop_id = $2`,
        [user.id, shopId],
      );
      const available = Number(currentBalance.rows[0].balance);
      if (amount > available) throw fail(409, 'INSUFFICIENT_BALANCE', 'Withdrawal amount exceeds the available balance.');
      const feeAmount = Math.round(amount * paymentSettings.config.sellerWithdrawalFeePercent / 100);
      const payoutAmount = amount - feeAmount;
      const id = `withdrawal-${randomUUID()}`;
      await client.query(
        `INSERT INTO teko_withdrawals
           (id, owner_id, shop_id, account_id, amount, fee_amount, payout_amount, status, data,
            operator_id_snapshot, owner_name_snapshot, phone_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'requested', $8::jsonb, $9, $10, $11)`,
        [
          id, user.id, shopId, accountId, amount, feeAmount, payoutAmount,
          JSON.stringify({
            operatorId: account.rows[0].operator_id,
            countryCode,
            feePercent: paymentSettings.config.sellerWithdrawalFeePercent,
            paymentConfigVersion: paymentSettings.config.configurationVersion,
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
      return sendJson(res, 201, {
        withdrawal: {
          id, amount, feeAmount, feePercent: paymentSettings.config.sellerWithdrawalFeePercent,
          payoutAmount, countryCode, operatorId: account.rows[0].operator_id,
          status: 'requested', payoutMethod: 'manual',
        },
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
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
        `SELECT id, owner_id, shop_id, amount, status FROM teko_withdrawals WHERE id = $1 FOR UPDATE`,
        [adminWithdrawalMatch[1]],
      );
      if (!current.rowCount) throw fail(404, 'WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.');
      if (!['requested', 'processing'].includes(current.rows[0].status)) {
        throw fail(409, 'WITHDRAWAL_ALREADY_PROCESSED', 'This payout request has already been completed or rejected.');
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
    return sendJson(res, 200, { notifications: result.rows });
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
        `INSERT INTO teko_push_tokens (token, user_id, platform, enabled)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (token) DO UPDATE
           SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, enabled = true, updated_at = now()`,
        [token, user.id, platform],
      );
      return sendJson(res, 200, { ok: true });
    }
    await pool.query('DELETE FROM teko_push_tokens WHERE token = $1 AND user_id = $2', [token, user.id]);
    return sendJson(res, 200, { ok: true });
  }
  const notificationReadMatch = route.match(/^\/v1\/notifications\/([A-Za-z0-9_-]{1,100})\/read$/);
  if (notificationReadMatch && req.method === 'POST') {
    ensureAuth(user);
    await pool.query('UPDATE teko_notifications SET read_at = now() WHERE id = $1 AND user_id = $2', [notificationReadMatch[1], user.id]);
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
  if (
    req.method === 'GET'
    && String(req.headers.accept || '').includes('text/html')
    && !route.startsWith('/api/')
    && !route.startsWith('/v1/')
  ) {
    return adminPanelNotFound(res);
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
      if (req.adminActor) {
        await recordSecurityEvent(pool, req, {
          eventType: 'admin.action.failed',
          severity: status >= 500 ? 'high' : status === 403 || status === 401 ? 'medium' : 'low',
          actorUserId: req.adminActor.id,
          actorName: req.adminActor.full_name,
          data: { status, errorCode: String(error.code || 'API_ERROR').slice(0, 100) },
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
          technicalMessage: sanitizeDiagnosticText(error.message || 'Request failed.', 1200),
          errorStack: sanitizeDiagnosticText(error.stack || '', 1600),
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
        await recordSecurityEvent(pool, req, {
          eventType: 'request.access_denied',
          severity: 'medium',
          actorUserId: req.adminActor?.id || null,
          actorName: req.adminActor?.full_name || null,
          data: { status, errorCode: String(error.code || 'ACCESS_DENIED').slice(0, 100) },
        }).catch(() => {});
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
        message: status >= 500 ? 'The request could not be completed.' : error.message,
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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`TEKO API listening on port ${PORT}`);
});

async function shutdown() {
  clearInterval(kycCleanupInterval);
  clearInterval(mediaCleanupInterval);
  clearInterval(telegramDispatchInterval);
  server.close(() => {});
  await pool.end().catch(() => {});
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
