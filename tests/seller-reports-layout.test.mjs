import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const financeSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');
const sharedSource = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');

test('monthly report keeps its data, month navigation, illustration, and CSV export', () => {
  assert.match(financeSource, /reportOrders = allSellerOrders\.filter/);
  assert.match(financeSource, /moveMonth\(-1\)/);
  assert.match(financeSource, /moveMonth\(1\)/);
  assert.match(financeSource, /EmptyStateIllustration variant="default"/);
  assert.match(financeSource, /makeCsv\(reportOrders, label\)/);
  assert.match(financeSource, /Télécharger le rapport CSV/);
});

test('monthly report uses the reference-inspired header, period tabs, and fixed export action', () => {
  assert.match(financeSource, /reportHeaderTitle}>Rapport mensuel/);
  assert.match(financeSource, /reportCalendarIcon/);
  assert.match(financeSource, /reportTabs/);
  assert.match(financeSource, /reportFooterAction/);
  assert.match(financeSource, /pageBackground=\{colors\.canvas\}/);
  assert.match(sharedSource, /\{footer && <View style=\{\[s\.pageFooter/);
});
