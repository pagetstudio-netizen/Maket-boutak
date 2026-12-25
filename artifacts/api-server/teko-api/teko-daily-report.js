'use strict';

const { enqueueTelegramMessage } = require('./teko-telegram');
const { loadPlatformBalances } = require('./teko-platform-balances');

const DASHBOARD_ANALYTICS_SETTING_KEY = 'dashboard_analytics';
const DAILY_REPORT_EVENT_TYPE = 'admin.daily_report';
const DAILY_REPORT_DEDUPE_PREFIX = 'admin-daily-report';

function getTogoReportWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 1);
  const endAt = end.toISOString();
  const startAt = start.toISOString();
  return {
    reportDay: startAt.slice(0, 10),
    startAt,
    endAt,
  };
}

function normalizeProviderFeePercent(value) {
  const percent = Number(value);
  return Number.isFinite(percent) && percent >= 0 && percent <= 100 ? percent : 0;
}

function reportSettings(value) {
  const settings = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    paymentProviderFeePercent: normalizeProviderFeePercent(settings.paymentProviderFeePercent),
    withdrawalProviderFeePercent: normalizeProviderFeePercent(settings.withdrawalProviderFeePercent),
  };
}

async function getDailyAdminReportMetrics(pool, period) {
  const settingResult = await pool.query(
    'SELECT setting_value FROM teko_runtime_settings WHERE setting_key = $1',
    [DASHBOARD_ANALYTICS_SETTING_KEY],
  );
  const settings = reportSettings(settingResult.rows?.[0]?.setting_value);
  const [result, balances] = await Promise.all([
    pool.query(
      `WITH paid_orders AS (
         SELECT o.id, o.total, o.subtotal, o.discount, o.protection_fee, o.payment_method
           FROM teko_orders o
          WHERE o.payment_status = 'paid'
            AND o.refund_status IS DISTINCT FROM 'completed'
            AND o.created_at >= $1 AND o.created_at < $2
       ),
       completed_withdrawals AS (
         SELECT w.amount, w.payout_amount, w.fee_amount
           FROM teko_withdrawals w
          WHERE w.status = 'completed'
            AND w.updated_at >= $1 AND w.updated_at < $2
       ),
       order_item_gross AS (
         SELECT i.order_id, i.seller_id, i.shop_id,
                sum(i.quantity * i.unit_price)::numeric AS order_gross
           FROM teko_order_items i
           JOIN teko_orders o ON o.id = i.order_id
          WHERE o.payment_status = 'paid'
            AND o.refund_status IS DISTINCT FROM 'completed'
          GROUP BY i.order_id, i.seller_id, i.shop_id
       )
       SELECT
         (SELECT count(*)::int FROM teko_users WHERE role IN ('Client', 'Vendeur')) AS users_total,
         (SELECT count(*)::int FROM paid_orders) AS paid_order_count,
         (SELECT COALESCE(sum(total), 0)::numeric FROM paid_orders) AS payment_volume_xof,
         (SELECT COALESCE(sum(GREATEST(subtotal - discount, 0)), 0)::numeric FROM paid_orders) AS purchase_volume_xof,
         (SELECT count(*)::int FROM completed_withdrawals) AS completed_withdrawal_count,
         (SELECT COALESCE(sum(amount), 0)::numeric FROM completed_withdrawals) AS withdrawal_volume_xof,
         (SELECT COALESCE(sum(payout_amount), 0)::numeric FROM completed_withdrawals) AS withdrawal_payout_xof,
         (SELECT COALESCE(sum(protection_fee), 0)::numeric FROM paid_orders) AS buyer_protection_fees_xof,
         (SELECT COALESCE(sum(GREATEST(gross.order_gross - ledger.amount_xof, 0)), 0)::numeric
            FROM teko_seller_balance_ledger ledger
            JOIN order_item_gross gross
              ON gross.order_id = ledger.source_id
             AND gross.seller_id = ledger.seller_id
             AND gross.shop_id = ledger.shop_id
            JOIN teko_orders o ON o.id = ledger.source_id
           WHERE ledger.source_type = 'order_credit'
             AND o.payment_status = 'paid'
             AND o.refund_status IS DISTINCT FROM 'completed'
             AND ledger.created_at >= $1 AND ledger.created_at < $2) AS seller_collection_fees_xof,
         (SELECT COALESCE(sum(fee_amount), 0)::numeric FROM completed_withdrawals) AS seller_withdrawal_fees_xof,
         (SELECT COALESCE(sum(total), 0)::numeric
            FROM paid_orders WHERE payment_method IS DISTINCT FROM 'cash') * $3::numeric / 100
         +
         (SELECT COALESCE(sum(payout_amount), 0)::numeric FROM completed_withdrawals) * $4::numeric / 100
           AS estimated_provider_fees_xof`,
      [
        period.startAt,
        period.endAt,
        settings.paymentProviderFeePercent,
        settings.withdrawalProviderFeePercent,
      ],
    ),
    loadPlatformBalances(pool),
  ]);
  const row = result.rows?.[0] || {};
  const buyerProtectionFeesXof = Number(row.buyer_protection_fees_xof) || 0;
  const sellerCollectionFeesXof = Number(row.seller_collection_fees_xof) || 0;
  const sellerWithdrawalFeesXof = Number(row.seller_withdrawal_fees_xof) || 0;
  const grossCommissionsXof = buyerProtectionFeesXof + sellerCollectionFeesXof + sellerWithdrawalFeesXof;
  const estimatedProviderFeesXof = Number(row.estimated_provider_fees_xof) || 0;
  const paidOrderCount = Number(row.paid_order_count) || 0;
  const completedWithdrawalCount = Number(row.completed_withdrawal_count) || 0;

  return {
    usersTotal: Number(row.users_total) || 0,
    paidOrderCount,
    paymentVolumeXof: Number(row.payment_volume_xof) || 0,
    purchaseVolumeXof: Number(row.purchase_volume_xof) || 0,
    completedWithdrawalCount,
    withdrawalVolumeXof: Number(row.withdrawal_volume_xof) || 0,
    withdrawalPayoutXof: Number(row.withdrawal_payout_xof) || 0,
    transactionCount: paidOrderCount + completedWithdrawalCount,
    buyerProtectionFeesXof,
    sellerCollectionFeesXof,
    sellerWithdrawalFeesXof,
    grossCommissionsXof,
    estimatedProviderFeesXof,
    netCommissionsXof: grossCommissionsXof - estimatedProviderFeesXof,
    ...balances,
  };
}

function formatXof(value) {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(value) || 0)} XOF`;
}

function formatCount(value) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function formatDailyAdminReport(reportDay, metrics) {
  const dayLabel = String(reportDay || '').split('-').reverse().join('/');
  const nextDay = new Date(`${reportDay}T00:00:00.000Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const endDayLabel = Number.isFinite(nextDay.getTime())
    ? nextDay.toISOString().slice(0, 10).split('-').reverse().join('/')
    : dayLabel;
  return [
    'RAPPORT QUOTIDIEN TEKO',
    `Période : du ${dayLabel} 00:00 au ${endDayLabel} 00:00, heure du Togo (GMT)`,
    `Utilisateurs inscrits (clients + vendeurs) : ${formatCount(metrics.usersTotal)}`,
    `Transactions terminées : ${formatCount(metrics.transactionCount)} (${formatCount(metrics.paidOrderCount)} achats payés + ${formatCount(metrics.completedWithdrawalCount)} retraits)`,
    `Paiements reçus : ${formatXof(metrics.paymentVolumeXof)}`,
    `Achats de produits après remises : ${formatXof(metrics.purchaseVolumeXof)}`,
    `Retraits complétés (montant débité) : ${formatXof(metrics.withdrawalVolumeXof)}`,
    `Montant net versé après frais : ${formatXof(metrics.withdrawalPayoutXof)}`,
    `Commissions brutes constatées : ${formatXof(metrics.grossCommissionsXof)}`,
    `  Protection acheteur : ${formatXof(metrics.buyerProtectionFeesXof)}`,
    `  Collecte vendeur : ${formatXof(metrics.sellerCollectionFeesXof)}`,
    `  Retraits : ${formatXof(metrics.sellerWithdrawalFeesXof)}`,
    `Coûts prestataires estimés : ${formatXof(metrics.estimatedProviderFeesXof)}`,
    `Commissions nettes estimées : ${formatXof(metrics.netCommissionsXof)}`,
    `Solde actuel des vendeurs : ${formatXof(metrics.sellerTotalBalanceXof)}`,
    `Teko coins détenus par les clients et vendeurs : ${formatCount(metrics.totalCoinsAcrossAccounts)}`,
  ].join('\n').slice(0, 4000);
}

async function enqueueDailyAdminReport(pool, now = new Date(), dependencies = {}) {
  const period = getTogoReportWindow(now);
  const dedupeKey = `${DAILY_REPORT_DEDUPE_PREFIX}:${period.reportDay}`;
  const existing = await pool.query(
    'SELECT 1 FROM teko_telegram_outbox WHERE dedupe_key = $1 LIMIT 1',
    [dedupeKey],
  );
  if (existing.rowCount) return { queued: false, duplicate: true, reportDay: period.reportDay };

  const loadMetrics = dependencies.loadMetrics || getDailyAdminReportMetrics;
  const enqueueMessage = dependencies.enqueueMessage || enqueueTelegramMessage;
  const metrics = await loadMetrics(pool, period);
  const message = formatDailyAdminReport(period.reportDay, metrics);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const queued = await enqueueMessage(client, DAILY_REPORT_EVENT_TYPE, message, dedupeKey);
    await client.query('COMMIT');
    return { queued: Boolean(queued), duplicate: !queued, reportDay: period.reportDay };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  DAILY_REPORT_DEDUPE_PREFIX,
  DAILY_REPORT_EVENT_TYPE,
  enqueueDailyAdminReport,
  formatDailyAdminReport,
  getDailyAdminReportMetrics,
  getTogoReportWindow,
};
