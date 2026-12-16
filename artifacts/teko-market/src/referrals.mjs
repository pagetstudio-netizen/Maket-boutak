export const REFERRAL_REWARD_COINS = 75;
export const REFERRAL_REDEMPTION_COINS = 75;
export const REFERRAL_REDEMPTION_XOF = 105;
export const DEFAULT_REFERRAL_PROGRAM_CONFIG = Object.freeze({
  configurationVersion: 1,
  rewardCoins: REFERRAL_REWARD_COINS,
  conversionCoins: REFERRAL_REDEMPTION_COINS,
  conversionXof: REFERRAL_REDEMPTION_XOF,
});

export function normalizeReferralCode(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidReferralCode(value) {
  return /^[A-Z0-9]{4,12}$/.test(normalizeReferralCode(value));
}

function namePrefix(name) {
  return String(name || 'TEKO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5) || 'TEKO';
}

export function generateUniqueReferralCode(name, phone, users = []) {
  const used = new Set(users.map((user) => normalizeReferralCode(user.inviteCode)).filter(Boolean));
  const prefix = namePrefix(name);
  const phoneSuffix = String(phone || '').replace(/\D/g, '').slice(-4);
  const initial = `${prefix}${phoneSuffix || '2026'}`.slice(0, 12);
  if (!used.has(initial)) return initial;
  for (let suffix = 1; suffix < 1000000; suffix += 1) {
    const candidate = `${prefix.slice(0, 6)}${suffix.toString().padStart(3, '0')}`.slice(0, 12);
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('Impossible de générer un code de parrainage unique.');
}

export function getReferralWalletSummary(transactions = [], userId) {
  const ownTransactions = (transactions || []).filter((transaction) => transaction.userId === userId);
  const rewards = ownTransactions.filter((transaction) => transaction.type === 'reward');
  const coins = ownTransactions.reduce((sum, transaction) => sum + (Number(transaction.coinsDelta) || 0), 0);
  const commissionXof = ownTransactions.reduce((sum, transaction) => sum + (Number(transaction.xofDelta) || 0), 0);
  const invitedAccountIds = new Set(rewards.map((transaction) => transaction.referredUserId).filter(Boolean));
  return {
    coins: Math.max(0, coins),
    commissionXof: Math.max(0, commissionXof),
    earnedCoins: rewards.reduce((sum, transaction) => sum + (Number(transaction.coinsDelta) || 0), 0),
    invitedCount: invitedAccountIds.size,
    transactions: ownTransactions,
  };
}

export function addReferralReward(transactions = [], {
  referrerId,
  referredUserId,
  referredUserName,
  orderId,
  createdAt = new Date().toISOString(),
  rewardCoins = REFERRAL_REWARD_COINS,
} = {}) {
  if (!referrerId || !referredUserId || referrerId === referredUserId) return transactions;
  if (transactions.some((transaction) => (
    transaction.type === 'reward' && transaction.referredUserId === referredUserId
  ))) return transactions;
  return [{
    id: `referral-reward-${referredUserId}`,
    userId: referrerId,
    type: 'reward',
    coinsDelta: rewardCoins,
    xofDelta: 0,
    referredUserId,
    referredUserName,
    orderId,
    status: 'available',
    createdAt,
  }, ...transactions];
}
