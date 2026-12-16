export const PAYMENT_PROTECTION_RATE = 0.03;

export function calculatePaymentProtectionFee(amount, feePercent = PAYMENT_PROTECTION_RATE * 100) {
  const base = Number(amount);
  const rate = Number(feePercent);
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(rate) || rate < 0) return 0;
  return Math.round(base * rate / 100);
}
