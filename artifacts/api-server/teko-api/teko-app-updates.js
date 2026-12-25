'use strict';

const { randomUUID } = require('node:crypto');

const PLATFORMS = new Set(['android', 'ios']);
const MODES = new Set(['disabled', 'recommended', 'required']);
const STATES = new Set(['disabled', 'current', 'recommended', 'required']);
const VERSION_PATTERN = /^\d{1,4}(?:\.\d{1,4}){1,3}$/;
const BUILD_PATTERN = /^\d{1,12}$/;
const UPDATE_SETTING_KEY = 'app_update_policy';
const DEFAULT_PLATFORM_POLICY = Object.freeze({
  mode: 'disabled',
  currentVersion: '',
  currentBuild: '',
  minimumVersion: '',
  minimumBuild: '',
  title: 'Nouvelle version disponible',
  message: 'Installez la dernière version de TEKO pour continuer à profiter de la plateforme.',
  bannerAssetId: null,
});

let lastRetentionSweep = 0;
let cachedPolicy;
let cachedPolicyExpiresAt = 0;

function safeString(value, maxLength) {
  const result = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return result.slice(0, maxLength);
}

function normalizeBuild(value, fieldName, { required = false } = {}) {
  const build = safeString(value, 12);
  if (!build && !required) return '';
  if (!BUILD_PATTERN.test(build)) {
    const error = new Error(`${fieldName} must be a non-negative numeric build number.`);
    error.status = 400;
    error.code = 'INVALID_UPDATE_BUILD';
    throw error;
  }
  return build;
}

function normalizeVersion(value, fieldName, { required = false } = {}) {
  const version = safeString(value, 32);
  if (!version && !required) return '';
  if (!VERSION_PATTERN.test(version)) {
    const error = new Error(`${fieldName} must be a numeric version such as 1.2.3.`);
    error.status = 400;
    error.code = 'INVALID_UPDATE_VERSION';
    throw error;
  }
  return version;
}

function normalizePlatformPolicy(value, platform) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const mode = safeString(input.mode, 20).toLowerCase() || 'disabled';
  if (!MODES.has(mode)) {
    const error = new Error(`Unsupported ${platform} update mode.`);
    error.status = 400;
    error.code = 'INVALID_UPDATE_MODE';
    throw error;
  }

  const currentVersion = normalizeVersion(input.currentVersion, `${platform} currentVersion`, { required: mode !== 'disabled' });
  const currentBuild = normalizeBuild(input.currentBuild, `${platform} currentBuild`, { required: mode !== 'disabled' });
  const minimumVersion = normalizeVersion(input.minimumVersion, `${platform} minimumVersion`, { required: mode === 'required' });
  const minimumBuild = normalizeBuild(input.minimumBuild, `${platform} minimumBuild`, { required: mode === 'required' });

  if (mode === 'required' && (
    compareNumericVersion(minimumVersion, currentVersion) > 0
    || Number(minimumBuild) > Number(currentBuild)
  )) {
    const error = new Error(`The ${platform} minimum version/build cannot exceed the current release.`);
    error.status = 400;
    error.code = 'INVALID_UPDATE_RANGE';
    throw error;
  }

  const bannerAssetId = safeString(input.bannerAssetId, 120) || null;
  if (bannerAssetId && !/^media-[A-Za-z0-9-]{16,100}$/.test(bannerAssetId)) {
    const error = new Error(`The ${platform} update banner reference is invalid.`);
    error.status = 400;
    error.code = 'INVALID_UPDATE_BANNER';
    throw error;
  }

  return {
    mode,
    currentVersion,
    currentBuild,
    minimumVersion,
    minimumBuild,
    title: safeString(input.title, 120) || DEFAULT_PLATFORM_POLICY.title,
    message: safeString(input.message, 1000) || DEFAULT_PLATFORM_POLICY.message,
    bannerAssetId,
  };
}

function normalizeAppUpdateConfig(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    android: normalizePlatformPolicy(input.android, 'android'),
    ios: normalizePlatformPolicy(input.ios, 'ios'),
  };
}

function compareNumericVersion(left, right) {
  if (!left || !right) return 0;
  const leftParts = String(left).split('.').map(Number);
  const rightParts = String(right).split('.').map(Number);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

function normalizeInstalledVersion(value) {
  const version = safeString(value, 32);
  return VERSION_PATTERN.test(version) ? version : '';
}

function normalizeInstalledBuild(value) {
  const build = safeString(value, 12);
  return BUILD_PATTERN.test(build) ? build : '';
}

function isBelowTarget(version, build, targetVersion, targetBuild) {
  if (!version || !build) return true;
  return Number(build) < Number(targetBuild) || compareNumericVersion(version, targetVersion) < 0;
}

function isBelowTargetSql(versionColumn, buildColumn, targetVersionParameter, targetBuildParameter) {
  const installedVersionParts = [1, 2, 3, 4]
    .map((part) => `COALESCE(NULLIF(split_part(${versionColumn}, '.', ${part}), ''), '0')::numeric`)
    .join(', ');
  const targetVersionParts = [1, 2, 3, 4]
    .map((part) => `COALESCE(NULLIF(split_part(${targetVersionParameter}, '.', ${part}), ''), '0')::numeric`)
    .join(', ');
  return `CASE
    WHEN ${versionColumn} ~ '^[0-9]{1,4}([.][0-9]{1,4}){1,3}$'
     AND ${buildColumn} ~ '^[0-9]{1,12}$'
    THEN (${installedVersionParts}) < (${targetVersionParts})
      OR ${buildColumn}::numeric < ${targetBuildParameter}::numeric
    ELSE FALSE
  END`;
}

function decideUpdate(platformPolicy, installed = {}) {
  const mode = MODES.has(platformPolicy?.mode) ? platformPolicy.mode : 'disabled';
  const result = {
    status: mode === 'disabled' ? 'disabled' : 'current',
    mode,
    currentVersion: platformPolicy?.currentVersion || '',
    currentBuild: platformPolicy?.currentBuild || '',
    minimumVersion: platformPolicy?.minimumVersion || '',
    minimumBuild: platformPolicy?.minimumBuild || '',
    title: platformPolicy?.title || DEFAULT_PLATFORM_POLICY.title,
    message: platformPolicy?.message || DEFAULT_PLATFORM_POLICY.message,
    bannerAssetId: platformPolicy?.bannerAssetId || null,
  };
  if (mode === 'disabled') return result;

  const version = normalizeInstalledVersion(installed.appVersion);
  const build = normalizeInstalledBuild(installed.appBuild);
  if (mode === 'required' && isBelowTarget(version, build, result.minimumVersion, result.minimumBuild)) {
    result.status = 'required';
    return result;
  }
  if (mode === 'recommended' && version && build
    && isBelowTarget(version, build, result.currentVersion, result.currentBuild)) {
    result.status = 'recommended';
  }
  return result;
}

function normalizeInstalledIdentity(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const platform = safeString(input.platform, 16).toLowerCase();
  const installationId = safeString(input.installationId, 128);
  if (!PLATFORMS.has(platform) || !installationId || installationId.length < 16) return null;
  return {
    platform,
    installationId,
    appVersion: normalizeInstalledVersion(input.appVersion),
    appBuild: normalizeInstalledBuild(input.appBuild),
  };
}

function identityFromRequest(req) {
  return normalizeInstalledIdentity({
    platform: req.headers['x-teko-platform'],
    installationId: req.headers['x-teko-installation-id'],
    appVersion: req.headers['x-teko-app-version'],
    appBuild: req.headers['x-teko-app-build'],
  });
}

async function loadAppUpdateConfig(pool) {
  if (cachedPolicy && cachedPolicyExpiresAt > Date.now()) return cachedPolicy;
  const result = await pool.query(
    `SELECT setting_value
       FROM teko_runtime_settings
      WHERE setting_key = $1
      LIMIT 1`,
    [UPDATE_SETTING_KEY],
  );
  cachedPolicy = normalizeAppUpdateConfig(result.rows[0]?.setting_value || {});
  cachedPolicyExpiresAt = Date.now() + 5_000;
  return cachedPolicy;
}

function invalidateAppUpdateConfigCache() {
  cachedPolicy = undefined;
  cachedPolicyExpiresAt = 0;
}

async function getStoreUrls(pool) {
  const result = await pool.query(
    `SELECT setting_key, setting_value
       FROM teko_runtime_settings
      WHERE setting_key IN ('share_config', 'app_update_policy')`,
  );
  const values = Object.fromEntries(result.rows.map((row) => [row.setting_key, row.setting_value || {}]));
  const sharing = values.share_config && typeof values.share_config === 'object' ? values.share_config : {};
  return {
    android: safeHttpsUrl(sharing.googlePlayUrl),
    ios: safeHttpsUrl(sharing.appleAppStoreUrl),
    iosAppStoreDeployed: sharing.iosAppStoreDeployed === true,
  };
}

function safeHttpsUrl(value) {
  const raw = safeString(value, 2048);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : '';
  } catch {
    return '';
  }
}

async function loadBannerUrls(pool, config) {
  const assetIds = [...new Set([config.android.bannerAssetId, config.ios.bannerAssetId].filter(Boolean))];
  if (assetIds.length === 0) return {};
  const result = await pool.query(
    `SELECT id, public_url
       FROM teko_media_assets
      WHERE id = ANY($1::text[])
        AND is_private = false
        AND data->>'purpose' = 'app_update_banner'`,
    [assetIds],
  );
  return Object.fromEntries(result.rows.map((row) => [row.id, safeHttpsUrl(row.public_url)]));
}

function policyWithLinks(config, storeUrls, bannerUrls, installed, platform) {
  const platformPolicy = config[platform];
  const decision = decideUpdate(platformPolicy, installed);
  const bannerUrl = platformPolicy.bannerAssetId ? bannerUrls[platformPolicy.bannerAssetId] || '' : '';
  return {
    ...decision,
    platform,
    storeUrl: storeUrls[platform] || '',
    iosAppStoreDeployed: platform === 'ios' && storeUrls.iosAppStoreDeployed === true,
    bannerUrl,
    enforcement: 'client-reported-version',
  };
}

async function getPublicUpdatePolicy(pool, platform, installed) {
  if (!PLATFORMS.has(platform)) {
    const error = new Error('Choose android or ios.');
    error.status = 400;
    error.code = 'INVALID_UPDATE_PLATFORM';
    throw error;
  }
  const config = await loadAppUpdateConfig(pool);
  const [storeUrls, bannerUrls] = await Promise.all([
    getStoreUrls(pool),
    loadBannerUrls(pool, config),
  ]);
  return policyWithLinks(config, storeUrls, bannerUrls, installed, platform);
}

async function getAdminUpdatePolicy(pool) {
  const [config, storeUrls] = await Promise.all([loadAppUpdateConfig(pool), getStoreUrls(pool)]);
  const bannerUrls = await loadBannerUrls(pool, config);
  return {
    platforms: {
      android: { ...config.android, storeUrl: storeUrls.android, bannerUrl: bannerUrls[config.android.bannerAssetId] || '' },
      ios: { ...config.ios, storeUrl: storeUrls.ios, bannerUrl: bannerUrls[config.ios.bannerAssetId] || '' },
    },
    enforcement: 'client-reported-version',
  };
}

async function recordAppUpdateStatus(pool, { identity, state, userId = null }) {
  if (!identity || !STATES.has(state)) return false;
  await pool.query(
    `INSERT INTO teko_app_update_events
       (id, installation_id, user_id, platform, app_version, app_build, state, occurred_at)
     SELECT $1, $2, $3, $4, $5, $6, $7, now()
      WHERE NOT EXISTS (
        SELECT 1
          FROM teko_app_update_events
         WHERE installation_id = $2
           AND platform = $4
            AND user_id IS NOT DISTINCT FROM $3
           AND app_version IS NOT DISTINCT FROM $5
           AND app_build IS NOT DISTINCT FROM $6
           AND state = $7
            AND occurred_at > now() - interval '12 hours'
      )`,
    [ `app-update-${randomUUID()}`, identity.installationId, userId, identity.platform,
      identity.appVersion || null, identity.appBuild || null, state ],
  );

  if (Date.now() - lastRetentionSweep > 24 * 60 * 60 * 1000) {
    lastRetentionSweep = Date.now();
    await pool.query(
      `DELETE FROM teko_app_update_events
        WHERE occurred_at < now() - interval '90 days'
        AND id IN (
          SELECT id FROM teko_app_update_events
           WHERE occurred_at < now() - interval '90 days'
           ORDER BY occurred_at ASC
           LIMIT 500
        )`,
    ).catch(() => {});
  }
  return true;
}

async function getAppUpdateStats(pool, period = '30d') {
  const daysByPeriod = { '7d': 7, '30d': 30, '90d': 90 };
  if (period !== 'all' && !daysByPeriod[period]) {
    const error = new Error('Choose 7d, 30d, 90d, or all.');
    error.status = 400;
    error.code = 'INVALID_UPDATE_STATS_PERIOD';
    throw error;
  }
  const days = daysByPeriod[period] || null;
  const params = days ? [days] : [];
  const cutoff = days ? 'WHERE occurred_at >= now() - ($1::int * interval \'1 day\')' : '';
  const outdatedCutoff = days ? 'AND occurred_at >= now() - ($1::int * interval \'1 day\')' : '';
  const updateConfig = await loadAppUpdateConfig(pool);
  const latest = await pool.query(
    `WITH latest AS (
       SELECT DISTINCT ON (installation_id, platform, user_id)
              installation_id, platform, user_id, app_version, app_build, state, occurred_at
         FROM teko_app_update_events
         ${cutoff}
        ORDER BY installation_id, platform, user_id, occurred_at DESC
     )
     SELECT platform,
            count(DISTINCT installation_id)::int AS installations,
            count(DISTINCT installation_id) FILTER (WHERE state = 'required')::int AS blocked,
            count(DISTINCT installation_id) FILTER (WHERE state = 'recommended')::int AS recommended,
            count(DISTINCT installation_id) FILTER (WHERE state = 'current')::int AS current,
            count(DISTINCT user_id)::int AS users,
            count(DISTINCT user_id) FILTER (WHERE state = 'required')::int AS blocked_users,
            count(DISTINCT user_id) FILTER (WHERE state = 'recommended')::int AS recommended_users,
            count(DISTINCT user_id) FILTER (WHERE state = 'current')::int AS current_users,
            max(occurred_at) AS last_checked_at
       FROM latest
      GROUP BY platform
      ORDER BY platform`,
    params,
  );
  const versions = await pool.query(
    `WITH latest AS (
       SELECT DISTINCT ON (installation_id, platform, user_id)
              installation_id, platform, user_id, app_version, app_build, state
         FROM teko_app_update_events
         ${cutoff}
         ORDER BY installation_id, platform, user_id, occurred_at DESC
     )
      SELECT platform, app_version, app_build, state,
             count(DISTINCT installation_id)::int AS installations,
             count(DISTINCT user_id)::int AS users
       FROM latest
      GROUP BY platform, app_version, app_build, state
      ORDER BY platform, installations DESC, app_version DESC NULLS LAST, app_build DESC NULLS LAST
      LIMIT 30`,
    params,
  );
  const outdatedTargets = ['android', 'ios']
    .filter((platform) => updateConfig[platform].currentVersion && updateConfig[platform].currentBuild);
  let outdatedByPlatform = {};
  if (outdatedTargets.length) {
    const outdatedParams = days ? [days] : [];
    let nextParam = outdatedParams.length + 1;
    const outdatedClauses = outdatedTargets.map((platform) => {
      const versionParameter = `$${nextParam++}`;
      const buildParameter = `$${nextParam++}`;
      outdatedParams.push(updateConfig[platform].currentVersion, updateConfig[platform].currentBuild);
      return `(latest.platform = '${platform}' AND ${isBelowTargetSql(
        'latest.app_version',
        'latest.app_build',
        versionParameter,
        buildParameter,
      )})`;
    });
    const outdated = await pool.query(
      `WITH latest AS (
         SELECT DISTINCT ON (user_id, platform)
                user_id, platform, app_version, app_build, occurred_at
           FROM teko_app_update_events
          WHERE user_id IS NOT NULL
            ${outdatedCutoff}
          ORDER BY user_id, platform, occurred_at DESC
       )
       SELECT platform, count(DISTINCT user_id)::int AS outdated_users
         FROM latest
        WHERE (${outdatedClauses.join(' OR ')})
        GROUP BY platform`,
      outdatedParams,
    );
    outdatedByPlatform = Object.fromEntries(
      outdated.rows.map((row) => [row.platform, Number(row.outdated_users)]),
    );
  }
  const hasOutdatedTarget = (platform) => Boolean(
    updateConfig[platform].currentVersion && updateConfig[platform].currentBuild,
  );
  const byPlatform = Object.fromEntries(latest.rows.map((row) => [row.platform, {
    installations: Number(row.installations),
    blocked: Number(row.blocked),
    recommended: Number(row.recommended),
    current: Number(row.current),
    users: Number(row.users),
    blockedUsers: Number(row.blocked_users),
    recommendedUsers: Number(row.recommended_users),
    currentUsers: Number(row.current_users),
    outdatedUsers: hasOutdatedTarget(row.platform) ? outdatedByPlatform[row.platform] || 0 : null,
    lastCheckedAt: row.last_checked_at,
  }]));
  return {
    period,
    platforms: {
      android: byPlatform.android || { installations: 0, blocked: 0, recommended: 0, current: 0, users: 0, blockedUsers: 0, recommendedUsers: 0, currentUsers: 0, outdatedUsers: hasOutdatedTarget('android') ? outdatedByPlatform.android || 0 : null, lastCheckedAt: null },
      ios: byPlatform.ios || { installations: 0, blocked: 0, recommended: 0, current: 0, users: 0, blockedUsers: 0, recommendedUsers: 0, currentUsers: 0, outdatedUsers: hasOutdatedTarget('ios') ? outdatedByPlatform.ios || 0 : null, lastCheckedAt: null },
    },
    versions: versions.rows.map((row) => ({
      platform: row.platform,
      appVersion: row.app_version,
      appBuild: row.app_build,
      state: row.state,
      installations: Number(row.installations),
      users: Number(row.users),
    })),
  };
}

module.exports = {
  DEFAULT_PLATFORM_POLICY,
  UPDATE_SETTING_KEY,
  compareNumericVersion,
  decideUpdate,
  getAdminUpdatePolicy,
  getAppUpdateStats,
  getPublicUpdatePolicy,
  getStoreUrls,
  isBelowTarget,
  isBelowTargetSql,
  invalidateAppUpdateConfigCache,
  identityFromRequest,
  loadAppUpdateConfig,
  normalizeAppUpdateConfig,
  normalizeInstalledIdentity,
  recordAppUpdateStatus,
};
