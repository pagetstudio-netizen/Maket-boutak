import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  createAdExpiryNotification,
  createOrderNotificationEvents,
  createReceiptNotificationEvents,
  createSellerReviewNotification,
  isNotificationVisibleToUser,
} from '../src/notificationEvents.mjs';

test('order notifications distinguish buyer confirmation from unverified payment', () => {
  const events = createOrderNotificationEvents({
    id: 'TK1001',
    buyerId: 'id:buyer-1',
    items: [
      { p: { id: 'p1', shopId: 'shop-1' } },
      { p: { id: 'p2', shopId: 'shop-1' } },
      { p: { id: 'p3', shopId: 'shop-2' } },
    ],
  });
  assert.equal(events.length, 3);
  assert.equal(events[0].recipientRole, 'Client');
  assert.match(events[0].body, /paiement reste à vérifier/);
  assert.doesNotMatch(events[0].body, /paiement.*reçu/i);
  assert.deepEqual(events.slice(1).map((event) => event.shopId), ['shop-1', 'shop-2']);
});

test('seller notifications resolve legacy products against the current shop', () => {
  const events = createOrderNotificationEvents({
    id: 'TK1003',
    items: [{ p: { id: 'old-product', seller: 'me' } }],
  }, { fallbackShopId: 'current-shop' });
  assert.equal(events[1].shopId, 'current-shop');
});

test('seller receipt alerts are shop-targeted and only visible to the right account', () => {
  const [event] = createReceiptNotificationEvents({
    id: 'TK1002',
    items: [{ p: { shopId: 'shop-1' } }],
  });
  assert.match(event.body, /client a confirmé la réception/);
  assert.equal(isNotificationVisibleToUser(event, { id: 'seller-1', role: 'Vendeur' }, 'shop-1'), true);
  assert.equal(isNotificationVisibleToUser(event, { id: 'buyer-1', role: 'Client' }, 'shop-1'), false);
  assert.equal(isNotificationVisibleToUser(event, { id: 'seller-1', role: 'Vendeur' }, 'shop-2'), false);
});

test('persisted seller notifications use the shop ID stored inside their data', () => {
  const notification = {
    id: 'notification-1',
    user_id: 'seller-1',
    title: 'Nouvelle commande',
    data: { type: 'seller_order_received', shopId: 'shop-1' },
  };
  const seller = { id: 'seller-1', role: 'Vendeur' };

  assert.equal(isNotificationVisibleToUser(notification, seller, 'shop-1'), true);
  assert.equal(isNotificationVisibleToUser(notification, seller, 'shop-2'), false);
  assert.equal(isNotificationVisibleToUser(notification, seller, ''), false);
});

test('seller notifications from every owned shop remain visible together', () => {
  const seller = { id: 'seller-1', role: 'Vendeur' };
  const ownedShopIds = ['shop-1', 'shop-2'];
  assert.equal(isNotificationVisibleToUser({
    data: { recipientRole: 'Vendeur', shopId: 'shop-2' },
  }, seller, ownedShopIds), true);
  assert.equal(isNotificationVisibleToUser({
    data: { recipientRole: 'Vendeur', shopId: 'shop-3' },
  }, seller, ownedShopIds), false);
});

test('followed-shop product alerts are visible to clients without seller-shop scoping', () => {
  const notification = {
    data: {
      type: 'followed_shop_new_product',
      recipientRole: 'Client',
      shopId: 'shop-followed',
    },
  };
  assert.equal(
    isNotificationVisibleToUser(notification, { id: 'client-1', role: 'Client' }, ''),
    true,
  );
  assert.equal(
    isNotificationVisibleToUser(notification, { id: 'seller-1', role: 'Vendeur' }, 'shop-owned'),
    false,
  );
});

test('review notifications only describe an explicit approval or rejection', () => {
  assert.equal(createSellerReviewNotification({ kind: 'kyc', status: 'pending', shopId: 'shop-1' }), null);
  assert.equal(createSellerReviewNotification({ kind: 'ad', status: 'active', shopId: 'shop-1' }), null);
  assert.equal(createSellerReviewNotification({ kind: 'kyc', status: 'approved' }).title, 'Vérification KYC approuvée');
  assert.equal(createSellerReviewNotification({ kind: 'kyc', status: 'rejected' }).title, 'Vérification KYC refusée');
  assert.equal(createSellerReviewNotification({ kind: 'ad', status: 'rejected' }).title, 'Publicité refusée');
});

test('ad expiry notifications include the campaign target', () => {
  const notification = createAdExpiryNotification({ id: 'product-1', shopId: 'shop-1', name: 'Pagne', days: 7 });
  assert.equal(notification.shopId, 'shop-1');
  assert.equal(notification.campaignId, 'product-1');
  assert.match(notification.body, /Pagne/);
});

test('account notifications come from the API instead of simulated local alerts', async () => {
  const [cart, notificationsScreen, settings, localService, app, api] = await Promise.all([
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/localNotifications.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(cart, /tekoApi\('\/v1\/orders'/);
  assert.match(api, /INSERT INTO teko_notifications/);
  assert.match(api, /route === '\/v1\/notifications'/);
  assert.match(notificationsScreen, /isNotificationVisibleToUser/);
  assert.match(notificationsScreen, /style=\{\[s\.notificationCard/);
  assert.match(notificationsScreen, /notificationBody/);
  assert.doesNotMatch(notificationsScreen, /Les alertes locales s’affichent sur cet appareil/);
  assert.match(notificationsScreen, /refreshControl=\{<RefreshControl/);
  assert.match(notificationsScreen, /notificationUnreadDot/);
  assert.match(cart, /tekoApi\('\/v1\/notifications'\)/);
  assert.match(cart, /setNotifs\(serverNotifications/);
  assert.doesNotMatch(cart, /sendLocalNotification|source: 'local'|localNotifications/);
  assert.match(cart, /\/v1\/notifications\/\$\{encodeURIComponent\(id\)\}\/read/);
  assert.match(settings, /requestLocalNotificationPermission/);
  assert.match(settings, /registerPushDevice\(\)/);
  assert.match(app, /requestFirstLaunchNotificationPermission\(\)/);
  assert.match(app, /registerPushDevice\(\)/);
  assert.match(app, /updateSettings\(\{ notifications: false, promotions: false \}, \{ silent: true \}\)/);
  assert.match(localService, /FileSystem\.writeAsStringAsync\(promptMarkerFile, 'requested'\)/);
  assert.match(localService, /Browsers require a user gesture/);
  assert.doesNotMatch(localService, /sendLocalNotification|scheduleLocalNotification|scheduleNotificationAsync/);
  assert.match(api, /dispatchPushNotification/);
});

test('shop creation and seller administration actions create durable account notifications', async () => {
  const [api, adminRoutes, push, screen] = await Promise.all([
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-admin-routes.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-push.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
  ]);

  assert.match(api, /type: 'seller_shop_created'/);
  assert.match(api, /type: 'seller_account_created'/);
  assert.match(api, /INSERT INTO teko_notifications/);
  assert.match(adminRoutes, /type: 'seller_shop_status_updated'/);
  assert.match(adminRoutes, /type: 'seller_product_status_updated'/);
  assert.match(adminRoutes, /persistSellerNotification/);
  assert.match(push, /recipientRole/);
  assert.match(screen, /sv\.shops[\s\S]*sv\.shop\?\.id/);
  assert.match(screen, /Les annonces de TEKO et les alertes de vos boutiques apparaîtront ici/);
});
