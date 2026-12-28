const crypto = require('node:crypto');

const API_BASE_URL = 'https://api.gomboplus.com';
const CALLBACK_PATH = '/v1/gomboplus/callback';

class GomboPlusError extends Error {
  constructor(message, {
    status = 502, providerStatus = null, failureCode = null,
    requestBody = null, responseBody = null, httpStatus = null,
  } = {}) {
    super(message);
    this.name = 'GomboPlusError';
    this.status = status;
    this.providerStatus = providerStatus;
    this.failureCode = failureCode;
    this.requestBody = requestBody;
    this.responseBody = responseBody;
    this.httpStatus = httpStatus;
  }
}

function getGomboPlusReadiness(env = process.env) {
  const publicKey = String(env.GOMBO_PUBLIC_KEY || '').trim();
  const privateKey = String(env.GOMBO_PRIVATE_KEY || '').trim();
  const webhookSecret = String(env.GOMBO_WEBHOOK_SECRET || '').trim();
  const nextWebhookSecret = String(env.GOMBO_WEBHOOK_SECRET_NEXT || '').trim();
  let callbackReady = false;
  try {
    const callbackUrl = new URL(String(env.GOMBO_CALLBACK_URL || '').trim());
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
  return {
    configured: Boolean(publicKey && privateKey),
    webhookReady: Boolean(webhookSecret || nextWebhookSecret),
    callbackReady,
    ready: Boolean(publicKey && privateKey && (webhookSecret || nextWebhookSecret) && callbackReady),
    mode: publicKey.startsWith('gombo_test_') ? 'test' : publicKey.startsWith('gombo_live_') ? 'production' : 'unknown',
  };
}

function getCallbackUrl(env = process.env) {
  const readiness = getGomboPlusReadiness(env);
  if (!readiness.callbackReady) {
    throw new GomboPlusError('GomboPlus callback URL is not configured as a public HTTPS callback.', { status: 503 });
  }
  return String(env.GOMBO_CALLBACK_URL).trim();
}

function parseProviderBody(text) {
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  } catch {
    return {};
  }
}

function transactionContent(body) {
  return body?.content && typeof body.content === 'object' && !Array.isArray(body.content)
    ? body.content
    : body;
}

function normalizeProviderStatus(value) {
  const status = String(value || '').trim().toLowerCase();
  if (['completed', 'approved', 'success', 'successful'].includes(status)) return 'completed';
  if (['failed', 'rejected', 'cancelled', 'canceled', 'expired'].includes(status)) return 'failed';
  return 'pending';
}

function gomboOperatorId(operatorId) {
  const operator = String(operatorId || '').trim().toLowerCase();
  if (operator === 'mixx') return 'yas';
  if (operator === 'yas' || operator === 'moov') return operator;
  throw new GomboPlusError(`GumboPlus does not support the ${operator || 'selected'} operator for this route.`, {
    status: 400,
    failureCode: 'UNSUPPORTED_OPERATOR',
  });
}

function gomboPhoneNumber(number) {
  const normalized = String(number || '').replace(/\D/g, '');
  if (normalized.length < 8 || normalized.length > 15) {
    throw new GomboPlusError('The mobile money number is invalid for GumboPlus.', {
      status: 400,
      failureCode: 'INVALID_PHONE_NUMBER',
    });
  }
  return normalized;
}

function providerMessage(body) {
  return String(body?.message || body?.detail || body?.error_message || body?.error || 'GomboPlus did not confirm the transaction.')
    .replace(/\s+/g, ' ')
    .slice(0, 300);
}

async function requestGomboPlus(path, payload, { env = process.env, timeoutMs = 15000 } = {}) {
  const readiness = getGomboPlusReadiness(env);
  if (!readiness.configured) {
    throw new GomboPlusError('GomboPlus API keys are not configured on the server.', { status: 503 });
  }
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'X-Public-Key': String(env.GOMBO_PUBLIC_KEY).trim(),
        'X-Private-Key': String(env.GOMBO_PRIVATE_KEY).trim(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new GomboPlusError(
      error?.name === 'TimeoutError' || error?.name === 'AbortError'
        ? 'GomboPlus did not respond before the request timed out.'
        : 'GomboPlus could not be reached; the transaction outcome is unknown.',
      { status: 502, providerStatus: 'unknown', requestBody: payload },
    );
  }
  const body = parseProviderBody(await response.text());
  if (!response.ok) {
    throw new GomboPlusError(providerMessage(body), {
      status: response.status,
      providerStatus: 'rejected',
      failureCode: String(transactionContent(body)?.failure_code || '').slice(0, 80) || null,
      requestBody: payload,
      responseBody: body,
      httpStatus: response.status,
    });
  }
  return {
    body,
    content: transactionContent(body),
    httpStatus: response.status,
    requestBody: payload,
  };
}

async function createDeposit({ amount, country, operator, number, transactionReference, env = process.env }) {
  const result = await requestGomboPlus('/api/mobile-services/mobile-deposit/', {
    amount: String(amount),
    country: String(country),
    operator: gomboOperatorId(operator),
    number: gomboPhoneNumber(number),
    transaction_ref: String(transactionReference),
    callback_url: getCallbackUrl(env),
  }, { env });
  const { body, content } = result;
  return {
    body,
    responseBody: body,
    requestBody: result.requestBody,
    httpStatus: result.httpStatus,
    content,
    status: normalizeProviderStatus(content.status || content.status_message),
    message: providerMessage(body),
  };
}

async function createWithdrawal({ amount, country, operator, number, transactionReference, env = process.env }) {
  const result = await requestGomboPlus('/api/mobile-services/mobile-withdrawal/', {
    amount: String(amount),
    country: String(country),
    operator: gomboOperatorId(operator),
    number: gomboPhoneNumber(number),
    transaction_ref: String(transactionReference),
    callback_url: getCallbackUrl(env),
  }, { env });
  const { body, content } = result;
  return {
    body,
    responseBody: body,
    requestBody: result.requestBody,
    httpStatus: result.httpStatus,
    content,
    status: normalizeProviderStatus(content.status || content.status_message),
    message: providerMessage(body),
  };
}

async function checkTransactionStatus(transactionReference, { env = process.env } = {}) {
  const result = await requestGomboPlus(
    '/api/mobile-services/check-transaction-status/',
    { transaction_reference: String(transactionReference) },
    { env },
  );
  const { body, content } = result;
  return {
    body,
    responseBody: body,
    requestBody: result.requestBody,
    httpStatus: result.httpStatus,
    content,
    status: normalizeProviderStatus(content.status || content.status_message),
    message: providerMessage(body),
  };
}

function verifyCallbackSignature(rawBody, headers, { env = process.env, nowSeconds = Date.now() / 1000 } = {}) {
  const timestamp = String(headers['x-gomboplus-timestamp'] || '').trim();
  const received = String(headers['x-gomboplus-signature'] || '').trim();
  const currentSignature = String(headers['x-gomboplus-signature'] || '').trim();
  const nextSignature = String(headers['x-gomboplus-signature-next'] || '').trim();
  const signatures = [currentSignature, nextSignature].filter(Boolean);
  const secrets = [env.GOMBO_WEBHOOK_SECRET, env.GOMBO_WEBHOOK_SECRET_NEXT]
    .map((secret) => String(secret || '').trim())
    .filter(Boolean);
  if (!timestamp || !/^\d{1,12}$/.test(timestamp) || !signatures.length || !secrets.length) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false;
  return secrets.some((secret) => {
    const expected = `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex')}`;
    const expectedBuffer = Buffer.from(expected);
    return signatures.some((signature) => {
      const receivedBuffer = Buffer.from(signature);
      return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
    });
  });
}

function normalizeCallbackEvent(body) {
  const transactionReference = String(body?.transaction_reference || '').trim();
  const type = String(body?.transaction_type || '').trim().toUpperCase();
  const status = normalizeProviderStatus(body?.status_message);
  if (!transactionReference || transactionReference.length > 100) {
    throw new GomboPlusError('Callback transaction reference is invalid.', { status: 400 });
  }
  if (!['CASHIN', 'CASHOUT'].includes(type)) {
    throw new GomboPlusError('Callback transaction type is not supported.', { status: 400 });
  }
  return {
    transactionReference,
    type,
    status,
    statusMessage: String(body?.status_message || '').trim().slice(0, 80),
    failureCode: String(body?.failure_code || '').slice(0, 80) || null,
    errorMessage: String(body?.error_message || '').replace(/\s+/g, ' ').slice(0, 300) || null,
    providerTransactionId: String(body?.id || body?.transaction_id || '').slice(0, 160) || null,
    amount: Number.isFinite(Number(body?.amount)) ? Number(body.amount) : null,
    currency: String(body?.currency || body?.currency_code || '').trim().toUpperCase() || null,
  };
}

module.exports = {
  CALLBACK_PATH,
  GomboPlusError,
  checkTransactionStatus,
  createDeposit,
  createWithdrawal,
  getCallbackUrl,
  getGomboPlusReadiness,
  gomboOperatorId,
  gomboPhoneNumber,
  normalizeCallbackEvent,
  normalizeProviderStatus,
  transactionContent,
  verifyCallbackSignature,
};
