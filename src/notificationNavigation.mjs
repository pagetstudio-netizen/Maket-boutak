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
  return { routeName: 'Notifications' };
}
