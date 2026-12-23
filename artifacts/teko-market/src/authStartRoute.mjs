const appRoles = new Set(['Client', 'Vendeur', 'Livreur']);

export function getAuthStartRoute(user) {
  if (!user) return 'Onboarding';
  return appRoles.has(user.role) ? user.role : 'Client';
}
