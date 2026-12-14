function referenceSource(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return String(
    value?.orderReference
      || value?.transactionReference
      || value?.paymentReference
      || value?.paymentRef
      || value?.orderId
      || value?.id
      || '',
  );
}

function referenceCode(value) {
  const source = referenceSource(value)
    .trim()
    .replace(/^TEKOMARKET[-_]?/i, '')
    .replace(/^(?:TKOE|TKT|TK)[-_]?/i, '');
  const parts = source.split(/[-_:/\s]+/).filter((part) => !/^20\d{2}$/.test(part));
  const code = parts
    .join('')
    .replace(/[^a-z\d]/gi, '')
    .toUpperCase();
  return code || 'INCONNUE';
}

export function getOrderReference(order) {
  return `TKOE-${referenceCode(order)}`;
}

export function getTransactionReference(transaction) {
  return `TKT-${referenceCode(transaction)}`;
}
