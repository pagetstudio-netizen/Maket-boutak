const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminRouteHandler } = require('../teko-admin-routes');

const today = new Date().toISOString().slice(0, 10);
const admin = { id: 'admin-1', full_name: 'Admin TEKO', admin_role: 'super_admin' };

function createHarness({ settings = {}, totals = {}, balances = {}, series = [] } = {}) {
  const calls = [];
  const permissions = [];
  const saved = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes("RETURNING setting_value->>'resetAt'")) {
        return { rows: [{ reset_at: '2026-12-23T12:00:00.000Z' }], rowCount: 1 };
      }
      if (sql.includes('UPDATE teko_runtime_settings')) saved.push(JSON.parse(params[1]));
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const handler = createAdminRouteHandler({
    pool: {
      async connect() {
        return client;
      },
      async query(sql, params = []) {
        calls.push({ sql, params });
        if (sql.includes('SELECT setting_value FROM teko_runtime_settings')) {
          return { rows: [{ setting_value: settings }], rowCount: 1 };
        }
        if (sql.includes('seller_balance_total_xof')) return { rows: [balances], rowCount: 1 };
        if (sql.includes('AS active_users')) return { rows: [totals], rowCount: 1 };
        if (sql.includes('WITH bounds AS')) return { rows: series, rowCount: series.length };
        if (sql.includes('FROM teko_audit_events')) return { rows: [], rowCount: 0 };
        throw new Error(`Unexpected pool query: ${sql}`);
      },
    },
    ensureAdmin(_user, permission) {
      permissions.push(permission);
    },
    readJson: async (req) => req.body,
    fail(status, code, message) {
      return Object.assign(new Error(message), { status, code });
    },
    sendJson(res, statusCode, body) {
      res.statusCode = statusCode;
      res.body = body;
      return body;
    },
  });
  return {
    calls,
    permissions,
    saved,
    async run(method, path, body = {}) {
      const req = { method, body };
      const res = {};
      await handler(req, res, new URL(`https://api.example.test${path}`), path.split('?')[0], admin);
      return res;
    },
  };
}

test('dashboard applies custom dates and reset baseline and separates revenue from estimated provider costs', async () => {
  const baseline = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const fromDate = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const harness = createHarness({
    settings: {
      resetAt: baseline,
      paymentProviderFeePercent: 2,
      withdrawalProviderFeePercent: 1,
    },
    totals: {
      buyer_protection_fees_xof: '300',
      seller_collection_fees_xof: '200',
      seller_withdrawal_fees_xof: '400',
      estimated_provider_fees_xof: '125',
    },
    balances: {
      seller_balance_total_xof: '15200.50',
      total_coins_across_accounts: '875',
    },
    series: [{ date: today, orders: '2', gross_xof: '10000', registrations: '3', active_sellers: '1' }],
  });
  const response = await harness.run('GET', `/v1/admin/dashboard?fromDate=${fromDate}&toDate=${today}`);

  assert.equal(harness.permissions[0], 'dashboard.read');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.range, { fromDate, toDate: today, resetAt: baseline });
  assert.equal(response.body.commissionSettings.paymentProviderFeePercent, 2);
  assert.equal(response.body.totals.grossCommissionsXof, 900);
  assert.equal(response.body.totals.estimatedProviderFeesXof, 125);
  assert.equal(response.body.totals.netCommissionsXof, 775);
  assert.equal(response.body.totals.sellerTotalBalanceXof, 15200.5);
  assert.equal(response.body.totals.totalCoinsAcrossAccounts, 875);
  assert.equal(response.body.totals.users, 0);
  assert.equal(response.body.series[0].activeSellers, 1);

  const totalsQuery = harness.calls.find(({ sql }) => sql.includes('AS active_users'));
  assert.equal(totalsQuery.params[0], baseline);
  assert.equal(totalsQuery.params[2], 2);
  assert.equal(totalsQuery.params[3], 1);
  assert.match(totalsQuery.sql, /refund_status IS DISTINCT FROM 'completed'/);
  assert.match(totalsQuery.sql, /payment_method IS DISTINCT FROM 'cash'/);
});

test('dashboard rejects impossible date values before querying statistics', async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.run('GET', '/v1/admin/dashboard?fromDate=2026-02-30'),
    (error) => error.code === 'INVALID_DATE_RANGE' && error.status === 400,
  );
  assert.equal(harness.calls.length, 0);
});

test('provider cost percentages save under finance permission and remain bounded', async () => {
  const harness = createHarness({ settings: { resetAt: null } });
  const response = await harness.run('PUT', '/v1/admin/dashboard/commission-settings', {
    paymentProviderFeePercent: 2.5,
    withdrawalProviderFeePercent: 1.25,
  });

  assert.equal(harness.permissions[0], 'finance.manage');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    paymentProviderFeePercent: 2.5,
    withdrawalProviderFeePercent: 1.25,
  });
  assert.ok(harness.saved.some((value) => value.paymentProviderFeePercent === 2.5
    && value.withdrawalProviderFeePercent === 1.25));

  await assert.rejects(
    harness.run('PUT', '/v1/admin/dashboard/commission-settings', {
      paymentProviderFeePercent: 101,
      withdrawalProviderFeePercent: 0,
    }),
    (error) => error.code === 'INVALID_PROVIDER_FEE' && error.status === 400,
  );
});

test('reset moves the dashboard baseline and records that no financial rows were deleted', async () => {
  const harness = createHarness();
  const response = await harness.run('POST', '/v1/admin/dashboard/reset');

  assert.equal(harness.permissions[0], 'finance.manage');
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.resetAt, '2026-12-23T12:00:00.000Z');
  const audit = harness.calls.find(({ sql, params }) => sql.includes('INSERT INTO teko_audit_events')
    && params[7] === 'admin.dashboard_statistics_reset');
  assert.ok(audit);
  assert.equal(JSON.parse(audit.params[10]).recordsDeleted, false);
});
