export function getLoginErrorMessage(error) {
  if (error?.code === 'LOGIN_DISABLED') {
    return error.message || 'Les connexions sont temporairement suspendues.';
  }
  if (error?.code === 'INVALID_CREDENTIALS') {
    return 'Adresse e-mail ou mot de passe incorrect.';
  }
  return 'Service de connexion indisponible. Veuillez réessayer plus tard.';
}
