const referencePattern = /^TEKO-(CMD|TXN|PAY|REF)-\d{8}-[A-Z0-9]{5}$/;

function valueFor(value, kind, keys) {
  const source = typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : keys.map((key) => value?.[key]).find((candidate) => candidate !== undefined && candidate !== null);
  const reference = String(source || '').trim().toUpperCase();
  return referencePattern.test(reference) && reference.startsWith(`TEKO-${kind}-`)
    ? reference
    : null;
}

export function getOrderReference(order) {
  return valueFor(order, 'CMD', ['orderReference']) || 'Référence commande indisponible';
}

export function getTransactionReference(transaction) {
  return valueFor(transaction, 'TXN', ['transactionReference', 'transactionRef'])
    || 'Référence transaction indisponible';
}

export function getPaymentReference(payment) {
  return valueFor(payment, 'PAY', ['paymentReference', 'paymentRef'])
    || 'Référence paiement indisponible';
}

export function getRefundReference(refund) {
  return valueFor(refund, 'REF', ['refundReference', 'refundRef'])
    || 'Référence remboursement indisponible';
}
