'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createDueSellerReminders,
  deliverSellerReminderPushes,
  getSellerGrowthReminder,
  historyAllowsReminder,
} = require('../teko-api-seller-growth-reminders');

const now = Date.parse('2026-12-21T12:00:00.000Z');
const day = 24 * 60 * 60 * 1000;

test('a seller without a shop is reminded after a day or three hours after starting setup', () => {
  const newSeller = {
    account_created_at: new Date(now - 23 * 60 * 60 * 1000).toISOString(),
    profile: {},
  };
  assert.equal(getSellerGrowthReminder(newSeller, now), null);
  assert.equal(getSellerGrowthReminder({
    ...newSeller,
    account_created_at: new Date(now - 25 * 60 * 60 * 1000).toISOString(),
  }, now)?.kind, 'complete_shop');
  assert.equal(getSellerGrowthReminder({
    account_created_at: new Date(now - 20 * 60 * 60 * 1000).toISOString(),
    profile: { sellerOnboarding: { shopCreationStartedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString() } },
  }, now), null);
  assert.match(getSellerGrowthReminder({
    account_created_at: new Date(now - 20 * 60 * 60 * 1000).toISOString(),
    profile: { sellerOnboarding: { shopCreationStartedAt: new Date(now - 4 * 60 * 60 * 1000).toISOString() } },
  }, now).body, /Reprenez-la/);
});

test('a shop reminder only asks for products when none exist', () => {
  const shop = {
    shop_id: 'shop-1',
    shop_name: 'Atelier Afi',
    shop_created_at: new Date(now - 2 * day).toISOString(),
    shop_status: 'draft',
    product_count: 0,
  };
  assert.equal(getSellerGrowthReminder(shop, now)?.kind, 'add_products');
  assert.equal(getSellerGrowthReminder({ ...shop, product_count: 1 }, now)?.kind, undefined);
});

test('growth prompts respect shop approval, KYC, certification and existing campaigns or codes', () => {
  const eligibleShop = {
    shop_id: 'shop-1',
    shop_name: 'Atelier Afi',
    shop_created_at: new Date(now - 20 * day).toISOString(),
    shop_status: 'published',
    shop_visibility: 'public',
    product_count: 3,
    published_product_count: 3,
    kyc_approved: true,
    active_certification_count: 0,
    pending_certification_count: 0,
    active_or_pending_ad_count: 0,
    existing_code_count: 0,
  };
  assert.equal(getSellerGrowthReminder(eligibleShop, now)?.kind, 'certify_shop');
  assert.equal(getSellerGrowthReminder({
    ...eligibleShop,
    shop_data: { cert: true, certificationExpiresAt: '2099-01-01T00:00:00.000Z' },
  }, now)?.kind, 'certify_shop');
  assert.notEqual(getSellerGrowthReminder({
    ...eligibleShop,
    active_certification_count: 1,
  }, now)?.kind, 'certify_shop');
  assert.notEqual(getSellerGrowthReminder({
    ...eligibleShop,
    pending_certification_count: 1,
  }, now)?.kind, 'certify_shop');
  assert.notEqual(getSellerGrowthReminder({
    ...eligibleShop,
    kyc_approved: false,
  }, now)?.kind, 'certify_shop');
  assert.equal(getSellerGrowthReminder({
    ...eligibleShop,
    active_certification_count: 1,
    active_or_pending_ad_count: 1,
    existing_code_count: 1,
  }, now), null);
  assert.equal(getSellerGrowthReminder({
    ...eligibleShop,
    active_certification_count: 1,
    active_or_pending_ad_count: 0,
  }, now)?.kind, 'promote_shop');
  assert.equal(getSellerGrowthReminder({
    ...eligibleShop,
    active_certification_count: 1,
    active_or_pending_ad_count: 1,
  }, now)?.kind, 'create_discount_code');
});

test('seller reminders observe cooldowns across all reminder types and per-step limits', () => {
  const reminder = {
    reminderKey: 'add_products:shop-1',
    cooldownDays: 5,
    maxInWindow: 3,
    windowDays: 30,
  };
  assert.equal(historyAllowsReminder(reminder, [], now), true);
  assert.equal(historyAllowsReminder(reminder, [{
    reminder_key: 'complete_shop:account',
    created_at: new Date(now - 2 * day).toISOString(),
  }], now), false);
  assert.equal(historyAllowsReminder(reminder, [{
    reminder_key: reminder.reminderKey,
    created_at: new Date(now - 4 * day).toISOString(),
  }], now), false);
  assert.equal(historyAllowsReminder(reminder, [1, 2, 3].map((daysAgo) => ({
    reminder_key: reminder.reminderKey,
    created_at: new Date(now - daysAgo * 10 * day).toISOString(),
  })), now), false);
});

test('the daily job saves an actionable seller notification under a database lock', async () => {
  const queries = [];
  const client = {
    async query(sql, values = []) {
      queries.push({ sql, values });
      if (sql.includes('SELECT u.id AS user_id')) {
        return { rows: [{
          user_id: 'seller-1',
          account_created_at: new Date(now - 2 * day).toISOString(),
          profile: {},
          shop_id: null,
        }] };
      }
      if (sql.includes("data->>'reminderKey' AS reminder_key")) return { rows: [] };
      if (sql.includes('INSERT INTO teko_notifications')) {
        return { rows: [{
          id: values[0],
          user_id: values[1],
          title: values[2],
          body: values[3],
          data: JSON.parse(values[4]),
        }] };
      }
      return { rows: [] };
    },
    release() {},
  };
  const created = await createDueSellerReminders({
    async connect() { return client; },
  }, now);

  assert.equal(created.length, 1);
  assert.equal(created[0].data.type, 'seller_growth_reminder');
  assert.equal(created[0].data.reminderKind, 'complete_shop');
  assert.equal(created[0].data.recipientRole, 'Vendeur');
  assert.equal(created[0].data.route, 'SellerShop');
  assert.ok(queries.some(({ sql }) => sql.includes('pg_advisory_xact_lock')));
  assert.ok(queries.some(({ sql }) => sql.includes("COALESCE((user_settings.settings->>'notifications')::boolean, true)")));
});

test('the scheduled sender retries devices that are not registered without duplicating the inbox message', async () => {
  const updates = [];
  const pendingNotification = {
    id: 'growth-reminder-1',
    user_id: 'seller-1',
    title: 'Ajoutez vos premiers produits',
    body: 'Votre boutique n’a pas encore de produit.',
    data: { type: 'seller_growth_reminder', pushAttempts: 0 },
  };
  const pool = {
    async query(sql, values = []) {
      if (sql.includes('SELECT notification.id, notification.user_id')) return { rows: [pendingNotification] };
      if (sql.includes('UPDATE teko_notifications')) updates.push({ sql, values });
      return { rows: [] };
    },
  };
  const summary = await deliverSellerReminderPushes(pool, now, async () => ({
    accepted: 0,
    errors: [],
    reason: 'no_push_token',
  }));

  assert.deepEqual(summary, { sent: 0, waitingForDevice: 1, retrying: 0, failed: 0 });
  assert.equal(updates.length, 1);
  assert.equal(updates[0].values[1], 'pending');
  assert.equal(updates[0].values[2], 0);
  assert.ok(updates[0].values[3]);
});
