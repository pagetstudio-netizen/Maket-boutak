const { getGomboPlusReadiness, gomboOperatorId } = require('./teko-gomboplus');
const { feexPayNetwork, getFeexPayReadiness } = require('./teko-feexpay');
const { readPaymentConfig } = require('./teko-payment-config');

const PROVIDER_NAMES = {
  manual: 'Traitement manuel',
  gomboplus: 'Gumbo+',
  feexpay: 'FeexPay',
};

function configError(message) {
  return Object.assign(new Error(message), { status: 400, code: 'INVALID_PAYMENT_PROVIDER_CONFIG' });
}

function providerCatalog(env = process.env) {
  const readiness = getGomboPlusReadiness(env);
  const feexReadiness = getFeexPayReadiness(env);
  return [
    {
      id: 'manual',
      name: PROVIDER_NAMES.manual,
      configured: true,
      webhookReady: true,
      callbackReady: true,
      supportsPayment: true,
      supportsWithdrawal: true,
    },
    {
      id: 'gomboplus',
      name: PROVIDER_NAMES.gomboplus,
      configured: readiness.configured,
      webhookReady: readiness.webhookReady,
      callbackReady: readiness.callbackReady,
      supportsPayment: true,
      supportsWithdrawal: true,
    },
    {
      id: 'feexpay',
      name: PROVIDER_NAMES.feexpay,
      configured: feexReadiness.configured,
      webhookReady: feexReadiness.webhookReady,
      callbackReady: feexReadiness.callbackReady,
      supportsPayment: true,
      supportsWithdrawal: true,
      mode: feexReadiness.mode,
    },
  ];
}

function defaultProviderConfig(env = process.env) {
  return {
    configurationVersion: 1,
    routes: [],
    providers: providerCatalog(env),
    targets: [],
  };
}

function normalizeStoredRoutes(input, { nextVersion, env = process.env, requireReady = false } = {}) {
  const routesInput = Array.isArray(input?.routes) ? input.routes : [];
  if (routesInput.length > 1000) throw configError('At most 1000 provider routes are supported.');
  const providerById = new Map(providerCatalog(env).map((provider) => [provider.id, provider]));
  const seen = new Set();
  const routes = routesInput.map((route) => {
    if (!route || typeof route !== 'object' || Array.isArray(route)) {
      throw configError('Each provider route must be an object.');
    }
    const countryCode = String(route.countryCode || '').trim().toUpperCase();
    const operatorId = String(route.operatorId || '').trim().toLowerCase();
    const flow = String(route.flow || '').trim().toLowerCase();
    const providerId = String(route.providerId || '').trim().toLowerCase();
    if (!/^[A-Z]{2}$/.test(countryCode)) throw configError('Provider routes require a two-letter country code.');
    if (!/^[a-z0-9][a-z0-9_-]{1,59}$/.test(operatorId)) throw configError('Provider routes require a valid operator ID.');
    if (!['payment', 'withdrawal'].includes(flow)) throw configError('Provider route flow must be payment or withdrawal.');
    const provider = providerById.get(providerId);
    if (!provider) throw configError(`Provider ${providerId || '(empty)'} is not registered.`);
    if (flow === 'payment' && !provider.supportsPayment) throw configError(`${provider.name} does not support payments.`);
    if (flow === 'withdrawal' && !provider.supportsWithdrawal) throw configError(`${provider.name} does not support withdrawals.`);
    if (providerId === 'gomboplus') {
      try {
        gomboOperatorId(operatorId);
      } catch {
        throw configError(`Gumbo+ does not support operator ${operatorId}.`);
      }
    }
    if (providerId === 'feexpay') {
      try {
        feexPayNetwork(countryCode, operatorId);
      } catch (error) {
        throw configError(error.message);
      }
    }
    if (requireReady && providerId !== 'manual' && !provider.configured) {
      throw configError(`${provider.name} cannot be selected until its server credentials are configured.`);
    }
    if (requireReady && providerId === 'gomboplus' && (!provider.webhookReady || !provider.callbackReady)) {
      throw configError('Gumbo+ requires its server webhook secret and HTTPS callback URL before it can be activated.');
    }
    if (requireReady && providerId === 'feexpay' && (!provider.webhookReady || !provider.callbackReady)) {
      throw configError('FeexPay requires its server webhook secret and HTTPS callback URL before it can be activated.');
    }
    const key = `${countryCode}:${operatorId}:${flow}`;
    if (seen.has(key)) throw configError(`Provider route ${key} is listed more than once.`);
    seen.add(key);
    return { countryCode, operatorId, flow, providerId };
  });
  return {
    configurationVersion: Number.isSafeInteger(nextVersion)
      ? nextVersion
      : Math.max(1, Number(input?.configurationVersion) || 1),
    routes,
  };
}

function buildTargets(paymentConfig) {
  return (paymentConfig?.countries || [])
    .flatMap((country) => (country.operators || []).map((operator) => ({
      countryCode: country.code,
      countryName: country.name,
      operatorId: operator.id,
      operatorName: operator.name,
      acceptsPayment: country.status === 'active' && operator.status === 'active' && operator.acceptsPayment === true,
      acceptsWithdrawal: country.status === 'active' && operator.status === 'active' && operator.acceptsWithdrawal === true,
    })));
}

async function readPaymentProviderConfig(pool, { forUpdate = false, env = process.env } = {}) {
  const [settingResult, paymentSettings] = await Promise.all([
    pool.query(
      `SELECT setting_value, updated_at, updated_by_name
         FROM teko_runtime_settings
        WHERE setting_key = 'payment_provider_config'${forUpdate ? ' FOR UPDATE' : ''}`,
    ),
    readPaymentConfig(pool),
  ]);
  const row = settingResult.rows[0];
  const stored = normalizeStoredRoutes(row?.setting_value || {}, { env });
  const config = {
    ...stored,
    providers: providerCatalog(env),
    targets: buildTargets(paymentSettings.config),
  };
  return {
    config,
    updatedAt: row?.updated_at || null,
    updatedByName: row?.updated_by_name || null,
  };
}

function normalizePaymentProviderRoutes(input, paymentConfig, { nextVersion, env = process.env } = {}) {
  const normalized = normalizeStoredRoutes(input, { nextVersion, env, requireReady: true });
  const targets = new Map(buildTargets(paymentConfig).map((target) => [
    `${target.countryCode}:${target.operatorId}`,
    target,
  ]));
  for (const route of normalized.routes) {
    const target = targets.get(`${route.countryCode}:${route.operatorId}`);
    if (!target) throw configError(`Operator ${route.operatorId} is not configured for ${route.countryCode}.`);
    if (route.flow === 'payment' && !target.acceptsPayment) {
      throw configError(`Operator ${route.operatorId} does not currently accept payments.`);
    }
    if (route.flow === 'withdrawal' && !target.acceptsWithdrawal) {
      throw configError(`Operator ${route.operatorId} does not currently accept withdrawals.`);
    }
  }
  return normalized;
}

function findPaymentProvider(config, countryCode, operatorId, flow) {
  const route = config?.routes?.find((item) =>
    item.countryCode === String(countryCode || '').toUpperCase()
    && item.operatorId === String(operatorId || '').toLowerCase()
    && item.flow === flow);
  return route?.providerId || 'manual';
}

module.exports = {
  buildTargets,
  defaultProviderConfig,
  findPaymentProvider,
  normalizePaymentProviderRoutes,
  normalizeStoredRoutes,
  providerCatalog,
  readPaymentProviderConfig,
};
