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
