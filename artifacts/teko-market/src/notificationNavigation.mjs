export function isValidAdminPopupUrl(value) {
  if (typeof value !== 'string' || value.length < 9 || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && Boolean(url.hostname)
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}

const ADMIN_POPUP_ROUTES = {
  Notifications: { routeName: 'Notifications' },
  Market: { routeName: 'Client', params: { screen: 'Market' } },
  Support: { routeName: 'Support' },
  Contact: { routeName: 'Contact' },
  ClientHome: { routeName: 'Client', params: { screen: 'Accueil' }, role: 'Client' },
  ClientOrders: { routeName: 'Client', params: { screen: 'Commandes' }, role: 'Client' },
  ClientProfile: { routeName: 'Client', params: { screen: 'Profil' }, role: 'Client' },
  Cart: { routeName: 'Cart', role: 'Client' },
  Favorites: { routeName: 'Favoris', role: 'Client' },
  ClientTransactions: { routeName: 'ClientTransactions', role: 'Client' },
  LoyaltyWheel: { routeName: 'LoyaltyWheel', role: 'Client' },
  Vendeur: { routeName: 'Vendeur', role: 'Vendeur' },
  SellerShop: { routeName: 'SellerShop', role: 'Vendeur' },
  SellerProducts: { routeName: 'SellerProducts', role: 'Vendeur' },
  SellerAds: { routeName: 'SellerAds', role: 'Vendeur' },
  SellerKyc: { routeName: 'SellerKyc', role: 'Vendeur' },
  SellerCodes: { routeName: 'SellerCodes', role: 'Vendeur' },
  SellerWallet: { routeName: 'SellerWallet', role: 'Vendeur' },
  SellerTransactions: { routeName: 'SellerTransactions', role: 'Vendeur' },
  SellerAnalytics: { routeName: 'SellerAnalytics', role: 'Vendeur' },
  Certification: { routeName: 'Certification', role: 'Vendeur' },
  SellerReviews: { routeName: 'SellerReviews', role: 'Vendeur' },
};

export function getAdminPopupDestination(target, buttonUrl, user) {
  if (target === 'ExternalUrl') {
    return isValidAdminPopupUrl(buttonUrl)
      ? { type: 'external', url: buttonUrl.trim() }
      : null;
  }
  const key = String(target || '');
  if (!Object.hasOwn(ADMIN_POPUP_ROUTES, key)) return null;
  const destination = ADMIN_POPUP_ROUTES[key];
  if (!destination || (destination.role && destination.role !== user?.role)) return null;
  return {
    type: 'route',
    routeName: destination.routeName,
    ...(destination.params ? { params: destination.params } : {}),
  };
}

export function getNotificationDestination(data = {}, user = null) {
  const type = String(data?.type || '');
  const requestedRoute = String(data?.route || '');

  if (
    user?.role === 'Client'
    && type === 'followed_shop_new_product'
    && data?.shopId
  ) {
    return { routeName: 'SellerProfile', params: { id: String(data.shopId) } };
  }

  if (
    user?.role === 'Vendeur'
    && (type === 'seller_product_review' || requestedRoute === 'SellerReviews')
  ) {
    return { routeName: 'SellerReviews' };
  }
  if (
    user?.role === 'Vendeur'
    && (type === 'certification_expiry' || requestedRoute === 'Certification')
  ) {
    return { routeName: 'Certification' };
  }
  if (
    user?.role === 'Vendeur'
    && (
      type === 'seller_order_received'
      || type === 'seller_account_created'
      || requestedRoute === 'Vendeur'
    )
  ) {
    return { routeName: 'Vendeur' };
  }
  if (
    user?.role === 'Vendeur'
    && (type === 'seller_kyc_reviewed' || requestedRoute === 'SellerKyc')
  ) {
    return { routeName: 'SellerKyc' };
  }
  if (
    user?.role === 'Vendeur'
    && (
      type === 'seller_shop_published'
      || type === 'seller_shop_created'
      || type === 'seller_shop_status_updated'
      || requestedRoute === 'SellerShop'
    )
  ) {
    return { routeName: 'SellerShop' };
  }
  if (
    user?.role === 'Vendeur'
    && (
      type === 'seller_product_status_updated'
      || requestedRoute === 'SellerProducts'
    )
  ) {
    return { routeName: 'SellerProducts' };
  }
  if (user?.role === 'Vendeur' && requestedRoute === 'SellerCodes') {
    return { routeName: 'SellerCodes' };
  }
  if (
    user?.role === 'Vendeur'
    && (type === 'seller_certification_activated' || requestedRoute === 'SellerCertification')
  ) {
    return { routeName: 'Certification' };
  }
  if (
    user?.role === 'Vendeur'
    && (type === 'seller_ad_activated' || requestedRoute === 'SellerAds')
  ) {
    return { routeName: 'SellerAds' };
  }
  return { routeName: 'Notifications' };
}
