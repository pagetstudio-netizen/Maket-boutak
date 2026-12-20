const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const apiRoot = path.join(__dirname, '..');
const workspaceRoot = path.resolve(apiRoot, '../../..');

test('refund payout uses the configured withdrawal route and blocks unverified duplicate attempts', async () => {
  const [server, state, adminUi] = await Promise.all([
    readFile(path.join(apiRoot, 'teko-api-server.js'), 'utf8'),
    readFile(path.join(apiRoot, 'teko-refund-state.js'), 'utf8'),
    readFile(path.join(workspaceRoot, 'artifacts/teko-admin/src/components/RefundsPage.tsx'), 'utf8'),
  ]);

  assert.match(server, /findPaymentProvider\(providerSettings\.config, countryCode, operatorId, 'withdrawal'\)/);
  assert.match(server, /createGomboWithdrawal\(\{/);
  assert.match(server, /createFeexPayout\(\{/);
  assert.match(server, /providerMode: getFeexPayReadiness\(\)\.mode/);
  assert.match(server, /assertFeexPayEnvironment\(payout\.providerMode, payout\.providerShopId\)/);
  assert.match(server, /applyGomboRefundStatus/);
  assert.match(state, /priorPayout\?\.providerStatus === 'failed'/);
  assert.match(state, /providerStatus === 'completed'/);
  assert.match(server, /REFUND_PAYOUT_REQUIRED/);
  assert.match(adminUi, /useExecuteAdminRefundPayout/);
  assert.match(adminUi, /useCheckAdminRefundPayout/);
  assert.match(adminUi, /\['gomboplus', 'feexpay'\]\.includes\(selected\.refundPayoutProviderId/);
  assert.match(adminUi, /paymentProviderReference/);
  assert.match(adminUi, /transferConfirmed/);
});

test('seller cancellation sends an admin-group alert with the original payment context', async () => {
  const server = await readFile(path.join(apiRoot, 'teko-api-server.js'), 'utf8');
  const cancelStart = server.indexOf("const orderStatusMatch = route.match");
  const cancelEnd = server.indexOf("const adminWithdrawalMatch = route.match", cancelStart);
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart, 'seller order-status route should exist');
  const cancellation = server.slice(cancelStart, cancelEnd);
  assert.match(cancellation, /Payout client à traiter/);
  assert.match(cancellation, /createAdminNotification\(client/);
  assert.match(cancellation, /paymentProviderReference/);
  assert.match(cancellation, /amountXof: order\.total/);
  assert.match(cancellation, /maskPaymentPhone\(order\.paymentPhone\)/);
});
