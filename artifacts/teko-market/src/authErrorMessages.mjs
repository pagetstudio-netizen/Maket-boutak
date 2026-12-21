const CONNECTION_UNAVAILABLE = 'Le service de connexion est temporairement indisponible. Réessayez plus tard.';

const LOGIN_MESSAGES = {
  INVALID_CREDENTIALS: 'Adresse e-mail ou mot de passe incorrect.',
  INVALID_EMAIL: 'Saisissez une adresse e-mail valide.',
  TOO_MANY_ATTEMPTS: 'Trop de tentatives de connexion. Attendez un peu avant de réessayer.',
  LOGIN_DISABLED: CONNECTION_UNAVAILABLE,
  API_NOT_CONFIGURED: CONNECTION_UNAVAILABLE,
  API_TIMEOUT: CONNECTION_UNAVAILABLE,
};

export function getLoginErrorMessage(error = {}) {
  if (LOGIN_MESSAGES[error?.code]) return LOGIN_MESSAGES[error.code];
  if (Number(error?.status) === 429) return LOGIN_MESSAGES.TOO_MANY_ATTEMPTS;
  if (Number(error?.status) >= 500 || Number(error?.status) === 408) return CONNECTION_UNAVAILABLE;
  if (error?.name === 'TypeError' || error?.code === 'NETWORK_ERROR') {
    return 'Impossible de joindre le service de connexion. Vérifiez votre connexion Internet puis réessayez.';
  }
  return 'Impossible de vous connecter. Vérifiez votre adresse e-mail et votre mot de passe, puis réessayez.';
}
