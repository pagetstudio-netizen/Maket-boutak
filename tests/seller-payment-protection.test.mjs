import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePaymentProtectionFee } from '../src/paymentProtection.mjs';

const checkoutSource = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const ordersSource = readFileSync(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8');
const sellerOrdersSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');

test('payment protection fee is 3 percent without displaying the rate', () => {
  assert.equal(calculatePaymentProtectionFee(15000), 450);
  assert.equal(calculatePaymentProtectionFee(0), 0);
  assert.equal(calculatePaymentProtectionFee(-15000), 0);
  assert.equal(calculatePaymentProtectionFee('invalid'), 0);
  assert.match(checkoutSource, /Frais de protection du paiement/);
  assert.match(checkoutSource, /calculatePaymentProtectionFee\(amountBeforeProtection\)/);
  assert.doesNotMatch(checkoutSource, /Frais de protection du paiement.{0,50}3\s*%/);
});

test('checkout shows products, protection fees and final total before confirmation', () => {
  assert.match(checkoutSource, /const payableTotal = amountBeforeProtection \+ protectionFee/);
  assert.match(checkoutSource, /fcfa\(payableTotal\)/);
  assert.match(checkoutSource, /deliveryFee,\s*discount,\s*protectionFee/s);
  assert.match(cartSource, /total: Math\.max\(0, subtotal - discount \+ deliveryFee \+ protectionFee\)/);
  assert.match(checkoutSource, /Après confirmation du paiement, le montant reste en attente chez Tekomarket jusqu’à la remise de votre commande ou de chacun de ses articles/);
});

test('buyer orders explain when the seller payment is held and label the action Recevoir', () => {
  assert.match(ordersSource, /isVerifiedPayment\(order\) && !hasBuyerConfirmedReceipt\(order\)/);
  assert.match(ordersSource, /Le montant reste en attente chez Tekomarket/);
  assert.match(ordersSource, /<Text style=\{s\.receiptButtonText\}>Recevoir<\/Text>/);
});

test('seller orders show payment-received copy only after payment verification', () => {
  assert.match(sellerOrdersSource, /function sellerPaymentMessage\(order\)[\s\S]*if \(!isVerifiedPayment\(order\)\) return null/);
  assert.match(sellerOrdersSource, /Nous avons bien reçu le paiement de vos produits/);
  assert.doesNotMatch(sellerOrdersSource, /Commande enregistrée · paiement réel non vérifié/);
});

test('checkout screens do not display the unwanted generic payment disclaimer', () => {
  assert.doesNotMatch(checkoutSource, /Le paiement réel n’est pas encore traité/);
  assert.doesNotMatch(checkoutSource, /Aucun montant n’a été prélevé/);
});
