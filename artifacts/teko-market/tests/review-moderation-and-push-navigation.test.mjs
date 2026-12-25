import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  getAdminPopupDestination,
  getNotificationDestination,
  isValidAdminPopupUrl,
} from '../src/notificationNavigation.mjs';

test('push notifications route to the seller destination that matches their event', () => {
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_product_review', route: 'SellerReviews' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerReviews' });
  assert.deepEqual(getNotificationDestination(
    { type: 'certification_expiry' },
    { role: 'Vendeur' },
  ), { routeName: 'Certification' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_order_received' },
    { role: 'Vendeur' },
  ), { routeName: 'Vendeur' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_kyc_reviewed' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerKyc' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_shop_published' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerShop' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_shop_created' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerShop' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_account_created' },
    { role: 'Vendeur' },
  ), { routeName: 'Vendeur' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_shop_status_updated' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerShop' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_product_status_updated' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerProducts' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_certification_activated' },
    { role: 'Vendeur' },
  ), { routeName: 'Certification' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_growth_reminder', route: 'SellerCodes' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerCodes' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_ad_activated' },
    { role: 'Vendeur' },
  ), { routeName: 'SellerAds' });
  assert.deepEqual(getNotificationDestination(
    { type: 'seller_product_review' },
    { role: 'Client' },
  ), { routeName: 'Notifications' });
  assert.deepEqual(getNotificationDestination(
    { type: 'followed_shop_new_product', shopId: 'shop-1' },
    { role: 'Client' },
  ), { routeName: 'SellerProfile', params: { id: 'shop-1' } });
  assert.deepEqual(getNotificationDestination({}, { role: 'Client' }), { routeName: 'Notifications' });
});

test('administrator popup actions navigate only to registered pages allowed for the account role', () => {
  assert.deepEqual(getAdminPopupDestination('Market', null, { role: 'Vendeur' }), {
    type: 'route',
    routeName: 'Client',
    params: { screen: 'Market' },
  });
  assert.deepEqual(getAdminPopupDestination('ClientOrders', null, { role: 'Client' }), {
    type: 'route',
    routeName: 'Client',
    params: { screen: 'Commandes' },
  });
  assert.deepEqual(getAdminPopupDestination('SellerKyc', null, { role: 'Client' }), null);
  assert.deepEqual(getAdminPopupDestination('NotRegistered', null, { role: 'Client' }), null);
  assert.deepEqual(getAdminPopupDestination('toString', null, { role: 'Client' }), null);
});

test('administrator popup external links must use HTTPS and open through the OS link handler', async () => {
  assert.deepEqual(getAdminPopupDestination(
    'ExternalUrl',
    'https://wa.me/22890000000',
    { role: 'Client' },
  ), { type: 'external', url: 'https://wa.me/22890000000' });
  assert.equal(getAdminPopupDestination('ExternalUrl', 'http://example.com', { role: 'Client' }), null);
  assert.equal(isValidAdminPopupUrl('https://user:pass@example.com'), false);
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  assert.match(app, /Linking\.openURL\(destination\.url\)/);
});

test('sellers can hide or restore reviews and review visibility is enforced by the API', async () => {
  const [sellerScreens, api, schema, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-schema.sql', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);

  assert.match(sellerScreens, /Masquer de la boutique/);
  assert.match(sellerScreens, /Réafficher sur la boutique/);
  assert.match(sellerScreens, /getSellerReviews/);
  assert.match(api, /sellerReviewVisibilityMatch/);
  assert.match(api, /INVALID_REVIEW_VISIBILITY/);
  assert.match(api, /shop\.owner_id = \$3/);
  assert.match(api, /r\.is_hidden = false/);
  assert.match(schema, /is_hidden boolean NOT NULL DEFAULT false/);
  assert.match(schema, /ADD COLUMN IF NOT EXISTS is_hidden/);
  assert.match(cart, /setSellerReviewVisibility/);
});

test('posting a verified review saves an account notification and attempts a push', async () => {
  const api = await readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');
  assert.match(api, /seller_product_review/);
  assert.match(api, /INSERT INTO teko_notifications/);
  assert.match(api, /sendPushToUser\(pool, seller\.seller_id/);
});

test('server-persisted order, payment, KYC, shop, and ad notices request remote push', async () => {
  const api = await readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');
  assert.match(api, /function dispatchPushNotification\(userId/);
  assert.match(api, /dispatchPushNotification\(sellerId/);
  assert.match(api, /dispatchPushNotification\(order\.buyer_id/);
  assert.match(api, /dispatchPushNotification\(notification\.userId/);
  assert.match(api, /dispatchPushNotification\(paymentPush\.userId/);
  assert.match(api, /dispatchPushNotification\(kycPush\.userId/);
  assert.match(api, /dispatchPushNotification\(shopPush\.userId/);
  assert.match(api, /dispatchPushNotificationToUsers\(followedShopUserIds/);
  assert.match(api, /createFollowedShopProductNotifications/);
  assert.match(api, /dispatchPushNotification\(result\.rows\[0\]\.owner_id/);
  assert.match(api, /type: 'buyer_confirmed_receipt'/);
});

test('push response handlers support cold starts and notification-specific destinations', async () => {
  const [app, push, infoScreens, pushServer] = await Promise.all([
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/remotePushNotifications.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-push.js', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /addRemotePushResponseListener/);
  assert.match(app, /getLastRemotePushResponse/);
  assert.match(app, /navigationRef\.navigate\(destination\.routeName, destination\.params\)/);
  assert.match(infoScreens, /navigation\.navigate\(destination\.routeName, destination\.params\)/);
  assert.match(push, /addNotificationResponseReceivedListener/);
  assert.match(pushServer, /sendPushToUser/);
  assert.match(pushServer, /teko-notifications/);
});
