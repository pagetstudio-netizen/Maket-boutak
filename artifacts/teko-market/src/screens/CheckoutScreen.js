import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, View, Text, TextInput, ScrollView, Modal, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BackButton } from '../components/BackButton';
import { useFocusEffect } from '@react-navigation/native';
import { colors, settingsPalette } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, EmptyStateIllustration, Img, SelectField } from '../ui';
import { createTrackingSession } from '../trackingApi';
import { couponLabel, discountForCoupon, eligibleCouponsForItems } from '../coupons';
import { calculatePaymentProtectionFee } from '../paymentProtection.mjs';
import { getCheckoutErrorMessage, getServiceUnavailableMessage } from '../paymentErrorMessages.mjs';
import { getCheckoutDeliverySummary, getProductDeliveryDisplayInfo } from '../sellerShopSetup.mjs';
import { createSubmissionId } from '../submissionId.mjs';
import { isSelectedPaymentOption, normalizePaymentOptionKey } from '../paymentSelection.mjs';
import { getTogoPhonePrefixError } from '../phoneCountry.mjs';
import { filterCartItemsByLineKeys } from '../cartSelection.mjs';
import {
  formatDeliveryAddressForDisplay,
  formatDeliveryAddressForOrder,
  getDefaultDeliveryAddress,
} from '../deliveryAddresses.mjs';
import CheckoutResultScreen from './CheckoutResultScreen';

const paymentLogos = {
  mixx: require('../../assets/payments/mixx-tg.png'),
  moov: require('../../assets/payments/moov-money-flooz.png'),
};

function PaymentSelectionIndicator({ selected, testID }) {
  return (
    <View
      style={[s.paymentSelectionIndicator, selected && s.paymentSelectionIndicatorSelected]}
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {selected && <Text style={s.paymentSelectionCheck}>✓</Text>}
    </View>
  );
}

function PaymentInitializationOverlay({ visible, isCashPayment }) {
  const title = isCashPayment ? 'Enregistrement de la commande' : 'Initialisation du paiement';
  const message = isCashPayment
    ? 'Nous enregistrons votre commande. Ne fermez pas l’application.'
    : 'Nous transmettons votre demande à l’opérateur. Ne validez pas une seconde fois.';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <View style={s.paymentInitializationBackdrop} accessibilityViewIsModal>
        <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, s.paymentInitializationScrim]} />
        <View style={s.paymentInitializationCard} accessibilityRole="progressbar" accessibilityLabel={title}>
          <ActivityIndicator size="large" color={settingsPalette.accent} />
          <Text style={s.paymentInitializationTitle}>{title}</Text>
          <Text style={s.paymentInitializationMessage}>{message}</Text>
        </View>
      </View>
    </Modal>
  );
}

export default function CheckoutScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const topInset = insets.top;
  const bottomInset = insets.bottom;
  const {
    items: cartItems, placeOrder, updateOrder, sv, showActionFeedback,
    paymentConfig, paymentConfigLoading, paymentConfigError, refreshPaymentConfig,
    selectedPaymentMethod, setSelectedPaymentMethod,
    platformControls, refreshPlatformControls, user,
    refreshOrders, saveDeliveryAddresses,
  } = useCart();
  const selectedCartLineKeys = Array.isArray(route?.params?.selectedCartLineKeys)
    ? route.params.selectedCartLineKeys
    : null;
  const items = useMemo(
    () => filterCartItemsByLineKeys(cartItems, selectedCartLineKeys),
    [cartItems, selectedCartLineKeys],
  );
  const total = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.p.price) || 0) * (Number(item.q) || 0), 0),
    [items],
  );
  const purchaseControl = platformControls?.services?.purchases || { enabled: true, reason: '' };
  const paymentControl = platformControls?.services?.payments || { enabled: true, reason: '' };
  const purchaseUnavailableMessage = getServiceUnavailableMessage(
    purchaseControl.reason,
    'Les achats sont temporairement indisponibles. Réessayez plus tard.',
  );
  const paymentUnavailableMessage = getServiceUnavailableMessage(
    paymentControl.reason,
    'Les paiements électroniques sont temporairement suspendus.',
  );
  const availableCodes = useMemo(() => eligibleCouponsForItems(sv.sellerCodes, items), [sv.sellerCodes, items]);
  const pay = normalizePaymentOptionKey(selectedPaymentMethod);
  const setPay = setSelectedPaymentMethod;
  const [paymentCountryCode, setPaymentCountryCode] = useState('TG'); const [num, setNum] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const [submitting, setSubmitting] = useState(false); const [trackingError, setTrackingError] = useState('');
  const submitLockRef = useRef(false);
  const orderRequestRef = useRef({ fingerprint: '', clientRequestId: '' });
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [operatorModalVisible, setOperatorModalVisible] = useState(false);
  const [addressSheetVisible, setAddressSheetVisible] = useState(false);
  const [safePurchaseVisible, setSafePurchaseVisible] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState('checkout');
  const digitalItems = items.filter(({ p }) => p.productType === 'digital');
  const deliveryItems = items.filter(({ p }) => p.productType !== 'digital');
  const deliveryAddresses = Array.isArray(user?.deliveryAddresses) ? user.deliveryAddresses : [];
  const selectedAddress = getDefaultDeliveryAddress(deliveryAddresses);
  const addressLabel = selectedAddress ? formatDeliveryAddressForDisplay(selectedAddress) : '';
  const availableCountries = useMemo(
    () => (paymentConfig?.countries || []).filter((country) => country.status === 'active'),
    [paymentConfig?.countries],
  );
  const paymentCountry = useMemo(
    () => availableCountries.find((country) => country.code === paymentCountryCode) || null,
    [availableCountries, paymentCountryCode],
  );
  const activeOperators = useMemo(
    () => (paymentCountry?.operators || []).filter((operator) => operator.status === 'active' && operator.acceptsPayment),
    [paymentCountry],
  );
  const maintenanceOperators = useMemo(
    () => (paymentCountry?.operators || []).filter((operator) => operator.status === 'maintenance' && operator.acceptsPayment),
    [paymentCountry],
  );
  const configuredPaymentOptions = useMemo(() => [
    ...activeOperators.map((operator) => ({
      key: operator.id,
      name: operator.name,
      subtitle: [paymentCountry?.name, operator.detail].filter(Boolean).join(' · '),
      logo: paymentLogos[operator.id],
      icon: 'phone-portrait-outline',
    })),
    ...(paymentCountry?.cashOnDeliveryEnabled && deliveryItems.length && digitalItems.length === 0
      ? [{ key: 'cash', name: 'Paiement à la livraison', subtitle: 'Selon les modalités du vendeur', icon: 'cash-outline' }]
      : []),
  ], [activeOperators, deliveryItems.length, digitalItems.length, paymentCountry]);
  const paymentOptions = useMemo(
    () => paymentControl.enabled
      ? configuredPaymentOptions
      : configuredPaymentOptions.filter((option) => option.key === 'cash'),
    [configuredPaymentOptions, paymentControl.enabled],
  );
  const itemCount = items.reduce((sum, item) => sum + (Number(item.q) || 1), 0);
  const paymentPhonePrefix = paymentCountry?.dialCode || (paymentCountryCode === 'TG' ? '+228' : '');
  const deliverySummary = getCheckoutDeliverySummary(items, selectedAddress?.city || '', sv.shops, sv.shop);
  const deliveryFee = deliverySummary.fee;
  const [code, setCode] = useState(null); const [inp, setInp] = useState(route?.params?.promoCode || ''); const [show, setShow] = useState(false); const [cerr, setCerr] = useState('');
  const negotiationOffer = route?.params?.negotiationOffer || null;
  const negotiationSavings = useMemo(() => {
    if (!negotiationOffer?.id || !negotiationOffer?.productId) return 0;
    const matched = items.find((item) => String(item.p.id) === String(negotiationOffer.productId));
    if (!matched) return 0;
    const originalUnit = Number(matched.p.price) || 0;
    const negotiatedUnit = Number(negotiationOffer.proposedPrice) || 0;
    if (negotiatedUnit <= 0 || negotiatedUnit >= originalUnit) return 0;
    return (originalUnit - negotiatedUnit) * matched.q;
  }, [items, negotiationOffer]);
  const effectiveItems = useMemo(() => {
    if (!negotiationOffer?.id || !negotiationOffer?.productId || negotiationSavings <= 0) return items;
    const negotiatedUnit = Number(negotiationOffer.proposedPrice) || 0;
    return items.map((item) => (
      String(item.p.id) === String(negotiationOffer.productId)
        ? { ...item, p: { ...item.p, price: negotiatedUnit } }
        : item
    ));
  }, [items, negotiationOffer, negotiationSavings]);
  const effectiveSubtotal = Math.max(0, total - negotiationSavings);
  const appliedCode = availableCodes.find((item) => item.code === code?.code) || null;
  const discount = discountForCoupon(appliedCode, effectiveItems);
  const amountBeforeProtection = Math.max(0, effectiveSubtotal - discount + deliveryFee);
  const protectionFee = pay === 'cash' ? 0 : calculatePaymentProtectionFee(
    amountBeforeProtection,
    paymentConfig?.protectionFeePercent ?? 0,
  );
  const payableTotal = amountBeforeProtection + protectionFee;
  const selectedPaymentOption = paymentOptions.find((option) => isSelectedPaymentOption(pay, option.key)) || null;
  const selectedPaymentOperator = activeOperators.find((operator) => isSelectedPaymentOption(pay, operator.id));
  const paymentPhonePrefixError = paymentCountryCode === 'TG' && selectedPaymentOperator
    ? getTogoPhonePrefixError(num, selectedPaymentOperator.id)
    : '';
  const selectPaymentOption = (option) => {
    const selectedKey = normalizePaymentOptionKey(option.key);
    if (!paymentOptions.some((availableOption) => isSelectedPaymentOption(selectedKey, availableOption.key))) return;
    setPay(selectedKey);
    setErr('');
    setOperatorModalVisible(false);
  };
  const getPaymentLimitMessage = (code) => {
    const minimum = selectedPaymentOperator?.minPaymentXof;
    const maximum = selectedPaymentOperator?.maxPaymentXof;
    if (code === 'PAYMENT_AMOUNT_BELOW_MINIMUM') {
      return minimum != null
        ? `Le montant minimum de paiement est de ${fcfa(minimum)}.`
        : 'Le montant est inférieur au minimum de paiement. Actualisez les moyens de paiement puis réessayez.';
    }
    return maximum != null
      ? `Le montant maximum de paiement est de ${fcfa(maximum)}.`
      : 'Le montant dépasse le maximum de paiement. Actualisez les moyens de paiement puis réessayez.';
  };
  useFocusEffect(useCallback(() => {
    void refreshPaymentConfig();
    void refreshPlatformControls();
  }, [refreshPaymentConfig, refreshPlatformControls]));
  useEffect(() => {
    if (!availableCountries.some((country) => country.code === paymentCountryCode)) {
      setPaymentCountryCode(availableCountries[0]?.code || '');
    }
  }, [availableCountries, paymentCountryCode]);
  useEffect(() => {
    if (!paymentOptions.some((option) => isSelectedPaymentOption(pay, option.key))) {
      setPay(normalizePaymentOptionKey(paymentOptions[0]?.key));
    }
  }, [paymentOptions, pay]);
  useEffect(() => {
    const requestedCode = route?.params?.promoCode;
    if (!requestedCode) return;
    const matchingCode = availableCodes.find((item) => item.code === requestedCode);
    if (!matchingCode) return;
    setInp(matchingCode.code);
    if (route?.params?.openPromo) {
      setShow(true);
      navigation.setParams({ openPromo: false });
    }
  }, [availableCodes, navigation, route?.params?.openPromo, route?.params?.promoCode]);
  const applyCode = () => {
    const c = availableCodes.find((x) => x.code === inp.trim().toUpperCase());
    if (!c) {
      setCerr('Code invalide.');
      showActionFeedback('Code invalide', 'Vérifiez le code de réduction et réessayez.', 'alert-circle-outline', 'error');
      return;
    }
    if (!discountForCoupon(c, effectiveItems)) {
      setCerr("Ce code ne s'applique pas à votre panier.");
      showActionFeedback('Code non applicable', 'Ce code ne concerne aucun article de votre panier.', 'pricetag-outline', 'warning');
      return;
    }
    setCode(c); setShow(false); setCerr('');
    showActionFeedback('Réduction appliquée', `Le code ${c.code} a été pris en compte.`, 'pricetag-outline');
  };
  const confirmOrder = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setConfirmVisible(false);
    setSubmitting(true);
    const selectedPaymentName = paymentOptions.find((option) => isSelectedPaymentOption(pay, option.key))?.name || 'Non précisé';
    const orderDetails = {
      address: deliveryItems.length ? formatDeliveryAddressForOrder(selectedAddress) : '',
      deliveryArea: deliveryItems.length ? selectedAddress?.city || '' : '',
      deliveryCoordinates: deliveryItems.length ? selectedAddress?.coordinates || null : null,
      deliveryRecipient: deliveryItems.length ? {
        firstName: selectedAddress?.firstName || '',
        lastName: selectedAddress?.lastName || '',
        phone: selectedAddress?.phone ? `+228 ${selectedAddress.phone}` : '',
      } : null,
      deliveryRequired: deliveryItems.length > 0,
      pay,
      paymentCountryCode,
      paymentPhone: pay === 'cash' ? '' : num.trim(),
      deliveryFee,
      discount,
      protectionFee,
      promoCode: appliedCode?.code || '',
      promoShopId: appliedCode?.shopId || '',
      negotiationOfferId: route?.params?.negotiationOffer?.id || '',
    };
    const fingerprint = JSON.stringify({
      items: items.map((item) => [
        String(item.p?.id || ''),
        Number(item.q) || 0,
        String(item.variantKey || item.variant?.key || ''),
      ]),
      ...orderDetails,
    });
    if (orderRequestRef.current.fingerprint !== fingerprint) {
      orderRequestRef.current = { fingerprint, clientRequestId: createSubmissionId() };
    }
    try {
      const order = await placeOrder({
        ...orderDetails,
        clientRequestId: orderRequestRef.current.clientRequestId,
        selectedCartLineKeys,
      });
      orderRequestRef.current = { fingerprint: '', clientRequestId: '' };
      if (order.transactionOnly) {
        setDone({ ...order, paymentName: selectedPaymentName });
        return;
      }
      const automaticPayment = ['gomboplus', 'feexpay'].includes(String(order.providerId || order.paymentProviderId || '').toLowerCase());
      const paymentConfirmed = !automaticPayment || String(order.paymentStatus || '').toLowerCase() === 'paid';
      if (order.deliveryRequired && order.address && paymentConfirmed) {
        try {
          const session = await createTrackingSession({
            orderId: order.id,
            address: order.address,
            destination: selectedAddress?.coordinates || null,
          });
          const tokens = { trackingToken: session.customerToken, courierToken: session.courierToken };
          updateOrder(order.id, tokens);
          setDone({ ...order, ...tokens, paymentName: selectedPaymentName });
        } catch {
          setTrackingError('Le suivi est indisponible pour le moment. Votre commande est enregistrée.');
          setDone({ ...order, paymentName: selectedPaymentName });
        }
      } else {
        setDone({ ...order, paymentName: selectedPaymentName });
      }
    } catch (error) {
      void refreshOrders();
      if (error.code === 'PAYMENT_AMOUNT_BELOW_MINIMUM' || error.code === 'PAYMENT_AMOUNT_ABOVE_MAXIMUM') {
        showActionFeedback(
          error.code === 'PAYMENT_AMOUNT_BELOW_MINIMUM' ? 'Montant trop faible' : 'Montant trop élevé',
          getPaymentLimitMessage(error.code),
          'alert-circle-outline',
          'error',
        );
        setErr('');
      } else {
        setErr(getCheckoutErrorMessage(error));
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };
  if (done) {
    const paymentName = done.paymentName
      || paymentOptions.find((option) => isSelectedPaymentOption(done.pay, option.key))?.name
      || 'Non précisé';
    return (
      <CheckoutResultScreen
        navigation={navigation}
        done={done}
        shops={sv.shops?.length ? sv.shops : sv.shop ? [sv.shop] : []}
        paymentName={paymentName}
        trackingError={trackingError}
        showActionFeedback={showActionFeedback}
      />
    );
  }
  if (!items.length) {
    return (
      <View style={s.checkoutPage}>
        <View style={[s.checkoutHeader, { paddingTop: topInset + 8 }]}>
          <BackButton onPress={() => navigation.goBack()} style={s.checkoutBack} color={colors.forest} inset={false} accessibilityLabel="Retour au panier" />
          <View pointerEvents="none" style={[s.checkoutHeaderTitle, { top: topInset + 8 }]}>
            <Text style={s.checkoutHeaderTitleText}>Paiement</Text>
          </View>
          <View style={s.checkoutHeaderStep} />
        </View>
        <View style={s.ok}>
          <EmptyStateIllustration variant="default" width={190} height={142} />
          <Text style={s.emptyTitle}>Votre panier est vide.</Text>
        </View>
      </View>
    );
  }
  const submit = async ({ fromPhoneStep = false } = {}) => {
    if (submitting) return;
    if (!purchaseControl.enabled) return setErr(purchaseUnavailableMessage);
    if (deliveryItems.length > 0 && !selectedAddress) {
      setErr('');
      navigation.navigate('DeliveryAddresses', { returnToCheckout: true });
      return;
    }
    if (!paymentControl.enabled && pay !== 'cash') return setErr(paymentUnavailableMessage);
    if (!paymentConfig || paymentConfigLoading) return setErr('Les moyens de paiement ne sont pas encore chargés. Réessayez.');
    if (!paymentOptions.some((option) => isSelectedPaymentOption(pay, option.key))) return setErr('Aucun moyen de paiement actif n’est disponible pour ce pays.');
    if (digitalItems.length > 0 && pay === 'cash') return setErr('Un paiement électronique est nécessaire pour une commande numérique.');
    if (pay !== 'cash' && !fromPhoneStep) {
      setErr('');
      setCheckoutStep('phone');
      return;
    }
    if (pay !== 'cash' && paymentPhonePrefixError) return setErr(paymentPhonePrefixError);
    if (pay !== 'cash' && num.trim().replace(/\D/g, '').length < 8) return setErr('Indiquez un numéro Mobile Money valide.');
    if (pay !== 'cash' && selectedPaymentOperator) {
      const minimum = selectedPaymentOperator.minPaymentXof;
      const maximum = selectedPaymentOperator.maxPaymentXof;
      const limitCode = minimum != null && payableTotal < Number(minimum)
        ? 'PAYMENT_AMOUNT_BELOW_MINIMUM'
        : maximum != null && payableTotal > Number(maximum)
          ? 'PAYMENT_AMOUNT_ABOVE_MAXIMUM'
          : null;
      if (limitCode) {
        setErr('');
        showActionFeedback(
          limitCode === 'PAYMENT_AMOUNT_BELOW_MINIMUM' ? 'Montant trop faible' : 'Montant trop élevé',
          getPaymentLimitMessage(limitCode),
          'alert-circle-outline',
          'error',
        );
        return;
      }
    }
    setErr('');
    setConfirmVisible(true);
  };
  const selectCheckoutAddress = async (address) => {
    const next = deliveryAddresses.map((item) => ({
      ...item,
      isDefault: String(item.id) === String(address.id),
    }));
    if (!await saveDeliveryAddresses(next)) return;
    setAddressSheetVisible(false);
  };
  if (checkoutStep === 'phone') {
    return (
      <View style={s.checkoutPage}>
        <View style={[s.checkoutHeader, s.checkoutPhoneHeader, { paddingTop: topInset + 8 }]}>
          <BackButton onPress={() => { setCheckoutStep('checkout'); setErr(''); }} style={s.checkoutBack} color={colors.forest} inset={false} accessibilityLabel="Retour au paiement" />
          <View style={s.checkoutPhoneHeaderCopy}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={s.checkoutHeaderTitleText}>Paiement Mobile Money</Text>
            <Text style={s.checkoutPhoneHeaderStep}>Étape 2 sur 3</Text>
          </View>
          <View style={s.checkoutHeaderSide} />
        </View>
        <KeyboardAvoidingView
          style={s.phoneStepBody}
          behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
          keyboardVerticalOffset={0}
        >
          <ScrollView
            contentContainerStyle={[s.phoneStepContent, { paddingBottom: bottomInset + 124 }]}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            <View style={s.phoneStepBrand}>
              {selectedPaymentOption?.logo
                ? <Image source={selectedPaymentOption.logo} style={s.phoneStepLogo} resizeMode="contain" />
                : <Ionicons name="phone-portrait-outline" size={26} color={settingsPalette.accent} />}
            </View>
            <Text style={s.phoneStepTitle}>Votre numéro {selectedPaymentOption?.name || 'Mobile Money'}</Text>
            <Text style={s.phoneStepIntro}>Saisissez le numéro associé à votre compte Mobile Money pour poursuivre le paiement.</Text>
            <View style={s.paymentDetailsCard}>
              <Text style={s.phoneLabel}>Numéro Mobile Money</Text>
              <View style={s.phoneField}>
                <Ionicons name="call-outline" size={18} color={colors.muted} />
                {!!paymentPhonePrefix && <Text style={s.phonePrefix}>{paymentPhonePrefix}</Text>}
                <TextInput
                  style={s.phoneInput}
                  placeholder="90 XX XX XX"
                  placeholderTextColor={colors.muted}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  returnKeyType="done"
                  value={num}
                  onChangeText={(value) => {
                    setNum(value);
                    setErr(paymentCountryCode === 'TG' && selectedPaymentOperator
                      ? getTogoPhonePrefixError(value, selectedPaymentOperator.id)
                      : '');
                  }}
                  onSubmitEditing={Keyboard.dismiss}
                  accessibilityLabel="Numéro Mobile Money"
                  testID="payment-phone-input"
                />
              </View>
              <View style={s.paymentSecurityNote}>
                <Ionicons name="shield-checkmark-outline" size={17} color={colors.forest} />
                <Text style={s.paymentSecurityText}>Votre paiement est conservé par TEKO jusqu’à la livraison de votre commande. Si vous ne recevez pas votre colis, vous pouvez demander un remboursement.</Text>
              </View>
            </View>
            {!!err && <View style={s.checkoutError} accessibilityRole="alert"><Ionicons name="alert-circle-outline" size={17} color={settingsPalette.danger} /><Text style={s.checkoutErrorText}>{err}</Text></View>}
          </ScrollView>
          <View style={[s.checkoutDock, { paddingBottom: bottomInset + 8 }]}>
            <Btn
              t={`VALIDATION · ${fcfa(payableTotal)}`}
              style={{ backgroundColor: colors.forest, opacity: submitting || !purchaseControl.enabled ? 0.6 : 1 }}
              textStyle={{ color: colors.white }}
              onPress={() => void submit({ fromPhoneStep: true })}
              disabled={submitting || !purchaseControl.enabled}
            />
          </View>
        </KeyboardAvoidingView>
        <Modal visible={confirmVisible} transparent animationType="fade" onRequestClose={() => setConfirmVisible(false)}>
          <View style={s.modalBackdrop}>
            <View style={s.confirmModal}>
              <View style={s.confirmIcon}><Ionicons name="shield-checkmark" size={28} color={colors.green} /></View>
              <Text style={s.confirmTitle}>Confirmer votre achat ?</Text>
              <Text style={s.confirmIntro}>Vérifiez les articles, le montant et le moyen de paiement avant de continuer.</Text>
              <View style={s.confirmSummary}>
                {items.slice(0, 3).map((item, index) => (
                  <View key={`${item.p.id || item.p.name}-${index}`} style={s.confirmRow}>
                    <View style={s.confirmProductCopy}>
                      <Text numberOfLines={1} style={s.confirmProduct}>{item.p.name}</Text>
                      {!!item.variant?.label && <Text style={s.orderPreviewVariant}>{item.variant.label}</Text>}
                    </View>
                    <Text style={s.confirmQty}>× {item.q}</Text>
                  </View>
                ))}
                {items.length > 3 && <Text style={s.confirmExtra}>+ {items.length - 3} autre(s) article(s)</Text>}
                <View style={s.confirmDivider} />
                <View style={s.confirmRow}><Text>Articles</Text><Text>{fcfa(total)}</Text></View>
                {negotiationSavings > 0 && <View style={s.confirmRow}><Text>Prix négocié</Text><Text>-{fcfa(negotiationSavings)}</Text></View>}
                {deliveryFee > 0 && <View style={s.confirmRow}><Text>Frais indiqués par la boutique</Text><Text>{fcfa(deliveryFee)}</Text></View>}
                {discount > 0 && <View style={s.confirmRow}><Text>Réduction</Text><Text>-{fcfa(discount)}</Text></View>}
                {protectionFee > 0 && <View style={s.confirmRow}><Text>Protection du paiement ({paymentConfig?.protectionFeePercent ?? 0} %)</Text><Text>{fcfa(protectionFee)}</Text></View>}
                <View style={s.confirmRow}><Text style={s.confirmTotalLabel}>Total</Text><Text style={s.confirmTotal}>{fcfa(payableTotal)}</Text></View>
                <Text style={s.confirmMethod}>Moyen choisi : {selectedPaymentOption?.name}</Text>
              </View>
              <Btn t={`Payer ${fcfa(payableTotal)}`} icon="checkmark-circle-outline" onPress={confirmOrder} disabled={submitting} />
              <Pressable onPress={() => { setConfirmVisible(false); navigation.navigate('Support'); }} accessibilityRole="button"><Text style={s.supportLink}>Ouvrir l’assistance</Text></Pressable>
              <Pressable onPress={() => setConfirmVisible(false)} accessibilityRole="button"><Text style={s.cancelConfirm}>Modifier ma commande</Text></Pressable>
            </View>
          </View>
        </Modal>
        <PaymentInitializationOverlay visible={submitting} isCashPayment={pay === 'cash'} />
      </View>
    );
  }
  return (
    <View style={s.checkoutPage}>
      <View style={[s.checkoutHeader, { paddingTop: topInset + 3 }]}>
        <BackButton
          onPress={() => navigation.goBack()}
          style={s.checkoutBack}
          color={colors.forest}
          inset={false}
          accessibilityLabel="Retour au panier"
        />
        <View pointerEvents="none" style={[s.checkoutHeaderTitle, { top: topInset + 3 }]}>
          <Text style={s.checkoutHeaderTitleText}>PAYER({itemCount})</Text>
        </View>
        <View style={s.checkoutHeaderSide} />
      </View>
      <KeyboardAvoidingView
        style={s.checkoutBody}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={s.checkoutScroll}
          contentContainerStyle={[s.checkoutContent, { paddingBottom: bottomInset + 116 }]}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {deliveryItems.length > 0 && (
            <Pressable
              style={s.addressRow}
              onPress={() => setAddressSheetVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={selectedAddress ? `Adresse de livraison : ${addressLabel}. Choisir une adresse` : 'Ajouter une adresse de livraison'}
              testID="checkout-address-row"
            >
              <Ionicons name="location-outline" size={21} color={colors.forest} />
              <View style={s.addressRowCopy}>
                <View style={s.addressRecipientRow}>
                  <Text style={s.addressRecipient} numberOfLines={1}>
                    {selectedAddress
                      ? [selectedAddress.firstName, selectedAddress.lastName].filter(Boolean).join(' ') || 'Adresse de livraison'
                      : 'Adresse de livraison'}
                  </Text>
                  {!!selectedAddress?.phone && <Text style={s.addressRecipientPhone} numberOfLines={1}>{selectedAddress.phone}</Text>}
                </View>
                <Text style={s.addressFullText} numberOfLines={2}>
                  {selectedAddress ? addressLabel : 'Aucune adresse enregistrée · Ajouter'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          )}

          <View style={s.sectionDivider} />
          <View style={s.orderSection}>
            <Text style={s.orderSectionTitle}>Commander ({itemCount}) article(s)</Text>
            {items.map((item, index) => (
              <View style={s.checkoutProductRow} key={`${item.p.id || item.p.name}-${item.variantKey || item.variant?.key || index}`}>
                <Img
                  uri={item.p.image || item.p.gallery?.[0] || item.p.images?.[0]}
                  icon={item.p.icon}
                  n={parseInt(item.p.id, 10) || 1}
                  size={23}
                  style={s.checkoutProductImage}
                  preview={false}
                />
                <View style={s.checkoutProductCopy}>
                  <Text style={s.checkoutProductName} numberOfLines={2}>{item.p.name}</Text>
                  {!!item.variant?.label && <Text style={s.checkoutProductVariant} numberOfLines={1}>{item.variant.label}</Text>}
                  {item.p.productType === 'digital' && <Text style={s.checkoutProductVariant}>Produit numérique</Text>}
                  <Text style={s.checkoutProductPrice}>
                    {fcfa(item.p.price)} <Text style={s.checkoutUnitText}>× {item.q}</Text>
                  </Text>
                </View>
                <Text style={s.checkoutLineTotal}>{fcfa((Number(item.p.price) || 0) * (Number(item.q) || 0))}</Text>
              </View>
            ))}
          </View>

          {deliveryItems.length > 0 && (
            <>
              <View style={s.sectionDivider} />
              <View style={s.deliverySection}>
                <View style={s.sectionHeadingRow}>
                  <Text style={s.sectionTitle}>Mode de livraison</Text>
                </View>
                {deliveryItems.map((item, index) => {
                  const productShop = item.p.shop
                    || sv.shops?.find((shop) => String(shop.id) === String(item.p.shopId))
                    || (String(sv.shop?.id) === String(item.p.shopId) ? sv.shop : null);
                  const shopDelivery = getProductDeliveryDisplayInfo(item.p, productShop);
                  const deliveryDetails = [
                    item.p.deliveryTime ? `Délai : ${item.p.deliveryTime}` : '',
                    shopDelivery.areas.length ? `Zones : ${shopDelivery.areas.join(' · ')}` : '',
                    shopDelivery.rates.length
                      ? `Tarifs boutique : ${shopDelivery.rates.map(({ area, amount }) => `${area} : ${amount === 0 ? 'offerts' : fcfa(amount)}`).join(' · ')}`
                      : '',
                    item.p.deliveryInstructions || '',
                  ].filter(Boolean);
                  return deliveryDetails.length ? (
                    <View style={s.deliveryInfoRow} key={`${item.p.id || item.p.name}-${index}`}>
                      <Ionicons name="information-circle-outline" size={17} color={settingsPalette.accent} />
                      <Text style={s.deliveryInfoText}>{deliveryDetails.join(' · ')}</Text>
                    </View>
                  ) : null;
                })}
              </View>
            </>
          )}

          <View style={s.sectionDivider} />
          {!purchaseControl.enabled && (
            <View style={s.inlineNotice} accessibilityRole="alert">
              <Text style={s.inlineNoticeText}>{purchaseUnavailableMessage}</Text>
            </View>
          )}
          {!paymentControl.enabled && (
            <View style={s.inlineNotice} accessibilityRole="alert">
              <Text style={s.inlineNoticeText}>
                {paymentUnavailableMessage} Le paiement à la livraison reste disponible lorsqu’il est proposé par la boutique.
              </Text>
            </View>
          )}
          {paymentConfigError && (
            <View style={s.paymentConfigNotice}>
              <Text style={s.paymentConfigNoticeText}>La configuration des moyens de paiement n’a pas pu être chargée.</Text>
              <Pressable onPress={() => { void refreshPaymentConfig(); }} accessibilityRole="button" accessibilityLabel="Réessayer le chargement des moyens de paiement">
                <Text style={s.paymentConfigRetry}>Réessayer</Text>
              </Pressable>
            </View>
          )}
          <View style={s.paymentSection}>
            <View style={s.sectionHeadingRow}>
              <View style={s.paymentSectionTitleRow}>
                <Ionicons name="shield-checkmark" size={18} color={settingsPalette.accent} />
                <Text style={s.sectionTitle}>Paiement</Text>
              </View>
              <Pressable
                onPress={() => setOperatorModalVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Afficher tous les moyens de paiement disponibles"
                hitSlop={8}
              >
                <Ionicons name="ellipsis-horizontal" size={21} color={colors.muted} />
              </Pressable>
            </View>
            {availableCountries.length > 1 && (
              <SelectField
                label="Pays du moyen de paiement"
                value={paymentCountryCode}
                options={availableCountries.map((country) => ({
                  value: country.code,
                  label: `${country.name} · ${country.currency}`,
                  description: country.status === 'maintenance' ? 'En maintenance' : '',
                }))}
                onChange={setPaymentCountryCode}
                placeholder="Choisir un pays"
                disabled={paymentConfigLoading || !availableCountries.length}
              />
            )}
            {paymentOptions.map((option) => {
              const selected = isSelectedPaymentOption(pay, option.key);
              return (
                <Pressable
                  key={option.key}
                  style={[s.paymentChoice, selected && s.paymentChoiceSelected]}
                  onPress={() => selectPaymentOption(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option.name}${selected ? ', sélectionné' : ''}`}
                  testID={`checkout-payment-option-${option.key}`}
                >
                  <PaymentSelectionIndicator selected={selected} testID={`checkout-payment-indicator-${option.key}`} />
                  {option.logo
                    ? <Image source={option.logo} style={s.paymentChoiceLogo} resizeMode="contain" />
                    : <View style={s.paymentChoiceIcon}><Ionicons name={option.icon || 'cash-outline'} size={19} color={selected ? settingsPalette.accent : colors.forest} /></View>}
                  <View style={s.paymentChoiceCopy}>
                    <Text style={s.paymentChoiceName} numberOfLines={1}>{option.name}</Text>
                    {!!option.subtitle && <Text style={s.paymentChoiceSubtitle} numberOfLines={1}>{option.subtitle}</Text>}
                  </View>
                </Pressable>
              );
            })}
            {maintenanceOperators.length > 0 && (
              <Text style={s.paymentMaintenanceText}>
                {maintenanceOperators.map((operator) => `${operator.name} · maintenance`).join('  |  ')}
              </Text>
            )}
            {paymentConfigLoading && <Text style={s.paymentMaintenanceText}>Chargement des moyens de paiement…</Text>}
            {!paymentConfigLoading && paymentConfig && !paymentOptions.length && !paymentConfigError && (
              <Text style={s.paymentMaintenanceText}>Aucun moyen de paiement actif n’est disponible dans ce pays pour cette commande.</Text>
            )}
          </View>

          {availableCodes.length > 0 && (
            <Pressable
              style={s.compactActionRow}
              onPress={() => setShow(true)}
              accessibilityRole="button"
              accessibilityLabel={appliedCode ? `Code ${appliedCode.code} appliqué. Modifier le code` : 'Ajouter un code de réduction'}
              testID="checkout-coupon-row"
            >
              <Ionicons name="pricetag-outline" size={18} color={colors.forest} />
              <Text style={s.compactActionTitle}>{appliedCode ? `Code ${appliedCode.code} appliqué` : 'Appliquer un code'}</Text>
              <Ionicons name="chevron-forward" size={17} color={colors.muted} />
            </Pressable>
          )}
          <Pressable
            style={s.compactActionRow}
            onPress={() => navigation.navigate('LoyaltyWheel')}
            accessibilityRole="button"
            accessibilityLabel="Obtenir des points avec la roue de fidélité TEKO"
            testID="checkout-loyalty-cta"
          >
            <Ionicons name="gift-outline" size={19} color={settingsPalette.accent} />
            <View style={s.compactActionCopy}>
              <Text style={[s.compactActionTitle, s.compactActionStackedTitle]}>Points TEKO</Text>
              <Text style={s.compactActionSubtitle}>Découvrir la roue de fidélité</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.muted} />
          </Pressable>

          <View style={s.sectionDivider} />
          <View style={s.totalSection}>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Articles ({itemCount})</Text>
              <Text style={s.summaryValue}>{fcfa(total)}</Text>
            </View>
            {negotiationSavings > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Prix négocié</Text>
                <Text style={s.discountValue}>−{fcfa(negotiationSavings)}</Text>
              </View>
            )}
            {deliveryItems.length > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Frais de livraison</Text>
                <Text style={s.summaryValue}>{fcfa(deliveryFee)}</Text>
              </View>
            )}
            {discount > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Réduction {appliedCode?.code}</Text>
                <Text style={s.discountValue}>−{fcfa(discount)}</Text>
              </View>
            )}
            {protectionFee > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Protection du paiement ({paymentConfig?.protectionFeePercent ?? 0} %)</Text>
                <Text style={s.summaryValue}>{fcfa(protectionFee)}</Text>
              </View>
            )}
            <View style={s.summaryRow}>
              <Text style={s.summaryTotalLabel}>Total de la commande</Text>
              <Text style={s.summaryTotalValue}>{fcfa(payableTotal)}</Text>
            </View>
          </View>

          <Pressable
            style={s.securityTrigger}
            onPress={() => setSafePurchaseVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Informations sur la livraison, le paiement, la confidentialité et l’assistance"
            testID="checkout-security-info"
          >
            <Ionicons name="shield-checkmark-outline" size={20} color={settingsPalette.accent} />
            <View style={s.securityTriggerCopy}>
              <Text style={s.securityTriggerTitle}>Achetez en confiance</Text>
              <Text style={s.securityTriggerSubtitle}>Livraison · Paiement · Confidentialité · Aide</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.muted} />
          </Pressable>

          {!!err && (
            <View style={s.checkoutError} accessibilityRole="alert">
              <Ionicons name="alert-circle-outline" size={17} color={settingsPalette.danger} />
              <Text style={s.checkoutErrorText}>{err}</Text>
            </View>
          )}
        </ScrollView>

        <View style={[s.checkoutDock, { paddingBottom: bottomInset + 8 }]}>
          <View style={s.dockMainRow}>
            <View style={s.dockTotalCopy}>
              <Text style={s.dockTotalLabel}>Total</Text>
              <Text style={s.dockTotalValue} numberOfLines={1}>{fcfa(payableTotal)}</Text>
            </View>
            <Btn
              t="VALIDATION"
              style={[s.validateButton, { backgroundColor: colors.forest, opacity: submitting || !purchaseControl.enabled ? 0.6 : 1 }]}
              textStyle={s.validateButtonText}
              onPress={submit}
              disabled={submitting || !purchaseControl.enabled}
            />
          </View>
          <Text style={s.termsText}>En cliquant, vous acceptez les conditions d’utilisation de TEKO Market.</Text>
        </View>
      </KeyboardAvoidingView>
      <Modal
        visible={addressSheetVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setAddressSheetVisible(false)}
      >
        <View style={s.operatorPickerBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setAddressSheetVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer les adresses"
          />
          <View
            style={[
              s.addressSheet,
              { height: deliveryAddresses.length ? '58%' : '55%', paddingBottom: Math.max(24, bottomInset + 16) },
            ]}
            accessibilityViewIsModal
          >
            <View style={s.operatorPickerHandle} />
            <View style={s.addressSheetHeader}>
              <Text style={s.addressSheetTitle}>Mon adresse</Text>
              <Pressable
                style={s.addressSheetClose}
                onPress={() => setAddressSheetVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
              >
                <Ionicons name="close" size={22} color={colors.forest} />
              </Pressable>
            </View>
            <ScrollView
              style={s.addressSheetScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={s.addressSheetList}
            >
              {!deliveryAddresses.length && (
                <View style={s.addressSheetEmpty}>
                  <View style={s.addressSheetEmptyIcon}>
                    <Ionicons name="location-outline" size={24} color={settingsPalette.accent} />
                  </View>
                  <Text style={s.addressSheetEmptyTitle}>Aucune adresse enregistrée</Text>
                  <Text style={s.addressSheetEmptyText}>Ajoutez une adresse pour la livraison de votre commande.</Text>
                </View>
              )}
              {deliveryAddresses.map((address) => {
                const isSelected = String(address.id) === String(selectedAddress?.id);
                const label = formatDeliveryAddressForDisplay(address);
                return (
                  <View style={[s.addressSheetItem, isSelected && s.addressSheetItemSelected]} key={String(address.id)}>
                    <Pressable
                      style={s.addressSheetSelect}
                      onPress={() => void selectCheckoutAddress(address)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`Utiliser l’adresse ${label}${isSelected ? ', par défaut' : ''}`}
                      testID={`checkout-select-address-${address.id}`}
                    >
                      <View style={s.addressSheetTop}>
                        <Text style={s.addressSheetName} numberOfLines={1}>
                          {[address.firstName, address.lastName].filter(Boolean).join(' ') || 'Adresse enregistrée'}
                        </Text>
                        {!!address.phone && (
                          <Text style={s.addressSheetPhone} numberOfLines={1}>
                            {address.phone}
                          </Text>
                        )}
                      </View>
                      <View style={s.addressSheetDetails}>
                        <Text style={s.addressSheetText} numberOfLines={3}>{label}</Text>
                        {isSelected
                          ? <Ionicons name="checkmark-circle" size={22} color={settingsPalette.accent} />
                          : <Ionicons name="radio-button-off" size={21} color={colors.muted} />}
                      </View>
                    </Pressable>
                    <View style={s.addressSheetFooter}>
                      <Text style={s.addressSheetDefaultLabel}>{address.isDefault ? 'Défaut' : 'Adresse enregistrée'}</Text>
                      <Pressable
                        style={s.addressSheetEdit}
                        onPress={() => {
                          setAddressSheetVisible(false);
                          navigation.navigate('DeliveryAddresses', { returnToCheckout: true, editAddressId: address.id });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Modifier cette adresse"
                        testID={`checkout-edit-address-${address.id}`}
                      >
                        <Ionicons name="create-outline" size={19} color={colors.forest} />
                        <Text style={s.addressSheetEditText}>Modifier</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
            <Pressable
              style={s.addressSheetAdd}
              onPress={() => {
                setAddressSheetVisible(false);
                navigation.navigate('DeliveryAddresses', { returnToCheckout: true, openNewAddress: true });
              }}
              accessibilityRole="button"
              testID="checkout-add-address"
            >
              <Ionicons name="add" size={21} color={colors.white} />
              <Text style={s.addressSheetAddText}>Ajouter une adresse de livraison</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        visible={safePurchaseVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSafePurchaseVisible(false)}
      >
        <View style={s.operatorPickerBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setSafePurchaseVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer les informations de confiance"
          />
          <View style={[s.safePurchaseSheet, { paddingBottom: Math.max(24, bottomInset + 16) }]} accessibilityViewIsModal>
            <View style={s.operatorPickerHandle} />
            <View style={s.safePurchaseHeader}>
              <Text style={s.safePurchaseTitle}>Achetez en confiance</Text>
              <Pressable
                style={s.safePurchaseClose}
                onPress={() => setSafePurchaseVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
              >
                <Ionicons name="close" size={22} color={colors.forest} />
              </Pressable>
            </View>
            <ScrollView style={s.safePurchaseScroll} showsVerticalScrollIndicator={false}>
              {deliveryItems.length > 0 && (
                <View style={s.safePurchaseFact}>
                  <MaterialCommunityIcons name="truck-fast-outline" size={20} color={settingsPalette.accent} />
                  <View style={s.safePurchaseFactCopy}>
                    <Text style={s.safePurchaseFactTitle}>Livraison selon la boutique</Text>
                    <Text style={s.safePurchaseFactText}>
                      Les délais, zones et tarifs affichés pour vos articles proviennent des informations de la boutique.
                    </Text>
                  </View>
                </View>
              )}
              <View style={s.safePurchaseFact}>
                <MaterialCommunityIcons name="shield-check" size={20} color={settingsPalette.accent} />
                <View style={s.safePurchaseFactCopy}>
                  <Text style={s.safePurchaseFactTitle}>Protection du paiement</Text>
                  <Text style={s.safePurchaseFactText}>
                    {pay === 'cash'
                      ? 'Le paiement à la livraison suit les modalités indiquées par la boutique.'
                      : `TEKO prélève des frais de protection du paiement de ${Number(paymentConfig?.protectionFeePercent ?? 3)} %, inclus dans le total. Le paiement est protégé : votre argent est en sécurité. Après le paiement, TEKO le bloque jusqu’à la livraison de votre commande.`}
                  </Text>
                </View>
              </View>
              <View style={s.safePurchaseFact}>
                <MaterialCommunityIcons name="lock-outline" size={20} color={settingsPalette.accent} />
                <View style={s.safePurchaseFactCopy}>
                  <Text style={s.safePurchaseFactTitle}>Confidentialité</Text>
                  <Text style={s.safePurchaseFactText}>
                    Le numéro Mobile Money saisi à l’étape suivante reste confidentiel et n’est pas transmis au vendeur.
                  </Text>
                </View>
              </View>
              <View style={s.safePurchaseFact}>
                <MaterialCommunityIcons name="headset" size={20} color={settingsPalette.accent} />
                <View style={s.safePurchaseFactCopy}>
                  <Text style={s.safePurchaseFactTitle}>Assistance clientèle</Text>
                  <Text style={s.safePurchaseFactText}>
                    Pour une question sur votre commande, vous pouvez contacter l’assistance TEKO.
                  </Text>
                  <Pressable
                    style={s.supportAction}
                    onPress={() => {
                      setSafePurchaseVisible(false);
                      navigation.navigate('Support');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Contacter l’assistance TEKO"
                  >
                    <Text style={s.supportActionText}>Contacter l’assistance</Text>
                    <Ionicons name="chevron-forward" size={16} color={settingsPalette.accent} />
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={operatorModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setOperatorModalVisible(false)}
      >
        <View style={s.operatorPickerBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setOperatorModalVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer le choix du moyen de paiement"
          />
          <View style={[s.operatorPickerSheet, { paddingBottom: Math.max(24, bottomInset + 16) }]} accessibilityViewIsModal>
            <View style={s.operatorPickerHandle} />
            <View style={s.operatorPickerHeader}>
              <Text style={s.operatorPickerTitle}>Choisir un moyen de paiement</Text>
              <Pressable onPress={() => setOperatorModalVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={22} color={colors.forest} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
              {paymentOptions.map((option) => {
                const selected = isSelectedPaymentOption(pay, option.key);
                return (
                  <Pressable
                    key={option.key}
                    style={[s.operatorOption, selected && s.operatorOptionSelected]}
                    onPress={() => selectPaymentOption(option)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    testID={`payment-option-${option.key}`}
                  >
                    <PaymentSelectionIndicator selected={selected} testID={`payment-indicator-${option.key}`} />
                    {option.logo
                      ? <Image source={option.logo} style={s.operatorLogo} resizeMode="contain" />
                      : <View style={s.operatorIcon}><Ionicons name={option.icon || 'card-outline'} size={20} color={colors.forest} /></View>}
                    <View style={s.operatorCopy}>
                      <Text style={s.operatorName}>{option.name}</Text>
                      {!!option.subtitle && <Text style={s.operatorSubtitle}>{option.subtitle}</Text>}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={confirmVisible} transparent animationType="fade" onRequestClose={() => setConfirmVisible(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.confirmModal}>
            <View style={s.confirmIcon}><Ionicons name="shield-checkmark" size={28} color={colors.green} /></View>
            <Text style={s.confirmTitle}>Confirmer votre achat ?</Text>
            <Text style={s.confirmIntro}>Vérifiez les articles, le montant et le moyen de paiement avant de continuer.</Text>
            <View style={s.confirmSummary}>
              {items.slice(0, 3).map((item, index) => (
                <View key={`${item.p.id || item.p.name}-${index}`} style={s.confirmRow}>
                  <View style={s.confirmProductCopy}>
                    <Text numberOfLines={1} style={s.confirmProduct}>{item.p.name}</Text>
                    {!!item.variant?.label && <Text style={s.orderPreviewVariant}>{item.variant.label}</Text>}
                  </View>
                  <Text style={s.confirmQty}>× {item.q}</Text>
                </View>
              ))}
              {items.length > 3 && <Text style={s.confirmExtra}>+ {items.length - 3} autre(s) article(s)</Text>}
              <View style={s.confirmDivider} />
          <View style={s.confirmRow}><Text>Articles</Text><Text>{fcfa(total)}</Text></View>
          {negotiationSavings > 0 && <View style={s.confirmRow}><Text>Prix négocié</Text><Text>-{fcfa(negotiationSavings)}</Text></View>}
              {deliveryFee > 0 && <View style={s.confirmRow}><Text>Frais indiqués par la boutique</Text><Text>{fcfa(deliveryFee)}</Text></View>}
              {discount > 0 && <View style={s.confirmRow}><Text>Réduction</Text><Text>-{fcfa(discount)}</Text></View>}
              {protectionFee > 0 && <View style={s.confirmRow}><Text>Frais de protection ({paymentConfig?.protectionFeePercent ?? 0} %)</Text><Text>{fcfa(protectionFee)}</Text></View>}
              <View style={s.confirmRow}><Text style={s.confirmTotalLabel}>Total</Text><Text style={s.confirmTotal}>{fcfa(payableTotal)}</Text></View>
              <Text style={s.confirmMethod}>Moyen choisi : {paymentOptions.find((option) => isSelectedPaymentOption(pay, option.key))?.name}</Text>
            </View>
            <Btn
              t={pay === 'cash' ? 'Confirmer la commande' : `Payer ${fcfa(payableTotal)}`}
              icon="checkmark-circle-outline"
              onPress={confirmOrder}
              disabled={submitting}
            />
            <Pressable onPress={() => { setConfirmVisible(false); navigation.navigate('Support'); }} accessibilityRole="button">
              <Text style={s.supportLink}>Ouvrir l’assistance</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmVisible(false)} accessibilityRole="button">
              <Text style={s.cancelConfirm}>Modifier ma commande</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={show && availableCodes.length > 0} transparent animationType="fade" onRequestClose={() => setShow(false)}>
        <View style={s.promoBackdrop}>
          <View style={s.promoModal}>
            <View style={s.promoIcon}><Ionicons name="pricetag-outline" size={25} color={colors.green} /></View>
            <Text style={s.promoModalTitle}>Codes disponibles</Text>
            <Text style={s.promoModalText}>Choisissez un code activé par une boutique pour les produits de votre panier.</Text>
            <ScrollView style={{ maxHeight: 190 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {availableCodes.map((availableCode) => (
                <Pressable key={availableCode.id || availableCode.code} style={s.availableCode} onPress={() => setInp(availableCode.code)} accessibilityRole="button">
                  <View style={{ flex: 1 }}>
                    <Text style={s.availableCodeName}>{availableCode.code}</Text>
                    <Text style={s.availableCodeMeta}>{availableCode.scope === 'products' ? 'Produits sélectionnés' : 'Toute la boutique'}</Text>
                  </View>
                  <Text style={s.availableCodeValue}>{couponLabel(availableCode)}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={s.f}><TextInput style={{ flex: 1 }} autoCapitalize="characters" placeholder="Saisir un code actif" value={inp} onChangeText={setInp} /></View>
            {!!cerr && <Text style={{ color: '#E11D48' }}>{cerr}</Text>}
            <Btn t="Appliquer le code" icon="checkmark" onPress={applyCode} />
            <Pressable onPress={() => setShow(false)}><Text style={s.promoCancel}>Fermer</Text></Pressable>
          </View>
        </View>
      </Modal>
      <PaymentInitializationOverlay visible={submitting} isCashPayment={pay === 'cash'} />
    </View>
  );
}
const s = StyleSheet.create({
  checkoutPage: { flex: 1, backgroundColor: colors.white },
  checkoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 45,
    paddingHorizontal: 14,
    paddingBottom: 2,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    position: 'relative',
  },
  checkoutBack: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  checkoutPhoneHeader: { minHeight: 68, paddingBottom: 7 },
  checkoutPhoneHeaderCopy: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2 },
  checkoutHeaderTitle: { position: 'absolute', left: 48, right: 48, height: 38, alignItems: 'center', justifyContent: 'center' },
  checkoutHeaderTitleText: { color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  checkoutHeaderSide: { width: 38, height: 38 },
  checkoutPhoneHeaderStep: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  checkoutHeaderStep: { width: 96, color: colors.muted, fontSize: 11, textAlign: 'right' },
  paymentInitializationBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  paymentInitializationScrim: { backgroundColor: colors.forest, opacity: 0.28 },
  paymentInitializationCard: { width: '100%', maxWidth: 330, alignItems: 'center', gap: 13, paddingHorizontal: 24, paddingVertical: 28, borderRadius: 20, backgroundColor: colors.white },
  paymentInitializationTitle: { color: colors.forest, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  paymentInitializationMessage: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  checkoutBody: { flex: 1 },
  phoneStepBody: { flex: 1 },
  phoneStepContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 34, gap: 17 },
  phoneStepBrand: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  phoneStepLogo: { width: 39, height: 30 },
  phoneStepTitle: { color: colors.forest, fontSize: 22, lineHeight: 28, fontWeight: '900', textAlign: 'center' },
  phoneStepIntro: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginHorizontal: 8 },
  checkoutScroll: { flex: 1 },
  checkoutContent: { paddingHorizontal: 0, paddingTop: 0 },
  addressRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  addressRowCopy: { flex: 1, minWidth: 0, gap: 3 },
  addressRecipientRow: { minHeight: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  addressRecipient: { flexShrink: 1, color: colors.forest, fontSize: 14, fontWeight: '800' },
  addressRecipientPhone: { color: colors.muted, fontSize: 12 },
  addressFullText: { color: colors.forest, fontSize: 12, lineHeight: 16 },
  sectionDivider: { height: 6, backgroundColor: colors.surface },
  orderSection: { paddingHorizontal: 14, paddingTop: 13, paddingBottom: 7, backgroundColor: colors.white },
  orderSectionTitle: { color: colors.forest, fontSize: 15, fontWeight: '800', marginBottom: 7 },
  checkoutProductRow: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  checkoutProductImage: { width: 72, height: 72, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.surface },
  checkoutProductCopy: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', gap: 3 },
  checkoutProductName: { color: colors.forest, fontSize: 13, lineHeight: 17, fontWeight: '600' },
  checkoutProductVariant: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  checkoutProductPrice: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  checkoutUnitText: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  checkoutLineTotal: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  deliverySection: { paddingHorizontal: 15, paddingVertical: 12, gap: 8, backgroundColor: colors.white },
  sectionHeadingRow: { minHeight: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  deliveryInfoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  deliveryInfoText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  inlineNotice: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.surface },
  inlineNoticeText: { color: settingsPalette.danger, fontSize: 11, lineHeight: 15 },
  paymentSection: { paddingHorizontal: 15, paddingVertical: 11, backgroundColor: colors.white },
  paymentSectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  paymentChoice: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 6, paddingHorizontal: 9, borderWidth: 1, borderColor: colors.line, borderRadius: 7, backgroundColor: colors.white },
  paymentChoiceSelected: { borderWidth: 2, borderColor: colors.forest, backgroundColor: colors.softGreen },
  paymentSelectionIndicator: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1.5, borderColor: colors.muted, backgroundColor: colors.white },
  paymentSelectionIndicatorSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  paymentSelectionCheck: { color: colors.white, fontSize: 14, fontWeight: '900', lineHeight: 16 },
  paymentChoiceLogo: { width: 42, height: 30 },
  paymentChoiceIcon: { width: 42, height: 32, alignItems: 'center', justifyContent: 'center' },
  paymentChoiceCopy: { flex: 1, minWidth: 0, gap: 2 },
  paymentChoiceName: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  paymentChoiceSubtitle: { color: colors.muted, fontSize: 10 },
  compactActionRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 15, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.white },
  compactActionCopy: { flex: 1, gap: 2 },
  compactActionTitle: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700' },
  compactActionStackedTitle: { flex: 0 },
  compactActionSubtitle: { color: colors.muted, fontSize: 10 },
  totalSection: { gap: 10, paddingHorizontal: 15, paddingVertical: 13, backgroundColor: colors.white },
  securityTrigger: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white },
  securityTriggerCopy: { flex: 1, gap: 3 },
  securityTriggerTitle: { color: settingsPalette.accent, fontSize: 14, fontWeight: '800' },
  securityTriggerSubtitle: { color: colors.muted, fontSize: 10 },
  summaryCard: { gap: 7, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.forest, fontSize: 15, fontWeight: '800', marginBottom: 1 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { color: colors.muted, fontSize: 12, flex: 1 },
  summaryValue: { color: colors.forest, fontSize: 12, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  checkoutItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 7 },
  checkoutItemName: { color: colors.muted, fontSize: 11, flex: 1 },
  checkoutItemQuantity: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  checkoutMoreItems: { color: colors.muted, fontSize: 11, paddingLeft: 7 },
  discountValue: { color: settingsPalette.accent, fontSize: 12, fontWeight: '700' },
  summaryTotalRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, marginTop: 2 },
  summaryTotalLabel: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  summaryTotalValue: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  paymentConfigNotice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, borderRadius: 12, backgroundColor: '#FFF7E8', borderWidth: 1, borderColor: '#E8D7B4' },
  paymentConfigNoticeText: { flex: 1, color: '#634B20', fontSize: 11, lineHeight: 16, fontWeight: '600' },
  paymentConfigRetry: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  paymentMaintenanceText: { color: '#856522', fontSize: 10, lineHeight: 15, fontWeight: '700' },
  deliveryTermsCard: { gap: 8, padding: 13, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  deliveryCard: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: colors.surface },
  deliveryName: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  deliveryText: { color: colors.forest, fontSize: 11, lineHeight: 16 },
  locationSummary: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  locationSummaryIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  locationSummaryCopy: { flex: 1, minWidth: 0, gap: 3 },
  locationSummaryTitle: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  locationSummaryAddress: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  locationEdit: { color: settingsPalette.accent, fontSize: 12, fontWeight: '800' },
  pointsCallout: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 15, backgroundColor: colors.softGreen, borderWidth: 1, borderColor: colors.line },
  pointsIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  pointsCopy: { flex: 1, gap: 3 },
  pointsTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  pointsSubtitle: { color: colors.muted, fontSize: 11 },
  trustCard: { gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  trustGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 5 },
  trustItem: { flex: 1, alignItems: 'center', gap: 5 },
  trustIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  trustLabel: { color: colors.muted, fontSize: 9, lineHeight: 13, textAlign: 'center', fontWeight: '600' },
  reassuranceLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  reassuranceText: { flex: 1, color: colors.forest, fontSize: 10, lineHeight: 15 },
  promoTrigger: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 47, paddingHorizontal: 13, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  promoTriggerText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  unavailableNotice: { gap: 4, padding: 11, borderRadius: 11, backgroundColor: '#FFF2F0' },
  unavailableTitle: { color: settingsPalette.danger, fontSize: 12, fontWeight: '800' },
  unavailableText: { color: settingsPalette.danger, fontSize: 11, lineHeight: 16 },
  paymentUnavailable: { padding: 11, borderRadius: 11, backgroundColor: '#FFF8E8' },
  paymentUnavailableText: { color: '#775915', fontSize: 11, lineHeight: 16 },
  operatorIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.softGreen },
  operatorOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, marginBottom: 8, borderRadius: 9, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  operatorOptionSelected: { borderWidth: 2, borderColor: colors.forest, backgroundColor: colors.softGreen },
  operatorOptionDisabled: { opacity: 0.65 },
  operatorCopy: { flex: 1, minWidth: 0, gap: 2 },
  operatorName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  operatorSubtitle: { color: colors.muted, fontSize: 9 },
  operatorLogo: { width: 28, height: 22 },
  paymentDetailsCard: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  phoneLabel: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  phoneField: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 11, borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  phonePrefix: { color: colors.forest, fontSize: 12, fontWeight: '700', paddingRight: 8, borderRightWidth: 1, borderRightColor: colors.line },
  phoneInput: { flex: 1, color: colors.forest, fontSize: 13, paddingVertical: 8 },
  paymentSecurityNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  paymentSecurityText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  cashNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: 11, backgroundColor: colors.softGreen },
  cashNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  checkoutError: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, padding: 11, borderRadius: 11, backgroundColor: '#FFF0EE' },
  checkoutErrorText: { color: settingsPalette.danger, fontSize: 11, lineHeight: 16, flex: 1 },
  checkoutDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 8,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  dockMainRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  dockTotalCopy: { width: 112, gap: 2 },
  dockTotalLabel: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  dockTotalValue: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  validateButton: { flex: 1, height: 50, borderRadius: 8, backgroundColor: settingsPalette.accent, shadowOpacity: 0, elevation: 0, paddingHorizontal: 10 },
  validateButtonText: { color: colors.white, fontSize: 14, fontWeight: '900', letterSpacing: 0.3 },
  termsText: { color: colors.muted, fontSize: 9, lineHeight: 12, textAlign: 'center', paddingTop: 2 },
  operatorPickerBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12,20,36,0.52)' },
  operatorPickerSheet: { width: '100%', maxWidth: 540, maxHeight: '62%', alignSelf: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 12, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white, elevation: 16 },
  operatorPickerHandle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 4, backgroundColor: '#D8DCE1' },
  operatorPickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 3 },
  operatorPickerTitle: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  addressSheet: { width: '100%', maxWidth: 540, maxHeight: '78%', alignSelf: 'center', gap: 10, paddingHorizontal: 0, paddingTop: 12, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: colors.white, elevation: 16 },
  addressSheetHeader: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', position: 'relative' },
  addressSheetTitle: { position: 'absolute', left: 40, right: 40, textAlign: 'center', color: colors.forest, fontSize: 17, fontWeight: '800' },
  addressSheetClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  addressSheetScroll: { flex: 1, minHeight: 0 },
  addressSheetList: { paddingBottom: 3, flexGrow: 1 },
  addressSheetEmpty: { alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 28 },
  addressSheetEmptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  addressSheetEmptyTitle: { color: colors.forest, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  addressSheetEmptyText: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  addressSheetItem: { borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.white },
  addressSheetItemSelected: { backgroundColor: colors.white },
  addressSheetSelect: { paddingHorizontal: 15, paddingTop: 13, paddingBottom: 11, gap: 8 },
  addressSheetTop: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 10 },
  addressSheetName: { flexShrink: 1, color: colors.forest, fontSize: 14, fontWeight: '800' },
  addressSheetPhone: { maxWidth: '42%', color: colors.muted, fontSize: 12 },
  addressSheetDetails: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addressSheetText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 19 },
  addressSheetFooter: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 15, paddingRight: 9, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white },
  addressSheetDefaultLabel: { paddingHorizontal: 7, paddingVertical: 4, color: colors.muted, backgroundColor: colors.surface, fontSize: 12, borderRadius: 4 },
  addressSheetEdit: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  addressSheetEditText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  addressSheetAdd: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 12, backgroundColor: colors.forest, borderRadius: 8, paddingHorizontal: 12 },
  addressSheetAddText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  safePurchaseSheet: { width: '100%', maxWidth: 540, height: '72%', maxHeight: '82%', alignSelf: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.white, elevation: 16 },
  safePurchaseHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  safePurchaseTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  safePurchaseClose: { position: 'absolute', right: 0, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  safePurchaseScroll: { flex: 1 },
  safePurchaseFact: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  safePurchaseFactCopy: { flex: 1, gap: 5 },
  safePurchaseFactTitle: { color: settingsPalette.accent, fontSize: 14, fontWeight: '800' },
  safePurchaseFactText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  supportAction: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5 },
  supportActionText: { color: settingsPalette.accent, fontSize: 12, fontWeight: '800' },
  f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  orderPreviewVariant: { color: colors.muted, fontSize: 10 },
  locateButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.softGreen, borderRadius: 14, paddingHorizontal: 12 },
  locateText: { color: colors.forest, fontWeight: '700', fontSize: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'center', padding: 18 },
  promoBackdrop: { flex: 1, backgroundColor: 'rgba(12,20,36,0.52)', justifyContent: 'center', padding: 20 },
  promoModal: { backgroundColor: colors.white, borderRadius: 25, padding: 20, gap: 11, maxHeight: '90%' },
  promoIcon: { alignSelf: 'center', width: 57, height: 57, borderRadius: 18, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  promoModalTitle: { color: colors.forest, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  promoModalText: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  availableCode: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, marginBottom: 7, borderRadius: 13, backgroundColor: colors.surface },
  availableCodeName: { color: colors.forest, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  availableCodeMeta: { color: colors.muted, fontSize: 10, marginTop: 2 },
  availableCodeValue: { color: settingsPalette.accent, fontSize: 12, fontWeight: '900' },
  promoCancel: { paddingVertical: 5, color: colors.muted, textAlign: 'center', fontWeight: '700' },
  confirmModal: { backgroundColor: colors.white, borderRadius: 24, padding: 20, gap: 12, maxHeight: '92%' },
  confirmIcon: { alignSelf: 'center', backgroundColor: colors.black, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  confirmTitle: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  confirmIntro: { color: colors.muted, textAlign: 'center', lineHeight: 19 },
  confirmSummary: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 8 },
  confirmRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  confirmProductCopy: { flex: 1, minWidth: 0, gap: 3 },
  confirmProduct: { flex: 1, fontWeight: '600' },
  confirmQty: { color: colors.muted, fontWeight: '700' },
  confirmExtra: { color: colors.muted, fontSize: 12 },
  confirmDivider: { height: 1, backgroundColor: colors.line, marginVertical: 2 },
  confirmTotalLabel: { fontWeight: '900' },
  confirmTotal: { fontSize: 17, fontWeight: '900' },
  confirmMethod: { color: colors.muted, fontSize: 12, marginTop: 2 },
  supportLink: { textAlign: 'center', color: colors.forest, fontWeight: '800', paddingVertical: 4 },
  cancelConfirm: { textAlign: 'center', fontWeight: '700', paddingVertical: 4 },
  ok: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.white },
  emptyTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
});
