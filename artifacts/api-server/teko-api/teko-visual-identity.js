'use strict';

const { randomUUID } = require('node:crypto');

const ICONS = Object.freeze([
  { id: 'classic-green', label: 'Classique verte', default: true },
  { id: 'black', label: 'Noire', default: false },
  { id: 'white', label: 'Blanche', default: false },
  { id: 'special', label: 'Spéciale', default: false },
  { id: 'promotional', label: 'Promotionnelle', default: false },
]);
const ICON_IDS = new Set(ICONS.map(({ id }) => id));
const COLOR_KEYS = Object.freeze([
  'green', 'black', 'white', 'surface', 'muted', 'canvas', 'line', 'forest', 'softGreen',
]);
const DEFAULT_THEME = Object.freeze({
  enabled: false,
  colors: {
    green: '#B9F36A',
    black: '#19352B',
    white: '#FFFFFF',
    surface: '#F4F5F7',
    muted: '#718078',
    canvas: '#F7F9FB',
    line: '#E6E2D7',
    forest: '#19352B',
    softGreen: '#EAF4D9',
  },
  texts: { homeTagline: '' },
  images: { homeHeroUrl: null, notificationImageUrl: null },
});
const DEFAULT_CONFIG = Object.freeze({
  currentIconId: 'classic-green',
  previousIconId: null,
  activationDate: null,
  scheduledActivation: null,
  enabled: true,
  platformAndroid: true,
  platformIos: true,
  configurationVersion: 1,
  theme: DEFAULT_THEME,
});

function identityError(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function isIconId(value) {
  return typeof value === 'string' && ICON_IDS.has(value);
}

function safeHttpsUrl(value, fieldName) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048) {
    throw identityError('INVALID_VISUAL_URL', `${fieldName} must be an HTTPS URL.`);
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('unsafe');
    return url.toString();
  } catch {
    throw identityError('INVALID_VISUAL_URL', `${fieldName} must be an HTTPS URL.`);
  }
}

function normalizeTheme(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw identityError('INVALID_VISUAL_THEME', 'Visual settings must be an object.');
  }
  const rawColors = value.colors && typeof value.colors === 'object' && !Array.isArray(value.colors)
    ? value.colors
    : {};
  const colors = {};
  for (const key of COLOR_KEYS) {
    const color = rawColors[key] ?? DEFAULT_THEME.colors[key];
    if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
      throw identityError('INVALID_VISUAL_COLOR', `The color ${key} must use the #RRGGBB format.`);
    }
    colors[key] = color.toUpperCase();
  }
  const rawTexts = value.texts && typeof value.texts === 'object' && !Array.isArray(value.texts)
    ? value.texts
    : {};
  const homeTagline = String(rawTexts.homeTagline ?? '').trim();
  if (homeTagline.length > 180) {
    throw identityError('INVALID_VISUAL_TEXT', 'The home tagline cannot exceed 180 characters.');
  }
  const rawImages = value.images && typeof value.images === 'object' && !Array.isArray(value.images)
    ? value.images
    : {};
  return {
    enabled: value.enabled === true,
    colors,
    texts: { homeTagline },
    images: {
      homeHeroUrl: safeHttpsUrl(rawImages.homeHeroUrl, 'Home hero image'),
      notificationImageUrl: safeHttpsUrl(rawImages.notificationImageUrl, 'Notification image'),
    },
  };
}

function normalizeVisualConfig(value = DEFAULT_CONFIG) {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    currentIconId: isIconId(raw.currentIconId) ? raw.currentIconId : DEFAULT_CONFIG.currentIconId,
    previousIconId: isIconId(raw.previousIconId) ? raw.previousIconId : null,
    activationDate: raw.activationDate || null,
    scheduledActivation: normalizeScheduledActivation(raw.scheduledActivation),
    enabled: raw.enabled !== false,
    platformAndroid: raw.platformAndroid !== false,
    platformIos: raw.platformIos !== false,
    configurationVersion: Number.isInteger(raw.configurationVersion) && raw.configurationVersion > 0
      ? raw.configurationVersion
      : DEFAULT_CONFIG.configurationVersion,
    theme: normalizeTheme(raw.theme || DEFAULT_THEME),
    updatedAt: raw.updatedAt || null,
  };
}

function normalizeScheduledActivation(value) {
  if (value === null || value === undefined || value === '') return null;
  if (!value || typeof value !== 'object' || !isIconId(value.iconId)) {
    throw identityError('INVALID_ICON_SCHEDULE', 'Choose a supported icon and activation time.');
  }
  const activateAt = new Date(value.at);
  if (!Number.isFinite(activateAt.getTime())) {
    throw identityError('INVALID_ICON_SCHEDULE', 'Choose a valid activation time.');
  }
  return { iconId: value.iconId, at: activateAt.toISOString() };
}

function normalizeClientVisualReport(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw identityError('INVALID_VISUAL_REPORT', 'The device report is invalid.');
  }
  const installationId = String(value.installationId || '').trim();
  const platform = String(value.platform || '').toLowerCase();
  if (!/^[A-Za-z0-9_-]{16,120}$/.test(installationId) || !['android', 'ios'].includes(platform)) {
    throw identityError('INVALID_VISUAL_REPORT', 'A valid installation ID and mobile platform are required.');
  }
  const available = Array.isArray(value.availableIconIds) ? value.availableIconIds : [];
  const availableIconIds = [...new Set(available.filter(isIconId))].slice(0, ICONS.length);
  const appliedIconId = isIconId(value.appliedIconId) ? value.appliedIconId : null;
  const status = ['applied', 'unsupported', 'disabled', 'unavailable', 'failed'].includes(value.status)
    ? value.status
    : 'unavailable';
  if (status === 'applied' && (!appliedIconId || !availableIconIds.includes(appliedIconId))) {
    throw identityError('INVALID_VISUAL_REPORT', 'An applied icon must be present in the supported icon list.');
  }
  return {
    installationId,
    platform,
    appVersion: String(value.appVersion || '').slice(0, 40) || null,
    appBuild: String(value.appBuild || '').slice(0, 40) || null,
    availableIconIds,
    appliedIconId,
    configurationVersion: Number.isInteger(value.configurationVersion) && value.configurationVersion >= 0
      ? value.configurationVersion
      : 0,
    status,
  };
}

function applyScheduledConfig(config, now = new Date()) {
  const current = normalizeVisualConfig(config);
  const scheduled = current.scheduledActivation;
  if (!scheduled || new Date(scheduled.at).getTime() > now.getTime()) return { config: current, activated: false };
  const next = {
    ...current,
    previousIconId: current.currentIconId,
    currentIconId: scheduled.iconId,
    activationDate: now.toISOString(),
    scheduledActivation: null,
    configurationVersion: current.configurationVersion + 1,
  };
  return { config: next, activated: true };
}

function createIdentityHistoryId() {
  return `visual-${randomUUID()}`;
}

async function writeIdentityHistory(client, config, {
  eventType,
  actorUserId = null,
  actorName = null,
  previousIconId = null,
  data = {},
} = {}) {
  await client.query(
    `INSERT INTO teko_app_visual_identity_history
       (id, event_type, previous_icon_id, current_icon_id, configuration_version,
        actor_user_id, actor_name_snapshot, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [
      createIdentityHistoryId(),
      eventType,
      previousIconId,
      config.currentIconId,
      config.configurationVersion,
      actorUserId,
      actorName,
      JSON.stringify(data),
    ],
  );
}

async function loadIdentityConfig(pool) {
  const result = await pool.query(
    `SELECT setting_value, updated_at
       FROM teko_runtime_settings
      WHERE setting_key = 'visual_identity_config'`,
  );
  const config = normalizeVisualConfig(result.rows[0]?.setting_value || DEFAULT_CONFIG);
  return { ...config, updatedAt: result.rows[0]?.updated_at || config.updatedAt };
}

async function activateDueIdentitySchedule(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT setting_value
         FROM teko_runtime_settings
        WHERE setting_key = 'visual_identity_config'
        FOR UPDATE`,
    );
    const current = normalizeVisualConfig(result.rows[0]?.setting_value || DEFAULT_CONFIG);
    const activation = applyScheduledConfig(current);
    if (!activation.activated) {
      await client.query('COMMIT');
      return current;
    }
    const next = activation.config;
    await client.query(
      `UPDATE teko_runtime_settings
          SET setting_value = $1::jsonb, updated_at = now(),
              updated_by_user_id = NULL, updated_by_name = 'TEKO schedule'
        WHERE setting_key = 'visual_identity_config'`,
      [JSON.stringify(next)],
    );
    await writeIdentityHistory(client, next, {
      eventType: 'schedule_activated',
      actorName: 'TEKO schedule',
      previousIconId: current.currentIconId,
      data: { activatedAt: next.activationDate },
    });
    await client.query('COMMIT');
    return next;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function saveIdentityConfig(client, config, { userId, userName, eventType, previousIconId, data = {} }) {
  await client.query(
    `INSERT INTO teko_runtime_settings
       (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name)
     VALUES ('visual_identity_config', $1::jsonb, now(), $2, $3)
     ON CONFLICT (setting_key)
     DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now(),
                   updated_by_user_id = EXCLUDED.updated_by_user_id,
                   updated_by_name = EXCLUDED.updated_by_name`,
    [JSON.stringify(config), userId, userName],
  );
  await writeIdentityHistory(client, config, {
    eventType,
    actorUserId: userId,
    actorName: userName,
    previousIconId,
    data,
  });
}

async function getVisualIdentityAdminData(pool) {
  const config = await activateDueIdentitySchedule(pool);
  const [assets, history, deviceCounts] = await Promise.all([
    pool.query(
      `SELECT icon.id, icon.label, icon.preview_asset_id, media.public_url AS preview_url,
              media.mime_type, media.byte_size, icon.created_at, icon.updated_at
         FROM teko_app_icon_catalog icon
         LEFT JOIN teko_media_assets media ON media.id = icon.preview_asset_id
        ORDER BY CASE icon.id
          WHEN 'classic-green' THEN 0 WHEN 'black' THEN 1 WHEN 'white' THEN 2
          WHEN 'special' THEN 3 WHEN 'promotional' THEN 4 ELSE 5 END`,
    ),
    pool.query(
      `SELECT id, event_type, previous_icon_id, current_icon_id, configuration_version,
              actor_name_snapshot, data, created_at
         FROM teko_app_visual_identity_history
        ORDER BY created_at DESC LIMIT 100`,
    ),
    pool.query(
      `SELECT platform,
              count(*) FILTER (WHERE last_seen_at >= now() - interval '365 days')::int AS installations,
              count(*) FILTER (WHERE visual_identity_status = 'applied'
                AND last_seen_at >= now() - interval '365 days')::int AS applied,
              count(*) FILTER (WHERE visual_identity_status = 'unsupported'
                AND last_seen_at >= now() - interval '365 days')::int AS unsupported,
              max(visual_identity_checked_at) AS last_checked_at
         FROM teko_device_installations
        GROUP BY platform`,
    ),
  ]);
  const support = await pool.query(
    `SELECT icon_id, platform, count(*)::int AS count
       FROM (
         SELECT unnest(supported_app_icon_ids) AS icon_id, platform
           FROM teko_device_installations
          WHERE last_seen_at >= now() - interval '365 days'
       ) supported
      GROUP BY icon_id, platform`,
  );
  const applied = await pool.query(
    `SELECT applied_app_icon_id AS icon_id, platform, count(*)::int AS count
       FROM teko_device_installations
      WHERE visual_identity_status = 'applied'
        AND last_seen_at >= now() - interval '365 days'
      GROUP BY applied_app_icon_id, platform`,
  );
  const byIconPlatform = (rows) => new Map(rows.map((row) => [`${row.icon_id}:${row.platform}`, Number(row.count)]));
  const supportCounts = byIconPlatform(support.rows);
  const appliedCounts = byIconPlatform(applied.rows);
  const icons = assets.rows.map((row) => {
    const supportedAndroid = supportCounts.get(`${row.id}:android`) || 0;
    const supportedIos = supportCounts.get(`${row.id}:ios`) || 0;
    const appliedAndroid = appliedCounts.get(`${row.id}:android`) || 0;
    const appliedIos = appliedCounts.get(`${row.id}:ios`) || 0;
    return {
      id: row.id,
      label: row.label,
      previewAssetId: row.preview_asset_id,
      previewUrl: row.preview_url,
      mimeType: row.mime_type,
      byteSize: row.byte_size === null ? null : Number(row.byte_size),
      isDefault: row.id === 'classic-green',
      supportedAndroid,
      supportedIos,
      appliedAndroid,
      appliedIos,
      nativeReadyAndroid: row.id === 'classic-green' || supportedAndroid > 0,
      nativeReadyIos: row.id === 'classic-green' || supportedIos > 0,
      status: row.id === 'classic-green'
        ? 'native_ready'
        : (supportedAndroid || supportedIos)
          ? 'native_ready'
          : row.preview_asset_id ? 'awaiting_build' : 'awaiting_image',
      updatedAt: row.updated_at,
    };
  });
  const emptyPlatformStats = { installations: 0, applied: 0, unsupported: 0, lastCheckedAt: null };
  const platforms = {
    android: { ...emptyPlatformStats },
    ios: { ...emptyPlatformStats },
  };
  for (const row of deviceCounts.rows) {
    platforms[row.platform] = {
      installations: Number(row.installations),
      applied: Number(row.applied),
      unsupported: Number(row.unsupported),
      lastCheckedAt: row.last_checked_at,
    };
  }
  return {
    config,
    icons,
    platforms,
    history: history.rows.map((row) => ({
      id: row.id,
      eventType: row.event_type,
      previousIconId: row.previous_icon_id,
      currentIconId: row.current_icon_id,
      configurationVersion: row.configuration_version,
      actorName: row.actor_name_snapshot,
      data: row.data || {},
      createdAt: row.created_at,
    })),
  };
}

async function recordIdentityDeviceReport(pool, report) {
  const id = `device-${randomUUID()}`;
  await pool.query(
    `INSERT INTO teko_device_installations
       (id, installation_id, platform, app_version, app_build, last_seen_at,
        supported_app_icon_ids, applied_app_icon_id, visual_identity_config_version,
        visual_identity_status, visual_identity_checked_at)
     VALUES ($1, $2, $3, $4, $5, now(), $6::text[], $7, $8, $9, now())
     ON CONFLICT (installation_id)
     DO UPDATE SET platform = EXCLUDED.platform,
                   app_version = COALESCE(EXCLUDED.app_version, teko_device_installations.app_version),
                   app_build = COALESCE(EXCLUDED.app_build, teko_device_installations.app_build),
                   last_seen_at = now(),
                   supported_app_icon_ids = EXCLUDED.supported_app_icon_ids,
                   applied_app_icon_id = EXCLUDED.applied_app_icon_id,
                   visual_identity_config_version = EXCLUDED.visual_identity_config_version,
                   visual_identity_status = EXCLUDED.visual_identity_status,
                   visual_identity_checked_at = now()`,
    [
      id, report.installationId, report.platform, report.appVersion, report.appBuild,
      report.availableIconIds, report.appliedIconId, report.configurationVersion, report.status,
    ],
  );
}

module.exports = {
  COLOR_KEYS,
  DEFAULT_CONFIG,
  DEFAULT_THEME,
  ICONS,
  applyScheduledConfig,
  activateDueIdentitySchedule,
  createIdentityHistoryId,
  getVisualIdentityAdminData,
  identityError,
  isIconId,
  loadIdentityConfig,
  normalizeClientVisualReport,
  normalizeTheme,
  normalizeVisualConfig,
  recordIdentityDeviceReport,
  saveIdentityConfig,
  writeIdentityHistory,
};
