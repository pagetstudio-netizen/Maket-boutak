const { OAuth2Client } = require('google-auth-library');

const DEFAULT_GOOGLE_CLIENT_IDS = Object.freeze([
  '879879477284-311urf9j7mr7kn7hcptrcarn1e01j0de.apps.googleusercontent.com',
  '879879477284-3pf1jkmed2o3io8df9o47fkvf9m36as2.apps.googleusercontent.com',
]);

class GoogleAuthError extends Error {
  constructor(code, status, message) {
    super(message);
    this.name = 'GoogleAuthError';
    this.code = code;
    this.status = status;
  }
}

function configuredGoogleAudiences(value = process.env.GOOGLE_OAUTH_CLIENT_IDS) {
  const configured = String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return configured.length ? configured : [...DEFAULT_GOOGLE_CLIENT_IDS];
}

function normalizeGoogleIdentity(payload, audiences, nowSeconds = Math.floor(Date.now() / 1000)) {
  const acceptedAudiences = new Set(audiences);
  const tokenAudiences = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
  const issuer = String(payload?.iss || '');
  if (!tokenAudiences.some((audience) => acceptedAudiences.has(audience))) {
    throw new GoogleAuthError('GOOGLE_TOKEN_INVALID', 401, 'Google sign-in could not be verified.');
  }
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(issuer)) {
    throw new GoogleAuthError('GOOGLE_TOKEN_INVALID', 401, 'Google sign-in could not be verified.');
  }
  if (!Number.isFinite(Number(payload?.exp)) || Number(payload.exp) <= nowSeconds) {
    throw new GoogleAuthError('GOOGLE_TOKEN_INVALID', 401, 'Google sign-in could not be verified.');
  }

  const sub = String(payload?.sub || '').trim();
  const email = String(payload?.email || '').trim().toLowerCase();
  if (!sub || sub.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new GoogleAuthError('GOOGLE_TOKEN_INVALID', 401, 'Google sign-in could not be verified.');
  }
  if (payload.email_verified !== true && payload.email_verified !== 'true') {
    throw new GoogleAuthError('GOOGLE_EMAIL_UNVERIFIED', 401, 'Verify your Google email address before continuing.');
  }

  const fallbackName = email.split('@')[0];
  const fullName = String(payload.name || [payload.given_name, payload.family_name].filter(Boolean).join(' ') || fallbackName)
    .trim()
    .slice(0, 120);

  return { sub, email, fullName };
}

function createGoogleTokenVerifier({
  client = new OAuth2Client(),
  audiences = configuredGoogleAudiences(),
  nowSeconds,
} = {}) {
  return async function verifyGoogleIdToken(idToken) {
    const token = String(idToken || '').trim();
    if (!token || token.length > 12_000) {
      throw new GoogleAuthError('GOOGLE_TOKEN_INVALID', 401, 'Google sign-in could not be verified.');
    }
    if (!audiences.length) {
      throw new GoogleAuthError('GOOGLE_AUTH_NOT_CONFIGURED', 503, 'Google sign-in is not configured.');
    }

    try {
      const ticket = await client.verifyIdToken({ idToken: token, audience: audiences });
      return normalizeGoogleIdentity(ticket.getPayload(), audiences, nowSeconds);
    } catch (error) {
      if (error instanceof GoogleAuthError) throw error;
      throw new GoogleAuthError('GOOGLE_TOKEN_INVALID', 401, 'Google sign-in could not be verified.');
    }
  };
}

const verifyGoogleIdToken = createGoogleTokenVerifier();

module.exports = {
  DEFAULT_GOOGLE_CLIENT_IDS,
  GoogleAuthError,
  configuredGoogleAudiences,
  createGoogleTokenVerifier,
  normalizeGoogleIdentity,
  verifyGoogleIdToken,
};
