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
import { APP_DOWNLOAD_LINK, buildReferralShareMessage } from '../src/referralShare.mjs';

const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const walletSource = readFileSync(new URL('../src/screens/ReferralWalletScreen.js', import.meta.url), 'utf8');
const loyaltyWheelSource = readFileSync(new URL('../src/screens/LoyaltyWheelScreen.js', import.meta.url), 'utf8');
const authSource = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const referralModuleSource = readFileSync(new URL('../src/referrals.mjs', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const homeSource = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const sellerMenuSource = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');
const sellerToolsSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');
const profileSource = readFileSync(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('personal referral codes are short, name-based, truncated, and unique', () => {
  assert.equal(normalizeReferralCode('  amina 2026 '), 'AMINA2026');
  assert.equal(isValidReferralCode('AMINA2026'), true);
  assert.equal(isValidReferralCode('AB'), false);
  assert.equal(generateUniqueReferralCode('Utilisateur Très Long', '90123456'), 'UTILIS');
  const code = generateUniqueReferralCode('Amina', '90123456', [{ inviteCode: 'AMINA' }]);
  assert.equal(code, 'AMINA01');
  assert.equal(isValidReferralCode(code), true);
  assert.ok(code.length <= 8);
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

test('referral wallet ignores malformed ledger rows and accepts numeric account identifiers', () => {
  const summary = getReferralWalletSummary([
    null,
    'invalid row',
    { userId: 42, type: 'reward', coinsDelta: '75', referredUserId: 'friend' },
    { user_id: '42', type: 'conversion', coins_delta: '-75', amount_xof: '105' },
    { userId: 9, type: 'reward', coinsDelta: 100, referredUserId: 'other-friend' },
  ], '42');

  assert.equal(summary.coins, 0);
  assert.equal(summary.commissionXof, 105);
  assert.equal(summary.earnedCoins, 75);
  assert.equal(summary.invitedCount, 1);
  assert.equal(summary.transactions.length, 2);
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
  assert.match(cartSource, /referralCode: String\(account\.referralCode \|\| ''\)\.trim\(\)/);
  assert.match(cartSource, /\/v1\/orders\/\$\{encodeURIComponent\(orderId\)\}\/receipt/);
  assert.match(apiSource, /referral-reward-\$\{user\.id\}/);
  assert.match(apiSource, /received_confirmed_at IS NOT NULL/);
  assert.match(referralModuleSource, /REFERRAL_REWARD_COINS = 75/);
});

test('referral rewards and conversion copy use the centrally managed API configuration', () => {
  assert.match(cartSource, /tekoApi\('\/v1\/referrals\/config'\)/);
  assert.match(cartSource, /data\.referralTransactions[\s\S]*?userId: transaction\.userId \?\? accountId/);
  assert.match(cartSource, /setInterval\(\(\) => \{[\s\S]*?refreshReferralProgramConfig\(\)/);
  assert.match(apiSource, /referralProgram\.rewardCoins/);
  assert.match(apiSource, /calculateReferralConversion\([\s\S]*?body\?\.coins === undefined \? referralProgram\.conversionCoins : body\.coins/);
  assert.match(apiSource, /coinsDelta: -conversion\.coins/);
  assert.match(apiSource, /xofDelta: conversion\.xof/);
  assert.match(cartSource, /body: \{ coins: requestedCoins \}/);
  assert.match(apiSource, /referralTransactions: referrals\.rows\.map\(\(row\) => \(\{ \.\.\.row\.data, id: row\.id, userId: user\.id/);
  assert.match(walletSource, /referralProgramConfig\.rewardCoins/);
  assert.match(walletSource, /referralProgramConfig\.conversionCoins/);
  assert.match(walletSource, /referralProgramConfig\.conversionXof/);
  assert.match(walletSource, /Nombre de coins à convertir/);
  assert.match(walletSource, /testID="referral-conversion-coins-input"/);
  assert.match(walletSource, /convertReferralCoins\(requestedConversionCoins\)/);
  assert.match(walletSource, /conversionEstimatedXof/);
  assert.match(loyaltyWheelSource, /testID="loyalty-conversion-coins-input"/);
  assert.match(loyaltyWheelSource, /convertReferralCoins\(requestedConversionCoins\)/);
  assert.match(loyaltyWheelSource, /conversionEstimatedXof/);
  const supportSource = readFileSync(new URL('../src/screens/SupportScreen.js', import.meta.url), 'utf8');
  assert.match(supportSource, /referralProgramConfig\.conversionCoins/);
  assert.match(supportSource, /referralProgramConfig\.conversionXof/);
});

test('invite shortcuts open the wallet directly without an intermediate invite page', () => {
  assert.match(appSource, /name="ReferralWallet" component=\{CustomerReferralWalletRoute\}/);
  assert.doesNotMatch(appSource, /name="Invite"/);
  assert.match(homeSource, /'Inviter des amis',\s*\(\) => runAuthenticatedMenuAction\('referrals',\s*\(\) => navigation\.getParent\(\)\?\.navigate\('ReferralWallet'\)\)/);
  assert.match(sellerMenuSource, /Inviter des amis', 'ReferralWallet'/);
  assert.match(sellerMenuSource, /navigation\?\.navigate\('ReferralWallet'\)/);
  assert.match(sellerToolsSource, /\['Inviter des amis', 'person-add-outline', 'ReferralWallet'\]/);
  assert.match(profileSource, /id: 'referrals', icon: 'share-social-outline', label: 'Inviter des amis', onPress: go\('ReferralWallet'\)/);
  assert.equal(APP_DOWNLOAD_LINK, 'https://myteko.africa/app/teko.html');
  assert.doesNotMatch(homeSource, /goRoot\('Invite'\)/);
  assert.doesNotMatch(sellerMenuSource, /navigate\('Invite'\)/);
  assert.match(walletSource, /Partager mon code de parrainage/);
  assert.match(walletSource, /image_1796990289884\.png/);
  assert.match(walletSource, /buildReferralShareMessage\(code\)/);
  assert.match(walletSource, /const result = await convertReferralCoins\(requestedConversionCoins\)/);
  assert.match(walletSource, /disabled=\{!conversionAmountValid \|\| !referralControl\.enabled\}/);
  assert.match(walletSource, /referralControl\.reason \|\| 'Le service de parrainage est temporairement suspendu\.'/);
  assert.match(walletSource, /Convertir maintenant/);
  assert.match(walletSource, /Retrait maintenant/);
  assert.match(walletSource, /Comment ça marche \?/);
  assert.match(walletSource, /await requestReferralWithdrawal\(\{ amount: summary\.commissionXof, phone \}\)/);
  assert.doesNotMatch(walletSource, /Historique|transactionInfo|infoCard|withdrawNote/);
});

test('the wallet share message includes the referral code and download link without the old reward sentence', () => {
  const message = buildReferralShareMessage('TEKO2026');
  assert.match(message, /TEKO2026/);
  assert.match(message, /https:\/\/myteko\.africa\/app\/teko\.html/);
  assert.doesNotMatch(message, /Après ton premier achat payé et la confirmation de réception/);
  assert.doesNotMatch(message, /75 Teko coins/);
});

test('wallet header keeps clear spacing inside device safe areas', () => {
  assert.match(walletSource, /SafeAreaView style=\{s\.screen\} edges=\{\['top', 'bottom'\]\}/);
  assert.match(walletSource, /topBar: \{ minHeight: 68, paddingTop: 8/);
  assert.match(walletSource, /const homeRoute = user\?\.role === 'Vendeur' \? 'Vendeur' : 'Client'/);
  assert.match(walletSource, /getPhoneInputValue\(user\?\.phone\)/);
  assert.doesNotMatch(walletSource, /Pour le moment, les soldes et demandes sont conservés uniquement pendant cette session/);
});

test('wallet action sheets preserve readable contrast and fit small devices', () => {
  assert.match(walletSource, /maxHeight: '90%'/);
  assert.match(walletSource, /style=\{s\.sheetScroll\}/);
  assert.match(walletSource, /paddingBottom: Math\.max\(14, insets\.bottom \+ 12\)/);
  assert.match(walletSource, /mutedSmall: \{ color: '#43564D', fontSize: 13/);
  assert.match(walletSource, /disabledModalPrimaryText: \{ color: colors\.forest \}/);
});

test('the loyalty wheel shortcut is visible only in the customer referral wallet', () => {
  assert.match(walletSource, /\{user\.role === 'Client' && \([\s\S]*?navigation\.navigate\('LoyaltyWheel'\)/);
});
