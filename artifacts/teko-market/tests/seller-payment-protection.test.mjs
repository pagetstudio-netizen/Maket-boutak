import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePaymentProtectionFee } from '../src/paymentProtection.mjs';

const checkoutSource = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const resultSource = readFileSync(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8');
const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const ordersSource = readFileSync(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8');
const sellerOrdersSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8');
const negotiationChatSource = readFileSync(new URL('../src/screens/NegotiationChatScreen.js', import.meta.url), 'utf8');

test('payment protection fee uses the configured percentage', () => {
  assert.equal(calculatePaymentProtectionFee(15000), 450);
  assert.equal(calculatePaymentProtectionFee(15000, 5.5), 825);
  assert.equal(calculatePaymentProtectionFee(0), 0);
  assert.equal(calculatePaymentProtectionFee(-15000), 0);
  assert.equal(calculatePaymentProtectionFee('invalid'), 0);
  assert.match(checkoutSource, /Protection du paiement/);
  assert.match(checkoutSource, /calculatePaymentProtectionFee\(\s*amountBeforeProtection,\s*paymentConfig\?\.protectionFeePercent/s);
});

test('checkout shows products, protection fees and final total before confirmation', () => {
  assert.match(checkoutSource, /const payableTotal = amountBeforeProtection \+ protectionFee/);
  assert.match(checkoutSource, /fcfa\(payableTotal\)/);
  assert.match(checkoutSource, /deliveryFee,\s*discount,\s*protectionFee/s);
  assert.match(cartSource, /tekoApi\('\/v1\/orders'/);
  assert.match(apiSource, /Math\.round\(protectionBase \* paymentSettings\.config\.protectionFeePercent \/ 100\)/);
  assert.match(apiSource, /'Commande reçue', 'pending'/);
  assert.match(resultSource, /TEKO vérifie les règlements manuellement/);
  assert.match(checkoutSource, /Payer \$\{fcfa\(payableTotal\)\}/);
});

test('checkout gives a toast using the configured payment minimum and maximum', () => {
  assert.match(checkoutSource, /selectedPaymentOperator\.minPaymentXof/);
  assert.match(checkoutSource, /selectedPaymentOperator\.maxPaymentXof/);
  assert.match(checkoutSource, /PAYMENT_AMOUNT_BELOW_MINIMUM/);
  assert.match(checkoutSource, /PAYMENT_AMOUNT_ABOVE_MAXIMUM/);
  assert.match(checkoutSource, /Le montant minimum de paiement est de/);
  assert.match(checkoutSource, /Le montant maximum de paiement est de/);
  assert.match(checkoutSource, /showActionFeedback\(/);
  assert.match(apiSource, /assertAmountLimits\(total, selectedPaymentOperator, 'payment'\)/);
});

test('buyer orders explain when the seller payment is held and label the action Recevoir', () => {
  assert.match(ordersSource, /tone === 'delivered' && isVerifiedPayment\(order\) && !hasBuyerConfirmedReceipt\(order\)/);
  assert.match(ordersSource, /cliquez sur « Recevoir mon colis » pour régler le paiement au vendeur/);
  assert.match(ordersSource, /<Text style=\{s\.receiptButtonText\}>Recevoir mon colis<\/Text>/);
});

test('seller orders distinguish pending manual payment from verified payment', () => {
  assert.match(sellerOrdersSource, /Paiement en attente de vérification manuelle par TEKO/);
  assert.match(sellerOrdersSource, /Nous avons bien reçu le paiement de vos produits/);
  assert.doesNotMatch(sellerOrdersSource, /Commande enregistrée · paiement réel non vérifié/);
});

test('buyer negotiation chat warns against paying directly or outside TEKO', () => {
  const cardsStart = negotiationChatSource.indexOf('<View style={s.paymentSafetyCards}>');
  const buyerGuardStart = negotiationChatSource.lastIndexOf('{showPaymentSafetyCards && (', cardsStart);
  const buyerGuardEnd = negotiationChatSource.indexOf(')}', cardsStart);
  const guardedCards = negotiationChatSource.slice(buyerGuardStart, buyerGuardEnd);

  assert.ok(cardsStart >= 0, 'payment safety cards should be present');
  assert.ok(buyerGuardStart >= 0 && buyerGuardStart < cardsStart, 'safety cards should be restricted to eligible buyer conversations');
  assert.ok(buyerGuardEnd > cardsStart, 'buyer-only card block should close after the notices');
  assert.match(negotiationChatSource, /const showPaymentSafetyCards = isBuyer && !loading && !loadError && messages\.length === 0/);
  assert.match(guardedCards, /Ne payez pas sur un numéro personnel/);
  assert.match(guardedCards, /Paiement uniquement via TEKO/);
  assert.match(guardedCards, /ne sont ni suivis ni couverts par TEKO/);
  assert.match(guardedCards, /TEKO ne peut pas en être responsable/);
});

test('checkout screens do not display the unwanted generic payment disclaimer', () => {
  assert.doesNotMatch(checkoutSource, /Le paiement réel n’est pas encore traité/);
  assert.doesNotMatch(checkoutSource, /Aucun montant n’a été prélevé/);
});
