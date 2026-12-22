export function getGoogleAuthErrorMessage(error) {
  switch (String(error?.code || '')) {
    case 'GOOGLE_TOKEN_INVALID':
    case 'GOOGLE_EMAIL_UNVERIFIED':
      return 'La vérification Google n’a pas abouti. Réessayez avec un compte Google vérifié.';
    case 'INVALID_EMAIL':
    case 'UNSUPPORTED_EMAIL_DOMAIN':
      return 'Bonjour, veuillez utiliser une adresse Gmail ou iCloud valide.';
    case 'GOOGLE_AUTH_NOT_CONFIGURED':
      return 'La connexion Google n’est pas encore configurée sur le serveur TEKO.';
    case 'GOOGLE_ACCOUNT_CONFLICT':
    case 'ACCOUNT_CONFLICT':
      return 'Cette adresse e-mail ou ce numéro est déjà associé à un autre compte.';
    case 'ACCOUNT_DISABLED':
      return 'Ce compte est indisponible. Contactez le centre d’aide TEKO.';
    case 'INVALID_PHONE':
      return 'Saisissez un numéro de téléphone valide.';
    case 'INVALID_REFERRAL_CODE':
      return 'Ce code de parrainage est introuvable.';
    case 'REGISTRATIONS_DISABLED':
      return 'Les inscriptions sont temporairement suspendues.';
    case 'LOGIN_DISABLED':
      return 'Le service de connexion est temporairement indisponible.';
    default:
      return 'Impossible de terminer la connexion Google. Vérifiez votre connexion et réessayez.';
  }
}
