export const PAYMENT_PROTECTION_RATE = 0.03;

export function calculatePaymentProtectionFee(amount) {
  const base = Number(amount);
  if (!Number.isFinite(base) || base <= 0) return 0;
  return Math.round(base * PAYMENT_PROTECTION_RATE);
}
