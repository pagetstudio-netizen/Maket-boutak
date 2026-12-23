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
  const normalized = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (normalized.length >= 4) return normalized.slice(0, 6);
  return `${normalized}TEKO`.slice(0, 4) || 'TEKO';
}

export function generateUniqueReferralCode(name, _phone, users = []) {
  const used = new Set(users.map((user) => normalizeReferralCode(user.inviteCode)).filter(Boolean));
  const prefix = namePrefix(name);
  for (let attempt = 0; attempt < 1000000; attempt += 1) {
    const suffix = attempt === 0 ? '' : String(attempt).padStart(2, '0');
    const base = attempt === 0 ? prefix : prefix.slice(0, Math.max(1, 8 - suffix.length));
    const candidate = `${base}${suffix}`.slice(0, 8);
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('Impossible de générer un code de parrainage unique.');
}

export function getReferralWalletSummary(transactions = [], userId) {
  const userKey = userId == null ? '' : String(userId);
  const ownTransactions = (Array.isArray(transactions) ? transactions : [])
    .filter((transaction) => transaction && typeof transaction === 'object' && !Array.isArray(transaction))
    .filter((transaction) => userKey && String(transaction.userId ?? transaction.user_id ?? '') === userKey);
  const rewards = ownTransactions.filter((transaction) => transaction.type === 'reward');
  const delta = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : 0;
  };
  const coins = ownTransactions.reduce((sum, transaction) => sum + delta(transaction.coinsDelta ?? transaction.coins_delta), 0);
  const commissionXof = ownTransactions.reduce((sum, transaction) => sum + delta(transaction.xofDelta ?? transaction.amount_xof), 0);
  const invitedAccountIds = new Set(rewards.map((transaction) => transaction.referredUserId).filter(Boolean));
  return {
    coins: Math.max(0, coins),
    commissionXof: Math.max(0, commissionXof),
    earnedCoins: rewards.reduce((sum, transaction) => sum + delta(transaction.coinsDelta ?? transaction.coins_delta), 0),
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
