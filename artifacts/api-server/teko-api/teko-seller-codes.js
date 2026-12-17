'use strict';

const SELLER_CODES_QUERY = `
  SELECT c.id, c.shop_id, c.owner_id, c.code, c.status, c.data, c.created_at, c.updated_at,
         COALESCE(usage.uses, 0)::int AS usage_count,
         COALESCE(usage.paid_uses, 0)::int AS paid_usage_count,
         COALESCE(usage.discount_total_xof, 0)::numeric AS discount_total_xof,
         usage.last_used_at
    FROM teko_seller_codes c
    JOIN teko_shops s ON s.id = c.shop_id
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS uses,
             count(*) FILTER (
               WHERE o.payment_status = 'paid'
                 AND o.status <> 'Annulée'
                 AND o.refund_status IS DISTINCT FROM 'completed'
                 AND o.refund_status IS DISTINCT FROM 'refunded'
             )::int AS paid_uses,
             COALESCE(sum(o.discount) FILTER (
               WHERE o.payment_status = 'paid'
                 AND o.status <> 'Annulée'
                 AND o.refund_status IS DISTINCT FROM 'completed'
                 AND o.refund_status IS DISTINCT FROM 'refunded'
             ), 0)::numeric AS discount_total_xof,
             max(o.created_at) AS last_used_at
        FROM teko_orders o
       WHERE o.data->>'promoCodeId' = c.id
          OR (
            o.data->>'promoCodeId' IS NULL
            AND upper(o.data->>'promoCode') = upper(c.code)
            AND (SELECT count(*) FROM teko_seller_codes matching
                  WHERE upper(matching.code) = upper(c.code)) = 1
            AND EXISTS (
              SELECT 1 FROM teko_order_items oi
               WHERE oi.order_id = o.id AND oi.shop_id = c.shop_id
            )
          )
    ) usage ON true
   WHERE c.owner_id = $1 AND s.status <> 'deleted'
     AND ($2::text = '' OR c.shop_id = $2)
   ORDER BY c.updated_at DESC
   LIMIT 300`;

function mapSellerCode(row) {
  return {
    ...(row.data || {}),
    id: row.id,
    shopId: row.shop_id,
    ownerId: row.owner_id,
    code: row.code,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    stats: {
      uses: Number(row.usage_count) || 0,
      paidUses: Number(row.paid_usage_count) || 0,
      discountTotalXof: Number(row.discount_total_xof) || 0,
      lastUsedAt: row.last_used_at || null,
    },
  };
}

async function listSellerCodes(pool, ownerId, shopId = '') {
  const result = await pool.query(SELLER_CODES_QUERY, [ownerId, String(shopId || '')]);
  return result.rows.map(mapSellerCode);
}

module.exports = { SELLER_CODES_QUERY, listSellerCodes, mapSellerCode };
