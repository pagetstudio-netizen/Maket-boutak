'use strict';

const PLATFORM_BALANCES_SQL = `
  SELECT
    (
      SELECT COALESCE(sum(latest_balance.balance_after_xof), 0)::numeric
        FROM (
          SELECT DISTINCT ON (ledger.seller_id, ledger.shop_id)
                 ledger.seller_id, ledger.shop_id, ledger.balance_after_xof
            FROM teko_seller_balance_ledger ledger
            JOIN teko_users seller ON seller.id = ledger.seller_id
           WHERE seller.role = 'Vendeur'
           ORDER BY ledger.seller_id, ledger.shop_id, ledger.created_at DESC, ledger.id DESC
        ) latest_balance
    ) AS seller_balance_total_xof,
    (
      SELECT COALESCE(sum(GREATEST(0, wallet.coins_balance)), 0)::bigint
        FROM (
          SELECT u.id, COALESCE(sum(t.coins_delta), 0)::bigint AS coins_balance
            FROM teko_users u
            LEFT JOIN teko_referral_transactions t ON t.user_id = u.id
           WHERE u.role IN ('Client', 'Vendeur')
           GROUP BY u.id
        ) wallet
    ) AS total_coins_across_accounts`;

async function loadPlatformBalances(queryable) {
  const result = await queryable.query(PLATFORM_BALANCES_SQL);
  const row = result.rows?.[0] || {};
  return {
    sellerTotalBalanceXof: Number(row.seller_balance_total_xof) || 0,
    totalCoinsAcrossAccounts: Number(row.total_coins_across_accounts) || 0,
  };
}

module.exports = {
  PLATFORM_BALANCES_SQL,
  loadPlatformBalances,
};
