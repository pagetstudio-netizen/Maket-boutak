import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  calculateSellerWithdrawalAmounts,
  prepareWithdrawalAccount,
  SELLER_WITHDRAWAL_MAX_AMOUNT,
  SELLER_WITHDRAWAL_MIN_AMOUNT,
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

test('withdrawal requests require approved KYC, a saved account, and an available balance', () => {
  const account = { id: 'mixx', operatorId: 'mixx', phone: '90000000' };
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: false, amount: 1000, available: 5000, account }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 1000, available: 5000 }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 6000, available: 5000, account }).ok, false);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 499, available: 5000, account }).ok, false);
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: 500, available: 5000, account }), { ok: true, amount: 500 });
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: SELLER_WITHDRAWAL_MIN_AMOUNT - 1, available: 5000, account }).ok, false);
  assert.equal(SELLER_WITHDRAWAL_MIN_AMOUNT, 500);
  assert.equal(SELLER_WITHDRAWAL_MAX_AMOUNT, 1000000);
  assert.equal(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: SELLER_WITHDRAWAL_MAX_AMOUNT + 1, available: 2000000, account }).ok, false);
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: SELLER_WITHDRAWAL_MIN_AMOUNT, available: 5000, account }), { ok: true, amount: SELLER_WITHDRAWAL_MIN_AMOUNT });
  assert.deepEqual(validateSellerWithdrawal({ hasVerifiedKyc: true, amount: SELLER_WITHDRAWAL_MAX_AMOUNT, available: 2000000, account }), { ok: true, amount: SELLER_WITHDRAWAL_MAX_AMOUNT });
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

test('withdrawal requests store and display the gross balance debit, fee, and net payout', async () => {
  const [cart, modal, screens, api] = await Promise.all([
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalModal.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerWithdrawalScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(cart, /body: \{ shopId: sv\.shop\.id, accountId: account\.id, amount: validation\.amount \}/);
  assert.match(api, /const feeAmount = Math\.round\(amount \* 0\.04\)/);
  assert.match(api, /payoutAmount = amount - feeAmount/);
  assert.doesNotMatch(modal, /Frais de retrait|Montant net à recevoir/);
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
  assert.match(modal, /visible=\{visible && accounts\.length === 0\}/);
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
  assert.match(modal, /visible=\{visible && accounts\.length > 0\}/);
  assert.match(modal, /account\.ownerName\} · \{account\.phone\}/);
  assert.match(modal, /setSelectedAccountId\(account\.id\)/);
  assert.match(modal, /Montant\{"\\n"\}/);
  assert.match(modal, /<Text style=\{styles\.submitButtonText\}>CONFIRMER<\/Text>/);
  assert.match(modal, /addWithdrawal\(\{ amount, accountId: selectedAccountId \}, \{ suppressFeedback: true \}\)/);
  assert.match(modal, /Changer/);
  assert.match(modal, /navigation\.navigate\('SellerWithdrawalAccount'/);
  assert.match(modal, /dialogLogo/);
  assert.match(modal, /if \(visible\) \{\s*setAmount\(''\);/);
  assert.match(modal, /placeholder=\{String\(SELLER_WITHDRAWAL_MIN_AMOUNT\)\}/);
  assert.doesNotMatch(modal, /setAmount\(String\(SELLER_WITHDRAWAL_MIN_AMOUNT\)\)/);
  assert.match(modal, /<ActionFeedbackToast[\s\S]*?style=\{\{ top: Math\.max\(insets\.top \+ 12, 24\)/);
  assert.match(cart, /const addWithdrawal = async \(\{ amount, accountId \}, \{ suppressFeedback = false \} = \{\}\) =>/);
  assert.match(cart, /if \(!suppressFeedback\) showActionFeedback\('Demande de retrait impossible'/);
  assert.match(modal, /Min \{SELLER_WITHDRAWAL_MIN_AMOUNT\.toLocaleString\('fr-FR'\)\} FCFA \/ Max \{SELLER_WITHDRAWAL_MAX_AMOUNT\.toLocaleString\('fr-FR'\)\} FCFA/);
  assert.doesNotMatch(modal, /Retirer des fonds|Disponible :|Vérification KYC|Frais de retrait|Montant net à recevoir|aucun transfert réel/i);
  assert.doesNotMatch(modal, /MTN Mobile Money/);
  assert.doesNotMatch(modal, /Nom du titulaire du compte|Numéro de retrait/);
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
  assert.match(app, /name="SellerWithdrawalAccount" component=\{SellerWithdrawalAccount\}/);
  assert.match(cart, /validateSellerWithdrawal\(\{ hasVerifiedKyc, amount, available, account \}\)/);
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
