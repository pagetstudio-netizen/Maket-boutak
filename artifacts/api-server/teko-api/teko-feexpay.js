const crypto = require('node:crypto');

const API_URLS = {
  sandbox: 'https://sandbox-api.feexpay.me',
  live: 'https://api-v2.feexpay.me',
};
const CALLBACK_PATH = '/v1/feexpay/callback';

class FeexPayError extends Error {
  constructor(message, {
    status = 502, providerStatus = null, failureCode = null,
    requestBody = null, responseBody = null, httpStatus = null,
  } = {}) {
    super(message);
    this.name = 'FeexPayError';
    this.status = status;
    this.providerStatus = providerStatus;
    this.failureCode = failureCode;
    this.requestBody = requestBody;
    this.responseBody = responseBody;
    this.httpStatus = httpStatus;
  }
}

function getFeexPayReadiness(env = process.env) {
  const apiKey = String(env.FEEXPAY_API_KEY || '').trim();
  const shopId = String(env.FEEXPAY_SHOP_ID || '').trim();
  const webhookSecret = String(env.FEEXPAY_WEBHOOK_SECRET || '').trim();
  const rawMode = String(env.FEEXPAY_MODE || '').trim().toLowerCase();
  const mode = rawMode === 'production' ? 'live' : rawMode;
  const modeReady = ['sandbox', 'live'].includes(mode)
    && (mode !== 'sandbox' || apiKey.startsWith('test_key_'))
    && (mode !== 'live' || !apiKey.startsWith('test_key_'));
  let callbackReady = false;
  try {
    const callbackUrl = new URL(String(env.FEEXPAY_CALLBACK_URL || '').trim());
    callbackReady = callbackUrl.protocol === 'https:'
      && Boolean(callbackUrl.hostname)
      && !callbackUrl.username
      && !callbackUrl.password
      && !callbackUrl.search
      && !callbackUrl.hash
      && callbackUrl.pathname.replace(/\/+$/, '') === CALLBACK_PATH;
  } catch {
    callbackReady = false;
  }
  const configured = Boolean(apiKey && shopId && modeReady);
  return {
    configured,
    webhookReady: Boolean(webhookSecret),
    callbackReady,
    ready: configured && Boolean(webhookSecret) && callbackReady,
    mode: modeReady ? mode : 'unconfigured',
  };
}

function feexPayNetwork(countryCode, operatorId) {
  if (String(countryCode || '').trim().toUpperCase() !== 'TG') {
    throw new FeexPayError('FeexPay is currently configured only for Togo.', {
      status: 400,
      failureCode: 'UNSUPPORTED_COUNTRY',
    });
  }
  const operator = String(operatorId || '').trim().toLowerCase();
  if (operator === 'mixx' || operator === 'yas') return 'TOGOCOM TG';
  if (operator === 'moov') return 'MOOV TG';
  throw new FeexPayError(`FeexPay does not support the ${operator || 'selected'} operator in Togo.`, {
    status: 400,
    failureCode: 'UNSUPPORTED_OPERATOR',
  });
}

function feexPayPhoneNumber(number) {
  const digits = String(number || '').replace(/\D/g, '');
  const normalized = digits.length === 8
    ? `228${digits}`
    : digits.length === 13 && digits.startsWith('00228')
      ? digits.slice(2)
      : digits;
  if (!/^228\d{8}$/.test(normalized)) {
    throw new FeexPayError('The Togo mobile money number must contain eight local digits.', {
      status: 400,
      failureCode: 'INVALID_PHONE_NUMBER',
    });
  }
  return normalized;
}

function normalizeFeexPayStatus(value) {
  const status = String(value || '').trim().toLowerCase().replaceAll(' ', '_');
  if (['successful', 'success', 'completed', 'complete'].includes(status)) return 'completed';
  if (['failed', 'failure', 'cancelled', 'canceled', 'expired', 'rejected'].includes(status)) return 'failed';
  return 'pending';
}

function parseProviderBody(text) {
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  } catch {
    return {};
  }
}

function safeProviderMessage(body, fallback) {
  return String(body?.message || body?.responsemsg || body?.error || fallback)
    .replace(/\s+/g, ' ')
    .slice(0, 300);
}

function apiUrl(path, env = process.env) {
  const readiness = getFeexPayReadiness(env);
  if (!readiness.configured) {
    throw new FeexPayError('FeexPay API credentials and mode are not configured on the server.', { status: 503 });
  }
  return `${API_URLS[readiness.mode]}${path}`;
}

async function requestFeexPay(path, { method = 'POST', body, idempotencyKey, env = process.env, timeoutMs = 15000 } = {}) {
  const url = apiUrl(path, env);
  const apiKey = String(env.FEEXPAY_API_KEY || '').trim();
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = String(idempotencyKey);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new FeexPayError(
      error?.name === 'TimeoutError' || error?.name === 'AbortError'
        ? 'FeexPay did not respond before the request timed out.'
        : 'FeexPay could not be reached; the transaction outcome is unknown.',
      {
        status: 502,
        providerStatus: 'unknown',
        requestBody: body === undefined ? { method, path } : body,
      },
    );
  }
  const parsed = parseProviderBody(await response.text());
  if (!response.ok) {
    throw new FeexPayError(safeProviderMessage(parsed, 'FeexPay rejected the transaction request.'), {
      status: response.status,
      providerStatus: 'rejected',
      failureCode: String(parsed.code || parsed.responsecode || '').slice(0, 80) || null,
      requestBody: body === undefined ? { method, path } : body,
      responseBody: parsed,
      httpStatus: response.status,
    });
  }
  return {
    body: parsed,
    requestBody: body === undefined ? { method, path } : body,
    httpStatus: response.status,
  };
}

function normalizeTransaction(body, { requestBody = null, httpStatus = null } = {}) {
  const status = normalizeFeexPayStatus(body.status || body.responsemsg);
  const reference = String(body.reference || body.transaction_reference || '').trim();
  if (!reference || reference.length > 160) {
    throw new FeexPayError('FeexPay did not return a valid transaction reference.', {
      status: 502,
      providerStatus: 'unknown',
    });
  }
  const amount = Number(body.amount);
  return {
    body,
    responseBody: body,
    requestBody,
    httpStatus,
    reference,
    status,
    amount: Number.isFinite(amount) ? amount : null,
    providerTransactionId: String(body.financial_transaction_id || body.transaction_id || body.id || body.transref || '').slice(0, 160) || null,
    phoneNumber: String(body.phoneNumber || body.phone_number || '').slice(0, 40) || null,
    message: safeProviderMessage(body, 'FeexPay transaction received.'),
  };
}

async function createPayin({
  amount, countryCode, operatorId, phoneNumber, callbackInfo, idempotencyKey, env = process.env,
}) {
  const network = feexPayNetwork(countryCode, operatorId);
  const path = network === 'TOGOCOM TG'
    ? '/api/transactions/public/requesttopay/togocom_tg'
    : '/api/transactions/public/requesttopay/moov_tg';
  const body = {
    amount: Number(amount),
    phoneNumber: feexPayPhoneNumber(phoneNumber),
    shop: String(env.FEEXPAY_SHOP_ID || '').trim(),
    callback_info: callbackInfo,
  };
  const result = await requestFeexPay(path, { body, idempotencyKey, env });
  return normalizeTransaction(result.body, result);
}

async function createPayout({
  amount, countryCode, operatorId, phoneNumber, localReference, idempotencyKey, env = process.env,
}) {
  const body = {
    amount: Number(amount),
    phoneNumber: feexPayPhoneNumber(phoneNumber),
    shop: String(env.FEEXPAY_SHOP_ID || '').trim(),
    network: feexPayNetwork(countryCode, operatorId),
    motif: `TEKO${String(localReference || 'transfert').replace(/[^a-z0-9]/gi, '').slice(-26)}`,
  };
  const result = await requestFeexPay('/api/payouts/public/togo', {
    body,
    idempotencyKey,
    env,
  });
  return normalizeTransaction(result.body, result);
}

async function checkPayinStatus(reference, { env = process.env } = {}) {
  const path = `/api/transactions/public/single/status/${encodeURIComponent(String(reference || '').trim())}`;
  const result = await requestFeexPay(path, { method: 'GET', env });
  return normalizeTransaction(result.body, result);
}

async function checkPayoutStatus(reference, { env = process.env } = {}) {
  const path = `/api/payouts/status/public/${encodeURIComponent(String(reference || '').trim())}`;
  const result = await requestFeexPay(path, { method: 'GET', env });
  return normalizeTransaction(result.body, result);
}

function verifyWebhookSignature(rawBody, headers, {
  env = process.env,
  nowSeconds = Date.now() / 1000,
  toleranceSeconds = 300,
} = {}) {
  const timestamp = String(headers['x-feexpay-timestamp'] || '').trim();
  const deliveryId = String(headers['x-feexpay-delivery-id'] || '').trim();
  const event = String(headers['x-feexpay-event'] || '').trim();
  const signatureHeader = String(headers['x-feexpay-signature'] || '').trim();
  const secret = String(env.FEEXPAY_WEBHOOK_SECRET || '').trim();
  if (
    !/^\d{1,12}$/.test(timestamp)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deliveryId)
    || !/^transaction\.[a-z0-9_.-]{1,80}$/i.test(event)
    || !signatureHeader
    || !secret
    || Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds
  ) {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret)
    .update(`${timestamp}.${deliveryId}.`)
    .update(rawBody)
    .digest('hex');
  return signatureHeader.split(',').some((part) => {
    const [version, value] = part.trim().split('=');
    if (version !== 'v1' || !value || !/^[a-f0-9]{64}$/i.test(value)) return false;
    const received = Buffer.from(value, 'hex');
    const calculated = Buffer.from(expected, 'hex');
    return received.length === calculated.length && crypto.timingSafeEqual(received, calculated);
  });
}

function normalizeWebhookEvent(body, headers = {}) {
  const reference = String(body?.reference || '').trim();
  if (!reference || reference.length > 160) {
    throw new FeexPayError('FeexPay webhook reference is invalid.', { status: 400 });
  }
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new FeexPayError('FeexPay webhook amount is invalid.', { status: 400 });
  }
  return {
    reference,
    amount,
    currency: String(body?.currency || body?.currency_code || '').trim().toUpperCase(),
    status: normalizeFeexPayStatus(body?.status || body?.responsemsg),
    event: String(headers['x-feexpay-event'] || '').slice(0, 100),
    callbackInfo: body?.callback_info ?? null,
    providerTransactionId: String(body?.financial_transaction_id || body?.transaction_id || body?.id || body?.transref || '').slice(0, 160) || null,
  };
}

module.exports = {
  CALLBACK_PATH,
  FeexPayError,
  checkPayinStatus,
  checkPayoutStatus,
  createPayin,
  createPayout,
  feexPayNetwork,
  feexPayPhoneNumber,
  getFeexPayReadiness,
  normalizeFeexPayStatus,
  normalizeWebhookEvent,
  verifyWebhookSignature,
};
