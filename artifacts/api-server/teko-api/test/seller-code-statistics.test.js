'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { listSellerCodes, mapSellerCode, SELLER_CODES_QUERY } = require('../teko-seller-codes');

test('seller code statistics are read for the authenticated owner and optional active shop', async () => {
  let captured;
  const pool = {
    async query(sql, params) {
      captured = { sql, params };
      return {
        rows: [{
          id: 'code-1',
          shop_id: 'shop-1',
          owner_id: 'seller-1',
          code: 'SAVE15',
          status: 'active',
          data: { type: 'percent', value: 15, scope: 'shop' },
          created_at: '2026-12-01T00:00:00.000Z',
          updated_at: '2026-12-10T00:00:00.000Z',
          usage_count: 9,
          paid_usage_count: 6,
          discount_total_xof: '4200.00',
          last_used_at: '2026-12-16T10:30:00.000Z',
        }],
      };
    },
  };

  const codes = await listSellerCodes(pool, 'seller-1', 'shop-1');

  assert.deepEqual(captured.params, ['seller-1', 'shop-1']);
  assert.match(captured.sql, /o\.data->>'promoCodeId' = c\.id/);
  assert.match(captured.sql, /WHERE upper\(matching\.code\) = upper\(c\.code\)\) = 1/);
  assert.match(captured.sql, /oi\.shop_id = c\.shop_id/);
  assert.match(captured.sql, /o\.payment_status = 'paid'/);
  assert.match(captured.sql, /o\.refund_status IS DISTINCT FROM 'completed'/);
  assert.deepEqual(codes[0].stats, {
    uses: 9,
    paidUses: 6,
    discountTotalXof: 4200,
    lastUsedAt: '2026-12-16T10:30:00.000Z',
  });
  assert.equal(codes[0].code, 'SAVE15');
  assert.equal(codes[0].scope, 'shop');
});

test('seller code stats safely default to zero for codes with no matching orders', () => {
  const code = mapSellerCode({
    id: 'code-empty',
    shop_id: 'shop-1',
    owner_id: 'seller-1',
    code: 'WELCOME',
    status: 'draft',
    data: {},
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    usage_count: null,
    paid_usage_count: null,
    discount_total_xof: null,
    last_used_at: null,
  });

  assert.deepEqual(code.stats, { uses: 0, paidUses: 0, discountTotalXof: 0, lastUsedAt: null });
});

test('the usage ledger keeps newer redemptions tied to the exact code record', () => {
  assert.match(SELLER_CODES_QUERY, /o\.data->>'promoCodeId' = c\.id/);
  assert.match(SELLER_CODES_QUERY, /upper\(o\.data->>'promoCode'\) = upper\(c\.code\)/);
});
