import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  calculateSellerWithdrawalAmounts,
  prepareWithdrawalAccount,
  SELLER_WITHDRAWAL_OPERATORS,
  validateSellerWithdrawal,
} from '../src/sellerWithdrawal.mjs';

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

test('the same operator can be saved independently for different seller shops', () => {
  const existing = [{ id: 'mixx', operatorId: 'mixx', countryCode: 'TG', shopId: 'shop-1', ownerName: 'Awa Doe', phone: '90000000' }];
  const result = prepareWithdrawalAccount(
    { operatorId: 'mixx', countryCode: 'TG', shopId: 'shop-2', ownerName: 'Awa Doe', phone: '91000000' },
    existing,
    [{ id: 'mixx', countryCode: 'TG', status: 'active', acceptsWithdrawal: true }],
  );
  assert.equal(result.ok, true);
  assert.equal(result.account.shopId, 'shop-2');
});

test('withdrawal requests require approved KYC, a saved account, and an available balance', () => {
  const account = { id: 'mixx', operatorId: 'mixx', phone: '90000000' };
  const operator = { id: 'mixx', minWithdrawalXof: 500, maxWithdrawalXof: 1000000 };
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: false, amount: 1000, available: 5000, account }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 1000, available: 5000 }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 6000, available: 5000, account }).ok, false);
  assert.deepEqual(
    validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 499, available: 5000, account, operator }),
    {
      ok: false,
      code: 'PAYMENT_AMOUNT_BELOW_MINIMUM',
      error: 'Le montant minimum de retrait est de 500 FCFA.',
    },
  );
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 500, available: 5000, account, operator }), { ok: true, amount: 500 });
  const maximumAmount = operator.maxWithdrawalXof;
  const minimumAmount = operator.minWithdrawalXof;
  assert.deepEqual(
    validateSellerWithdrawal({ hasVerifiedKyc: true, amount: maximumAmount + 1, available: 2000000, account, operator }),
    {
      ok: false,
      code: 'PAYMENT_AMOUNT_ABOVE_MAXIMUM',
      error: 'Le montant maximum de retrait est de 1 000 000 FCFA.',
    },
  );
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: minimumAmount, available: 5000, account, operator }), { ok: true, amount: minimumAmount });
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: maximumAmount, available: 2000000, account, operator }), { ok: true, amount: maximumAmount });
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 1000, available: 5000, account, operator }), { ok: true, amount: 1000 });
  assert.deepEqual(validateSellerWithdrawal({
    hasVerifiedKyc: true, amount: 1, available: 5000, account, operator: { id: 'mixx', minWithdrawalXof: null, maxWithdrawalXof: null },
  }), { ok: true, amount: 1 });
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

test('seller withdrawal validates the administrator-provided limits and surfaces limit failures as toasts', async () => {
  const account = { operatorId: 'mixx' };
  const operator = { id: 'mixx', minWithdrawalXof: 1500, maxWithdrawalXof: 250000 };
  assert.equal(validateSellerWithdrawal({
    hasVerifiedKyc: true, amount: 1499, available: 300000, account, operator,
  }).code, 'PAYMENT_AMOUNT_BELOW_MINIMUM');
  assert.equal(validateSellerWithdrawal({
    hasVerifiedKyc: true, amount: 250001, available: 300000, account, operator,
  }).code, 'PAYMENT_AMOUNT_ABOVE_MAXIMUM');
  assert.deepEqual(validateSellerWithdrawal({
    hasVerifiedKyc: true, amount: 1500, available: 300000, account, operator,
  }), { ok: true, amount: 1500 });

  const screens = await readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8');
  assert.match(screens, /showActionFeedback\(/);
  assert.match(screens, /Montant inférieur au minimum/);
  assert.match(screens, /Montant supérieur au maximum/);
});

test('withdrawal requests store and display the gross balance debit, fee, and net payout', async () => {
  const [cart, modal, screens, api] = await Promise.all([
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalModal.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(cart, /body: \{\s*shopId: sv\.shop\.id,\s*accountId: account\.id,\s*amount: validation\.amount,\s*\.\.\.\(clientRequestId \? \{ clientRequestId \} : \{\}\),\s*\}/);
  assert.match(api, /Math\.round\(amount \* paymentSettings\.config\.sellerWithdrawalFeePercent \/ 100\)/);
  assert.match(api, /assertAmountLimits\(amount, operator, 'withdrawal'\)/);
  assert.match(api, /feePercent: paymentSettings\.config\.sellerWithdrawalFeePercent/);
  assert.match(api, /payoutAmount = amount - feeAmount/);
  assert.match(modal, /Frais de retrait \(\{withdrawalFeePercent\} %\)/);
  assert.match(modal, /Net à recevoir/);
  assert.match(screens, /withdrawal\.payoutAmount != null \? `Net à recevoir : \$\{fcfa\(withdrawal\.payoutAmount\)\}`/);
  assert.match(screens, /Demandé : \{fcfa\(withdrawal\.amount\)\} · Frais/);
});

test('dashboard withdrawal opens the modal directly from the seller balance card', async () => {
  const dashboard = await readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');
  assert.match(dashboard, /setWithdrawalModalVisible\(true\)/);
  assert.match(dashboard, /<SellerWithdrawalModal[\s\S]*?visible=\{withdrawalModalVisible\}/);
  assert.match(dashboard, /Retirer de l’argent/);
  assert.doesNotMatch(dashboard, /navigate\('SellerWithdrawal'/);
});

test('withdrawal modal shows the account-linking reminder when no account exists', async () => {
  const [modal, app] = await Promise.all([
    readFile(new URL('../src/screens/SellerWithdrawalModal.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
  ]);
  assert.match(modal, /visible=\{visible && accounts\.length === 0 && withdrawalControl\.enabled\}/);
  assert.match(modal, /justifyContent: 'flex-end'/);
  assert.match(modal, /image_1797004403575\.png/);
  assert.match(modal, /image_1797004431703\.png/);
  assert.match(modal, /Vous n’avez pas encore lié votre compte de retrait/);
  assert.match(modal, /Lier le compte de retrait/);
  assert.match(modal, /navigation\.navigate\('SellerWithdrawalAccount'/);
  assert.doesNotMatch(modal, /carte bancaire/i);
  assert.doesNotMatch(app, /name="SellerWithdrawal"/);
});

test('withdrawal modal selects a saved account and requests only the amount', async () => {
  const [modal, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerWithdrawalModal.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(modal, /visible=\{visible && \(accounts\.length > 0 \|\| !withdrawalControl\.enabled\)\}/);
  assert.match(modal, /withdrawalControl\.reason \|\| 'Les retraits vendeurs sont temporairement suspendus\.'/);
  assert.match(modal, /account\.ownerName\} · \{account\.phone\}/);
  assert.match(modal, /setSelectedAccountId\(account\.id\)/);
  assert.match(modal, /Montant\{"\\n"\}/);
  assert.match(modal, /\{submitting \? 'EN COURS…' : 'CONFIRMER'\}/);
  assert.match(modal, /disabled=\{submitting \|\| !withdrawalControl\.enabled/);
  assert.match(modal, /submitLockRef\.current/);
  assert.match(modal, /clientRequestId: requestIdRef\.current\.clientRequestId/);
  assert.match(modal, /Changer/);
  assert.match(modal, /navigation\.navigate\('SellerWithdrawalAccount'/);
  assert.match(modal, /dialogLogo/);
  assert.match(modal, /if \(visible\) \{\s*setAmount\(''\);/);
  assert.match(modal, /placeholder=\{minimumAmount == null \? 'Montant' : String\(minimumAmount\)\}/);
  assert.doesNotMatch(modal, /setAmount\(String\(SELLER_WITHDRAWAL_MIN_AMOUNT\)\)/);
  assert.match(modal, /<ActionFeedbackToast[\s\S]*?nativeModal=\{false\}/);
  assert.doesNotMatch(modal, /ACTION_TOAST_DURATION_MS|setTimeout\(\(\) => setModalToast/);
  assert.match(cart, /const addWithdrawal = async \(\{ amount, accountId, clientRequestId \}, \{ suppressFeedback = false \} = \{\}\) =>/);
  assert.match(cart, /getRateLimitMessage\(error\) \|\|/);
  assert.match(cart, /if \(!suppressFeedback\) showActionFeedback\('Demande de retrait impossible'/);
  assert.match(modal, /minimumAmount == null \? 'sans minimum'/);
  assert.doesNotMatch(modal, /Retirer des fonds|Disponible :|Vérification KYC|aucun transfert réel/i);
  assert.doesNotMatch(modal, /MTN Mobile Money/);
  assert.doesNotMatch(modal, /Nom du titulaire du compte|Numéro de retrait/);
});

test('withdrawal and account pages show both operators with their bundled logos', async () => {
  const [screens, app, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(screens, /function getWithdrawalOperators\(paymentConfig\)/);
  assert.match(screens, /operator\.acceptsWithdrawal/);
  assert.match(screens, /payments\/mixx-tg\.png/);
  assert.match(screens, /payments\/moov-money-flooz\.png/);
  assert.match(screens, /Choisir un opérateur/);
  assert.match(screens, /Modifier le compte/);
  assert.match(app, /name="SellerWithdrawalAccount" component=\{SellerWithdrawalAccount\}/);
  assert.match(cart, /operator: selectedOperator,/);
  assert.match(cart, /withdrawalAccounts:/);
});

test('withdrawal account page returns to the seller dashboard', async () => {
  const screens = await readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8');
  const accountPage = screens.split('export function SellerWithdrawalAccount')[1];
  assert.match(accountPage, /<SellerPageTitle contentStyle=\{s\.accountTitleRow\}>/);
  assert.match(accountPage, /<BackButton onPress=\{\(\) => goBackOrNavigate\(navigation, 'Vendeur'\)\} color=\{colors\.forest\} \/>/);
  assert.match(accountPage, /showSellerAccountMenu=\{false\}/);
  assert.match(accountPage, /borderBottomWidth: 1, borderBottomColor: '#E6ECE8'/);
  assert.doesNotMatch(accountPage, /ESPACE VENDEUR|Enregistrez un numéro à votre nom|Vous pourrez le modifier à tout moment|Les informations restent dans cette session de démonstration/);
  assert.match(screens, /accountTitleRow: \{ flexDirection: 'row', alignItems: 'center', gap: 6 \}/);
});

test('seller settings link directly to withdrawal account management', async () => {
  const [settings, app] = await Promise.all([
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
  ]);

  assert.match(settings, /user\?\.role === 'Vendeur' && <>[\s\S]*?Comptes de retrait[\s\S]*?navigation\.navigate\('SellerWithdrawalAccount'\)/);
  assert.match(app, /name="SellerWithdrawalAccount" component=\{SellerWithdrawalAccount\}/);
});
