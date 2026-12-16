import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ordersScreen = readFileSync(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');

test('each order can open a bottom-sheet report form with a close button', () => {
  assert.match(ordersScreen, /Signaler un problème/);
  assert.match(ordersScreen, /<Modal visible=\{Boolean\(reportOrder\)\} transparent animationType="slide"/);
  assert.match(ordersScreen, /accessibilityLabel="Fermer"/);
  assert.match(ordersScreen, /useSafeAreaInsets/);
  assert.match(ordersScreen, /paddingBottom: 24 \+ insets\.bottom/);
});

test('a customer can select several report reasons and add optional details', () => {
  assert.match(cart, /'Produit non reçu'/);
  assert.match(cart, /'Produit différent du catalogue'/);
  assert.match(cart, /'Produit différent de sa description'/);
  assert.match(cart, /'Article endommagé ou défectueux'/);
  assert.match(ordersScreen, /setReportIssues\(\(current\) => current\.includes\(issue\)/);
  assert.match(ordersScreen, /maxLength=\{500\}/);
});

test('reports are associated with the order and admin delivery is not falsely claimed', () => {
  assert.match(cart, /tekoApi\('\/v1\/reports'/);
  assert.match(api, /INSERT INTO teko_order_reports/);
  assert.match(api, /teko_order_reports/);
  assert.match(api, /'pending'/);
  assert.match(ordersScreen, /Votre signalement est transmis à TEKO et attend son examen/);
});
