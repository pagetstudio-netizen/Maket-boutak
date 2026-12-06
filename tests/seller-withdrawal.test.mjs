import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { prepareWithdrawalAccount, SELLER_WITHDRAWAL_OPERATORS, validateSellerWithdrawal } from '../src/sellerWithdrawal.mjs';

test('withdrawal accounts are limited to one Mixx and one Moov account', () => {
  assert.deepEqual(SELLER_WITHDRAWAL_OPERATORS, ['mixx', 'moov']);
  const first = prepareWithdrawalAccount({ operatorId: 'mixx', ownerName: 'Awa Doe', phone: '+228 90 00 00 00' });
  assert.equal(first.ok, true);
  assert.equal(first.account.phone, '+228 90 00 00 00');
  assert.equal(prepareWithdrawalAccount(
    { operatorId: 'mixx', ownerName: 'Awa Doe', phone: '90000000' },
    [first.account],
  ).ok, true);
  const second = prepareWithdrawalAccount(
    { operatorId: 'moov', ownerName: 'Awa Doe', phone: '91000000' },
    [first.account],
  );
  assert.equal(second.ok, true);
  assert.equal(prepareWithdrawalAccount(
    { operatorId: 'other', ownerName: 'Awa Doe', phone: '91000000' },
    [first.account, second.account],
  ).ok, false);
  assert.equal(prepareWithdrawalAccount(
    { operatorId: 'moov', ownerName: 'Awa Doe', phone: '91000000' },
    [first.account, second.account],
  ).ok, true);
});

test('withdrawal requests require approved KYC, a saved account, and an available balance', () => {
  const account = { id: 'mixx', operatorId: 'mixx', phone: '90000000' };
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: false, amount: 1000, available: 5000, account }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 1000, available: 5000 }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 6000, available: 5000, account }).ok, false);
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 1000, available: 5000, account }), { ok: true, amount: 1000 });
});

test('withdrawal KYC reminder disappears once the shop publish gate is available', async () => {
  const dashboard = await readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');
  assert.match(dashboard, /navigation\.navigate\('SellerWithdrawal'\)/);
  assert.match(dashboard, /Retirer de l’argent/);
  assert.match(dashboard, /\{!shop && !hasVerifiedKyc && \(\s*<View style=\{s\.withdrawalKycNotice\}/);
  assert.match(dashboard, /shop && shop\.status !== 'published'/);
  assert.match(dashboard, /Vérification d’identité obligatoire/);
});

test('withdrawal and account pages show both operators with their bundled logos', async () => {
  const [screens, app, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(screens, /name: 'Mixx by Yas'/);
  assert.match(screens, /name: 'Moov Money'/);
  assert.match(screens, /payments\/mixx-tg\.png/);
  assert.match(screens, /payments\/moov-money-flooz\.png/);
  assert.match(screens, /Choisir un opérateur/);
  assert.match(screens, /Modifier le compte/);
  assert.match(app, /name="SellerWithdrawal" component=\{SellerWithdrawal\}/);
  assert.match(app, /name="SellerWithdrawalAccount" component=\{SellerWithdrawalAccount\}/);
  assert.match(cart, /validateSellerWithdrawal\(\{ hasVerifiedKyc, amount, available, account \}\)/);
  assert.match(cart, /withdrawalAccounts:/);
});
