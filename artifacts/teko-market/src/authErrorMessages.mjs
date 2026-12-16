export function getLoginErrorMessage(error) {
  if (error?.code === 'LOGIN_DISABLED') {
    return error.message || 'Les connexions sont temporairement suspendues.';
  }
  return 'Service de connexion indisponible. Veuillez réessayer plus tard.';
}
