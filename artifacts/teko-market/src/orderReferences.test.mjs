import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrderReference,
  getPaymentReference,
  getRefundReference,
  getTransactionReference,
} from './orderReferences.mjs';

test('shows the stored TEKO reference for each financial record type', () => {
  assert.equal(
    getOrderReference({ orderReference: 'TEKO-CMD-20261215-A8F42' }),
    'TEKO-CMD-20261215-A8F42',
  );
  assert.equal(
    getTransactionReference({ transactionReference: 'TEKO-TXN-20261215-B7K91' }),
    'TEKO-TXN-20261215-B7K91',
  );
  assert.equal(
    getPaymentReference({ paymentReference: 'TEKO-PAY-20261215-C5M82' }),
    'TEKO-PAY-20261215-C5M82',
  );
  assert.equal(
    getRefundReference({ refundReference: 'TEKO-REF-20261215-D3P61' }),
    'TEKO-REF-20261215-D3P61',
  );
});

test('does not invent references from internal IDs or use a reference of the wrong type', () => {
  assert.equal(getOrderReference({ id: 'order-123' }), 'Référence commande indisponible');
  assert.equal(
    getTransactionReference({ transactionReference: 'TEKO-PAY-20261215-C5M82' }),
    'Référence transaction indisponible',
  );
});
