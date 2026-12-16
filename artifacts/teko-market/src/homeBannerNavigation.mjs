export function resolveHomeBannerDestination(banner, clientTabs = false) {
  if (!banner?.clickable) return null;
  const target = String(banner.actionTarget || '');

  if (banner.actionType === 'external') return target ? { type: 'external', url: target } : null;
  if (banner.actionType === 'product') return target ? { type: 'route', route: 'Product', params: { id: target } } : null;
  if (banner.actionType === 'shop') return target ? { type: 'route', route: 'SellerProfile', params: { id: target } } : null;
  if (banner.actionType === 'category') return target ? { type: 'route', route: 'Category', params: { cat: target } } : null;
  if (banner.actionType === 'promotion') return { type: 'promotion' };
  if (banner.actionType !== 'page' && banner.actionType !== 'internal') return null;

  if (target === 'Accueil' || target === 'Market') {
    return { type: 'route', route: 'Client', params: { screen: target } };
  }
  if (target === 'Commandes' || target === 'Profil') {
    return clientTabs
      ? { type: 'route', route: target }
      : { type: 'route', route: 'Client', params: { screen: target } };
  }
  if (target === 'Support' && !clientTabs) {
    return { type: 'route', route: 'Support', params: { topic: 'Vendeurs' } };
  }
  return target ? { type: 'route', route: target } : null;
}
