export function getNotificationDestination(data = {}, user = null) {
  const type = String(data?.type || '');
  const requestedRoute = String(data?.route || '');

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
    && (type === 'seller_order_received' || requestedRoute === 'Vendeur')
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
    && (type === 'seller_shop_published' || requestedRoute === 'SellerShop')
  ) {
    return { routeName: 'SellerShop' };
  }
  if (
    user?.role === 'Vendeur'
    && (type === 'seller_ad_activated' || requestedRoute === 'SellerAds')
  ) {
    return { routeName: 'SellerAds' };
  }
  return { routeName: 'Notifications' };
}
