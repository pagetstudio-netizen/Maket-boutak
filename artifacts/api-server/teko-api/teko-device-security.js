'use strict';

const { createHash, randomUUID } = require('node:crypto');
const { createAdminNotification } = require('./teko-admin-utils');
const { getClientContext, recordSecurityEvent } = require('./teko-security');

const DEVICE_PLATFORMS = new Set(['android', 'ios']);
const DEVICE_MANAGEMENT_MIN_SESSION_AGE_MS = 5 * 24 * 60 * 60 * 1000;

function canManageOtherDevices(sessionCreatedAt, now = Date.now()) {
  const createdAt = new Date(sessionCreatedAt).getTime();
  const currentTime = now instanceof Date ? now.getTime() : Number(now);
  return Number.isFinite(createdAt)
    && Number.isFinite(currentTime)
    && currentTime - createdAt >= DEVICE_MANAGEMENT_MIN_SESSION_AGE_MS;
}

function legacyDeviceSessionReference(userId, tokenHash) {
  const digest = createHash('sha256')
    .update(`teko-device-session\u0000${String(userId)}\u0000${String(tokenHash)}`)
    .digest('hex')
    .slice(0, 24);
  return `legacy-session-${digest}`;
}

function safeText(value, maxLength = 120) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return text ? text.slice(0, maxLength) : null;
}

function normalizeDevicePayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const installationId = safeText(value.installationId, 128);
  const platform = safeText(value.platform, 16)?.toLowerCase();
  if (!installationId || installationId.length < 16 || !DEVICE_PLATFORMS.has(platform)) return null;
  return {
    installationId,
    platform,
    manufacturer: safeText(value.manufacturer, 80),
    brand: safeText(value.brand, 80),
    modelName: safeText(value.modelName, 120),
    osVersion: safeText(value.osVersion, 80),
    appVersion: safeText(value.appVersion, 40),
    appBuild: safeText(value.appBuild, 40),
    isPhysicalDevice: typeof value.isPhysicalDevice === 'boolean' ? value.isPhysicalDevice : null,
  };
}

function riskLevelForScore(score) {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

function evaluateDeviceRisk({
  isNewDevice = false,
  sharedAccountCount = 0,
  registrationsFromIp = 0,
  failedLoginsFromIp = 0,
  countryChanged = false,
  integrityFailed = false,
  isPhysicalDevice = null,
} = {}) {
  const signals = [];
  let score = 0;
  const addSignal = (code, points, detail) => {
    score += points;
    signals.push({ code, points, detail });
  };

  if (isNewDevice) addSignal('new_device', 10, 'Nouvel appareil pour ce compte.');
  if (sharedAccountCount >= 2) {
    addSignal('shared_device', Math.min(55, 25 + (sharedAccountCount - 2) * 15), `${sharedAccountCount} comptes utilisent cet appareil.`);
  }
  if (registrationsFromIp >= 3) {
    addSignal('registration_velocity', registrationsFromIp >= 8 ? 55 : 35, `${registrationsFromIp} inscriptions récentes depuis la même adresse.`);
  }
  if (failedLoginsFromIp >= 5) {
    addSignal('login_failures', failedLoginsFromIp >= 10 ? 55 : 25, `${failedLoginsFromIp} échecs de connexion récents.`);
  }
  if (countryChanged) addSignal('country_changed', 25, 'Le pays de connexion a changé récemment.');
  if (integrityFailed) addSignal('integrity_failed', 60, 'La vérification native de l’application a échoué.');
  if (isPhysicalDevice === false) addSignal('virtual_device', 5, 'L’application signale un simulateur ou appareil virtuel; ce signal n’est pas une preuve de fraude.');

  const riskScore = Math.min(100, score);
  return { riskScore, riskLevel: riskLevelForScore(riskScore), signals };
}

async function storeRiskAssessment(client, { entityType, entityId, riskScore, riskLevel, signals }) {
  await client.query(
    `INSERT INTO teko_risk_assessments (entity_type, entity_id, risk_score, risk_level, signals, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, now())
     ON CONFLICT (entity_type, entity_id)
     DO UPDATE SET risk_score = EXCLUDED.risk_score,
                   risk_level = EXCLUDED.risk_level,
                   signals = EXCLUDED.signals,
                   updated_at = now()`,
    [entityType, entityId, riskScore, riskLevel, JSON.stringify(signals)],
  );
}

async function recordRiskAlert(client, req, {
  eventType,
  userId,
  userName,
  riskScore,
  riskLevel,
  signals,
  entityType = 'user',
  entityId = userId,
} = {}) {
  if (riskScore < 50) return;
  const severity = riskScore >= 75 ? 'critical' : 'high';
  const inserted = await recordSecurityEvent(client, req, {
    eventType,
    severity,
    actorUserId: userId,
    actorName: userName,
    targetUserId: userId,
    data: { entityType, entityId, riskScore, riskLevel, signals },
  });
  if (!inserted) return;
  await createAdminNotification(client, {
    category: 'security',
    title: 'Alerte antifraude',
    body: `${userName || 'Un compte TEKO'} · risque ${riskScore}/100 (${riskLevel}).`,
    entityType,
    entityId,
    data: { userId, userName: userName || null, riskScore, riskLevel, signals },
    telegram: false,
  });
}

async function recordDeviceActivity(client, req, {
  user = null,
  device: rawDevice,
  eventType = 'login_success',
} = {}) {
  const device = normalizeDevicePayload(rawDevice);
  if (!device) return { deviceId: null, riskScore: 0, riskLevel: 'low', signals: [] };
  const context = getClientContext(req);
  const installationRow = await client.query(
    `INSERT INTO teko_device_installations
       (id, installation_id, platform, manufacturer, brand, model_name, os_version,
        app_version, app_build, is_physical_device, last_seen_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
     ON CONFLICT (installation_id)
     DO UPDATE SET platform = EXCLUDED.platform,
                   manufacturer = COALESCE(EXCLUDED.manufacturer, teko_device_installations.manufacturer),
                   brand = COALESCE(EXCLUDED.brand, teko_device_installations.brand),
                   model_name = COALESCE(EXCLUDED.model_name, teko_device_installations.model_name),
                   os_version = COALESCE(EXCLUDED.os_version, teko_device_installations.os_version),
                   app_version = COALESCE(EXCLUDED.app_version, teko_device_installations.app_version),
                   app_build = COALESCE(EXCLUDED.app_build, teko_device_installations.app_build),
                   is_physical_device = COALESCE(EXCLUDED.is_physical_device, teko_device_installations.is_physical_device),
                   last_seen_at = now()
     RETURNING id, integrity_status`,
    [
      `device-${randomUUID()}`,
      device.installationId,
      device.platform,
      device.manufacturer,
      device.brand,
      device.modelName,
      device.osVersion,
      device.appVersion,
      device.appBuild,
      device.isPhysicalDevice,
    ],
  );
  const deviceId = installationRow.rows[0].id;
  const priorLink = user
    ? await client.query(
      'SELECT 1 FROM teko_device_user_links WHERE device_id = $1 AND user_id = $2 LIMIT 1',
      [deviceId, user.id],
    )
    : { rowCount: 0 };
  const linkedBefore = user
    ? await client.query('SELECT count(DISTINCT user_id)::int AS count FROM teko_device_user_links WHERE device_id = $1', [deviceId])
    : { rows: [{ count: 0 }] };
  const priorLocation = user && context.country
    ? await client.query(
      `SELECT country FROM teko_device_events
        WHERE user_id = $1 AND country IS NOT NULL
          AND event_type IN ('login_success', 'registration')
          AND occurred_at > now() - interval '30 minutes'
        ORDER BY occurred_at DESC LIMIT 1`,
      [user.id],
    )
    : { rows: [] };
  const registrationVelocity = context.ipAddress
    ? await client.query(
      `SELECT count(DISTINCT user_id)::int AS count
         FROM teko_device_events
        WHERE event_type = 'registration'
          AND ip_address = $1
          AND occurred_at > now() - interval '1 hour'`,
      [context.ipAddress],
    )
    : { rows: [{ count: 0 }] };
  const failedLogins = context.ipAddress || device.installationId
    ? await client.query(
      `SELECT count(*)::int AS count
         FROM teko_device_events
        WHERE event_type = 'login_failed'
          AND (ip_address = $1 OR installation_id = $2)
          AND occurred_at > now() - interval '15 minutes'`,
      [context.ipAddress, device.installationId],
    )
    : { rows: [{ count: 0 }] };

  if (user) {
    await client.query(
      `INSERT INTO teko_device_user_links (device_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (device_id, user_id)
       DO UPDATE SET last_seen_at = now(),
                     login_count = teko_device_user_links.login_count
                       + CASE WHEN $3 = 'login_success' THEN 1 ELSE 0 END`,
      [deviceId, user.id, eventType],
    );
  }

  const registrationCount = Number(registrationVelocity.rows[0]?.count || 0)
    + (eventType === 'registration' ? 1 : 0);
  const failedLoginCount = Number(failedLogins.rows[0]?.count || 0)
    + (eventType === 'login_failed' ? 1 : 0);
  const countryChanged = Boolean(
    user
    && context.country
    && priorLocation.rows[0]?.country
    && priorLocation.rows[0].country !== context.country,
  );
  const sharedAccountCount = Number(linkedBefore.rows[0]?.count || 0)
    + (user && !priorLink.rowCount ? 1 : 0);
  const risk = evaluateDeviceRisk({
    isNewDevice: Boolean(user && !priorLink.rowCount && eventType === 'login_success'),
    sharedAccountCount,
    registrationsFromIp: registrationCount,
    failedLoginsFromIp: failedLoginCount,
    countryChanged,
    integrityFailed: installationRow.rows[0].integrity_status === 'failed',
    isPhysicalDevice: device.isPhysicalDevice,
  });

  await client.query(
    `INSERT INTO teko_device_events
       (id, device_id, installation_id, user_id, event_type, ip_address,
        city, country, user_agent, risk_score, risk_signals)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)`,
    [
      `device-event-${randomUUID()}`,
      deviceId,
      device.installationId,
      user?.id || null,
      eventType,
      context.ipAddress,
      context.city,
      context.country,
      context.userAgent,
      risk.riskScore,
      JSON.stringify(risk.signals),
    ],
  );

  if (user) {
    await storeRiskAssessment(client, {
      entityType: 'user',
      entityId: user.id,
      ...risk,
    });
    await recordRiskAlert(client, req, {
      eventType: risk.signals.some((signal) => signal.code === 'shared_device')
        ? 'fraud.shared_device'
        : risk.signals.some((signal) => signal.code === 'registration_velocity')
          ? 'fraud.mass_registration'
          : 'fraud.high_risk_login',
      userId: user.id,
      userName: user.full_name,
      ...risk,
    });
  } else if (risk.riskScore >= 50) {
    const inserted = await recordSecurityEvent(client, req, {
      eventType: 'fraud.repeated_auth_attempts',
      severity: risk.riskScore >= 75 ? 'critical' : 'high',
      data: { riskScore: risk.riskScore, riskLevel: risk.riskLevel, signals: risk.signals },
    });
    if (inserted) {
      await createAdminNotification(client, {
        category: 'security',
        title: 'Tentatives de connexion répétées',
        body: `Activité d’authentification suspecte · risque ${risk.riskScore}/100.`,
        entityType: 'device',
        entityId: deviceId,
        data: { riskScore: risk.riskScore, riskLevel: risk.riskLevel, signals: risk.signals },
        telegram: false,
      });
    }
  }

  return { deviceId, ...risk };
}

async function touchSessionDevice(db, req, user) {
  if (!user?.token_hash || user.session_scope !== 'user') return;
  await db.query(
    `WITH renewed_session AS (
       UPDATE teko_sessions
          SET expires_at = CASE
                WHEN expires_at <= now() + interval '7 days' THEN now() + interval '30 days'
                ELSE expires_at
              END,
              last_seen_at = now()
        WHERE token_hash = $3
           AND (
             expires_at <= now() + interval '7 days'
             OR last_seen_at < now() - interval '5 minutes'
           )
        RETURNING token_hash
     ), touched_device AS (
       UPDATE teko_device_installations
          SET last_seen_at = now()
        WHERE id = $1 AND last_seen_at < now() - interval '5 minutes'
        RETURNING id
     ), touched_link AS (
       UPDATE teko_device_user_links
          SET last_seen_at = now()
        WHERE device_id = $1 AND user_id = $2 AND last_seen_at < now() - interval '5 minutes'
        RETURNING device_id
     )
      SELECT
        (SELECT count(*) FROM renewed_session) AS sessions_renewed,
        (SELECT count(*) FROM touched_device) AS devices_touched,
        (SELECT count(*) FROM touched_link) AS links_touched`,
    [user.session_device_id || null, user.id, user.token_hash],
  );
}

async function recordOrderRiskAssessment(client, req, {
  orderId,
  user,
  deviceId = null,
} = {}) {
  const [accountRisk, orderVelocity, sharedDevice] = await Promise.all([
    client.query(
      `SELECT risk_score FROM teko_risk_assessments
        WHERE entity_type = 'user' AND entity_id = $1 LIMIT 1`,
      [user.id],
    ),
    client.query(
      `SELECT count(*)::int AS count FROM teko_orders
        WHERE buyer_id = $1 AND created_at > now() - interval '1 hour'`,
      [user.id],
    ),
    deviceId
      ? client.query('SELECT count(DISTINCT user_id)::int AS count FROM teko_device_user_links WHERE device_id = $1', [deviceId])
      : Promise.resolve({ rows: [{ count: 0 }] }),
  ]);
  const signals = [];
  let score = Math.round(Number(accountRisk.rows[0]?.risk_score || 0) * 0.7);
  const add = (code, points, detail) => {
    score += points;
    signals.push({ code, points, detail });
  };
  if (Number(accountRisk.rows[0]?.risk_score || 0) >= 25) {
    signals.push({ code: 'account_risk', points: score, detail: 'Le compte présente déjà des signaux de risque.' });
  }
  const orderCount = Number(orderVelocity.rows[0]?.count || 0);
  if (orderCount >= 3) add('order_velocity', orderCount >= 6 ? 35 : 20, `${orderCount} commandes récentes.`);
  if (Number(sharedDevice.rows[0]?.count || 0) >= 2) add('shared_device', 25, 'Appareil partagé entre plusieurs comptes.');
  score = Math.min(100, score);
  const risk = { riskScore: score, riskLevel: riskLevelForScore(score), signals };
  await storeRiskAssessment(client, {
    entityType: 'order',
    entityId: orderId,
    ...risk,
  });
  await recordRiskAlert(client, req, {
    eventType: 'fraud.high_risk_transaction',
    userId: user.id,
    userName: user.full_name,
    entityType: 'order',
    entityId: orderId,
    ...risk,
  });
  return risk;
}

module.exports = {
  canManageOtherDevices,
  evaluateDeviceRisk,
  legacyDeviceSessionReference,
  normalizeDevicePayload,
  recordDeviceActivity,
  recordOrderRiskAssessment,
  touchSessionDevice,
};
