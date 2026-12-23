'use strict';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

class TurnstileError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'TurnstileError';
    this.status = status;
    this.code = code;
  }
}

function getTurnstileCredentials(env = process.env) {
  const siteKey = String(env.CF_TURNSTILE_SITE_KEY || '').trim();
  const secretKey = String(env.CF_TURNSTILE_SECRET_KEY || '').trim();
  if (!siteKey && !secretKey) return null;
  if (!siteKey || !secretKey) {
    throw new TurnstileError(
      503,
      'TURNSTILE_CONFIGURATION_INCOMPLETE',
      'La vérification de sécurité n’est pas correctement configurée.',
    );
  }
  return { siteKey, secretKey };
}

function getPublicTurnstileConfig(env = process.env) {
  const credentials = getTurnstileCredentials(env);
  return credentials
    ? { enabled: true, siteKey: credentials.siteKey }
    : { enabled: false, siteKey: null };
}

async function verifyTurnstile({
  token,
  action,
  expectedHostname,
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  const credentials = getTurnstileCredentials(env);
  if (!credentials) return { enabled: false };

  const responseToken = String(token || '').trim();
  if (!responseToken || responseToken.length > 2048) {
    throw new TurnstileError(
      403,
      'TURNSTILE_REQUIRED',
      'Terminez la vérification de sécurité puis réessayez.',
    );
  }

  if (!expectedHostname || typeof fetchImpl !== 'function') {
    throw new TurnstileError(
      503,
      'TURNSTILE_CONFIGURATION_INVALID',
      'La vérification de sécurité est momentanément indisponible.',
    );
  }

  let verification;
  try {
    const body = new URLSearchParams({
      secret: credentials.secretKey,
      response: responseToken,
    });
    const result = await fetchImpl(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) throw new Error('Turnstile verification request failed');
    verification = await result.json();
  } catch {
    throw new TurnstileError(
      503,
      'TURNSTILE_UNAVAILABLE',
      'La vérification de sécurité est indisponible. Réessayez dans quelques instants.',
    );
  }

  const allowedHost = String(expectedHostname).toLowerCase();
  if (
    verification?.success !== true
    || String(verification.action || '') !== action
    || String(verification.hostname || '').toLowerCase() !== allowedHost
  ) {
    throw new TurnstileError(
      403,
      'TURNSTILE_INVALID',
      'La vérification de sécurité a échoué. Recommencez puis réessayez.',
    );
  }

  return { enabled: true };
}

module.exports = {
  SITEVERIFY_URL,
  TurnstileError,
  getPublicTurnstileConfig,
  getTurnstileCredentials,
  verifyTurnstile,
};
