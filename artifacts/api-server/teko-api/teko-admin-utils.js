const { randomUUID } = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const { getClientContext } = require('./teko-security');
const { enqueueTelegramMessage, formatAdminAuditMessage, formatAdminNotification } = require('./teko-telegram');
const auditContextStorage = new AsyncLocalStorage();

function runWithAdminAuditContext(req, callback) {
  return auditContextStorage.run({
    request: getClientContext(req),
    actor: null,
    recorded: false,
    route: null,
  }, callback);
}

function setAdminRequestRoute(route) {
  const context = auditContextStorage.getStore();
  if (context) context.route = String(route || '').slice(0, 240);
}

function getAdminRequestRoute() {
  const context = auditContextStorage.getStore();
  return {
    path: context?.route || context?.request?.path || '',
    method: context?.request?.method || '',
  };
}

function setAdminAuditActor(user) {
  const context = auditContextStorage.getStore();
  if (!context || !user || user.session_scope !== 'admin') return;
  context.actor = {
    id: user.id,
    name: String(user.full_name || user.name || '').slice(0, 160),
    role: String(user.admin_role || '').slice(0, 40),
  };
}

function hasAdminAuditRecord() {
  return auditContextStorage.getStore()?.recorded === true;
}

function adminListOptions(url) {
  const requestedPage = Number.parseInt(url.searchParams.get('page') || '1', 10);
  const requestedSize = Number.parseInt(url.searchParams.get('pageSize') || '25', 10);
  return {
    page: Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1,
    pageSize: Number.isFinite(requestedSize) ? Math.min(100, Math.max(10, requestedSize)) : 25,
    search: String(url.searchParams.get('search') || '').trim().slice(0, 120),
    status: String(url.searchParams.get('status') || '').trim().slice(0, 80),
    role: String(url.searchParams.get('role') || '').trim().slice(0, 40),
    paymentStatus: String(url.searchParams.get('paymentStatus') || '').trim().slice(0, 40),
    readStatus: String(url.searchParams.get('readStatus') || '').trim().slice(0, 20),
  };
}

function pagedResponse(rows, total, { page, pageSize }) {
  return {
    items: rows,
    page,
    pageSize,
    total: Number(total) || 0,
    totalPages: Math.ceil((Number(total) || 0) / pageSize),
  };
}

async function writeAdminAudit(client, actorUserId, eventType, entityType, entityId, data = {}) {
  const context = auditContextStorage.getStore();
  const request = context?.request || {};
  const actor = context?.actor || {};
  const auditId = randomUUID();
  await client.query(
    `INSERT INTO teko_audit_events
       (id, actor_user_id, actor_name_snapshot, ip_address, city, country, user_agent,
        event_type, entity_type, entity_id, data)
     VALUES ($1, $2, COALESCE($3, (SELECT full_name FROM teko_users WHERE id = $2)),
             $4, $5, $6, $7, $8, $9, $10, $11::jsonb)`,
    [
       auditId,
      actorUserId,
      actor.name || null,
      request.ipAddress || null,
      request.city || null,
      request.country || null,
      request.userAgent || null,
      eventType,
      entityType,
      String(entityId || ''),
      JSON.stringify(data),
    ],
  );
  if (eventType !== 'admin_session_created') {
    await enqueueTelegramMessage(
      client,
      'admin.action',
      formatAdminAuditMessage({
        eventType, entityType, entityId, data,
        actorName: actor.name || 'Administration',
        request,
      }),
      `admin-audit:${auditId}`,
    );
  }
  if (context) context.recorded = true;
}

async function createAdminNotification(client, { category, title, body, entityType, entityId, data = {}, telegram = true }) {
  const notificationId = randomUUID();
  await client.query(
    `INSERT INTO teko_admin_notifications
       (id, category, title, body, entity_type, entity_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [notificationId, String(category), String(title), String(body || ''), entityType || null, entityId || null, JSON.stringify(data)],
  );
  if (telegram) {
    await enqueueTelegramMessage(
      client,
      `admin_notification.${category}`,
      formatAdminNotification({ category, title, entityType, entityId, data }),
      `admin-notification:${notificationId}`,
    );
  }
}

module.exports = {
  adminListOptions,
  createAdminNotification,
  getAdminRequestRoute,
  hasAdminAuditRecord,
  pagedResponse,
  runWithAdminAuditContext,
  setAdminAuditActor,
  setAdminRequestRoute,
  writeAdminAudit,
};
