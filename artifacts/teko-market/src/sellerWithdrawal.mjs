export const SELLER_WITHDRAWAL_OPERATORS = ['mixx', 'moov'];
export const SELLER_WITHDRAWAL_FEE_RATE = 0.04;
export const SELLER_WITHDRAWAL_MIN_AMOUNT = 500;
export const SELLER_WITHDRAWAL_MAX_AMOUNT = 1000000;

export function calculateSellerWithdrawalAmounts(amount, feeRate = SELLER_WITHDRAWAL_FEE_RATE) {
  const grossAmount = Number(amount);
  const rate = Number(feeRate);
  if (!Number.isSafeInteger(grossAmount) || grossAmount <= 0 || !Number.isFinite(rate) || rate < 0 || rate > 1) {
    return { grossAmount: 0, feeAmount: 0, payoutAmount: 0 };
  }
  const feeAmount = Math.round(grossAmount * rate);
  return {
    grossAmount,
    feeAmount,
    payoutAmount: grossAmount - feeAmount,
  };
}

export function prepareWithdrawalAccount(input = {}, existingAccounts = [], availableOperators = null) {
  const operatorId = String(input.operatorId || '');
  const countryCode = String(input.countryCode || 'TG').toUpperCase();
  const ownerName = String(input.ownerName || '').trim();
  const phone = String(input.phone || '').trim();
  const digits = phone.replace(/\D/g, '');
  const operators = Array.isArray(availableOperators) ? availableOperators : SELLER_WITHDRAWAL_OPERATORS.map((id) => ({ id, countryCode: 'TG' }));
  const operator = operators.find((item) => item.id === operatorId && String(item.countryCode || 'TG').toUpperCase() === countryCode);

  if (!operator) {
    return { ok: false, error: 'Choisissez un opérateur de retrait disponible.' };
  }
  if (ownerName.length < 2) {
    return { ok: false, error: 'Saisissez le nom complet du titulaire.' };
  }
  if (digits.length < 8 || digits.length > 15) {
    return { ok: false, error: 'Saisissez un numéro mobile valide.' };
  }
  const current = Array.isArray(existingAccounts) ? existingAccounts : [];
  const shopId = String(input.shopId || '');
  const currentShopAccounts = current.filter((account) => (
    !shopId || !account.shopId || String(account.shopId) === shopId
  ));
  const alreadySaved = currentShopAccounts.some((account) => (
    account.operatorId === operatorId
    && String(account.countryCode || 'TG').toUpperCase() === countryCode
  ));
  if (!alreadySaved && currentShopAccounts.length >= operators.length) {
    return { ok: false, error: 'Vous avez déjà configuré tous les opérateurs disponibles.' };
  }

  return {
    ok: true,
    account: { id: operatorId, operatorId, countryCode, ownerName, phone, ...(shopId ? { shopId } : {}) },
  };
}

export function validateSellerWithdrawal({ hasVerifiedKyc, amount, available, account, operator } = {}) {
  if (!hasVerifiedKyc) {
    return { ok: false, error: 'La vérification KYC approuvée est obligatoire avant de demander un retrait.' };
  }
  if (!account || !operator || operator.id !== account.operatorId) {
    return { ok: false, error: 'Enregistrez un compte de retrait disponible avant de continuer.' };
  }
  const value = Number(amount);
  if (!Number.isInteger(value) || value <= 0) {
    return { ok: false, error: 'Saisissez un montant entier supérieur à 0 FCFA.' };
  }
  const minimum = operator ? operator.minWithdrawalXof : SELLER_WITHDRAWAL_MIN_AMOUNT;
  const maximum = operator ? operator.maxWithdrawalXof : SELLER_WITHDRAWAL_MAX_AMOUNT;
  if (minimum != null && Number.isFinite(Number(minimum)) && value < Number(minimum)) {
    return { ok: false, error: `Le montant minimum est de ${minimum.toLocaleString('fr-FR')} FCFA.` };
  }
  if (maximum != null && Number.isFinite(Number(maximum)) && value > Number(maximum)) {
    return { ok: false, error: `Le montant maximum est de ${maximum.toLocaleString('fr-FR')} FCFA.` };
  }
  if (value > (Number(available) || 0)) {
    return { ok: false, error: 'Le montant dépasse votre solde disponible.' };
  }
  return { ok: true, amount: value };
}
