'use strict';

const { randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const net = require('node:net');
const { persistPlatformControls, readPlatformControls } = require('./teko-platform-controls');
const { sanitizeDiagnosticText } = require('./teko-diagnostics');

const TELEGRAM_API = 'https://api.telegram.org';
const TELEGRAM_WEBHOOK_PATH = '/v1/telegram/webhook';
const TELEGRAM_COMMANDS = [
  { command: 'help', description: 'Afficher les commandes TEKO' },
  { command: 'stats', description: 'Afficher les statistiques globales' },
  { command: 'withdrawals', description: 'Consulter ou suspendre les retraits' },
  { command: 'ip_block', description: 'Demander le blocage d’une adresse IP' },
  { command: 'ip_unblock', description: 'Demander le déblocage d’une adresse IP' },
  { command: 'confirm', description: 'Confirmer une action en attente' },
  { command: 'cancel', description: 'Annuler une action en attente' },
];
let lastTelegramMaintenanceAt = 0;

function getTelegramConfig() {
  return {
    token: String(process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: String(process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim(),
    webhookSecret: String(process.env.TELEGRAM_WEBHOOK_SECRET || '').trim(),
    webhookUrl: String(process.env.TELEGRAM_WEBHOOK_URL || '').trim(),
  };
}

function hasTelegramDeliveryConfig() {
  const { token, chatId } = getTelegramConfig();
  return Boolean(token && chatId);
}

function safeText(value, max = 350) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function safeMessage(value) {
  return String(value ?? '')
    .replace(/\r/g, '')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .slice(0, 4000);
}

function formatMoney(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `${new Intl.NumberFormat('fr-FR').format(amount)} F CFA` : '—';
}

function formatSecurityTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Lome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

function auditActionLabel(eventType) {
  const labels = {
    seller_balance_adjusted: 'Solde vendeur modifié',
    security_ip_blocked: 'Adresse IP bloquée',
    security_ip_unblocked: 'Adresse IP débloquée',
    withdrawal_account_added: 'Compte de retrait ajouté',
    withdrawal_account_updated: 'Compte de retrait modifié',
    withdrawal_status_updated: 'Demande de retrait mise à jour',
    order_payment_reviewed: 'Paiement de commande vérifié',
    order_refund_confirmed: 'Remboursement confirmé',
    admin_session_created: 'Connexion administrateur',
    admin_session_revoked: 'Déconnexion administrateur',
    telegram_withdrawals_enabled: 'Retraits réactivés',
    telegram_withdrawals_disabled: 'Retraits suspendus',
    telegram_ip_blocked: 'Adresse IP bloquée depuis Telegram',
    telegram_ip_unblocked: 'Adresse IP débloquée depuis Telegram',
  };
  return labels[eventType] || `Action administrateur : ${safeText(eventType, 100)}`;
}

function formatAdminAuditMessage({ eventType, entityType, entityId, data = {}, actorName, request = {} }) {
  const lines = [
    `[TEKO] ${auditActionLabel(eventType)}`,
    `Administrateur : ${safeText(actorName || 'Administration')}`,
  ];
  const location = [request.city, request.country].filter(Boolean).map((part) => safeText(part, 80)).join(', ');
  const ip = safeText(request.ipAddress, 80);

  if (eventType === 'seller_balance_adjusted') {
    lines.push(
      `Vendeur : ${safeText(data.sellerName || data.sellerId || entityId)}`,
      `Montant : ${formatMoney(data.amountXof)}`,
      `Solde : ${formatMoney(data.balanceBeforeXof)} → ${formatMoney(data.balanceAfterXof)}`,
      `Motif : ${safeText(data.reason, 300) || '—'}`,
    );
  } else if (eventType === 'security_ip_blocked' || eventType === 'security_ip_unblocked') {
    lines.push(`Adresse IP : ${safeText(data.ipAddress, 80)}`, `Motif : ${safeText(data.reason, 300) || '—'}`);
  } else if (eventType.startsWith('withdrawal_account_')) {
    lines.push(
      `Vendeur : ${safeText(data.ownerName || data.ownerId)}`,
      `Opérateur : ${safeText(data.operatorId)}`,
      `Numéro : ${safeText(data.maskedPhone || data.maskedOldPhone || 'masqué')}`,
      `Motif : ${safeText(data.reason, 300) || '—'}`,
    );
  } else if (eventType === 'withdrawal_status_updated') {
    lines.push(
      `Retrait : ${safeText(entityId, 120)}`,
      `État : ${safeText(data.status, 80)}`,
      `Référence opérateur : ${safeText(data.transferReference, 160) || '—'}`,
      `Motif : ${safeText(data.note, 300) || '—'}`,
    );
  } else if (eventType === 'telegram_withdrawals_enabled' || eventType === 'telegram_withdrawals_disabled') {
    lines.push(
      `Retraits : ${data.enabled ? 'ACTIVÉS' : 'SUSPENDUS'}`,
      `Motif : ${safeText(data.reason, 300) || '—'}`,
      `Administrateur Telegram : ${safeText(data.telegramUserId, 50) || '—'}`,
    );
  } else if (eventType === 'order_payment_reviewed' || eventType === 'order_refund_confirmed') {
    lines.push(
      `Commande : ${safeText(data.orderReference || entityId, 120)}`,
      `Référence paiement : ${safeText(data.paymentReference, 120) || '—'}`,
      `Référence remboursement : ${safeText(data.refundReference, 120) || '—'}`,
      `Montant : ${data.amountXof == null ? '—' : formatMoney(data.amountXof)}`,
      `Référence opérateur : ${safeText(data.providerReference, 160) || '—'}`,
      `Motif : ${safeText(data.note, 300) || '—'}`,
    );
  } else {
    lines.push(`Action : ${safeText(eventType, 100)}`, `Cible : ${safeText(`${entityType || ''} ${entityId || ''}`, 180)}`);
    if (data.status) lines.push(`État : ${safeText(data.status, 100)}`);
    if (data.note || data.reason) lines.push(`Motif : ${safeText(data.note || data.reason, 300)}`);
    if (data.ipAddress) lines.push(`Adresse IP : ${safeText(data.ipAddress, 80)}`);
    if (data.amountXof != null) lines.push(`Montant : ${formatMoney(data.amountXof)}`);
  }

  if (ip) lines.push(`IP administrateur : ${ip}${location ? ` · ${location}` : ''}`);
  else if (request.source === 'telegram') lines.push('Source : Telegram');
  return lines.join('\n').slice(0, 4000);
}

function formatAdminNotification({ category, title, entityType, entityId, data = {} }) {
  const allowedFields = [
    'orderReference', 'transactionReference', 'paymentReference', 'refundReference',
    'amountXof', 'payoutXof', 'role', 'documentType', 'shopId', 'providerReference',
    'ownerName', 'userName', 'userId', 'ownerId', 'buyerId', 'status', 'reporterId', 'paymentMethod',
    'productId', 'productName', 'shopName', 'durationDays',
  ];
  const labels = {
    orderReference: 'Commande',
    transactionReference: 'Transaction',
    paymentReference: 'Référence paiement',
    refundReference: 'Référence remboursement',
    amountXof: 'Montant',
    payoutXof: 'Montant à verser',
    role: 'Rôle',
    documentType: 'Type de document',
    shopId: 'ID boutique',
    providerReference: 'Référence opérateur',
    ownerName: 'Vendeur',
    userName: 'Utilisateur',
    userId: 'ID compte',
    ownerId: 'ID vendeur',
    buyerId: 'ID acheteur',
    status: 'Statut',
    reporterId: 'ID déclarant',
    paymentMethod: 'Mode de paiement',
    productId: 'ID produit',
    productName: 'Produit',
    shopName: 'Boutique',
    durationDays: 'Durée',
  };
  const lines = [`[TEKO] ${safeText(title, 180)}`, `Catégorie : ${safeText(category, 50)}`];
  if (entityType || entityId) lines.push(`Référence : ${safeText(`${entityType || ''} ${entityId || ''}`, 180)}`);
  for (const key of allowedFields) {
    if (data[key] === undefined || data[key] === null || data[key] === '') continue;
    const value = key.toLowerCase().includes('amount') || key.toLowerCase().includes('xof')
      ? formatMoney(data[key])
      : safeText(data[key], 180);
    lines.push(`${labels[key] || key} : ${key === 'durationDays' ? `${value} jours` : value}`);
  }
  return lines.join('\n').slice(0, 4000);
}

function formatSecurityAlert({ eventType, severity, actorName, data = {}, context = {}, occurredAt = new Date() }) {
  const labels = {
    'user.login.success': '✅ Connexion utilisateur réussie',
    'user.login.failed': '❌ Échec de connexion utilisateur',
    'user.registration.success': '✅ 📝 Inscription réussie',
    'user.registration.failed': '❌ 📝 Échec d’inscription',
    'user.auth.failed': '❌ 🔐 Échec d’authentification Google',
    'admin.login.success': 'Connexion administrateur',
    'admin.login.failed': 'Tentative de connexion administrateur refusée',
    'admin.action.failed': 'Action administrateur refusée',
    'system.api_error': 'Erreur importante de l’API',
    'system.client_error': 'Erreur signalée par l’application',
    'auth.rate_limited': 'Limitation de tentatives de connexion',
    'ip.blocked_request': 'Requête provenant d’une IP bloquée',
    'request.access_denied': 'Accès API refusé',
    'request.origin_denied': 'Origine web refusée',
    'telegram.command.unauthorized': 'Commande Telegram refusée',
  };
  const authFailureLabels = {
    login: '❌ Échec de connexion utilisateur (erreur serveur)',
    registration: '❌ 📝 Échec d’inscription (erreur serveur)',
    google: '❌ 🔐 Échec d’authentification Google (erreur serveur)',
  };
  const alertTitle = eventType === 'system.api_error' && data.category === 'authentication'
    ? authFailureLabels[data.authAction] || '❌ Échec d’authentification (erreur serveur)'
    : labels[eventType] || safeText(eventType, 100);
  const lines = [
    `[TEKO · SÉCURITÉ · ${safeText(severity, 20).toUpperCase()}]`,
    alertTitle,
    `Date/heure de l’événement : ${formatSecurityTimestamp(occurredAt)} (heure du Togo, UTC+00:00)`,
  ];
  if (actorName) lines.push(`Compte : ${safeText(actorName, 160)}`);
  if (data.role) lines.push(`Rôle : ${safeText(data.role, 40)}`);
  if (data.provider) lines.push(`Authentification : ${safeText(data.provider, 40)}`);
  if (data.errorCode) lines.push(`Code : ${safeText(data.errorCode, 100)}`);
  if (data.status) lines.push(`Statut : ${safeText(data.status, 20)}`);
  if (data.category) lines.push(`Catégorie : ${safeText(data.category, 60)}`);
  if (data.failedMethod || data.failedPath) {
    lines.push(`Action échouée : ${safeText(data.failedMethod || 'API', 12)} ${safeText(data.failedPath || '', 180)}`);
  }
  if (data.errorName) lines.push(`Type : ${safeText(data.errorName, 100)}`);
  if (data.technicalMessage) {
    lines.push(`Détail technique : ${sanitizeDiagnosticText(data.technicalMessage, 1200)}`);
  }
  if (data.appVersion || data.appBuild || data.platform) {
    lines.push(`Application : ${safeText(data.platform || '—', 20)} · ${safeText(data.appVersion || 'version inconnue', 40)} · build ${safeText(data.appBuild || '—', 40)}`);
  }
  if (data.incidentId) lines.push(`Incident : ${safeText(data.incidentId, 80)}`);
  const trace = data.errorStack || data.clientStack;
  if (trace) lines.push(`Trace technique :\n${sanitizeDiagnosticText(trace, 1600)}`);
  if (context.ipAddress) lines.push(`IP : ${safeText(context.ipAddress, 80)}`);
  const location = [context.city, context.country].filter(Boolean).map((part) => safeText(part, 80)).join(', ');
  if (location) lines.push(`Lieu estimé via IP : ${location}`);
  if (data.locationLabel) {
    lines.push(`Ville/région déclarée par l’appareil (non vérifiée) : ${safeText(data.locationLabel, 180)}`);
  }
  if (context.path) lines.push(`Route : ${safeText(context.method || 'API', 12)} ${safeText(context.path, 180)}`);
  return lines.join('\n').slice(0, 4000);
}

async function enqueueTelegramMessage(client, eventType, message, dedupeKey = null) {
  if (!hasTelegramDeliveryConfig()) return false;
  const result = await client.query(
    `INSERT INTO teko_telegram_outbox (id, dedupe_key, event_type, message)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (dedupe_key) DO NOTHING
     RETURNING id`,
    [`telegram-${randomUUID()}`, dedupeKey, safeText(eventType, 100) || 'event', safeMessage(message)],
  );
  return Boolean(result?.rowCount);
}

async function telegramApi(method, payload) {
  const { token } = getTelegramConfig();
  if (!token) throw Object.assign(new Error('Telegram is not configured.'), { code: 'TELEGRAM_NOT_CONFIGURED' });
  const response = await fetch(`${TELEGRAM_API}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    const retryAfter = Number(result?.parameters?.retry_after) || null;
    throw Object.assign(new Error('Telegram Bot API request failed.'), {
      code: `TELEGRAM_HTTP_${response.status}`,
      httpStatus: response.status,
      retryAfter,
    });
  }
  return result.result;
}

async function sendDirectSecurityAlert({ eventType = 'system.api_error', severity = 'high', actorName, data = {}, context = {} } = {}) {
  if (!hasTelegramDeliveryConfig()) return false;
  const { chatId } = getTelegramConfig();
  await telegramApi('sendMessage', {
    chat_id: chatId,
    text: formatSecurityAlert({ eventType, severity, actorName, data, context }),
    disable_web_page_preview: true,
  });
  return true;
}

async function dispatchTelegramOutbox(pool) {
  if (!hasTelegramDeliveryConfig()) return { sent: 0, pending: false };
  if (Date.now() - lastTelegramMaintenanceAt > 60 * 60_000) {
    lastTelegramMaintenanceAt = Date.now();
    await pool.query(`DELETE FROM teko_telegram_pending_actions WHERE expires_at < now() - interval '1 day'`);
    await pool.query(`DELETE FROM teko_telegram_updates WHERE processed_at < now() - interval '30 days'`);
    await pool.query(`DELETE FROM teko_telegram_outbox WHERE sent_at < now() - interval '90 days'`);
  }
  const client = await pool.connect();
  let item;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT id, event_type, message, attempts
         FROM teko_telegram_outbox
        WHERE sent_at IS NULL AND next_attempt_at <= now()
          AND (locked_until IS NULL OR locked_until < now())
        ORDER BY created_at
        LIMIT 1
        FOR UPDATE SKIP LOCKED`,
    );
    if (!result.rowCount) {
      await client.query('COMMIT');
      return { sent: 0, pending: false };
    }
    item = result.rows[0];
    await client.query(
      `UPDATE teko_telegram_outbox
          SET attempts = attempts + 1, last_attempt_at = now(), locked_until = now() + interval '1 minute'
        WHERE id = $1`,
      [item.id],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  const { chatId } = getTelegramConfig();
  try {
    const message = await telegramApi('sendMessage', {
      chat_id: chatId,
      text: item.message,
      disable_web_page_preview: true,
    });
    await pool.query(
      `UPDATE teko_telegram_outbox
          SET sent_at = now(), telegram_message_id = $2, locked_until = NULL, last_error = NULL
        WHERE id = $1`,
      [item.id, String(message.message_id)],
    );
    return { sent: 1, pending: true };
  } catch (error) {
    const backoffSeconds = Number(error.retryAfter) || Math.min(3600, 15 * (2 ** Math.min(Number(item.attempts) || 0, 8)));
    await pool.query(
      `UPDATE teko_telegram_outbox
          SET next_attempt_at = now() + ($2::int * interval '1 second'),
              locked_until = NULL, last_error = $3
        WHERE id = $1`,
      [item.id, backoffSeconds, safeText(error.code || 'TELEGRAM_DELIVERY_FAILED', 100)],
    );
    return { sent: 0, pending: true, error: safeText(error.code || 'TELEGRAM_DELIVERY_FAILED', 100) };
  }
}

function normalizeIp(value) {
  let address = String(value || '').trim();
  if (address.startsWith('[') && address.endsWith(']')) address = address.slice(1, -1);
  if (address.toLowerCase().startsWith('::ffff:')) address = address.slice(7);
  const version = net.isIP(address);
  if (!version) return null;
  if (version === 4) return address;
  try {
    return new URL(`http://[${address}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
}

function telegramActor(from) {
  const name = [from.first_name, from.last_name].map((part) => safeText(part, 80)).filter(Boolean).join(' ') || 'Administrateur Telegram';
  const username = safeText(from.username, 80);
  return username ? `${name} (@${username}; ID ${from.id})` : `${name} (ID ${from.id})`;
}

function compareSecret(expected, actual) {
  const left = Buffer.from(String(expected || ''), 'utf8');
  const right = Buffer.from(String(actual || ''), 'utf8');
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

function commandParts(text) {
  const [commandToken = '', ...args] = String(text || '').trim().split(/\s+/);
  const command = commandToken.replace(/^\/+/, '').split('@')[0].toLowerCase();
  return { command, args };
}

async function getWithdrawalsEnabled(client) {
  const result = await client.query(
    `SELECT setting_value FROM teko_runtime_settings WHERE setting_key = 'withdrawals_enabled'`,
  );
  return result.rowCount ? result.rows[0].setting_value !== false : true;
}

async function recordTelegramSecurityEvent(client, {
  eventType, severity = 'info', actorName, chatId, telegramUserId, data = {},
}) {
  await client.query(
    `INSERT INTO teko_security_events
      (id, event_type, severity, actor_name, ip_address, city, country, method, path, user_agent, data)
     VALUES ($1, $2, $3, $4, NULL, NULL, NULL, 'TELEGRAM', $5, 'Telegram Bot API', $6::jsonb)`,
    [
      `security-${randomUUID()}`, eventType, severity, safeText(actorName, 160),
      TELEGRAM_WEBHOOK_PATH,
      JSON.stringify({ ...data, telegramChatId: String(chatId), telegramUserId: String(telegramUserId) }),
    ],
  );
}

async function writeTelegramActionAudit(client, {
  eventType, entityType, entityId, actorName, chatId, telegramUserId, data,
}) {
  const auditId = `audit-${randomUUID()}`;
  const safeData = { ...data, source: 'telegram', telegramChatId: String(chatId), telegramUserId: String(telegramUserId) };
  await client.query(
    `INSERT INTO teko_audit_events
      (id, actor_user_id, actor_name_snapshot, ip_address, city, country, user_agent, event_type, entity_type, entity_id, data)
     VALUES ($1, NULL, $2, NULL, NULL, NULL, 'Telegram Bot API', $3, $4, $5, $6::jsonb)`,
    [auditId, safeText(actorName, 160), eventType, entityType, String(entityId), JSON.stringify(safeData)],
  );
  await recordTelegramSecurityEvent(client, {
    eventType, severity: 'high', actorName, chatId, telegramUserId, data: safeData,
  });
  const request = { source: 'telegram' };
  const message = formatAdminAuditMessage({ eventType, entityType, entityId, data: safeData, actorName, request });
  await enqueueTelegramMessage(client, eventType, message, `telegram-action:${auditId}`);
}

async function queueTelegramReply(client, updateId, text) {
  await enqueueTelegramMessage(client, 'telegram.command.reply', safeText(text, 4000), `telegram-update:${updateId}`);
}

async function telegramStats(pool) {
  const result = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM teko_users WHERE role <> 'Admin') AS users_total,
       (SELECT count(*)::int FROM teko_users WHERE role <> 'Admin' AND created_at >= date_trunc('day', now())) AS users_today,
       (SELECT count(*)::int FROM teko_shops) AS shops_total,
       (SELECT count(*)::int FROM teko_products) AS products_total,
       (SELECT count(*)::int FROM teko_orders) AS orders_total,
       (SELECT count(*)::int FROM teko_orders WHERE created_at >= date_trunc('day', now())) AS orders_today,
       (SELECT COALESCE(sum(total), 0)::numeric FROM teko_orders WHERE payment_status = 'paid' AND created_at >= date_trunc('day', now())) AS paid_today_xof,
       (SELECT count(*)::int FROM teko_orders WHERE payment_status = 'pending') AS payments_pending,
       (SELECT count(*)::int FROM teko_withdrawals WHERE status IN ('requested', 'processing')) AS withdrawals_pending,
       (SELECT COALESCE(sum(amount), 0)::numeric FROM teko_withdrawals WHERE status IN ('requested', 'processing')) AS withdrawals_pending_xof,
       (SELECT count(*)::int FROM teko_admin_ip_blocks WHERE unblocked_at IS NULL) AS blocked_ips`,
  );
  const row = result.rows[0];
  const withdrawalsEnabled = await getWithdrawalsEnabled(pool);
  return [
    '[TEKO] Statistiques globales',
    `Comptes : ${row.users_total} · nouveaux aujourd’hui : ${row.users_today}`,
    `Boutiques : ${row.shops_total} · produits : ${row.products_total}`,
    `Commandes : ${row.orders_total} · aujourd’hui : ${row.orders_today}`,
    `Paiements confirmés aujourd’hui : ${formatMoney(row.paid_today_xof)}`,
    `Paiements en attente : ${row.payments_pending}`,
    `Retraits en attente : ${row.withdrawals_pending} · ${formatMoney(row.withdrawals_pending_xof)}`,
    `Retraits : ${withdrawalsEnabled ? 'ACTIVÉS' : 'SUSPENDUS'} · IP bloquées : ${row.blocked_ips}`,
  ].join('\n');
}

async function telegramGroupAdmin(chatId, userId) {
  const result = await telegramApi('getChatMember', { chat_id: chatId, user_id: Number(userId) });
  return ['creator', 'administrator'].includes(String(result.status));
}

async function queuePendingAction(pool, { action, payload, chatId, telegramUserId, actorName, updateId }) {
  const token = randomBytes(4).toString('hex').toUpperCase();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO teko_telegram_pending_actions
        (token, chat_id, telegram_user_id, actor_name, action, payload, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, now() + interval '5 minutes')`,
      [token, String(chatId), String(telegramUserId), actorName, action, JSON.stringify(payload)],
    );
    await recordTelegramSecurityEvent(client, {
      eventType: 'telegram.action.pending',
      actorName,
      chatId,
      telegramUserId,
      data: { action, payload },
    });
    await queueTelegramReply(
      client,
      updateId,
      `Confirmez cette action dans les 5 minutes avec /confirm ${token}. Pour annuler, utilisez /cancel.`,
    );
    await client.query('COMMIT');
    return token;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function confirmTelegramAction(pool, { token, chatId, telegramUserId, updateId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pending = await client.query(
      `SELECT token, chat_id, telegram_user_id, actor_name, action, payload
         FROM teko_telegram_pending_actions
        WHERE token = $1 AND chat_id = $2 AND telegram_user_id = $3
          AND consumed_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [token, String(chatId), String(telegramUserId)],
    );
    if (!pending.rowCount) {
      await client.query('ROLLBACK');
      return 'Action inexistante ou expirée. Envoyez à nouveau la commande.';
    }
    const item = pending.rows[0];
    const payload = item.payload || {};
    let eventType;
    let entityType;
    let entityId;
    let auditData;

    if (item.action === 'withdrawals_toggle') {
      const enabled = Boolean(payload.enabled);
      const currentControls = await readPlatformControls(client, { forUpdate: true });
      const previous = currentControls.services.sellerWithdrawals.enabled;
      const nextControls = {
        ...currentControls,
        configurationVersion: currentControls.configurationVersion + 1,
        services: {
          ...currentControls.services,
          sellerWithdrawals: {
            enabled,
            reason: enabled ? '' : String(payload.reason || '').trim(),
          },
        },
      };
      await persistPlatformControls(client, nextControls, {
        updatedByName: item.actor_name,
        updatedByTelegramUserId: String(telegramUserId),
        updatedByTelegramChatId: String(chatId),
      });
      eventType = enabled ? 'telegram_withdrawals_enabled' : 'telegram_withdrawals_disabled';
      entityType = 'runtime_setting';
      entityId = 'withdrawals_enabled';
      auditData = { enabled, previousEnabled: previous, reason: payload.reason };
    } else if (item.action === 'ip_block') {
      const existing = await client.query(
        'SELECT id FROM teko_admin_ip_blocks WHERE ip_address = $1 AND unblocked_at IS NULL LIMIT 1 FOR UPDATE',
        [payload.ipAddress],
      );
      if (existing.rowCount) {
        await client.query(
          `UPDATE teko_telegram_pending_actions SET consumed_at = now() WHERE token = $1`,
          [token],
        );
        await queueTelegramReply(client, updateId, `L’adresse ${payload.ipAddress} est déjà bloquée.`);
        await client.query('COMMIT');
        return null;
      }
      entityId = `telegram-ip-block-${randomUUID()}`;
      await client.query(
        `INSERT INTO teko_admin_ip_blocks (id, ip_address, reason, blocked_by, blocked_by_name)
         VALUES ($1, $2, $3, NULL, $4)`,
        [entityId, payload.ipAddress, payload.reason, item.actor_name],
      );
      eventType = 'telegram_ip_blocked';
      entityType = 'ip_address';
      auditData = { ipAddress: payload.ipAddress, reason: payload.reason };
    } else if (item.action === 'ip_unblock') {
      const current = await client.query(
        `SELECT id FROM teko_admin_ip_blocks
          WHERE ip_address = $1 AND unblocked_at IS NULL
          ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [payload.ipAddress],
      );
      if (!current.rowCount) {
        await client.query(
          `UPDATE teko_telegram_pending_actions SET consumed_at = now() WHERE token = $1`,
          [token],
        );
        await queueTelegramReply(client, updateId, `Aucune règle active ne bloque ${payload.ipAddress}.`);
        await client.query('COMMIT');
        return null;
      }
      entityId = current.rows[0].id;
      await client.query(
        `UPDATE teko_admin_ip_blocks
            SET unblocked_by = NULL, unblocked_by_name = $2, unblocked_at = now(), unblock_reason = $3
          WHERE id = $1`,
        [entityId, item.actor_name, payload.reason],
      );
      eventType = 'telegram_ip_unblocked';
      entityType = 'ip_address';
      auditData = { ipAddress: payload.ipAddress, reason: payload.reason };
    } else {
      throw Object.assign(new Error('Unsupported Telegram action.'), { status: 400, code: 'TELEGRAM_ACTION_INVALID' });
    }

    await writeTelegramActionAudit(client, {
      eventType,
      entityType,
      entityId,
      actorName: item.actor_name,
      chatId,
      telegramUserId,
      data: auditData,
    });
    await client.query(
      `UPDATE teko_telegram_pending_actions SET consumed_at = now() WHERE token = $1`,
      [token],
    );
    await client.query('COMMIT');
    return null;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function recordUnauthorizedCommand(pool, { actorName, chatId, telegramUserId, command, updateId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await recordTelegramSecurityEvent(client, {
      eventType: 'telegram.command.unauthorized',
      severity: 'high',
      actorName,
      chatId,
      telegramUserId,
      data: { command: safeText(command, 100) },
    });
    await enqueueTelegramMessage(
      client,
      'telegram.command.unauthorized',
      `[TEKO · SÉCURITÉ] Commande Telegram refusée\nCompte : ${safeText(actorName, 160)}\nCommande : ${safeText(command, 100)}`,
      `telegram-update:${updateId}`,
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function processTelegramCommand(pool, { text, chatId, telegramUserId, actorName, updateId }) {
  const { command, args } = commandParts(text);
  if (['help', 'start', 'commands'].includes(command)) {
    const help = [
      '[TEKO] Commandes administrateur',
      '/stats — statistiques globales',
      '/withdrawals — état des retraits',
      '/withdrawals off <motif> — suspendre les retraits',
      '/withdrawals on <motif> — réactiver les retraits',
      '/ip_block <IP> <motif> — préparer un blocage',
      '/ip_unblock <IP> <motif> — préparer un déblocage',
      '/confirm <code> — confirmer dans les 5 minutes',
      '/cancel — annuler une action en attente',
    ].join('\n');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await queueTelegramReply(client, updateId, help);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (command === 'stats') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await queueTelegramReply(client, updateId, await telegramStats(client));
      await recordTelegramSecurityEvent(client, {
        eventType: 'telegram.stats.viewed',
        actorName,
        chatId,
        telegramUserId,
        data: {},
      });
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (command === 'withdrawals') {
    const [action, ...reasonParts] = args;
    const client = await pool.connect();
    try {
      const enabled = await getWithdrawalsEnabled(client);
      if (!action || action.toLowerCase() === 'status') {
        await client.query(
          `INSERT INTO teko_telegram_outbox (id, dedupe_key, event_type, message)
           VALUES ($1, $2, 'telegram.command.reply', $3)
           ON CONFLICT (dedupe_key) DO NOTHING`,
          [`telegram-${randomUUID()}`, `telegram-update:${updateId}`, `[TEKO] Les retraits sont ${enabled ? 'ACTIVÉS' : 'SUSPENDUS'}.`],
        );
        await recordTelegramSecurityEvent(client, {
          eventType: 'telegram.withdrawals.status_viewed', actorName, chatId, telegramUserId, data: {},
        });
        return;
      }
      if (!['on', 'off'].includes(action.toLowerCase())) {
        await queueSimpleReply(pool, updateId, 'Utilisez /withdrawals, /withdrawals on <motif> ou /withdrawals off <motif>.');
        return;
      }
      const reason = safeText(reasonParts.join(' '), 400);
      if (reason.length < 5) {
        await queueSimpleReply(pool, updateId, 'Ajoutez un motif de 5 caractères minimum à la commande.');
        return;
      }
      await queuePendingAction(pool, {
        action: 'withdrawals_toggle',
        payload: { enabled: action.toLowerCase() === 'on', reason },
        chatId,
        telegramUserId,
        actorName,
        updateId,
      });
    } finally {
      client.release();
    }
    return;
  }

  if (command === 'ip_block' || command === 'ip_unblock') {
    const ipAddress = normalizeIp(args.shift());
    const reason = safeText(args.join(' '), 400);
    if (!ipAddress || reason.length < 5) {
      await queueSimpleReply(
        pool,
        updateId,
        `Format : /${command} <adresse IP valide> <motif de 5 caractères minimum>.`,
      );
      return;
    }
    await queuePendingAction(pool, {
      action: command === 'ip_block' ? 'ip_block' : 'ip_unblock',
      payload: { ipAddress, reason },
      chatId,
      telegramUserId,
      actorName,
      updateId,
    });
    return;
  }

  if (command === 'confirm') {
    const token = String(args[0] || '').trim().toUpperCase();
    if (!/^[A-F0-9]{8}$/.test(token)) {
      await queueSimpleReply(pool, updateId, 'Indiquez le code reçu : /confirm <code>.');
      return;
    }
    const response = await confirmTelegramAction(pool, { token, chatId, telegramUserId, updateId });
    if (response) await queueSimpleReply(pool, updateId, response);
    return;
  }

  if (command === 'cancel') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const cancelled = await client.query(
        `UPDATE teko_telegram_pending_actions SET consumed_at = now()
          WHERE chat_id = $1 AND telegram_user_id = $2 AND consumed_at IS NULL AND expires_at > now()
          RETURNING token`,
        [String(chatId), String(telegramUserId)],
      );
      await queueTelegramReply(
        client,
        updateId,
        cancelled.rowCount ? 'Action en attente annulée.' : 'Aucune action active à annuler.',
      );
      await recordTelegramSecurityEvent(client, {
        eventType: 'telegram.action.cancelled', actorName, chatId, telegramUserId,
        data: { pendingCount: cancelled.rowCount },
      });
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  await queueSimpleReply(pool, updateId, 'Commande inconnue. Envoyez /help.');
}

async function queueSimpleReply(pool, updateId, text) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await queueTelegramReply(client, updateId, text);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function handleTelegramWebhook(pool, req, readJson) {
  const config = getTelegramConfig();
  const suppliedSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  if (!config.token || !config.chatId || !config.webhookSecret) {
    throw Object.assign(new Error('Telegram webhook is not configured.'), { status: 503, code: 'TELEGRAM_NOT_CONFIGURED' });
  }
  if (!compareSecret(config.webhookSecret, suppliedSecret)) {
    throw Object.assign(new Error('Telegram webhook secret is invalid.'), { status: 401, code: 'TELEGRAM_WEBHOOK_UNAUTHORIZED' });
  }
  const update = await readJson(req);
  const message = update.message;
  if (!message || typeof message.text !== 'string' || !message.text.trim().startsWith('/')) return { ok: true };
  if (String(message.chat?.id ?? '') !== config.chatId) return { ok: true };
  const from = message.from;
  if (!from?.id || from.is_bot) return { ok: true };
  const updateId = Number(update.update_id);
  if (!Number.isSafeInteger(updateId) || updateId < 0) {
    throw Object.assign(new Error('Telegram update is invalid.'), { status: 400, code: 'TELEGRAM_UPDATE_INVALID' });
  }
  const actorName = telegramActor(from);
  const { command } = commandParts(message.text);
  const claimed = await pool.query(
    `INSERT INTO teko_telegram_updates (update_id) VALUES ($1)
     ON CONFLICT DO NOTHING RETURNING update_id`,
    [updateId],
  );
  if (!claimed.rowCount) return { ok: true, duplicate: true };

  try {
    const authorized = await telegramGroupAdmin(config.chatId, from.id);
    if (!authorized) {
      await recordUnauthorizedCommand(pool, {
        actorName, chatId: config.chatId, telegramUserId: from.id, command, updateId,
      });
      return { ok: true, authorized: false };
    }
    await processTelegramCommand(pool, {
      text: message.text,
      chatId: config.chatId,
      telegramUserId: from.id,
      actorName,
      updateId,
    });
    return { ok: true, authorized: true };
  } catch (error) {
    await pool.query('DELETE FROM teko_telegram_updates WHERE update_id = $1', [updateId]).catch(() => {});
    throw error;
  }
}

async function setupTelegramBot() {
  const { token, chatId, webhookSecret, webhookUrl } = getTelegramConfig();
  if (!token || !chatId || !webhookSecret || !webhookUrl) {
    throw Object.assign(new Error('Set TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID, TELEGRAM_WEBHOOK_SECRET and TELEGRAM_WEBHOOK_URL in Plesk.'), {
      code: 'TELEGRAM_SETUP_CONFIG_REQUIRED',
    });
  }
  if (!webhookUrl.startsWith('https://')) {
    throw Object.assign(new Error('TELEGRAM_WEBHOOK_URL must use HTTPS.'), { code: 'TELEGRAM_WEBHOOK_HTTPS_REQUIRED' });
  }
  if (!/^-?\d{1,24}$/.test(chatId)) {
    throw Object.assign(new Error('TELEGRAM_ADMIN_CHAT_ID must be the numeric ID of the administrator group.'), {
      code: 'TELEGRAM_CHAT_ID_INVALID',
    });
  }
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(webhookSecret)) {
    throw Object.assign(new Error('TELEGRAM_WEBHOOK_SECRET must contain 32 to 256 letters, numbers, underscores or hyphens.'), {
      code: 'TELEGRAM_WEBHOOK_SECRET_INVALID',
    });
  }
  const normalizedUrl = `${webhookUrl.replace(/\/+$/, '')}${TELEGRAM_WEBHOOK_PATH}`;
  await telegramApi('setWebhook', {
    url: normalizedUrl,
    secret_token: webhookSecret,
    allowed_updates: ['message'],
    drop_pending_updates: false,
  });
  await telegramApi('setMyCommands', {
    commands: TELEGRAM_COMMANDS,
    scope: { type: 'chat', chat_id: chatId },
    language_code: 'fr',
  });
  console.log(JSON.stringify({ ok: true, webhook: normalizedUrl, commandCount: TELEGRAM_COMMANDS.length }));
}

async function sendTelegramTestMessage() {
  const { token, chatId } = getTelegramConfig();
  if (!token || !chatId) {
    throw Object.assign(new Error('Telegram bot token and administrator chat ID are required.'), {
      code: 'TELEGRAM_NOT_CONFIGURED',
    });
  }
  if (!/^-?\d{1,24}$/.test(chatId)) {
    throw Object.assign(new Error('The administrator group chat ID must be numeric.'), {
      code: 'TELEGRAM_CHAT_ID_INVALID',
    });
  }
  await telegramApi('sendMessage', {
    chat_id: chatId,
    text: 'TEKO — test de connexion réussi. Le bot peut envoyer des messages à ce groupe.',
  });
  console.log(JSON.stringify({ ok: true, testMessageSent: true }));
}

async function dispatchOnceFromCli() {
  const { createDatabasePool } = require('./teko-api-db');
  const pool = createDatabasePool();
  try {
    const result = await dispatchTelegramOutbox(pool);
    console.log(JSON.stringify({ ok: true, ...result }));
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  const action = process.argv[2];
  const run = action === 'setup'
    ? setupTelegramBot
    : action === 'dispatch'
      ? dispatchOnceFromCli
      : action === 'test'
        ? sendTelegramTestMessage
        : null;
  if (!run) {
    console.error('Usage: node teko-telegram.js <setup|dispatch|test>');
    process.exitCode = 2;
  } else {
    run().catch((error) => {
      console.error(JSON.stringify({
        ok: false,
        code: error.code || 'TELEGRAM_COMMAND_FAILED',
        message: safeText(error.message || 'Telegram command failed.', 300),
      }));
      process.exitCode = 1;
    });
  }
}

module.exports = {
  TELEGRAM_WEBHOOK_PATH,
  dispatchTelegramOutbox,
  enqueueTelegramMessage,
  formatAdminAuditMessage,
  formatAdminNotification,
  formatSecurityAlert,
  getTelegramConfig,
  getWithdrawalsEnabled,
  handleTelegramWebhook,
  hasTelegramDeliveryConfig,
  sendTelegramTestMessage,
  commandParts,
  compareSecret,
  normalizeIp,
  sanitizeDiagnosticText,
  sendDirectSecurityAlert,
  setupTelegramBot,
};
