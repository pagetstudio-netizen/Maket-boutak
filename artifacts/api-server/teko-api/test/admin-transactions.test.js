const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const apiRoot = path.join(__dirname, '..');
const workspaceRoot = path.resolve(apiRoot, '../../..');

test('admin transactions include payins, seller payouts, refund payouts, search and provider status filters', async () => {
  const routes = await readFile(path.join(apiRoot, 'teko-admin-routes.js'), 'utf8');
  assert.match(routes, /route === '\/v1\/admin\/transactions'/);
  assert.match(routes, /'order_payin'/);
  assert.match(routes, /'payment_attempt_payin'/);
  assert.match(routes, /'seller_payout'/);
  assert.match(routes, /'refund_payout'/);
  assert.match(routes, /admin_tx\.last_error_code/);
  assert.match(routes, /adminTransactionFromRow/);
});

test('admin transaction details expose sanitized payloads and keep payout review behind existing guards', async () => {
  const [routes, ui, permissions] = await Promise.all([
    readFile(path.join(apiRoot, 'teko-admin-routes.js'), 'utf8'),
    readFile(path.join(workspaceRoot, 'artifacts/teko-admin/src/components/TransactionsPage.tsx'), 'utf8'),
    readFile(path.join(apiRoot, 'teko-admin-permissions.js'), 'utf8'),
  ]);

  assert.match(routes, /sanitizeProviderPayload\(diagnostics\.requestBody\)/);
  assert.match(routes, /sanitizeProviderPayload\(diagnostics\.responseBody\)/);
  assert.match(routes, /checkAdminRefundPayout\(transactionId\.slice\('refund-'\.length\), user, req\)/);
  assert.match(routes, /ensureAdmin\(user, 'finance\.manage'\)/);
  assert.match(ui, /useVerifyAdminTransaction/);
  assert.match(ui, /navigator\.clipboard\.writeText/);
  assert.match(ui, /useSetAdminWithdrawalStatus/);
  assert.match(ui, /useExecuteAdminRefundPayout/);
  assert.match(ui, /selectedTransaction\.providerStatus === 'failed'/);
  assert.match(permissions, /\['\/v1\/admin\/transactions', 'finance'\]/);
});
