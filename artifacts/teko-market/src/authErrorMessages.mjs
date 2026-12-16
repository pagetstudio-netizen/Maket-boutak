export function getLoginErrorMessage(error, { apiLoginSucceeded = false } = {}) {
  if (error?.code === 'LOGIN_DISABLED') {
    return error.message || 'Les connexions sont temporairement suspendues.';
  }
  if (error?.code === 'INVALID_CREDENTIALS') {
    return 'Vérifiez votre adresse e-mail et votre mot de passe.';
  }
  if (error?.code === 'API_TIMEOUT') {
    return 'Le serveur de connexion ne répond pas assez vite. Réessayez.';
  }
  if (error?.code === 'API_NOT_CONFIGURED') {
    return 'Le service de connexion est mal configuré. Contactez le support.';
  }
  if (error?.status === 429) {
    return 'Trop de tentatives de connexion. Attendez quelques minutes puis réessayez.';
  }

  const status = Number(error?.status);
  const statusText = Number.isInteger(status) && status > 0 ? ` (HTTP ${status})` : '';
  if (apiLoginSucceeded) {
    return `L’API a accepté la connexion, mais le chargement du compte a échoué${statusText}. Réessayez.`;
  }
  if (status >= 500) {
    return `Le serveur de connexion a rencontré une erreur${statusText}. Réessayez.`;
  }
  if (status >= 400) {
    return `L’API a refusé la connexion${statusText}. Vérifiez les informations et réessayez.`;
  }
  if (/network request failed|failed to fetch|networkerror/i.test(String(error?.message || ''))) {
    return 'Impossible de joindre le serveur de connexion. Vérifiez votre connexion Internet.';
  }
  return 'Le service de connexion est indisponible. Réessayez.';
}
