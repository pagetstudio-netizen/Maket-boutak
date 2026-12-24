export const TEKO_AI_GENERATION_MODES = Object.freeze({
  nameAndDescription: 'name_and_description',
  description: 'description',
});

export function generatedProductFieldPatch(mode, content) {
  const description = typeof content?.description === 'string'
    ? content.description.trim().slice(0, 1200)
    : '';
  if (description.length < 5) {
    throw new Error('TEKO_AI_INVALID_RESPONSE');
  }

  if (mode === TEKO_AI_GENERATION_MODES.nameAndDescription) {
    const name = typeof content?.name === 'string' ? content.name.trim().slice(0, 70) : '';
    if (name.length < 2) throw new Error('TEKO_AI_INVALID_RESPONSE');
    return { name, description };
  }
  if (mode === TEKO_AI_GENERATION_MODES.description) {
    return { description };
  }
  throw new Error('TEKO_AI_INVALID_MODE');
}

export function tekoAiProductErrorMessage(error) {
  const code = String(error?.code || '');
  if (code === 'TEKO_AI_QUOTA_REACHED' || code === 'TEKO_AI_DAILY_LIMIT') {
    return 'Le service TEKO AI a temporairement atteint sa limite gratuite. Veuillez réessayer plus tard.';
  }
  if (code === 'TEKO_AI_IMAGE_REQUIRED') {
    return 'Importez au moins une photo du produit avant de lancer la génération.';
  }
  if (code === 'TEKO_AI_IMAGE_INVALID' || code === 'INVALID_MEDIA_FILE' || code === 'UNSUPPORTED_MEDIA_TYPE') {
    return 'Une photo n’est pas valide. Vérifiez son format JPEG, PNG ou WebP puis réessayez.';
  }
  if (code === 'TEKO_AI_IMAGE_TOO_LARGE' || code === 'TEKO_AI_IMAGES_TOO_LARGE' || code === 'MEDIA_FILE_TOO_LARGE') {
    return 'La taille des photos est trop importante pour TEKO AI. Retirez une photo ou choisissez des fichiers plus légers.';
  }
  if (code === 'TEKO_AI_IMAGE_UNAVAILABLE' || code === 'UPLOAD_FILE_NOT_FOUND') {
    return 'Une photo n’est plus disponible. Réimportez-la depuis la page du produit.';
  }
  if (code === 'TEKO_AI_IMAGE_REIMPORT_REQUIRED') {
    return 'Une ancienne photo n’est pas liée au stockage TEKO. Réimportez-la dans cette fiche avant de lancer la génération.';
  }
  if (code === 'TEKO_AI_NOT_CONFIGURED') {
    return 'Le serveur TEKO ne détecte pas GEMINI_API_KEY. Vérifiez cette variable dans Node.js sur Plesk, puis redémarrez l’API. Les secrets Replit ne sont pas transmis à Plesk.';
  }
  if (code === 'TEKO_AI_TIMEOUT' || code === 'API_TIMEOUT') {
    return 'TEKO AI met trop de temps à répondre. Vérifiez votre connexion puis réessayez.';
  }
  if (code === 'TEKO_AI_INVALID_RESPONSE' || code === 'TEKO_AI_EMPTY_RESPONSE') {
    return 'TEKO AI n’a pas renvoyé une fiche valide. Vos champs sont conservés ; vous pouvez réessayer.';
  }
  if (code === 'TEKO_AI_NETWORK_ERROR' || error?.name === 'TypeError') {
    return 'Connexion à TEKO AI impossible. Vérifiez votre connexion Internet puis réessayez.';
  }
  if (code === 'RATE_LIMITED') {
    return 'Trop de demandes rapprochées. Attendez un moment avant de réessayer.';
  }
  return 'TEKO AI n’a pas pu générer la fiche. Vos informations restent inchangées ; réessayez plus tard.';
}
