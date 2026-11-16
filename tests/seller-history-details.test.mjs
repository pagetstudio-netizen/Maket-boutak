import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const financeSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');

test('seller order and transaction histories share the reference search header', () => {
  assert.equal((financeSource.match(/<HistoryHeader/g) || []).length, 2);
  assert.match(financeSource, /Rechercher par référence/);
  assert.match(financeSource, /Rechercher une transaction/);
  assert.match(financeSource, /navigation\.navigate\('SellerReports'\)/);
});

test('order, payment, and withdrawal details use a slide-up bottom sheet', () => {
  assert.match(financeSource, /function DetailSheet/);
  assert.match(financeSource, /transparent animationType="slide"/);
  assert.match(financeSource, /title="Détails de la commande"/);
  assert.match(financeSource, /Détails de la transaction/);
  assert.match(financeSource, /Détails du retrait/);
});

test('seller payment details continue to distinguish verified, pending, and unverified funds', () => {
  assert.match(financeSource, /paymentHistoryStatus/);
  assert.match(financeSource, /paymentLabel\(selectedOrder\)/);
  assert.match(financeSource, /Le montant reste indisponible tant que le paiement n’est pas vérifié/);
});
