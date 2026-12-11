import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { calculateSellerWithdrawalAmounts, prepareWithdrawalAccount, SELLER_WITHDRAWAL_OPERATORS, validateSellerWithdrawal } from '../src/sellerWithdrawal.mjs';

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

test('withdrawal fee is deducted from the gross request before calculating the payout', () => {
  assert.deepEqual(calculateSellerWithdrawalAmounts(10000), {
    grossAmount: 10000,
    feeAmount: 400,
    payoutAmount: 9600,
  });
  assert.deepEqual(calculateSellerWithdrawalAmounts(1250), {
    grossAmount: 1250,
    feeAmount: 50,
    payoutAmount: 1200,
  });
  assert.deepEqual(calculateSellerWithdrawalAmounts(0), {
    grossAmount: 0,
    feeAmount: 0,
    payoutAmount: 0,
  });
});

test('withdrawal requests store the gross balance debit, fee, and net payout', async () => {
  const [cart, screen] = await Promise.all([
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8'),
  ]);
  assert.match(cart, /amount: validation\.amount,[\s\S]*?feeAmount: withdrawalAmounts\.feeAmount,[\s\S]*?payoutAmount: withdrawalAmounts\.payoutAmount/);
  assert.match(screen, /Frais de retrait \(\{SELLER_WITHDRAWAL_FEE_RATE \* 100\} %\)/);
  assert.match(screen, /Montant net à recevoir/);
  assert.match(screen, /withdrawal\.payoutAmount != null \? `Net à recevoir : \$\{fcfa\(withdrawal\.payoutAmount\)\}`/);
  assert.match(screen, /Demandé : \{fcfa\(withdrawal\.amount\)\} · Frais/);
});

test('withdrawal KYC reminder disappears once the shop publish gate is available', async () => {
  const dashboard = await readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');
  assert.match(dashboard, /navigation\.navigate\('SellerWithdrawal', \{ promptMissingAccount: true \}\)/);
  assert.match(dashboard, /Retirer de l’argent/);
  assert.match(dashboard, /\{!shop && !hasVerifiedKyc && \(\s*<View style=\{s\.withdrawalKycNotice\}/);
  assert.match(dashboard, /shop && shop\.status !== 'published'/);
  assert.match(dashboard, /Vérification d’identité obligatoire/);
});

test('dashboard withdrawal opens a bottom reminder when no withdrawal account is saved', async () => {
  const [dashboard, screens] = await Promise.all([
    readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8'),
  ]);
  assert.match(dashboard, /navigation\.navigate\('SellerWithdrawal', \{ promptMissingAccount: true \}\)/);
  assert.match(screens, /if \(accounts\.length === 0\) setLinkAccountPromptVisible\(true\)/);
  assert.match(screens, /navigation\.setParams\(\{ promptMissingAccount: false \}\)/);
  assert.match(screens, /justifyContent: 'flex-end'/);
  assert.match(screens, /image_1797004403575\.png/);
  assert.match(screens, /image_1797004431703\.png/);
  assert.match(screens, /Vous n’avez pas encore lié votre compte de retrait/);
  assert.match(screens, /Lier le compte de retrait/);
  const reminderModal = screens.split('visible={linkAccountPromptVisible}')[1]?.split('</Modal>')[0] || '';
  assert.doesNotMatch(reminderModal, /carte bancaire/i);
  assert.match(reminderModal, /navigation\.navigate\('SellerWithdrawalAccount', \{ isNew: true \}\)/);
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

test('withdrawal account page has a return button to the withdrawal flow', async () => {
  const screens = await readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8');
  const accountPage = screens.split('export function SellerWithdrawalAccount')[1];
  assert.match(accountPage, /<SellerPageTitle contentStyle=\{s\.accountTitleRow\}>/);
  assert.match(accountPage, /<BackButton onPress=\{\(\) => goBackOrNavigate\(navigation, 'SellerWithdrawal'\)\} color=\{colors\.forest\} \/>/);
  assert.match(accountPage, /showSellerAccountMenu=\{false\}/);
  assert.match(accountPage, /borderBottomWidth: 1, borderBottomColor: '#E6ECE8'/);
  assert.doesNotMatch(accountPage, /ESPACE VENDEUR|Enregistrez un numéro à votre nom|Vous pourrez le modifier à tout moment|Les informations restent dans cette session de démonstration/);
  assert.match(screens, /accountTitleRow: \{ flexDirection: 'row', alignItems: 'center', gap: 6 \}/);
});
