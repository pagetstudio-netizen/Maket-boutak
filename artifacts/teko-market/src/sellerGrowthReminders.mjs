const SELLER_REMINDER_ROUTES = {
  complete_shop: 'SellerShop',
  add_products: 'SellerProducts',
  publish_shop: 'SellerShop',
  publish_products: 'SellerProducts',
  certify_shop: 'Certification',
  promote_shop: 'SellerAds',
  create_discount_code: 'SellerCodes',
};

export function isSellerGrowthReminder(notification) {
  return notification?.data?.type === 'seller_growth_reminder'
    && notification?.data?.recipientRole === 'Vendeur';
}

export function selectSellerGrowthReminder(notifications = [], user, settings) {
  if (user?.role !== 'Vendeur' || settings?.notifications === false) return null;
  return [...(Array.isArray(notifications) ? notifications : [])]
    .filter((notification) => isSellerGrowthReminder(notification) && !notification.read)
    .sort((left, right) => (
      new Date(right.createdAt || right.created_at || 0)
      - new Date(left.createdAt || left.created_at || 0)
    ))[0] || null;
}

export function getSellerGrowthReminderRoute(notification) {
  const kind = notification?.data?.reminderKind;
  return SELLER_REMINDER_ROUTES[kind] || 'Notifications';
}
