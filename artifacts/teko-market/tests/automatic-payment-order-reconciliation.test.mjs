import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [cart, checkout, result, clientOrders, sellerOrders, transactions] = await Promise.all([
  readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/ClientTransactionsScreen.js', import.meta.url), 'utf8'),
]);

test('client order history refetches on focus and after an uncertain checkout error', () => {
  assert.match(clientOrders, /useFocusEffect\(useCallback\(\(\) => \{\s*void refreshOrders\(\);/);
  assert.match(checkout, /catch \(error\) \{\s*void refreshOrders\(\);/);
  assert.match(cart, /const refreshOrders = useCallback\(\(\) =>/);
});

test('unconfirmed automatic payments stay out of seller order screens and tracking', () => {
  assert.match(sellerOrders, /if \(\['gomboplus', 'feexpay'\]\.includes\(paymentProvider\)\s*&& !\['paid', 'refunded'\]\.includes\(paymentStatus\)\) return \[\];/);
  assert.match(clientOrders, /!awaitingAutomaticPayment && <Pressable/);
  assert.match(clientOrders, /Le paiement a échoué : le vendeur n’a pas reçu cette commande/);
  assert.match(clientOrders, /Le paiement est en vérification\. Le vendeur recevra la commande après confirmation/);
  assert.match(checkout, /order\.deliveryRequired && order\.address && paymentConfirmed/);
  assert.match(result, /Le vendeur ne recevra la commande qu’après confirmation du paiement/);
});

test('checkout identifies failed and pending payments instead of showing order success', () => {
  assert.match(result, /'Paiement non confirmé'/);
  assert.match(result, /'Paiement en cours…'/);
  assert.match(result, /paymentFailed[\s\S]{0,40}\? 'Paiement non confirmé'/);
  assert.match(result, /paymentPending = automaticPayment && !\['paid', 'failed', 'refunded'\]\.includes\(paymentStatus\)/);
});

test('post-submit feedback does not describe a failed or pending automatic payment as a completed order', () => {
  assert.match(cart, /automaticPayment && paymentStatus === 'failed'\s*\?\s*'Paiement non confirmé'/);
  assert.match(cart, /automaticPayment\s*\?\s*'Paiement en vérification'/);
});

test('customer payment screens and history never display the technical gateway name', () => {
  for (const customerSurface of [cart, result, transactions]) {
    assert.doesNotMatch(customerSurface, /FeexPay|Gumbo\+/);
  }
  assert.match(result, /paymentName \|\| \(automaticPayment \? 'Paiement mobile'/);
  assert.match(result, /Réf\. transaction/);
  assert.match(transactions, /order\?\.pay,[\s\S]*order\?\.payment\?\.provider/);
  assert.match(transactions, /return candidates\.some\(Boolean\) \? 'Paiement mobile' : 'Non renseigné'/);
  assert.match(cart, /const automaticPayment = \['gomboplus', 'feexpay'\]\.includes\(order\.providerId\)/);
});
