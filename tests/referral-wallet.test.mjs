import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  addReferralReward,
  generateUniqueReferralCode,
  getReferralWalletSummary,
  isValidReferralCode,
  normalizeReferralCode,
  REFERRAL_REDEMPTION_COINS,
  REFERRAL_REDEMPTION_XOF,
  REFERRAL_REWARD_COINS,
} from '../src/referrals.mjs';

const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const inviteSource = readFileSync(new URL('../src/screens/InviteScreen.js', import.meta.url), 'utf8');
const walletSource = readFileSync(new URL('../src/screens/ReferralWalletScreen.js', import.meta.url), 'utf8');
const authSource = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const referralModuleSource = readFileSync(new URL('../src/referrals.mjs', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const homeSource = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const sellerMenuSource = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');
const profileSource = readFileSync(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');

test('personal referral codes normalize, validate and stay unique', () => {
  assert.equal(normalizeReferralCode('  amina 2026 '), 'AMINA2026');
  assert.equal(isValidReferralCode('AMINA2026'), true);
  assert.equal(isValidReferralCode('AB'), false);
  const code = generateUniqueReferralCode('Amina', '90123456', [{ inviteCode: 'AMINA3456' }]);
  assert.notEqual(code, 'AMINA3456');
  assert.equal(isValidReferralCode(code), true);
});

test('referral wallet calculates earned coins, conversion and available withdrawal balance', () => {
  const ledger = [
    { userId: 'inviter', type: 'reward', coinsDelta: REFERRAL_REWARD_COINS, xofDelta: 0, referredUserId: 'friend-1' },
    { userId: 'inviter', type: 'conversion', coinsDelta: -REFERRAL_REDEMPTION_COINS, xofDelta: REFERRAL_REDEMPTION_XOF },
    { userId: 'inviter', type: 'withdrawal', coinsDelta: 0, xofDelta: -50, status: 'pending' },
    { userId: 'another-user', type: 'reward', coinsDelta: REFERRAL_REWARD_COINS, xofDelta: 0, referredUserId: 'friend-2' },
  ];
  const summary = getReferralWalletSummary(ledger, 'inviter');
  assert.equal(summary.coins, 0);
  assert.equal(summary.commissionXof, 55);
  assert.equal(summary.earnedCoins, 75);
  assert.equal(summary.invitedCount, 1);
  assert.equal(summary.transactions.length, 3);
});

test('an invited account earns one reward only after the caller supplies a confirmed receipt', () => {
  const first = addReferralReward([], {
    referrerId: 'inviter',
    referredUserId: 'friend',
    referredUserName: 'Ami',
    orderId: 'TK1001',
    createdAt: '2026-11-17T10:00:00.000Z',
  });
  const second = addReferralReward(first, {
    referrerId: 'inviter',
    referredUserId: 'friend',
    orderId: 'TK1002',
    createdAt: '2026-11-17T11:00:00.000Z',
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].coinsDelta, REFERRAL_REWARD_COINS);
  assert.equal(second.length, 1);
  assert.equal(addReferralReward([], { referrerId: 'same', referredUserId: 'same' }).length, 0);
});

test('referral attribution is accepted at signup and reward waits for receipt confirmation', () => {
  assert.match(authSource, /Code de parrainage \(facultatif\)/);
  assert.match(authSource, /checkReferralCode\(referralCode\)/);
  assert.match(cartSource, /const referral = checkReferralCode\(account\.referralCode\)/);
  assert.match(cartSource, /referredBy: referral\.referrer\?\.id \|\| null/);
  assert.match(cartSource, /if \(!canConfirmReceipt\(order, getBuyerIdentity\(user\)\)\)/);
  assert.match(cartSource, /addReferralReward\(list/);
  assert.match(cartSource, /receivedConfirmedAt/);
  assert.match(referralModuleSource, /REFERRAL_REWARD_COINS = 75/);
});

test('invite entry opens a branded modal with share and wallet actions, not a copy-link control', () => {
  assert.match(appSource, /name="Invite"[\s\S]*?presentation: 'transparentModal'/);
  assert.match(appSource, /name="ReferralWallet" component=\{ReferralWalletScreen\}/);
  assert.match(homeSource, /Inviter des amis[\s\S]*?Invite/);
  assert.match(sellerMenuSource, /Inviter des amis', 'Invite'/);
  assert.match(profileSource, /Inviter des amis[\s\S]*?Invite/);
  assert.match(inviteSource, /Partager mon invitation/);
  assert.doesNotMatch(inviteSource, /Après ton premier achat payé et la confirmation de réception, je recevrai 75 Teko coins/);
  assert.match(inviteSource, /const APP_DOWNLOAD_LINK = 'https:\/\/myteko\.me\/app\/teko\.html'/);
  assert.match(inviteSource, /Télécharge l’application TEKO ici : \$\{APP_DOWNLOAD_LINK\}/);
  assert.match(inviteSource, /Savoir plus sur mon wallet TEKO/);
  assert.doesNotMatch(inviteSource, /window\.location\.origin|teko:\/\//);
  assert.doesNotMatch(inviteSource, /Copier le lien|copy-outline/);
  assert.match(walletSource, /Convertir \{REFERRAL_REDEMPTION_COINS\} coins en \{REFERRAL_REDEMPTION_XOF\} FCFA/);
  assert.match(walletSource, /Retirer ma commission/);
  assert.match(walletSource, /Historique/);
});

test('wallet header keeps clear spacing inside device safe areas', () => {
  assert.match(walletSource, /SafeAreaView style=\{s\.screen\} edges=\{\['top', 'bottom'\]\}/);
  assert.match(walletSource, /topBar: \{ minHeight: 68, paddingTop: 8/);
  assert.doesNotMatch(walletSource, /Pour le moment, les soldes et demandes sont conservés uniquement pendant cette session/);
});
