import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildCheckoutReceiptHtml } from '../src/checkoutReceipt.mjs';

const [checkout, result, app, cart] = await Promise.all([
  readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../App.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
]);

test('checkout uses an initial validation step and a dedicated Mobile Money number step', () => {
  assert.match(app, /Stack\.Screen name="Checkout" component=\{CustomerCheckoutRoute\} options=\{NH\}/);
  assert.match(checkout, /<View pointerEvents="none" style=\{\[s\.checkoutHeaderTitle, \{ top: topInset \+ 3 \}\]\}>[\s\S]*?<Text style=\{s\.checkoutHeaderTitleText\}>PAYER\(\{itemCount\}\)<\/Text>/);
  assert.match(checkout, /import \{ BackButton \} from '\.\.\/components\/BackButton'/);
  assert.doesNotMatch(checkout, /name="arrow-back"/);
  assert.match(checkout, /checkoutStep === 'phone'/);
  assert.match(checkout, /setCheckoutStep\('phone'\)/);
  assert.match(checkout, /Étape 2 sur 3/);
  assert.match(checkout, /setCheckoutStep\('checkout'\)/);
  assert.match(checkout, /Payer \$\{fcfa\(payableTotal\)\}/);
  assert.match(checkout, /t="VALIDATION"/);
  assert.match(checkout, /setConfirmVisible\(true\)/);
  assert.match(checkout, /order\.deliveryRequired && order\.address && paymentConfirmed/);
});

test('payment submission shows a full-screen spinner instead of replacing the button label', () => {
  assert.match(checkout, /function PaymentInitializationOverlay\(\{ visible, isCashPayment \}\)/);
  assert.match(checkout, /<ActivityIndicator size="large" color=\{settingsPalette\.accent\} \/>/);
  assert.equal((checkout.match(/<PaymentInitializationOverlay visible=\{submitting\}/g) || []).length, 2);
  assert.match(checkout, /Initialisation du paiement/);
  assert.doesNotMatch(checkout, /t=\{submitting \? 'Initialisation du paiement…'/);
  assert.doesNotMatch(checkout, /t=\{submitting \? 'Préparation…'/);
});

test('checkout titles are positioned below the device safe area and centered in the header', () => {
  assert.match(checkout, /style=\{\[s\.checkoutHeaderTitle, \{ top: topInset \+ 3 \}\]\}/);
  assert.match(checkout, /checkoutHeaderTitle: \{ position: 'absolute', left: 48, right: 48, height: 38, alignItems: 'center', justifyContent: 'center' \}/);
});

test('Mobile Money payment step keeps a responsive header and explains TEKO payment protection', () => {
  assert.match(checkout, /s\.checkoutPhoneHeader,[\s\S]*Paiement Mobile Money[\s\S]*Étape 2 sur 3/);
  assert.match(checkout, /checkoutPhoneHeaderCopy: \{ flex: 1, minWidth: 0/);
  assert.match(checkout, /numberOfLines=\{1\} adjustsFontSizeToFit minimumFontScale=\{0\.8\}/);
  assert.match(checkout, /name="shield-checkmark-outline"/);
  assert.match(checkout, /Votre paiement est conservé par TEKO jusqu’à la livraison de votre commande\./);
  assert.match(checkout, /vous pouvez demander un remboursement/);
  assert.doesNotMatch(checkout, /Votre numéro de paiement reste confidentiel et n’est pas transmis au vendeur/);
  assert.doesNotMatch(checkout, /Ne vous inquiétez pas : votre argent reste en sécurité chez TEKO jusqu’à la livraison/);
  assert.match(checkout, /t=\{`VALIDATION · \$\{fcfa\(payableTotal\)\}`\}[\s\S]*backgroundColor: colors\.forest/);
});

test('checkout confirmation handler is hoisted before the phone-step early return', () => {
  const handlerIndex = checkout.indexOf('const confirmOrder = async () => {');
  const phoneStepIndex = checkout.indexOf("if (checkoutStep === 'phone')");
  assert.notEqual(handlerIndex, -1);
  assert.ok(handlerIndex < phoneStepIndex);
  assert.match(checkout, /onPress=\{confirmOrder\}/);
});

test('checkout uses native safe-area spacing and shows the calculated delivery fee in the compact total breakdown', () => {
  assert.match(checkout, /const topInset = insets\.top;/);
  assert.match(checkout, /const bottomInset = insets\.bottom;/);
  assert.match(checkout, /paddingBottom: bottomInset \+ 116/);
  assert.match(checkout, /<Text style=\{s\.summaryLabel\}>Frais de livraison<\/Text>/);
  assert.match(checkout, /<Text style=\{s\.dockTotalValue\} numberOfLines=\{1\}>\{fcfa\(payableTotal\)\}<\/Text>/);
  assert.match(checkout, /amountBeforeProtection = Math\.max\(0, effectiveSubtotal - discount \+ deliveryFee\)/);
});

test('delivery location pin uses a high-contrast green', () => {
  assert.match(checkout, /name="location-outline" size=\{21\} color=\{colors\.forest\}/);
});

test('checkout follows compact native order layout with catalog thumbnails and fixed validation dock', () => {
  assert.match(checkout, /<View style=\{\[s\.checkoutHeader,[\s\S]*PAYER\(\{itemCount\}\)/);
  assert.match(checkout, /uri=\{item\.p\.image \|\| item\.p\.gallery\?\.\[0\] \|\| item\.p\.images\?\.\[0\]\}/);
  assert.match(checkout, /Commander \(\{itemCount\}\) article\(s\)/);
  assert.match(checkout, /style=\{s\.checkoutProductImage\}/);
  assert.match(checkout, /checkoutProductVariant/);
  assert.match(checkout, /style=\{\[s\.checkoutDock,[\s\S]*t="VALIDATION"/);
  assert.doesNotMatch(checkout, /<View style=\{s\.summaryCard\}>/);
});

test('checkout lists only configured payment methods and keeps existing purchase checks', () => {
  assert.match(checkout, /activeOperators\.map\(\(operator\)/);
  assert.match(checkout, /accessibilityRole="radio"/);
  assert.match(checkout, /visible=\{operatorModalVisible\}[\s\S]*animationType="slide"/);
  assert.equal((checkout.match(/onPress=\{\(\) => selectPaymentOption\(option\)\}/g) || []).length, 2);
  assert.match(checkout, /const selectPaymentOption = \(option\) => \{[\s\S]*const selectedKey = normalizePaymentOptionKey\(option\.key\);[\s\S]*setPay\(selectedKey\);[\s\S]*setErr\(''\);[\s\S]*setOperatorModalVisible\(false\);/);
  assert.equal((checkout.match(/accessibilityState=\{\{ selected \}\}/g) || []).length >= 2, true);
  assert.equal((checkout.match(/<PaymentSelectionIndicator selected=\{selected\}/g) || []).length, 2);
  assert.match(checkout, /paymentChoiceSelected: \{ borderWidth: 2, borderColor: colors\.forest, backgroundColor: colors\.softGreen \}/);
  assert.match(checkout, /operatorOptionSelected: \{ borderWidth: 2, borderColor: colors\.forest, backgroundColor: colors\.softGreen \}/);
  assert.match(checkout, /if \(!paymentOptions\.some\(\(option\) => isSelectedPaymentOption\(pay, option\.key\)\)\) \{\s*setPay\(normalizePaymentOptionKey\(paymentOptions\[0\]\?\.key\)\);\s*\}/);
  assert.match(checkout, /paymentPhone: pay === 'cash' \? '' : num\.trim\(\)/);
  assert.match(checkout, /if \(deliveryItems\.length > 0 && !selectedAddress\) \{\s*setErr\(''\);\s*navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true \}\);\s*return;\s*\}/);
  assert.match(checkout, /PAYMENT_AMOUNT_BELOW_MINIMUM/);
});

test('payment choice uses one normalized selection for both checkmark and card style across cart navigation', () => {
  assert.match(cart, /const \[selectedPaymentMethod, setSelectedPaymentMethod\] = useState\(''\)/);
  assert.match(cart, /selectedPaymentMethod, setSelectedPaymentMethod/);
  assert.match(checkout, /const pay = normalizePaymentOptionKey\(selectedPaymentMethod\)/);
  assert.equal((checkout.match(/const selected = isSelectedPaymentOption\(pay, option\.key\)/g) || []).length, 2);
  assert.equal((checkout.match(/<PaymentSelectionIndicator selected=\{selected\}/g) || []).length, 2);
  assert.match(checkout, /function PaymentSelectionIndicator\(\{ selected, testID \}\)[\s\S]*selected && s\.paymentSelectionIndicatorSelected[\s\S]*\{selected && <Text style=\{s\.paymentSelectionCheck\}>✓<\/Text>\}/);
  assert.match(checkout, /style=\{\[s\.paymentChoice, selected && s\.paymentChoiceSelected\]\}/);
  assert.match(checkout, /paymentSelectionIndicatorSelected: \{[^}]*backgroundColor: colors\.forest/);
  assert.match(checkout, /paymentSelectionCheck: \{ color: colors\.white/);
});

test('checkout primary actions match the delivery-address forest token', () => {
  assert.match(checkout, /backgroundColor: colors\.forest, opacity: submitting \|\| !purchaseControl\.enabled/);
  assert.match(checkout, /addressSheetAdd: \{[^}]*backgroundColor: colors\.forest/);
  assert.match(checkout, /name="location-outline" size=\{21\} color=\{colors\.forest\}/);
});

test('phone entry can respond to touch and the keyboard lifts the checkout controls', () => {
  assert.match(checkout, /<KeyboardAvoidingView[\s\S]*behavior=\{Platform\.OS === 'ios' \? 'padding' : Platform\.OS === 'android' \? 'height' : undefined\}/);
  assert.match(checkout, /keyboardShouldPersistTaps="always"/);
  assert.match(checkout, /testID="payment-phone-input"/);
  assert.doesNotMatch(checkout, /testID="payment-phone-input"[^>]*disabled/);
});

test('checkout address sheet selects a default and offers edit/add with return-to-checkout routing', () => {
  assert.match(checkout, /visible=\{addressSheetVisible\}[\s\S]*Mon adresse/);
  assert.match(checkout, /onPress=\{\(\) => setAddressSheetVisible\(true\)\}/);
  const addressRowTestId = checkout.indexOf('testID="checkout-address-row"');
  const addressRow = checkout.slice(checkout.lastIndexOf('<Pressable', addressRowTestId), checkout.indexOf('</Pressable>', addressRowTestId));
  assert.match(addressRow, /onPress=\{\(\) => setAddressSheetVisible\(true\)\}/);
  assert.match(checkout, /saveDeliveryAddresses\(next\)/);
  assert.match(checkout, /setAddressSheetVisible\(false\)/);
  assert.match(checkout, /Aucune adresse enregistrée/);
  assert.match(checkout, /navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true, editAddressId: address\.id \}\)/);
  assert.match(checkout, /navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true, openNewAddress: true \}\)/);
  assert.match(checkout, /checkout-select-address-/);
  assert.match(checkout, /checkout-edit-address-/);
});

test('checkout points call-to-action opens the existing LoyaltyWheel route', () => {
  assert.match(checkout, /navigation\.navigate\('LoyaltyWheel'\)/);
  assert.match(checkout, /testID="checkout-loyalty-cta"/);
  assert.match(checkout, /compactActionTitle, s\.compactActionStackedTitle/);
  assert.match(checkout, /compactActionStackedTitle: \{ flex: 0 \}/);
});

test('Mobile Money number is collected only after first validation and cash skips the number step', () => {
  assert.match(checkout, /if \(pay !== 'cash' && !fromPhoneStep\)[\s\S]*setCheckoutStep\('phone'\)/);
  assert.match(checkout, /getTogoPhonePrefixError\(num, selectedPaymentOperator\.id\)/);
  assert.match(checkout, /if \(pay !== 'cash' && paymentPhonePrefixError\) return setErr\(paymentPhonePrefixError\)/);
  assert.match(checkout, /if \(pay !== 'cash' && num\.trim\(\)\.replace\(\/\\D\/g, ''\)\.length < 8\)/);
  assert.match(checkout, /paymentPhone: pay === 'cash' \? '' : num\.trim\(\)/);
  assert.doesNotMatch(checkout, /Carte de crédit|Numéro de carte|CVV|Apple Pay/i);
  assert.doesNotMatch(checkout, /card-number|cardNumber|card-cvv|cardExpiry/);
});

test('checkout shows the requested protection terms with the configured fee and matching green icons', () => {
  assert.match(checkout, /TEKO prélève des frais de protection du paiement de/);
  assert.match(checkout, /votre argent est en sécurité\. Après le paiement, TEKO le bloque jusqu’à la livraison de votre commande/);
  assert.match(checkout, /truck-fast-outline/);
  assert.match(checkout, /shield-check/);
  assert.match(checkout, /lock-outline/);
  assert.match(checkout, /headset/);
});

test('checkout omits the extra payment privacy card and shows the security message on phone entry', () => {
  assert.doesNotMatch(checkout, /Paiement protégé TEKO/);
  assert.doesNotMatch(checkout, /Le numéro Mobile Money sera demandé à l’étape suivante/);
  assert.match(checkout, /Votre paiement est conservé par TEKO jusqu’à la livraison de votre commande/);
  assert.doesNotMatch(checkout, /Votre numéro de paiement reste confidentiel et n’est pas transmis au vendeur/);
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
