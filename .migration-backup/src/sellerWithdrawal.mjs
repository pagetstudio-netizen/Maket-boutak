export const SELLER_WITHDRAWAL_OPERATORS = ['mixx', 'moov'];
export const SELLER_WITHDRAWAL_FEE_RATE = 0.04;
export const SELLER_WITHDRAWAL_MIN_AMOUNT = 500;
export const SELLER_WITHDRAWAL_MAX_AMOUNT = 1000000;

export function calculateSellerWithdrawalAmounts(amount) {
  const grossAmount = Number(amount);
  if (!Number.isSafeInteger(grossAmount) || grossAmount <= 0) {
    return { grossAmount: 0, feeAmount: 0, payoutAmount: 0 };
  }
  const feeAmount = Math.round(grossAmount * SELLER_WITHDRAWAL_FEE_RATE);
  return {
    grossAmount,
    feeAmount,
    payoutAmount: grossAmount - feeAmount,
  };
}

export function prepareWithdrawalAccount(input = {}, existingAccounts = []) {
  const operatorId = String(input.operatorId || '');
  const ownerName = String(input.ownerName || '').trim();
  const phone = String(input.phone || '').trim();
  const digits = phone.replace(/\D/g, '');

  if (!SELLER_WITHDRAWAL_OPERATORS.includes(operatorId)) {
    return { ok: false, error: 'Choisissez Mixx by Yas ou Moov Money.' };
  }
  if (ownerName.length < 2) {
    return { ok: false, error: 'Saisissez le nom complet du titulaire.' };
  }
  if (digits.length < 8 || digits.length > 15) {
    return { ok: false, error: 'Saisissez un numéro mobile valide.' };
  }
  const current = Array.isArray(existingAccounts) ? existingAccounts : [];
  const alreadySaved = current.some((account) => account.operatorId === operatorId);
  if (!alreadySaved && current.length >= SELLER_WITHDRAWAL_OPERATORS.length) {
    return { ok: false, error: 'Vous avez déjà configuré les deux opérateurs autorisés.' };
  }

  return {
    ok: true,
    account: { id: operatorId, operatorId, ownerName, phone },
  };
}

export function validateSellerWithdrawal({ hasVerifiedKyc, amount, available, account } = {}) {
  if (!hasVerifiedKyc) {
    return { ok: false, error: 'La vérification KYC approuvée est obligatoire avant de demander un retrait.' };
  }
  if (!account || !SELLER_WITHDRAWAL_OPERATORS.includes(account.operatorId)) {
    return { ok: false, error: 'Enregistrez un compte Mixx by Yas ou Moov Money avant de continuer.' };
  }
  const value = Number(amount);
  if (!Number.isInteger(value) || value <= 0) {
    return { ok: false, error: 'Saisissez un montant entier supérieur à 0 FCFA.' };
  }
  if (value < SELLER_WITHDRAWAL_MIN_AMOUNT) {
    return { ok: false, error: `Le montant minimum est de ${SELLER_WITHDRAWAL_MIN_AMOUNT} FCFA.` };
  }
  if (value > SELLER_WITHDRAWAL_MAX_AMOUNT) {
    return { ok: false, error: `Le montant maximum est de ${SELLER_WITHDRAWAL_MAX_AMOUNT} FCFA.` };
  }
  if (value > (Number(available) || 0)) {
    return { ok: false, error: 'Le montant dépasse votre solde disponible.' };
  }
  return { ok: true, amount: value };
}
