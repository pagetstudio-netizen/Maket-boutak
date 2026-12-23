'use strict';

const { randomUUID } = require('node:crypto');

const FOLLOWED_SHOP_PRODUCT_TITLE = 'Nouveau produit publié';
const FOLLOWED_SHOP_PRODUCT_BODY = 'Bonjour, la boutique que vous suivez vient de publier un produit. Consultez-la pour découvrir ses nouvelles offres et commander en quelques gestes.';

async function createFollowedShopProductNotifications(db, { ownerId, shopId, productId } = {}) {
  const normalizedShopId = String(shopId || '').trim();
  const normalizedProductId = String(productId || '').trim();
  if (!normalizedShopId || !normalizedProductId) return [];

  const followers = await db.query(
    `SELECT f.user_id
       FROM teko_shop_follows f
       JOIN teko_users u ON u.id = f.user_id
       JOIN teko_shops s ON s.id = f.shop_id
      WHERE f.shop_id = $1
        AND f.user_id <> $2
        AND s.status = 'published'
        AND s.visibility <> 'private'
        AND u.role = 'Client'`,
    [normalizedShopId, String(ownerId || '')],
  );
  const userIds = [...new Set(followers.rows.map((row) => String(row.user_id || '').trim()).filter(Boolean))];
  if (!userIds.length) return [];

  const data = {
    type: 'followed_shop_new_product',
    route: 'SellerProfile',
    recipientRole: 'Client',
    shopId: normalizedShopId,
    productId: normalizedProductId,
  };
  const notificationIds = userIds.map(() => `notification-${randomUUID()}`);
  const inserted = await db.query(
    `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
     SELECT notification_id, user_id, 'marketplace', $3, $4, $5::jsonb
       FROM unnest($1::text[], $2::text[]) AS recipients(notification_id, user_id)
     RETURNING user_id`,
    [
      notificationIds,
      userIds,
      FOLLOWED_SHOP_PRODUCT_TITLE,
      FOLLOWED_SHOP_PRODUCT_BODY,
      JSON.stringify(data),
    ],
  );

  return inserted.rows.map((row) => String(row.user_id));
}

module.exports = {
  FOLLOWED_SHOP_PRODUCT_TITLE,
  FOLLOWED_SHOP_PRODUCT_BODY,
  createFollowedShopProductNotifications,
};
