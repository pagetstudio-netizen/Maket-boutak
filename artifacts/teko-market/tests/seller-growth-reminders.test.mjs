import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getSellerGrowthReminderRoute,
  isSellerGrowthReminder,
  selectSellerGrowthReminder,
} from '../src/sellerGrowthReminders.mjs';

test('the seller dashboard only opens the newest unread seller-growth reminder', () => {
  const olderReminder = {
    id: 'old',
    read: false,
    createdAt: '2026-12-20T10:00:00.000Z',
    data: { type: 'seller_growth_reminder', reminderKind: 'add_products', recipientRole: 'Vendeur' },
  };
  const latestReminder = {
    id: 'latest',
    read: false,
    createdAt: '2026-12-21T10:00:00.000Z',
    data: { type: 'seller_growth_reminder', reminderKind: 'certify_shop', recipientRole: 'Vendeur' },
  };
  assert.equal(selectSellerGrowthReminder(
    [olderReminder, { ...latestReminder, read: true }, latestReminder],
    { role: 'Vendeur' },
    { notifications: true },
  )?.id, 'latest');
  assert.equal(selectSellerGrowthReminder([latestReminder], { role: 'Client' }, { notifications: true }), null);
  assert.equal(selectSellerGrowthReminder([latestReminder], { role: 'Vendeur' }, { notifications: false }), null);
  assert.equal(isSellerGrowthReminder({
    data: { type: 'seller_growth_reminder', recipientRole: 'Client' },
  }), false);
});

test('growth reminder actions route to the seller task that is still incomplete', () => {
  assert.equal(getSellerGrowthReminderRoute({
    data: { reminderKind: 'add_products' },
  }), 'SellerProducts');
  assert.equal(getSellerGrowthReminderRoute({
    data: { reminderKind: 'certify_shop' },
  }), 'Certification');
  assert.equal(getSellerGrowthReminderRoute({
    data: { reminderKind: 'create_discount_code' },
  }), 'SellerCodes');
  assert.equal(getSellerGrowthReminderRoute({ data: { reminderKind: 'unknown' } }), 'Notifications');
});

test('the seller dashboard presents the reminder as a dismissible in-app action', async () => {
  const [screen, shopForm, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(screen, /selectSellerGrowthReminder\(notifs, user, settings\)/);
  assert.match(screen, /markNotificationRead\(notification\.id\)/);
  assert.match(screen, /testID="seller-growth-reminder-action"/);
  assert.match(screen, /testID="seller-growth-reminder-dismiss"/);
  assert.match(shopForm, /markSellerShopSetupStarted\(\)/);
  assert.match(cart, /shopCreationStartedAt/);
  assert.match(cart, /markSellerShopSetupCompleted/);
});
