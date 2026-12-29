import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildCheckoutReceiptHtml } from '../src/checkoutReceipt.mjs';

const [checkout, result, app] = await Promise.all([
  readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../App.js', import.meta.url), 'utf8'),
]);

test('checkout uses the custom three-step header and a fixed payment action', () => {
  assert.match(app, /Stack\.Screen name="Checkout" component=\{CheckoutScreen\} options=\{NH\}/);
  assert.match(checkout, /<Text style=\{s\.checkoutHeaderTitle\}>Paiement<\/Text>/);
  assert.match(checkout, /import \{ BackButton \} from '\.\.\/components\/BackButton'/);
  assert.doesNotMatch(checkout, /name="arrow-back"/);
  assert.match(checkout, /Étape 3 sur 3/);
  assert.match(checkout, /Payer \$\{fcfa\(payableTotal\)\}/);
  assert.match(checkout, /setConfirmVisible\(true\)/);
  assert.match(checkout, /order\.deliveryRequired && order\.address && paymentConfirmed/);
});

test('checkout removes extra web insets and hides delivery fee from the summary without changing totals', () => {
  const summaryStart = checkout.indexOf('<View style={s.summaryCard}>');
  const locationStart = checkout.indexOf('<View style={s.locationSummary}>', summaryStart);
  const summary = checkout.slice(summaryStart, locationStart);

  assert.match(checkout, /const topInset = insets\.top;/);
  assert.match(checkout, /const bottomInset = insets\.bottom;/);
  assert.match(checkout, /paddingBottom: bottomInset \+ 104/);
  assert.doesNotMatch(summary, /Frais de livraison/);
  assert.match(checkout, /amountBeforeProtection = Math\.max\(0, effectiveSubtotal - discount \+ deliveryFee\)/);
});

test('delivery location pin uses a high-contrast green', () => {
  assert.match(checkout, /name="location" size=\{22\} color=\{settingsPalette\.accent\}/);
});

test('checkout lists only configured payment methods and keeps existing purchase checks', () => {
  assert.match(checkout, /activeOperators\.map\(\(operator\)/);
  assert.match(checkout, /accessibilityRole="radio"/);
  assert.match(checkout, /visible=\{operatorModalVisible\}[\s\S]*animationType="slide"/);
  assert.match(checkout, /onPress=\{\(\) => \{\s*setPay\(option\.key\);[\s\S]*setOperatorModalVisible\(false\)/);
  assert.match(checkout, /paymentPhone: pay === 'cash' \? '' : num\.trim\(\)/);
  assert.match(checkout, /if \(deliveryItems\.length > 0 && !selectedAddress\) \{\s*setErr\(''\);\s*navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true \}\);\s*return;\s*\}/);
  assert.match(checkout, /PAYMENT_AMOUNT_BELOW_MINIMUM/);
});

test('phone entry can respond to touch and the keyboard lifts the checkout controls', () => {
  assert.match(checkout, /<KeyboardAvoidingView[\s\S]*behavior=\{Platform\.OS === 'ios' \? 'padding' : Platform\.OS === 'android' \? 'height' : undefined\}/);
  assert.match(checkout, /keyboardShouldPersistTaps="always"/);
  assert.match(checkout, /testID="payment-phone-input"/);
  assert.doesNotMatch(checkout, /testID="payment-phone-input"[^>]*disabled/);
});

test('pending and successful screens show separate, accurate payment states', () => {
  assert.match(result, /const topInset = insets\.top;/);
  assert.match(result, /const bottomInset = insets\.bottom;/);
  assert.doesNotMatch(result, /Math\.max\(insets\.(?:top, 67|bottom, 34)\)/);
  assert.match(result, /paddingTop: topInset \+ 16, paddingBottom: bottomInset \+ 16/);
  assert.match(result, /Paiement en cours…/);
  assert.match(result, /Ne fermez pas cette page\./);
  assert.match(result, /Paiement réussi !/);
  assert.match(result, /receiptAmountValue/);
  assert.match(result, /Télécharger le reçu \(PDF\)/);
  assert.match(result, /!paymentConfirmed/);
});

test('PDF receipt contains references and totals while escaping customer content', () => {
  const html = buildCheckoutReceiptHtml({
    order: {
      total: 16500,
      items: [{ p: { name: '<Robe & wax>' , price: 15000 }, q: 1 }],
      deliveryFee: 1500,
    },
    orderReference: 'TK-CMD-123',
    paymentReference: 'TK-PAY-456',
    transactionReference: 'TK-TXN-789',
    paymentName: 'Mixx by Yas',
    shopName: 'Maison Élegance Lomé',
    dateText: '28 déc. 2026 · 00:00',
    paymentStatusLabel: 'Paiement confirmé',
  });

  assert.match(html, /TK-CMD-123/);
  assert.match(html, /TK-PAY-456/);
  assert.match(html, /TK-TXN-789/);
  assert.match(html, /16\u202f500 FCFA|16 500 FCFA/);
  assert.match(html, /&lt;Robe &amp; wax&gt;/);
  assert.doesNotMatch(html, /<Robe & wax>/);
  assert.doesNotMatch(html, /paymentPhone|90 XX|secret/i);
});
