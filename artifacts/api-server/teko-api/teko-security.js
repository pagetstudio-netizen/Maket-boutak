'use strict';

const net = require('node:net');
const { randomUUID } = require('node:crypto');
const {
  enqueueTelegramMessage,
  formatSecurityAlert,
  sendDirectSecurityAlert,
} = require('./teko-telegram');
const { getConfiguredAdminPanel } = require('./teko-admin-panel');

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const FIVE_MINUTE_DEDUPE_EVENTS = new Set([
  'admin.login.failed',
  'auth.rate_limited',
  'fraud.high_risk_login',
  'fraud.high_risk_transaction',
  'fraud.mass_registration',
  'fraud.repeated_auth_attempts',
  'fraud.shared_device',
  'ip.blocked_request',
  'request.origin_denied',
  'system.api_error',
  'system.client_error',
  'user.login.failed',
  'user.registration.failed',
  'user.auth.failed',
]);

function redactEmailValues(value, key = '') {
  if (/email/i.test(key) && typeof value === 'string') return '[EMAIL REDACTED]';
  if (typeof value === 'string') return value.replace(EMAIL_PATTERN, '[EMAIL REDACTED]');
  if (Array.isArray(value)) return value.map((item) => redactEmailValues(item));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([entryKey, entryValue]) => [
      entryKey,
      redactEmailValues(entryValue, entryKey),
    ]),
  );
}

function sanitizeSecurityEventData(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return redactEmailValues(value);
}

function shouldReportAccessDenied(status, errorCode) {
  return !(status === 401 && errorCode === 'AUTH_REQUIRED');
}

function redactAdminPath(value, panel = getConfiguredAdminPanel()) {
  const pathname = String(value || '/').slice(0, 200);
  const basePath = String(panel?.basePath || '').replace(/\/+$/, '');
  if (!basePath || basePath === '/') return pathname;
  if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) return pathname;
  return `/[admin-panel]${pathname.slice(basePath.length)}`.slice(0, 200);
}

function normalizeIp(value) {
  let address = String(value || '').trim();
  if (address.startsWith('[') && address.endsWith(']')) address = address.slice(1, -1);
  if (address.toLowerCase().startsWith('::ffff:')) {
    const mappedIpv4 = address.slice(7);
    if (net.isIPv4(mappedIpv4)) return mappedIpv4;
  }
  const version = net.isIP(address);
  if (!version) return null;
  if (version === 4) return address;
  try {
    return new URL(`http://[${address}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
}

function trustedProxyAddresses() {
  const configured = String(process.env.TRUSTED_PROXY_IPS || '127.0.0.1,::1,::ffff:127.0.0.1')
    .split(',')
    .map(normalizeIp)
    .filter(Boolean);
  return new Set(configured);
}

function getClientContext(req) {
  const trusted = trustedProxyAddresses();
  const peerIp = normalizeIp(req.socket?.remoteAddress);
  let ipAddress = peerIp;
  const peerIsTrusted = Boolean(peerIp && trusted.has(peerIp));
  if (peerIsTrusted) {
    const forwarded = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map(normalizeIp)
      .filter(Boolean);
    let currentHop = peerIp;
    for (let index = forwarded.length - 1; index >= 0; index -= 1) {
      if (!trusted.has(currentHop)) break;
      currentHop = forwarded[index];
      ipAddress = currentHop;
    }
  }

  const trustedHeader = (name, maxLength = 100) => {
    if (!peerIsTrusted) return null;
    const value = String(req.headers[name] || '').trim().replace(/[\u0000-\u001f\u007f]/g, '');
    return value ? value.slice(0, maxLength) : null;
  };
  let path = '/';
  try {
    path = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    // Keep a safe, query-free path when the request URL is malformed.
  }
  path = redactAdminPath(path);
  return {
    ipAddress,
    city: trustedHeader('x-geo-city') || trustedHeader('cf-ipcity'),
    country: trustedHeader('x-geo-country') || trustedHeader('cf-ipcountry', 8),
    method: String(req.method || 'UNKNOWN').slice(0, 12),
    path,
    userAgent: String(req.headers['user-agent'] || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 500) || null,
  };
}

function isTogoRequest(req) {
  const peerIp = normalizeIp(req.socket?.remoteAddress);
  if (!peerIp || !trustedProxyAddresses().has(peerIp)) return false;
  return String(req.headers['cf-ipcountry'] || '').trim().toUpperCase() === 'TG';
}

async function recordSecurityEvent(pool, req, {
  eventType,
  severity = 'info',
  actorUserId = null,
  actorName = null,
  targetUserId = null,
  data = {},
  dedupeKey = null,
  skipTelegram = false,
  directTelegram = false,
  returnDetails = false,
} = {}) {
  const context = getClientContext(req);
  const normalizedSeverity = ['info', 'low', 'medium', 'high', 'critical'].includes(severity) ? severity : 'info';
  const normalizedEventType = String(eventType || 'unknown').slice(0, 100);
  const deduplicateWindow = normalizedEventType === 'request.access_denied'
    ? '1 day'
    : FIVE_MINUTE_DEDUPE_EVENTS.has(normalizedEventType)
      ? '5 minutes'
      : null;
  const eventId = `security-${randomUUID()}`;
  const normalizedDedupeKey = dedupeKey ? String(dedupeKey).slice(0, 300) : null;
  const eventData = sanitizeSecurityEventData(data);
  if (normalizedDedupeKey) eventData.dedupeKey = redactEmailValues(normalizedDedupeKey);
  const inserted = await pool.query(
    `INSERT INTO teko_security_events
       (id, event_type, severity, actor_user_id, actor_name, target_user_id,
        ip_address, city, country, method, path, user_agent, data)
     SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb
         WHERE $14::interval IS NULL
         OR NOT EXISTS (
           SELECT 1 FROM teko_security_events recent
            WHERE recent.event_type = $2 AND recent.ip_address IS NOT DISTINCT FROM $7
                AND recent.occurred_at > now() - $14::interval
                AND ($15::text IS NULL OR recent.data->>'dedupeKey' = $15)
          )
     RETURNING id, occurred_at`,
    [
      eventId,
      normalizedEventType,
      normalizedSeverity,
      actorUserId,
      actorName ? String(actorName).slice(0, 160) : null,
      targetUserId,
      context.ipAddress,
      context.city,
      context.country,
      context.method,
      context.path,
      context.userAgent,
      JSON.stringify(eventData),
      deduplicateWindow,
      normalizedDedupeKey,
    ],
  );
  const duplicateAuditEvents = new Set([
    'admin.login.success',
    'admin.ip_blocked',
    'admin.ip_unblocked',
    'admin.seller_balance_adjusted',
    'admin.withdrawal_account_added',
    'admin.withdrawal_account_updated',
  ]);
  if (
    inserted.rowCount
    && (
      directTelegram
      || normalizedSeverity !== 'low'
      || normalizedEventType === 'admin.action.failed'
    )
    && (directTelegram || !duplicateAuditEvents.has(normalizedEventType))
    && !skipTelegram
  ) {
    const alert = {
      eventType: normalizedEventType,
      severity: normalizedSeverity,
      actorName,
      data: eventData,
      context,
      occurredAt: inserted.rows?.[0]?.occurred_at || new Date(),
    };
    if (directTelegram) {
      void deliverSecurityAlert(pool, req, alert, `security-event:${eventId}`).catch(() => {});
    } else {
      await enqueueTelegramMessage(
        pool,
        'security.alert',
        formatSecurityAlert(alert),
        `security-event:${eventId}`,
      );
    }
  }
  if (returnDetails) {
    return inserted.rowCount
      ? {
        id: inserted.rows?.[0]?.id || eventId,
        occurredAt: inserted.rows?.[0]?.occurred_at || new Date(),
      }
      : null;
  }
  return Boolean(inserted.rowCount);
}

async function deliverSecurityAlert(pool, req, alert, dedupeKey = `security-direct:${randomUUID()}`) {
  const message = {
    ...alert,
    context: alert.context || getClientContext(req),
    occurredAt: alert.occurredAt || new Date(),
  };
  let sent = false;
  try {
    sent = await sendDirectSecurityAlert(message);
  } catch {
    sent = false;
  }
  if (!sent) {
    await enqueueTelegramMessage(
      pool,
      'security.alert',
      formatSecurityAlert(message),
      dedupeKey,
    );
  }
  return sent;
}

async function findActiveIpBlock(pool, ipAddress) {
  if (!ipAddress) return null;
  const result = await pool.query(
    `SELECT id, ip_address, reason, created_at
       FROM teko_admin_ip_blocks
      WHERE ip_address = $1 AND unblocked_at IS NULL
      LIMIT 1`,
    [ipAddress],
  );
  return result.rows[0] || null;
}

module.exports = {
  findActiveIpBlock,
  deliverSecurityAlert,
  getClientContext,
  isTogoRequest,
  normalizeIp,
  redactAdminPath,
  recordSecurityEvent,
  sanitizeSecurityEventData,
  shouldReportAccessDenied,
};
