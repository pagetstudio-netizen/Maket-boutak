'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FOLLOWED_SHOP_PRODUCT_BODY,
  FOLLOWED_SHOP_PRODUCT_TITLE,
  createFollowedShopProductNotifications,
} = require('../teko-shop-follow-notifications');

test('new published products create one in-app alert for each client following the shop', async () => {
  const calls = [];
  const db = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes('FROM teko_shop_follows')) {
        return { rows: [{ user_id: 'client-1' }, { user_id: 'client-1' }, { user_id: 'client-2' }] };
      }
      if (sql.includes('INSERT INTO teko_notifications')) {
        return { rows: [{ user_id: 'client-1' }, { user_id: 'client-2' }] };
      }
      throw new Error('Unexpected database query.');
    },
  };

  const recipients = await createFollowedShopProductNotifications(db, {
    ownerId: 'seller-1',
    shopId: 'shop-1',
    productId: 'product-1',
  });

  assert.deepEqual(recipients, ['client-1', 'client-2']);
  assert.match(calls[0].sql, /u\.role = 'Client'/);
  assert.match(calls[0].sql, /s\.status = 'published'/);
  assert.match(calls[0].sql, /s\.visibility <> 'private'/);
  assert.deepEqual(calls[0].params, ['shop-1', 'seller-1']);
  assert.match(calls[1].sql, /INSERT INTO teko_notifications/);
  assert.equal(calls[1].params[1].length, 2);
  assert.equal(calls[1].params[2], FOLLOWED_SHOP_PRODUCT_TITLE);
  assert.equal(calls[1].params[3], FOLLOWED_SHOP_PRODUCT_BODY);
  assert.deepEqual(JSON.parse(calls[1].params[4]), {
    type: 'followed_shop_new_product',
    route: 'SellerProfile',
    recipientRole: 'Client',
    shopId: 'shop-1',
    productId: 'product-1',
  });
});

test('missing shop or product identifiers do not create follower notifications', async () => {
  const db = { async query() { throw new Error('No query should run.'); } };
  assert.deepEqual(await createFollowedShopProductNotifications(db, { shopId: 'shop-1' }), []);
  assert.deepEqual(await createFollowedShopProductNotifications(db, { productId: 'product-1' }), []);
});
