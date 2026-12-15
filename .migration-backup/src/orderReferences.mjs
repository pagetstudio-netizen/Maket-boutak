const REFERENCE_PATTERN = /^TEKO-(CMD|TXN|PAY|REF)-\d{8}-[A-Z0-9]{5,}$/;

function sourceIdentity(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return String(value?.id || value?.orderId || value?.paymentReference || value?.payment_reference || '');
}

function storedReference(value, fields, kind) {
  const candidate = typeof value === 'string' ? value : fields.map((field) => value?.[field]).find(Boolean);
  const reference = String(candidate || '').trim().toUpperCase();
  return REFERENCE_PATTERN.test(reference) && reference.startsWith(`TEKO-${kind}-`) ? reference : '';
}

function daySegment(value) {
  const raw = typeof value === 'object' && value
    ? value.createdAt || value.created_at || value.date || ''
    : '';
  const frenchDate = String(raw).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (frenchDate) return `${frenchDate[3]}${frenchDate[2].padStart(2, '0')}${frenchDate[1].padStart(2, '0')}`;
  const date = raw ? new Date(raw) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toISOString().slice(0, 10).replaceAll('-', '')
    : '00000000';
}

function stableSuffix(value, kind) {
  const source = `${kind}:${sourceIdentity(value) || 'unknown'}`;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return (hash % (36 ** 5)).toString(36).toUpperCase().padStart(5, '0');
}

function getBusinessReference(value, kind, fields) {
  return storedReference(value, fields, kind)
    || `TEKO-${kind}-${daySegment(value)}-${stableSuffix(value, kind)}`;
}

export function getOrderReference(order) {
  return getBusinessReference(order, 'CMD', ['orderReference', 'order_reference']);
}

export function getTransactionReference(transaction) {
  return getBusinessReference(transaction, 'TXN', ['transactionReference', 'transaction_reference']);
}

export function getPaymentReference(payment) {
  return getBusinessReference(payment, 'PAY', ['paymentReference', 'payment_reference', 'paymentRef']);
}

export function getRefundReference(refund) {
  return getBusinessReference(refund, 'REF', ['refundReference', 'refund_reference']);
}
