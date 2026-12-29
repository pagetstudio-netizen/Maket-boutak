import assert from 'node:assert/strict';
import test from 'node:test';
import { isSelectedPaymentOption, normalizePaymentOptionKey } from '../src/paymentSelection.mjs';

test('payment selection compares stable keys across case and type differences', () => {
  assert.equal(normalizePaymentOptionKey(' MoOv '), 'moov');
  assert.equal(isSelectedPaymentOption('moov', 'MOOV'), true);
  assert.equal(isSelectedPaymentOption('mixx', 'moov'), false);
  assert.equal(isSelectedPaymentOption('', 'mixx'), false);
});
