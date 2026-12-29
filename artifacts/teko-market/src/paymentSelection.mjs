export function normalizePaymentOptionKey(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function isSelectedPaymentOption(selectedKey, optionKey) {
  const selected = normalizePaymentOptionKey(selectedKey);
  return Boolean(selected) && selected === normalizePaymentOptionKey(optionKey);
}
