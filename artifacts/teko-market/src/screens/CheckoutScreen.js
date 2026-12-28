import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, View, Text, TextInput, ScrollView, Modal, StyleSheet, Linking, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { BackButton } from '../components/BackButton';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { colors, settingsPalette } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, EmptyStateIllustration, SelectField } from '../ui';
import { createTrackingSession } from '../trackingApi';
import { formatReverseGeocodeAddress } from '../locationDisplay.mjs';
import { couponLabel, discountForCoupon, eligibleCouponsForItems } from '../coupons';
import { calculatePaymentProtectionFee } from '../paymentProtection.mjs';
import { getCheckoutErrorMessage, getServiceUnavailableMessage } from '../paymentErrorMessages.mjs';
import { getCurrentLocationPayload } from '../currentLocation';
import { getCheckoutDeliverySummary, getProductDeliveryDisplayInfo } from '../sellerShopSetup.mjs';
import { createSubmissionId } from '../submissionId.mjs';
import CheckoutResultScreen, { displayShopName } from './CheckoutResultScreen';

const paymentLogos = {
  mixx: require('../../assets/payments/mixx-tg.png'),
  moov: require('../../assets/payments/moov-money-flooz.png'),
};

export default function CheckoutScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const topInset = insets.top;
  const bottomInset = insets.bottom;
  const {
    items, total, placeOrder, updateOrder, sv, showActionFeedback,
    paymentConfig, paymentConfigLoading, paymentConfigError, refreshPaymentConfig,
    platformControls, refreshPlatformControls, updateCurrentLocation,
    refreshOrders,
  } = useCart();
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
  const [addr, setAddr] = useState(''); const [pay, setPay] = useState(''); const [paymentCountryCode, setPaymentCountryCode] = useState('TG'); const [num, setNum] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const [deliveryCoordinates, setDeliveryCoordinates] = useState(null); const [locating, setLocating] = useState(false); const [locationMessage, setLocationMessage] = useState(''); const [locationNeedsSettings, setLocationNeedsSettings] = useState(false);
  const [submitting, setSubmitting] = useState(false); const [trackingError, setTrackingError] = useState('');
  const submitLockRef = useRef(false);
  const orderRequestRef = useRef({ fingerprint: '', clientRequestId: '' });
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [operatorModalVisible, setOperatorModalVisible] = useState(false);
  const locationReady = Boolean(addr.trim());
  const digitalItems = items.filter(({ p }) => p.productType === 'digital');
  const deliveryItems = items.filter(({ p }) => p.productType !== 'digital');
  const availableCountries = (paymentConfig?.countries || []).filter((country) => country.status === 'active');
  const paymentCountry = availableCountries.find((country) => country.code === paymentCountryCode) || null;
  const activeOperators = (paymentCountry?.operators || [])
    .filter((operator) => operator.status === 'active' && operator.acceptsPayment);
  const maintenanceOperators = (paymentCountry?.operators || [])
    .filter((operator) => operator.status === 'maintenance' && operator.acceptsPayment);
  const configuredPaymentOptions = [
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
  ];
  const paymentOptions = paymentControl.enabled
    ? configuredPaymentOptions
    : configuredPaymentOptions.filter((option) => option.key === 'cash');
  const checkoutShopName = displayShopName(
    items,
    sv.shops?.length ? sv.shops : sv.shop ? [sv.shop] : [],
  );
  const itemCount = items.reduce((sum, item) => sum + (Number(item.q) || 1), 0);
  const paymentPhonePrefix = paymentCountry?.dialCode || (paymentCountryCode === 'TG' ? '+228' : '');
  const deliverySummary = getCheckoutDeliverySummary(items, addr, sv.shops, sv.shop);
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
  const selectedPaymentOption = paymentOptions.find((option) => option.key === pay) || null;
  const selectedPaymentOperator = activeOperators.find((operator) => operator.id === pay);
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
  useEffect(() => {
    if (items.length > 0 && !done && !locationReady) setLocationModalVisible(true);
  }, [items.length, done, locationReady]);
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
    if (!paymentOptions.some((option) => option.key === pay)) {
      setPay(paymentOptions[0]?.key || '');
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
  if (done) {
    const paymentName = done.paymentName
      || paymentOptions.find((option) => option.key === done.pay)?.name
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
          <Text style={s.checkoutHeaderTitle}>Paiement</Text>
          <View style={s.checkoutHeaderStep} />
        </View>
        <View style={s.ok}>
          <EmptyStateIllustration variant="default" width={190} height={142} />
          <Text style={s.emptyTitle}>Votre panier est vide.</Text>
        </View>
      </View>
    );
  }
  const submit = async () => {
    if (submitting) return;
    if (!purchaseControl.enabled) return setErr(purchaseUnavailableMessage);
    if (!paymentControl.enabled && pay !== 'cash') return setErr(paymentUnavailableMessage);
    if (!locationReady) return setErr('Ajoutez votre localisation pour continuer votre achat.');
    if (!paymentConfig || paymentConfigLoading) return setErr('Les moyens de paiement ne sont pas encore chargés. Réessayez.');
    if (!paymentOptions.some((option) => option.key === pay)) return setErr('Aucun moyen de paiement actif n’est disponible pour ce pays.');
    if (digitalItems.length > 0 && pay === 'cash') return setErr('Un paiement électronique est nécessaire pour une commande numérique.');
    if (pay !== 'cash' && num.trim().length < 8) return setErr('Indiquez un numéro Mobile Money valide.');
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
  const confirmOrder = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setConfirmVisible(false);
    setSubmitting(true);
    const selectedPaymentName = paymentOptions.find((option) => option.key === pay)?.name || 'Non précisé';
    const orderDetails = {
      address: addr.trim(),
      deliveryCoordinates,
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
          const session = await createTrackingSession({ orderId: order.id, address: order.address, destination: deliveryCoordinates });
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
  const useCurrentLocation = async () => {
    if (locating) return;
    setLocating(true);
    setLocationMessage('');
    setLocationNeedsSettings(false);
    try {
      if (Platform.OS === 'web') {
        const location = await getCurrentLocationPayload();
        const coordinates = { latitude: location.latitude, longitude: location.longitude };
        setDeliveryCoordinates(coordinates);
        const savedToAccount = await updateCurrentLocation(location);
        setLocationMessage(savedToAccount
          ? 'Position GPS détectée dans le navigateur. Vérifiez ou saisissez votre adresse de livraison.'
          : 'Position détectée. Elle n’a pas pu être synchronisée avec votre compte pour le moment.');
        return;
      }
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) {
        const settingsRequired = permission.canAskAgain === false;
        setLocationNeedsSettings(settingsRequired);
        setLocationMessage(settingsRequired
          ? 'L’autorisation est bloquée. Ouvrez les réglages de votre appareil ou saisissez votre adresse manuellement.'
          : 'Autorisez la localisation ou saisissez votre adresse manuellement.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setDeliveryCoordinates(coordinates);
      let readableAddress = '';
      let place = null;
      try {
        [place] = await Location.reverseGeocodeAsync(coordinates);
        readableAddress = formatReverseGeocodeAddress(place);
      } catch {}
      const savedToAccount = await updateCurrentLocation({
        ...coordinates,
        accuracyMeters: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        city: place?.city || place?.district || null,
        region: place?.region || null,
        country: place?.country || null,
      });
      setAddr((current) => readableAddress || current);
      setLocationMessage(!savedToAccount
        ? 'Position détectée. Elle n’a pas pu être synchronisée avec votre compte pour le moment.'
        : readableAddress
        ? `Position détectée : ${readableAddress}. Vérifiez l’adresse avant de confirmer.`
        : addr.trim()
          ? 'Position détectée. Votre adresse saisie a été conservée.'
          : 'Position détectée, mais le quartier ou la ville n’a pas été identifié. Saisissez le lieu dans le champ ci-dessus.');
    } catch (error) {
      if (Platform.OS === 'web' && error?.code === 'LOCATION_PERMISSION_REQUIRED') {
        setLocationNeedsSettings(true);
        setLocationMessage('Le navigateur bloque la localisation pour ce site.');
        return;
      }
      setLocationMessage('Position indisponible. Vérifiez que le GPS est activé ou saisissez votre adresse manuellement.');
    } finally {
      setLocating(false);
    }
  };
  const openLocationSettings = async () => {
    if (Platform.OS === 'web') {
      setLocationMessage('Ouvrez les réglages de votre navigateur pour autoriser la localisation.');
      return;
    }
    try {
      await Linking.openSettings();
    } catch {
      setLocationMessage('Ouvrez les réglages de votre appareil puis autorisez la localisation pour TEKO.');
    }
  };
  return (
    <View style={s.checkoutPage}>
      <View style={[s.checkoutHeader, { paddingTop: topInset + 8 }]}>
        <BackButton onPress={() => navigation.goBack()} style={s.checkoutBack} color={colors.forest} inset={false} />
        <Text style={s.checkoutHeaderTitle}>Paiement</Text>
        <Text style={s.checkoutHeaderStep}>Étape 3 sur 3</Text>
      </View>
      <KeyboardAvoidingView
        style={s.checkoutBody}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        keyboardVerticalOffset={0}
      >
      <ScrollView
        style={s.checkoutScroll}
        contentContainerStyle={[s.checkoutContent, { paddingBottom: bottomInset + 104 }]}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.summaryCard}>
          <Text style={s.cardTitle}>Résumé de la commande</Text>
          <View style={s.summaryRow}>
            <Text style={s.summaryLabel}>Boutique</Text>
            <Text style={s.summaryValue} numberOfLines={1}>{checkoutShopName}</Text>
          </View>
          <View style={s.summaryRow}>
            <Text style={s.summaryLabel}>Articles ({itemCount})</Text>
            <Text style={s.summaryValue}>{fcfa(total)}</Text>
          </View>
          {items.slice(0, 3).map((item, index) => (
            <View key={`${item.p.id || item.p.name}-${index}`} style={s.checkoutItemRow}>
              <Text style={s.checkoutItemName} numberOfLines={1}>{item.p.name}</Text>
              <Text style={s.checkoutItemQuantity}>× {item.q}</Text>
            </View>
          ))}
          {items.length > 3 && <Text style={s.checkoutMoreItems}>+ {items.length - 3} autre(s) article(s)</Text>}
          {negotiationSavings > 0 && (
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Prix négocié</Text>
              <Text style={s.discountValue}>−{fcfa(negotiationSavings)}</Text>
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
              <Text style={s.summaryLabel}>Protection du paiement</Text>
              <Text style={s.summaryValue}>{fcfa(protectionFee)}</Text>
            </View>
          )}
          <View style={[s.summaryRow, s.summaryTotalRow]}>
            <Text style={s.summaryTotalLabel}>Total à payer</Text>
            <Text style={s.summaryTotalValue}>{fcfa(payableTotal)}</Text>
          </View>
        </View>

        <View style={s.locationSummary}>
          <View style={s.locationSummaryIcon}><Ionicons name="location" size={22} color={settingsPalette.accent} /></View>
          <View style={s.locationSummaryCopy}>
            <Text style={s.locationSummaryTitle}>Adresse de livraison</Text>
            <Text style={s.locationSummaryAddress} numberOfLines={2}>{locationReady ? addr : 'À renseigner avant de poursuivre'}</Text>
            {deliveryCoordinates && <Text style={s.locationSummaryGps}>Position GPS ajoutée</Text>}
          </View>
          <Pressable
            onPress={() => { setLocationMessage(''); setLocationModalVisible(true); }}
            accessibilityRole="button"
            accessibilityLabel="Modifier votre localisation"
          >
            <Text style={s.locationEdit}>Modifier</Text>
          </Pressable>
        </View>

        {deliveryItems.length > 0 && (
          <View style={s.deliveryTermsCard}>
            <Text style={s.cardTitle}>Modalités de livraison</Text>
            {deliveryItems.map((item, index) => {
              const productShop = item.p.shop
                || sv.shops?.find((shop) => String(shop.id) === String(item.p.shopId))
                || (String(sv.shop?.id) === String(item.p.shopId) ? sv.shop : null);
              const shopDelivery = getProductDeliveryDisplayInfo(item.p, productShop);
              return (
                <View key={`${item.p.id || item.p.name}-${index}`} style={s.deliveryCard}>
                  <Text style={s.deliveryName}>{item.p.name}</Text>
                  {!!item.p.deliveryTime && <Text style={s.deliveryText}>Délai : {item.p.deliveryTime}</Text>}
                  {!!shopDelivery.areas.length && <Text style={s.deliveryText}>Zones : {shopDelivery.areas.join(' · ')}</Text>}
                  {!!shopDelivery.rates.length && (
                    <Text style={s.deliveryText}>
                      Tarifs de la boutique : {shopDelivery.rates.map(({ area, amount }) => `${area} : ${amount === 0 ? 'offerts' : fcfa(amount)}`).join(' · ')}
                    </Text>
                  )}
                  {!!item.p.deliveryInstructions && <Text style={s.deliveryText}>{item.p.deliveryInstructions}</Text>}
                </View>
              );
            })}
          </View>
        )}

        {availableCodes.length > 0 && (
          <Pressable style={s.promoTrigger} onPress={() => setShow(true)} accessibilityRole="button">
            <Ionicons name="pricetag-outline" size={19} color={colors.forest} />
            <Text style={s.promoTriggerText}>{appliedCode ? `Code ${appliedCode.code} appliqué` : 'Ajouter un code de réduction'}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.forest} />
          </Pressable>
        )}

        {!purchaseControl.enabled && <View style={s.unavailableNotice} accessibilityRole="alert">
          <Text style={s.unavailableTitle}>Achats temporairement suspendus</Text>
          <Text style={s.unavailableText}>{purchaseUnavailableMessage}</Text>
        </View>}
        {!paymentControl.enabled && <View style={s.paymentUnavailable} accessibilityRole="alert">
          <Text style={s.paymentUnavailableText}>
            {paymentUnavailableMessage} Le paiement à la livraison reste disponible lorsqu’il est proposé par la boutique.
          </Text>
        </View>}
        {paymentConfigError && <View style={s.paymentConfigNotice}>
          <Text style={s.paymentConfigNoticeText}>La configuration des moyens de paiement n’a pas pu être chargée.</Text>
          <Pressable onPress={() => { void refreshPaymentConfig(); }} accessibilityRole="button">
            <Text style={s.paymentConfigRetry}>Réessayer</Text>
          </Pressable>
        </View>}

        <View style={s.paymentCard}>
          <Text style={s.cardTitle}>Moyen de paiement</Text>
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
          <Pressable
            style={[s.operatorSelector, (paymentConfigLoading || !paymentOptions.length) && s.operatorOptionDisabled]}
            onPress={() => setOperatorModalVisible(true)}
            disabled={paymentConfigLoading || !paymentOptions.length}
            accessibilityRole="button"
            accessibilityLabel={`Moyen de paiement : ${selectedPaymentOption?.name || 'aucun'}. Ouvrir la liste.`}
          >
            {selectedPaymentOption?.logo
              ? <Image source={selectedPaymentOption.logo} style={s.operatorLogo} resizeMode="contain" />
              : <View style={s.operatorIcon}><Ionicons name={selectedPaymentOption?.icon || 'card-outline'} size={20} color={colors.forest} /></View>}
            <View style={s.operatorCopy}>
              <Text style={s.operatorName}>{selectedPaymentOption?.name || (paymentConfigLoading ? 'Chargement…' : 'Choisir un moyen de paiement')}</Text>
              {!!selectedPaymentOption?.subtitle && <Text style={s.operatorSubtitle}>{selectedPaymentOption.subtitle}</Text>}
            </View>
            <Ionicons name="chevron-down" size={20} color={colors.muted} />
          </Pressable>
          {maintenanceOperators.length > 0 && <Text style={s.paymentMaintenanceText}>
            {maintenanceOperators.map((operator) => `${operator.name} · maintenance`).join('  |  ')}
          </Text>}
          {paymentConfigLoading && <Text style={s.paymentMaintenanceText}>Chargement des moyens de paiement…</Text>}
          {!paymentConfigLoading && paymentConfig && !paymentOptions.length && !paymentConfigError && (
            <Text style={s.paymentMaintenanceText}>Aucun moyen de paiement actif n’est disponible dans ce pays pour cette commande.</Text>
          )}
        </View>

        <View style={s.paymentDetailsCard}>
          <Text style={s.cardTitle}>Informations de paiement</Text>
          {pay && pay !== 'cash' ? (
            <>
              <Text style={s.phoneLabel}>Numéro Mobile Money</Text>
              <View style={s.phoneField}>
                <Ionicons name="call-outline" size={17} color={colors.muted} />
                {!!paymentPhonePrefix && <Text style={s.phonePrefix}>{paymentPhonePrefix}</Text>}
                <TextInput
                  style={s.phoneInput}
                  placeholder="90 XX XX XX"
                  placeholderTextColor="#9AA69F"
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  returnKeyType="done"
                  value={num}
                  onChangeText={setNum}
                  onSubmitEditing={Keyboard.dismiss}
                  accessibilityLabel="Numéro Mobile Money"
                  testID="payment-phone-input"
                />
              </View>
              <View style={s.paymentPrivacyNote}>
                <Ionicons name="lock-closed-outline" size={15} color={colors.muted} />
                <Text style={s.paymentPrivacyText}>Paiement sécurisé · Votre numéro reste confidentiel vis-à-vis du vendeur.</Text>
              </View>
            </>
          ) : (
            <View style={s.cashNotice}>
              <Ionicons name="cash-outline" size={18} color={settingsPalette.accent} />
              <Text style={s.cashNoticeText}>Le paiement sera effectué à la livraison selon les modalités du vendeur.</Text>
            </View>
          )}
        </View>

        {!!err && (
          <View style={s.checkoutError} accessibilityRole="alert">
            <Ionicons name="alert-circle-outline" size={17} color={settingsPalette.danger} />
            <Text style={s.checkoutErrorText}>{err}</Text>
          </View>
        )}
      </ScrollView>

      <View style={[s.checkoutDock, { paddingBottom: bottomInset + 8 }]}>
        <Btn
          t={submitting ? 'Initialisation du paiement…' : pay === 'cash' ? `Confirmer · ${fcfa(payableTotal)}` : `Payer ${fcfa(payableTotal)}`}
          style={{ backgroundColor: settingsPalette.accent, opacity: submitting || !purchaseControl.enabled ? 0.6 : 1 }}
          textStyle={{ color: colors.white }}
          onPress={submit}
          disabled={submitting || !purchaseControl.enabled}
        />
        <Text style={s.termsText}>En cliquant, vous acceptez les conditions d’utilisation de TEKO Market.</Text>
      </View>
      </KeyboardAvoidingView>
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
                const selected = pay === option.key;
                return (
                  <Pressable
                    key={option.key}
                    style={[s.operatorOption, selected && s.operatorOptionSelected]}
                    onPress={() => {
                      setPay(option.key);
                      setOperatorModalVisible(false);
                      setErr('');
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    testID={`payment-option-${option.key}`}
                  >
                    {option.logo
                      ? <Image source={option.logo} style={s.operatorLogo} resizeMode="contain" />
                      : <View style={s.operatorIcon}><Ionicons name={option.icon || 'card-outline'} size={20} color={colors.forest} /></View>}
                    <View style={s.operatorCopy}>
                      <Text style={s.operatorName}>{option.name}</Text>
                      {!!option.subtitle && <Text style={s.operatorSubtitle}>{option.subtitle}</Text>}
                    </View>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={selected ? settingsPalette.accent : colors.muted}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={locationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (locationReady) setLocationModalVisible(false);
          else setLocationMessage('Ajoutez votre localisation pour poursuivre ou retournez au panier.');
        }}
      >
        <View style={s.locationBackdrop}>
          <View style={[s.locationSheet, { paddingBottom: Math.max(24, bottomInset + 24) }]}>
            <View style={s.locationHandle} />
            <View style={s.locationSheetHeading}>
              <View style={s.locationSheetIcon}><Ionicons name="location-outline" size={24} color={colors.green} /></View>
              <View style={s.locationSheetCopy}>
                <Text style={s.locationSheetTitle}>Où êtes-vous ?</Text>
                <Text style={s.locationSheetSubtitle}>Ajoutez votre localisation pour continuer votre achat.</Text>
              </View>
              {locationReady && (
                <Pressable onPress={() => setLocationModalVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer">
                  <Ionicons name="close-circle" size={25} color={colors.muted} />
                </Pressable>
              )}
            </View>
            <Text style={s.locationInputLabel}>Saisir une adresse ou un repère</Text>
            <View style={s.locationInput}>
              <Ionicons name="search-outline" size={19} color={colors.muted} />
              <TextInput
                style={s.locationInputText}
                placeholder="Quartier, rue, ville ou village"
                value={addr}
                onChangeText={(value) => {
                  setAddr(value);
                  if (value !== addr) setDeliveryCoordinates(null);
                  setLocationMessage('');
                  setErr('');
                }}
                autoCapitalize="words"
                returnKeyType="done"
                accessibilityLabel="Votre adresse ou repère"
              />
            </View>
            <View style={s.locationChoiceDivider}>
              <View style={s.locationDividerLine} />
              <Text style={s.locationOr}>OU</Text>
              <View style={s.locationDividerLine} />
            </View>
            <Pressable style={s.locateButton} onPress={useCurrentLocation} disabled={locating} accessibilityRole="button">
              {locating
                ? <Text style={s.locateText}>Localisation en cours…</Text>
                : <><Ionicons name="locate-outline" size={19} color={colors.forest} /><Text style={s.locateText}>Détecter ma position GPS</Text></>}
            </Pressable>
            <Text style={s.locationHint}>L’accès GPS ne sera demandé que si vous choisissez cette option. Vérifiez l’adresse détectée avant de continuer.</Text>
            {!!locationMessage && <Text style={s.locationMessage}>{locationMessage}</Text>}
            {locationNeedsSettings && (Platform.OS === 'web'
              ? <Text style={s.locationSettingsLink}>Dans les réglages du site de votre navigateur, autorisez la localisation pour cette adresse, puis réessayez.</Text>
              : <Pressable onPress={() => void openLocationSettings()} accessibilityRole="button">
                <Text style={s.locationSettingsLink}>Ouvrir les réglages de localisation</Text>
              </Pressable>)}
            <Pressable
              style={[s.locationContinue, !locationReady && s.locationContinueDisabled]}
              onPress={() => {
                if (!locationReady) {
                  setLocationMessage('Saisissez une adresse ou détectez votre position GPS.');
                  return;
                }
                setLocationModalVisible(false);
                setLocationMessage('Localisation ajoutée à cette commande.');
              }}
              disabled={!locationReady}
              accessibilityRole="button"
              accessibilityState={{ disabled: !locationReady }}
            >
              <Text style={s.locationContinueText}>Continuer vers le paiement</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </Pressable>
            {!locationReady && (
              <Pressable onPress={() => navigation.goBack()} accessibilityRole="button">
                <Text style={s.locationBack}>Retour au panier</Text>
              </Pressable>
            )}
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
              <Text style={s.confirmMethod}>Moyen choisi : {paymentOptions.find((option) => option.key === pay)?.name}</Text>
            </View>
            <Btn
              t={submitting ? 'Préparation…' : pay === 'cash' ? 'Confirmer la commande' : `Payer ${fcfa(payableTotal)}`}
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
    </View>
  );
}
const s = StyleSheet.create({
  checkoutPage: { flex: 1, backgroundColor: colors.canvas },
  checkoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 55,
    paddingHorizontal: 14,
    paddingBottom: 9,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  checkoutBack: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  checkoutHeaderTitle: { flex: 1, color: colors.forest, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  checkoutHeaderStep: { width: 96, color: colors.muted, fontSize: 12, textAlign: 'right' },
  checkoutBody: { flex: 1 },
  checkoutScroll: { flex: 1 },
  checkoutContent: { paddingHorizontal: 14, paddingTop: 12, gap: 11 },
  summaryCard: { gap: 9, padding: 15, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.forest, fontSize: 15, fontWeight: '800', marginBottom: 1 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { color: colors.muted, fontSize: 11, flex: 1 },
  summaryValue: { color: colors.forest, fontSize: 11, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  checkoutItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
  checkoutItemName: { color: colors.muted, fontSize: 10, flex: 1 },
  checkoutItemQuantity: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  checkoutMoreItems: { color: colors.muted, fontSize: 10, paddingLeft: 8 },
  discountValue: { color: settingsPalette.accent, fontSize: 11, fontWeight: '700' },
  summaryTotalRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, marginTop: 2 },
  summaryTotalLabel: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  summaryTotalValue: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  paymentConfigNotice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, borderRadius: 12, backgroundColor: '#FFF7E8', borderWidth: 1, borderColor: '#E8D7B4' },
  paymentConfigNoticeText: { flex: 1, color: '#634B20', fontSize: 11, lineHeight: 16, fontWeight: '600' },
  paymentConfigRetry: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  paymentMaintenanceText: { color: '#856522', fontSize: 10, lineHeight: 15, fontWeight: '700' },
  deliveryTermsCard: { gap: 9, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  deliveryCard: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: colors.surface },
  deliveryName: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  deliveryText: { color: colors.forest, fontSize: 10, lineHeight: 15 },
  locationSummary: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  locationSummaryIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.softGreen },
  locationSummaryCopy: { flex: 1, minWidth: 0, gap: 2 },
  locationSummaryTitle: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  locationSummaryAddress: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  locationSummaryGps: { color: settingsPalette.accent, fontSize: 9, fontWeight: '800' },
  locationEdit: { color: settingsPalette.accent, fontSize: 11, fontWeight: '800' },
  promoTrigger: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 47, paddingHorizontal: 13, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  promoTriggerText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  unavailableNotice: { gap: 4, padding: 11, borderRadius: 11, backgroundColor: '#FFF2F0' },
  unavailableTitle: { color: settingsPalette.danger, fontSize: 12, fontWeight: '800' },
  unavailableText: { color: settingsPalette.danger, fontSize: 11, lineHeight: 16 },
  paymentUnavailable: { padding: 11, borderRadius: 11, backgroundColor: '#FFF8E8' },
  paymentUnavailableText: { color: '#775915', fontSize: 11, lineHeight: 16 },
  paymentCard: { gap: 9, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  operatorSelector: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  operatorIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.softGreen },
  operatorOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, marginBottom: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  operatorOptionSelected: { borderColor: settingsPalette.accent, backgroundColor: colors.softGreen },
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
  paymentPrivacyNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  paymentPrivacyText: { flex: 1, color: colors.muted, fontSize: 10, lineHeight: 15 },
  cashNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: 11, backgroundColor: colors.softGreen },
  cashNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  checkoutError: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, padding: 11, borderRadius: 11, backgroundColor: '#FFF0EE' },
  checkoutErrorText: { color: settingsPalette.danger, fontSize: 11, lineHeight: 16, flex: 1 },
  checkoutDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 6,
    paddingHorizontal: 15,
    paddingTop: 10,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  termsText: { color: colors.muted, fontSize: 9, lineHeight: 13, textAlign: 'center' },
  operatorPickerBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12,20,36,0.52)' },
  operatorPickerSheet: { width: '100%', maxWidth: 540, maxHeight: '62%', alignSelf: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 12, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white, elevation: 16 },
  operatorPickerHandle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 4, backgroundColor: '#D8DCE1' },
  operatorPickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 3 },
  operatorPickerTitle: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  orderPreviewVariant: { color: colors.muted, fontSize: 10 },
  locateButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.softGreen, borderRadius: 14, paddingHorizontal: 12 },
  locateText: { color: colors.forest, fontWeight: '700', fontSize: 14 },
  locationMessage: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: -4 },
  locationSettingsLink: { color: colors.forest, fontSize: 12, fontWeight: '800', textAlign: 'center', paddingVertical: 4 },
  locationBackdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(12,20,36,0.55)' },
  locationSheet: { width: '100%', maxWidth: 540, maxHeight: '86%', gap: 13, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, borderTopLeftRadius: 27, borderTopRightRadius: 27, backgroundColor: colors.white },
  locationHandle: { alignSelf: 'center', width: 42, height: 4, marginBottom: 2, borderRadius: 4, backgroundColor: '#D8DCE1' },
  locationSheetHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  locationSheetIcon: { width: 45, height: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.forest },
  locationSheetCopy: { flex: 1, gap: 3 },
  locationSheetTitle: { color: colors.forest, fontSize: 18, fontWeight: '900' },
  locationSheetSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  locationInputLabel: { color: colors.forest, fontSize: 11, fontWeight: '800', marginBottom: -7 },
  locationInput: { minHeight: 51, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  locationInputText: { flex: 1, color: colors.forest, fontSize: 13, paddingVertical: 10 },
  locationChoiceDivider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  locationDividerLine: { flex: 1, height: 1, backgroundColor: colors.line },
  locationOr: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  locationHint: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  locationContinue: { minHeight: 49, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 15, backgroundColor: colors.forest },
  locationContinueDisabled: { opacity: 0.48 },
  locationContinueText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  locationBack: { color: colors.muted, fontSize: 12, fontWeight: '800', textAlign: 'center', paddingVertical: 5 },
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
