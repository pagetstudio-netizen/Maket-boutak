const PLATFORM_SERVICES = Object.freeze([
  'registrations',
  'logins',
  'purchases',
  'payments',
  'sellerWithdrawals',
  'referrals',
]);

const SERVICE_ERRORS = Object.freeze({
  registrations: 'REGISTRATIONS_DISABLED',
  logins: 'LOGIN_DISABLED',
  purchases: 'PURCHASES_DISABLED',
  payments: 'PAYMENTS_DISABLED',
  sellerWithdrawals: 'WITHDRAWALS_DISABLED',
  referrals: 'REFERRALS_DISABLED',
});

const DEFAULT_DISABLED_MESSAGES = Object.freeze({
  registrations: 'Les inscriptions sont temporairement suspendues.',
  logins: 'Les connexions sont temporairement suspendues.',
  purchases: 'Les achats sont temporairement suspendus.',
  payments: 'Les paiements électroniques sont temporairement suspendus.',
  sellerWithdrawals: 'Les retraits vendeurs sont temporairement suspendus.',
  referrals: 'Le parrainage est temporairement suspendu.',
});

function getDefaultPlatformControls() {
  return {
    configurationVersion: 1,
    services: Object.fromEntries(PLATFORM_SERVICES.map((key) => [key, {
      enabled: true,
      reason: '',
    }])),
  };
}

function platformControlsError(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}

function normalizePlatformControls(input, { nextVersion } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw platformControlsError('INVALID_PLATFORM_CONTROLS', 'La configuration de contrôle de la plateforme est invalide.');
  }

  const source = input.services && typeof input.services === 'object' && !Array.isArray(input.services)
    ? input.services
    : input;
  const services = {};
  for (const key of PLATFORM_SERVICES) {
    const service = source[key];
    if (!service || typeof service !== 'object' || Array.isArray(service) || typeof service.enabled !== 'boolean') {
      throw platformControlsError('INVALID_PLATFORM_CONTROLS', `Le réglage « ${key} » doit préciser s’il est activé.`);
    }
    const rawReason = service.reason == null ? '' : String(service.reason);
    const reason = rawReason.trim();
    if (reason.length > 500) {
      throw platformControlsError('INVALID_PLATFORM_REASON', 'Le motif ne peut pas dépasser 500 caractères.');
    }
    if (!service.enabled && reason.length < 3) {
      throw platformControlsError('PLATFORM_REASON_REQUIRED', `Un motif d’au moins 3 caractères est obligatoire pour désactiver « ${key} ».`);
    }
    services[key] = { enabled: service.enabled, reason };
  }

  const version = Number.isSafeInteger(Number(nextVersion))
    ? Number(nextVersion)
    : Number.isSafeInteger(Number(input.configurationVersion)) && Number(input.configurationVersion) > 0
      ? Number(input.configurationVersion)
      : 1;
  return {
    configurationVersion: Math.max(1, version),
    services,
  };
}

function publicPlatformControls(config) {
  const normalized = normalizePlatformControls(config);
  return {
    configurationVersion: normalized.configurationVersion,
    services: Object.fromEntries(PLATFORM_SERVICES.map((key) => {
      const service = normalized.services[key];
      return [key, {
        enabled: service.enabled,
        reason: service.enabled ? '' : (service.reason || DEFAULT_DISABLED_MESSAGES[key]),
      }];
    })),
  };
}

function serviceUnavailableError(controls, serviceKey) {
  const service = controls?.services?.[serviceKey];
  if (!service || service.enabled) return null;
  return platformControlsError(
    SERVICE_ERRORS[serviceKey] || 'PLATFORM_SERVICE_DISABLED',
    service.reason || DEFAULT_DISABLED_MESSAGES[serviceKey] || 'Ce service est temporairement suspendu.',
    503,
  );
}

async function readPlatformControls(database, { forUpdate = false } = {}) {
  const lock = forUpdate ? 'FOR UPDATE' : 'FOR SHARE';
  const result = await database.query(
    `SELECT setting_key, setting_value, updated_at, updated_by_name
       FROM teko_runtime_settings
      WHERE setting_key = ANY($1::text[])
      ${lock}`,
    [['platform_controls', 'withdrawals_enabled']],
  );
  const rows = new Map(result.rows.map((row) => [row.setting_key, row]));
  const stored = rows.get('platform_controls');
  let config;
  if (!stored) {
    config = getDefaultPlatformControls();
  } else {
    try {
      config = normalizePlatformControls(stored.setting_value);
    } catch {
      throw platformControlsError(
        'PLATFORM_CONTROLS_CORRUPT',
        'La configuration de contrôle de la plateforme doit être réparée par un administrateur.',
        503,
      );
    }
  }

  const legacyWithdrawals = rows.get('withdrawals_enabled');
  if (legacyWithdrawals && legacyWithdrawals.setting_value === false) {
    config.services.sellerWithdrawals.enabled = false;
    if (!config.services.sellerWithdrawals.reason) {
      config.services.sellerWithdrawals.reason = DEFAULT_DISABLED_MESSAGES.sellerWithdrawals;
    }
  } else if (legacyWithdrawals && legacyWithdrawals.setting_value === true) {
    config.services.sellerWithdrawals.enabled = true;
  }

  return {
    ...config,
    updatedAt: stored?.updated_at || null,
    updatedByName: stored?.updated_by_name || null,
  };
}

async function persistPlatformControls(database, config, {
  updatedByUserId = null,
  updatedByName = null,
  updatedByTelegramUserId = null,
  updatedByTelegramChatId = null,
} = {}) {
  const normalized = normalizePlatformControls(config);
  const saved = await database.query(
    `INSERT INTO teko_runtime_settings
       (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name,
        updated_by_telegram_user_id, updated_by_telegram_chat_id)
     VALUES ('platform_controls', $1::jsonb, now(), $2, $3, $4, $5)
     ON CONFLICT (setting_key)
     DO UPDATE SET setting_value = EXCLUDED.setting_value,
                   updated_at = now(),
                   updated_by_user_id = EXCLUDED.updated_by_user_id,
                   updated_by_name = EXCLUDED.updated_by_name,
                   updated_by_telegram_user_id = EXCLUDED.updated_by_telegram_user_id,
                   updated_by_telegram_chat_id = EXCLUDED.updated_by_telegram_chat_id
     RETURNING setting_value, updated_at, updated_by_name`,
    [
      JSON.stringify(normalized),
      updatedByUserId,
      updatedByName,
      updatedByTelegramUserId,
      updatedByTelegramChatId,
    ],
  );

  await database.query(
    `INSERT INTO teko_runtime_settings
       (setting_key, setting_value, updated_at, updated_by_user_id, updated_by_name,
        updated_by_telegram_user_id, updated_by_telegram_chat_id)
     VALUES ('withdrawals_enabled', $1::jsonb, now(), $2, $3, $4, $5)
     ON CONFLICT (setting_key)
     DO UPDATE SET setting_value = EXCLUDED.setting_value,
                   updated_at = now(),
                   updated_by_user_id = EXCLUDED.updated_by_user_id,
                   updated_by_name = EXCLUDED.updated_by_name,
                   updated_by_telegram_user_id = EXCLUDED.updated_by_telegram_user_id,
                   updated_by_telegram_chat_id = EXCLUDED.updated_by_telegram_chat_id`,
    [
      JSON.stringify(normalized.services.sellerWithdrawals.enabled),
      updatedByUserId,
      updatedByName,
      updatedByTelegramUserId,
      updatedByTelegramChatId,
    ],
  );

  return {
    ...normalizePlatformControls(saved.rows[0].setting_value),
    updatedAt: saved.rows[0].updated_at,
    updatedByName: saved.rows[0].updated_by_name,
  };
}

module.exports = {
  DEFAULT_DISABLED_MESSAGES,
  PLATFORM_SERVICES,
  SERVICE_ERRORS,
  getDefaultPlatformControls,
  normalizePlatformControls,
  persistPlatformControls,
  publicPlatformControls,
  readPlatformControls,
  serviceUnavailableError,
};
