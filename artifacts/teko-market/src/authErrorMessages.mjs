import { getRateLimitMessage } from './rateLimitMessage.mjs';
import { ACCOUNT_EMAIL_MESSAGE } from './emailPolicy.mjs';

const CONNECTION_UNAVAILABLE = 'Le service de connexion est temporairement indisponible. Réessayez plus tard.';

const LOGIN_MESSAGES = {
  INVALID_CREDENTIALS: 'Adresse e-mail ou mot de passe incorrect.',
  INVALID_EMAIL: ACCOUNT_EMAIL_MESSAGE,
  UNSUPPORTED_EMAIL_DOMAIN: ACCOUNT_EMAIL_MESSAGE,
  TOO_MANY_ATTEMPTS: 'Trop de tentatives de connexion. Attendez un peu avant de réessayer.',
  LOGIN_DISABLED: CONNECTION_UNAVAILABLE,
  API_NOT_CONFIGURED: CONNECTION_UNAVAILABLE,
  API_TIMEOUT: CONNECTION_UNAVAILABLE,
};

export function getLoginErrorMessage(error = {}) {
  const rateLimitMessage = getRateLimitMessage(error);
  if (rateLimitMessage) return rateLimitMessage;
  if (LOGIN_MESSAGES[error?.code]) return LOGIN_MESSAGES[error.code];
  if (Number(error?.status) >= 500 || Number(error?.status) === 408) return CONNECTION_UNAVAILABLE;
  if (error?.name === 'TypeError' || error?.code === 'NETWORK_ERROR') {
    return 'Impossible de joindre le service de connexion. Vérifiez votre connexion Internet puis réessayez.';
  }
  return 'Impossible de vous connecter. Vérifiez votre adresse e-mail et votre mot de passe, puis réessayez.';
}
