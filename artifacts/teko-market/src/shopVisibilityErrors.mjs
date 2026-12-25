export function getShopVisibilityFailureMessage(error) {
  const code = String(error?.code || '').toUpperCase();
  const status = Number(error?.status || 0);

  if (code === 'KYC_REQUIRED') {
    return 'Le serveur ne confirme pas encore une vérification KYC approuvée. Actualisez votre dossier KYC puis réessayez.';
  }
  if (code === 'SHOP_NOT_AVAILABLE') {
    return 'Cette boutique est suspendue ou bloquée et ne peut pas être publiée. Contactez l’assistance TEKO.';
  }
  if (code === 'SHOP_REVIEW_REQUIRED' || code === 'SHOP_APPROVAL_REQUIRED') {
    return 'Le serveur Plesk applique encore l’ancienne règle de validation. Il faut déployer la version qui autorise la publication après approbation du KYC.';
  }
  if (code === 'SHOP_NOT_FOUND') {
    return 'La boutique n’a pas été retrouvée. Actualisez votre espace vendeur puis réessayez.';
  }
  if (code === 'AUTH_REQUIRED' || code === 'SESSION_EXPIRED' || status === 401) {
    return 'Votre session a expiré. Reconnectez-vous puis réessayez.';
  }
  if (code === 'API_TIMEOUT' || code === 'REQUEST_CANCELLED' || status === 408 || status === 0) {
    return 'La connexion au serveur TEKO a expiré. Vérifiez votre connexion puis réessayez.';
  }
  if (status >= 500) {
    return 'Le service TEKO est temporairement indisponible. Réessayez dans quelques instants.';
  }
  return 'La visibilité de la boutique n’a pas pu être modifiée. Actualisez votre espace vendeur puis réessayez.';
}
