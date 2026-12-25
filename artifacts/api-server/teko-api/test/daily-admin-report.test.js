'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  enqueueDailyAdminReport,
  formatDailyAdminReport,
  getDailyAdminReportMetrics,
  getTogoReportWindow,
} = require('../teko-daily-report');
const { loadPlatformBalances } = require('../teko-platform-balances');
const { enqueueTelegramMessage } = require('../teko-telegram');

const reportMetrics = {
  usersTotal: 120,
  paidOrderCount: 8,
  paymentVolumeXof: 125000,
  purchaseVolumeXof: 103000,
  completedWithdrawalCount: 2,
  withdrawalVolumeXof: 20000,
  withdrawalPayoutXof: 19200,
  transactionCount: 10,
  buyerProtectionFeesXof: 3000,
  sellerCollectionFeesXof: 1200,
  sellerWithdrawalFeesXof: 800,
  grossCommissionsXof: 5000,
  estimatedProviderFeesXof: 650,
  netCommissionsXof: 4350,
  sellerTotalBalanceXof: 71500,
  totalCoinsAcrossAccounts: 840,
};

test('daily period uses the previous Togo calendar day at UTC midnight', () => {
  assert.deepEqual(
    getTogoReportWindow(new Date('2026-12-26T00:00:30.000Z')),
    {
      reportDay: '2026-12-25',
      startAt: '2026-12-25T00:00:00.000Z',
      endAt: '2026-12-26T00:00:00.000Z',
    },
  );
});

test('daily report separates purchases, cash flow, commissions, balances, and coin units', () => {
  const message = formatDailyAdminReport('2026-12-25', reportMetrics);

  assert.match(message, /Période : du 25\/12\/2026 00:00 au 26\/12\/2026 00:00, heure du Togo/);
  assert.match(message, /Utilisateurs inscrits .*120/);
  assert.match(message, /Transactions terminées : 10 \(8 achats payés \+ 2 retraits\)/);
  assert.match(message, /Paiements reçus : 125 000 XOF|Paiements reçus : 125 000 XOF/);
  assert.match(message, /Achats de produits après remises : 103 000 XOF|Achats de produits après remises : 103 000 XOF/);
  assert.match(message, /Commissions brutes constatées : 5 000 XOF|Commissions brutes constatées : 5 000 XOF/);
  assert.match(message, /Coûts prestataires estimés/);
  assert.match(message, /Solde actuel des vendeurs/);
  assert.match(message, /Teko coins détenus par les clients et vendeurs : 840/);
});

test('global balances use the last seller-shop ledger state and current client/seller coin wallets', async () => {
  let executedSql = '';
  const pool = {
    async query(sql) {
      executedSql = sql;
      return {
        rows: [{
          seller_balance_total_xof: '71500.50',
          total_coins_across_accounts: '840',
        }],
      };
    },
  };

  assert.deepEqual(await loadPlatformBalances(pool), {
    sellerTotalBalanceXof: 71500.5,
    totalCoinsAcrossAccounts: 840,
  });
  assert.match(executedSql, /DISTINCT ON \(ledger\.seller_id, ledger\.shop_id\)/);
  assert.match(executedSql, /seller\.role = 'Vendeur'/);
  assert.match(executedSql, /u\.role IN \('Client', 'Vendeur'\)/);
  assert.match(executedSql, /GREATEST\(0, wallet\.coins_balance\)/);
});

test('daily metrics use the exact Togo day and report the established fee totals', async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes('teko_runtime_settings')) {
        return { rows: [{ setting_value: { paymentProviderFeePercent: 2, withdrawalProviderFeePercent: 1 } }] };
      }
      if (sql.includes('AS users_total')) {
        return {
          rows: [{
            users_total: '120',
            paid_order_count: '8',
            payment_volume_xof: '125000',
            purchase_volume_xof: '103000',
            completed_withdrawal_count: '2',
            withdrawal_volume_xof: '20000',
            withdrawal_payout_xof: '19200',
            buyer_protection_fees_xof: '3000',
            seller_collection_fees_xof: '1200',
            seller_withdrawal_fees_xof: '800',
            estimated_provider_fees_xof: '650',
          }],
        };
      }
      if (sql.includes('seller_balance_total_xof')) {
        return { rows: [{ seller_balance_total_xof: '71500', total_coins_across_accounts: '840' }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  const period = getTogoReportWindow(new Date('2026-12-26T12:00:00.000Z'));
  const result = await getDailyAdminReportMetrics(pool, period);

  assert.deepEqual(calls[1].params, [
    '2026-12-25T00:00:00.000Z',
    '2026-12-26T00:00:00.000Z',
    2,
    1,
  ]);
  assert.equal(result.transactionCount, 10);
  assert.equal(result.grossCommissionsXof, 5000);
  assert.equal(result.estimatedProviderFeesXof, 650);
  assert.equal(result.netCommissionsXof, 4350);
  assert.equal(result.sellerTotalBalanceXof, 71500);
  assert.equal(result.totalCoinsAcrossAccounts, 840);
});

test('daily report uses one date-keyed outbox entry across retries', async () => {
  const outbox = new Set();
  const enqueued = [];
  const client = {
    async query(sql) {
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rowCount: 1 };
      return { rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async query(_sql, [dedupeKey]) {
      return { rowCount: outbox.has(dedupeKey) ? 1 : 0 };
    },
    async connect() {
      return client;
    },
  };
  const dependencies = {
    async loadMetrics() {
      return reportMetrics;
    },
    async enqueueMessage(_client, eventType, message, dedupeKey) {
      if (outbox.has(dedupeKey)) return false;
      outbox.add(dedupeKey);
      enqueued.push({ eventType, message, dedupeKey });
      return true;
    },
  };
  const runAt = new Date('2026-12-26T00:00:00.000Z');

  const first = await enqueueDailyAdminReport(pool, runAt, dependencies);
  const retry = await enqueueDailyAdminReport(pool, runAt, dependencies);

  assert.deepEqual(first, { queued: true, duplicate: false, reportDay: '2026-12-25' });
  assert.deepEqual(retry, { queued: false, duplicate: true, reportDay: '2026-12-25' });
  assert.equal(enqueued.length, 1);
  assert.equal(enqueued[0].dedupeKey, 'admin-daily-report:2026-12-25');
  assert.match(enqueued[0].message, /RAPPORT QUOTIDIEN TEKO/);
});

test('Telegram outbox reports whether the date-keyed dedupe insert was new', async () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-sent';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '-1001234567890';
  const statements = [];
  const client = {
    async query(sql) {
      statements.push(sql);
      return { rowCount: statements.length === 1 ? 1 : 0 };
    },
  };

  try {
    assert.equal(await enqueueTelegramMessage(client, 'admin.daily_report', 'report', 'admin-daily-report:2026-12-25'), true);
    assert.equal(await enqueueTelegramMessage(client, 'admin.daily_report', 'report', 'admin-daily-report:2026-12-25'), false);
  } finally {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChatId === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
    else process.env.TELEGRAM_ADMIN_CHAT_ID = previousChatId;
  }

  assert.equal(statements.length, 2);
  assert.match(statements[0], /ON CONFLICT \(dedupe_key\) DO NOTHING/);
  assert.match(statements[0], /RETURNING id/);
});
