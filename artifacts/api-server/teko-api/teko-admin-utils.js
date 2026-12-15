const { randomUUID } = require('node:crypto');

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
  await client.query(
    `INSERT INTO teko_audit_events (id, actor_user_id, event_type, entity_type, entity_id, data)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [randomUUID(), actorUserId, eventType, entityType, String(entityId || ''), JSON.stringify(data)],
  );
}

async function createAdminNotification(client, { category, title, body, entityType, entityId, data = {} }) {
  await client.query(
    `INSERT INTO teko_admin_notifications
       (id, category, title, body, entity_type, entity_id, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [randomUUID(), String(category), String(title), String(body || ''), entityType || null, entityId || null, JSON.stringify(data)],
  );
}

module.exports = { adminListOptions, createAdminNotification, pagedResponse, writeAdminAudit };
