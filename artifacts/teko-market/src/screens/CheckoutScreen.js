import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, Modal, StyleSheet, Share, Linking, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { accent, colors, settingsPalette } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { getOrderReference, getPaymentReference, getTransactionReference } from '../orderReferences.mjs';
import { Btn, EmptyStateIllustration, SelectField } from '../ui';
import { createTrackingSession } from '../trackingApi';
import { formatReverseGeocodeAddress } from '../locationDisplay.mjs';
import { couponLabel, discountForCoupon, eligibleCouponsForItems } from '../coupons';
import { calculatePaymentProtectionFee } from '../paymentProtection.mjs';
import { getCheckoutErrorMessage, getServiceUnavailableMessage } from '../paymentErrorMessages.mjs';
import { getCurrentLocationPayload } from '../currentLocation';
import { getCheckoutDeliverySummary, getProductDeliveryDisplayInfo } from '../sellerShopSetup.mjs';
import { createSubmissionId } from '../submissionId.mjs';

const paymentLogos = {
  mixx: require('../../assets/payments/mixx-tg.png'),
  moov: require('../../assets/payments/moov-money-flooz.png'),
};

export default function CheckoutScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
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
  const shareCourierCode = async () => {
    try {
      const result = await Share.share({ message: `Pour partager votre position avec la commande ${done.id}, ouvrez l’espace livreur dans TEKO et saisissez ce code : ${done.courierToken}` });
      if (result.action === Share.sharedAction) showActionFeedback('Code partagé', `Le code de suivi de la commande ${done.id} a été partagé.`, 'share-social-outline');
    } catch {
      showActionFeedback('Partage indisponible', 'Vous pouvez réessayer de partager le code plus tard.', 'alert-circle-outline', 'error');
    }
  };
  if (done) {
    const itemCount = (done.items || []).reduce((count, item) => count + (Number(item.q) || 1), 0);
    const doneSubtotal = (done.items || []).reduce((sum, item) => sum + (Number(item.p?.price) || 0) * (Number(item.q) || 1), 0);
    const doneDeliveryFee = Number(done.deliveryFee ?? done.fee) || 0;
    const doneDiscount = Number(done.discount) || 0;
    const doneProtectionFee = Number(done.protectionFee) || 0;
    const doneDigitalItems = (done.items || []).filter((item) => item.p?.productType === 'digital');
    const paymentName = done.paymentName
      || paymentOptions.find((option) => option.key === done.pay)?.name
      || 'Non précisé';
    const checkoutProvider = String(done.providerId || done.paymentProviderId || '').toLowerCase();
    const automaticPayment = ['gomboplus', 'feexpay'].includes(checkoutProvider);
    const transactionOnly = Boolean(
      done.transactionOnly
      || (automaticPayment && !done.orderReference && done.paymentReference),
    );
    const stockReview = done.fulfillmentStatus === 'stock_unavailable' || done.refundStatus === 'manual_pending';
    const paymentProviderName = checkoutProvider === 'feexpay' ? 'FeexPay' : 'Gumbo+';
    const paymentStatus = String(done.paymentStatus || 'pending').toLowerCase();
    const providerPaymentStatus = String(done.providerStatus || '').toLowerCase();
    const paymentFailed = automaticPayment && paymentStatus === 'failed';
    const paymentPending = automaticPayment && !['paid', 'failed', 'refunded'].includes(paymentStatus);
    const paymentNoticeTitle = automaticPayment
      ? stockReview
        ? 'Paiement confirmé · traitement nécessaire'
        : paymentStatus === 'paid'
        ? `Paiement confirmé par ${paymentProviderName}`
        : paymentStatus === 'failed'
          ? 'Paiement non confirmé'
          : `Vérification ${paymentProviderName} en cours`
      : 'Paiement en attente de vérification';
    const paymentNoticeText = automaticPayment
      ? stockReview
        ? 'Le paiement a été confirmé, mais la quantité disponible a changé pendant la validation. Aucune commande n’a été créée; TEKO vérifie la suite de la transaction.'
        : paymentStatus === 'paid'
        ? `${paymentProviderName} a confirmé le paiement. Référence prestataire : ${done.providerReference || done.paymentReference || '—'}.`
        : paymentStatus === 'failed'
          ? `${paymentProviderName} a signalé un échec. Gardez la référence ${done.providerReference || done.paymentReference || done.id} et ne relancez pas le paiement sans vérification.`
          : providerPaymentStatus === 'unknown' || providerPaymentStatus === 'submitting'
            ? `La réponse du prestataire est incertaine. Ne payez pas une seconde fois ; TEKO peut vérifier cette transaction avec la référence ${done.providerReference || done.paymentReference || done.id}.`
            : `La demande a été envoyée à ${paymentProviderName}. Attendez la confirmation et ne payez pas une seconde fois. Référence : ${done.providerReference || done.paymentReference || '—'}.`
      : 'TEKO vérifie les règlements manuellement. Aucun paiement ni remboursement automatique n’est activé pour ce moyen.';
    const paymentNoticeIcon = paymentFailed
      ? 'close-circle-outline'
      : stockReview
        ? 'alert-circle-outline'
        : automaticPayment && paymentStatus === 'paid' ? 'checkmark-circle-outline' : 'time-outline';
    return (
      <ScrollView
        style={s.successPage}
        contentContainerStyle={s.successContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.successHero}>
          <View style={s.successMarkOuter}>
            <View style={s.successMark}>
              <Ionicons
                name={stockReview ? 'alert-circle-outline' : paymentFailed ? 'close' : paymentPending ? 'time-outline' : 'checkmark'}
                size={39}
                color={paymentFailed ? colors.white : colors.forest}
              />
            </View>
          </View>
          <Text style={s.successEyebrow}>
            {transactionOnly
              ? stockReview ? 'PAIEMENT À TRAITER' : paymentFailed ? 'PAIEMENT NON CONFIRMÉ' : 'TRANSACTION ENREGISTRÉE'
              : paymentPending ? 'PAIEMENT EN VÉRIFICATION' : 'COMMANDE ENREGISTRÉE'}
          </Text>
          <Text style={s.successTitle}>
            {transactionOnly
              ? stockReview
                ? 'TEKO vérifie votre paiement'
                : paymentFailed ? 'Le paiement n’a pas abouti' : 'Paiement en cours de vérification'
              : paymentPending ? 'Paiement en cours de vérification' : 'Merci pour votre commande !'}
          </Text>
          <Text style={s.successSubtitle}>
            {transactionOnly
              ? stockReview
                ? 'Le fournisseur a confirmé le paiement, mais le stock demandé n’est plus disponible. Aucune commande ne sera transmise au vendeur; l’équipe TEKO doit examiner la transaction.'
                : paymentFailed
                  ? 'Aucune commande n’a été créée ni transmise au vendeur. Retrouvez cette tentative dans l’historique des transactions.'
                  : 'Aucune commande n’est créée tant que le fournisseur n’a pas confirmé le paiement. Ne relancez pas le paiement pendant la vérification.'
              : paymentPending
                ? 'La demande est enregistrée. Le vendeur ne recevra la commande qu’après confirmation du paiement. Ne payez pas une seconde fois pendant la vérification.'
                : 'Votre référence est prête. Gardez-la pour retrouver facilement votre commande.'}
          </Text>
        </View>

        <View style={s.successOrderCard}>
          <View style={s.successOrderTop}>
            <View style={s.successOrderIcon}><Ionicons name="receipt-outline" size={21} color={colors.green} /></View>
            <View style={s.successOrderCopy}>
              <Text style={s.successOrderLabel}>{transactionOnly ? 'RÉFÉRENCE DE PAIEMENT' : 'RÉFÉRENCE DE COMMANDE'}</Text>
              <Text style={s.successOrderId}>{transactionOnly ? done.paymentReference || done.id : done.id}</Text>
            </View>
              <View style={[
                s.successStatus,
                paymentFailed && { backgroundColor: colors.surface },
                paymentPending && { backgroundColor: colors.softGreen },
              ]}>
                <Ionicons
                  name={paymentFailed ? 'close-circle-outline' : paymentPending ? 'time-outline' : 'checkmark-circle'}
                  size={14}
                  color={paymentFailed ? settingsPalette.danger : paymentPending ? colors.muted : colors.forest}
                />
                <Text style={[
                  s.successStatusText,
                  paymentFailed && { color: settingsPalette.danger },
                  paymentPending && { color: colors.muted },
                ]}>
                  {stockReview
                    ? 'À traiter par TEKO'
                    : paymentFailed ? 'Paiement échoué' : paymentPending ? 'Paiement en attente' : transactionOnly ? 'Paiement confirmé' : 'Commande reçue'}
                </Text>
              </View>
          </View>
          <View style={s.successDivider} />
          {(done.items || []).slice(0, 3).map((item, index) => (
            <View key={`${item.p?.id || item.p?.name || 'article'}-${index}`} style={s.successItemRow}>
              <View style={s.successItemCopy}>
                <Text numberOfLines={1} style={s.successItemName}>{item.p?.name || 'Article'}</Text>
                {!!item.p?.selectedVariant?.label && <Text style={s.orderPreviewVariant}>{item.p.selectedVariant.label}</Text>}
              </View>
              <Text style={s.successItemQty}>× {Number(item.q) || 1}</Text>
              <Text style={s.successItemPrice}>{fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}</Text>
            </View>
          ))}
          {(done.items || []).length > 3 && <Text style={s.successMore}>+ {(done.items || []).length - 3} autre(s) article(s)</Text>}
          <View style={s.successDivider} />
          {!transactionOnly && <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Référence de commande</Text><Text style={s.successMetaValue}>{getOrderReference(done)}</Text></View>}
          <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Référence de transaction</Text><Text style={s.successMetaValue}>{getTransactionReference(done)}</Text></View>
          <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Référence de paiement</Text><Text style={s.successMetaValue}>{getPaymentReference(done)}</Text></View>
          {automaticPayment && done.providerReference && <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Référence {paymentProviderName}</Text><Text style={s.successMetaValue}>{done.providerReference}</Text></View>}
          <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Nombre d’articles</Text><Text style={s.successMetaValue}>{itemCount}</Text></View>
          <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Date</Text><Text style={s.successMetaValue}>{done.date}</Text></View>
          <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Moyen choisi</Text><Text style={s.successMetaValue}>{paymentName}</Text></View>
          <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Prix des articles</Text><Text style={s.successMetaValue}>{fcfa(doneSubtotal)}</Text></View>
          {doneDeliveryFee > 0 && <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Frais indiqués par la boutique</Text><Text style={s.successMetaValue}>{fcfa(doneDeliveryFee)}</Text></View>}
          {doneDiscount > 0 && <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Réduction</Text><Text style={s.successMetaValue}>-{fcfa(doneDiscount)}</Text></View>}
          {doneProtectionFee > 0 && <View style={s.successMetaRow}><Text style={s.successMetaLabel}>Frais de protection du paiement</Text><Text style={s.successMetaValue}>{fcfa(doneProtectionFee)}</Text></View>}
          <View style={[s.successMetaRow, s.successTotalRow]}><Text style={s.successTotalLabel}>{transactionOnly ? 'Montant de la transaction' : 'Total de la commande'}</Text><Text style={s.successTotalValue}>{fcfa(done.total)}</Text></View>
        </View>

        <View style={s.paymentPendingNotice}>
          <Ionicons name={paymentNoticeIcon} size={19} color={paymentFailed ? settingsPalette.danger : automaticPayment && paymentStatus === 'paid' ? colors.forest : accent.gold} />
          <View style={s.paymentPendingCopy}>
            <Text style={s.paymentPendingTitle}>{paymentNoticeTitle}</Text>
            <Text style={s.paymentPendingText}>{paymentNoticeText}</Text>
          </View>
        </View>

        {doneDigitalItems.length > 0 && (
          <View style={s.digitalNotice}>
            <Ionicons name="lock-closed-outline" size={19} color={colors.forest} />
            <Text style={s.digitalNoticeText}>Le fichier numérique reste indisponible : le paiement réel et le stockage sécurisé ne sont pas encore connectés à TEKO.</Text>
          </View>
        )}

        {!transactionOnly && done.deliveryRequired && done.courierToken ? (
          <View style={s.successTrackingCard}>
            <View style={s.successTrackingHeading}>
              <Ionicons name="navigate-circle-outline" size={22} color={colors.forest} />
              <Text style={s.successTrackingTitle}>Suivi de la commande</Text>
            </View>
            <Text style={s.successTrackingText}>Vous pouvez partager ce code pour activer le suivi de la position.</Text>
            <Text selectable style={s.courierCode}>{done.courierToken}</Text>
            <Btn light t="Partager le code" icon="share-social-outline" onPress={shareCourierCode} />
          </View>
        ) : !transactionOnly && done.deliveryRequired ? (
          <Text style={s.locationMessage}>{trackingError || 'Le suivi de position pourra être activé dès que le service sera disponible.'}</Text>
        ) : null}

        {!transactionOnly && done.deliveryRequired && done.courierToken && (
          <Btn t="Suivre la livraison" icon="navigate-outline" onPress={() => navigation.replace('Tracking', { orderId: done.id })} />
        )}
        <Btn
          light
          t={transactionOnly ? 'Voir l’historique des transactions' : 'Voir mes commandes'}
          icon={transactionOnly ? 'card-outline' : 'receipt-outline'}
          onPress={() => transactionOnly
            ? navigation.navigate('ClientTransactions')
            : navigation.navigate('Client', { screen: 'Commandes' })}
        />
        <Pressable
          style={s.successContinue}
          onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Client' }] })}
          accessibilityRole="button"
        >
          <Text style={s.successContinueText}>Continuer mes achats</Text>
        </Pressable>
      </ScrollView>
    );
  }
  if (!items.length) return <View style={s.ok}><EmptyStateIllustration variant="default" width={190} height={142} /><Text>Votre panier est vide.</Text></View>;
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
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
      <View style={s.pageIntro}>
        <View style={s.pageIntroIcon}><Ionicons name="shield-checkmark-outline" size={23} color={colors.green} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>FINALISATION</Text>
          <Text style={s.pageTitle}>Paiement de la commande</Text>
          <Text style={s.pageSubtitle}>Vérifiez les articles et choisissez un moyen de paiement.</Text>
          <Text style={s.pageProtectionText}>Après l’enregistrement, le paiement reste en attente de vérification manuelle par TEKO.</Text>
        </View>
      </View>
      <View style={s.stepRow}>
        <Text style={s.stepDone}>1  Panier</Text>
        <View style={s.stepLine} />
        <Text style={s.stepCurrent}>2  Paiement</Text>
        <View style={s.stepLine} />
        <Text style={s.stepLater}>3  Confirmation</Text>
      </View>
      <View style={s.orderPreview}>
        <View style={s.orderPreviewHeading}>
          <Ionicons name="bag-handle-outline" size={19} color={colors.forest} />
          <Text style={s.orderPreviewTitle}>Résumé de la commande</Text>
          <Text style={s.orderPreviewCount}>{items.reduce((sum, item) => sum + item.q, 0)} article(s)</Text>
        </View>
        {items.slice(0, 3).map((item, index) => (
          <View key={`${item.p.id || item.p.name}-${index}`} style={s.orderPreviewRow}>
            <View style={s.orderPreviewCopy}>
              <Text numberOfLines={1} style={s.orderPreviewName}>{item.p.name}</Text>
              {!!item.variant?.label && <Text style={s.orderPreviewVariant}>{item.variant.label}</Text>}
            </View>
            <Text style={s.orderPreviewQty}>× {item.q}</Text>
            <Text style={s.orderPreviewPrice}>{fcfa(item.p.price * item.q)}</Text>
          </View>
        ))}
        {items.length > 3 && <Text style={s.orderPreviewMore}>+ {items.length - 3} autre(s) article(s)</Text>}
      </View>
      {deliveryItems.length > 0 && <>
        <Text style={s.h}>Modalités précisées par la boutique</Text>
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
      </>}
      <View style={s.locationSummary}>
        <View style={s.locationSummaryIcon}><Ionicons name="location" size={20} color={colors.green} /></View>
        <View style={s.locationSummaryCopy}>
          <Text style={s.locationSummaryTitle}>Votre localisation</Text>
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
      {availableCodes.length > 0 && (
        <Pressable style={s.promoTrigger} onPress={() => setShow(true)} accessibilityRole="button">
          <Ionicons name="pricetag-outline" size={20} color={colors.forest} />
          <Text style={s.promoTriggerText}>{appliedCode ? `Code ${appliedCode.code} appliqué` : 'Ajouter un code de réduction'}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.forest} />
        </Pressable>
      )}
      {!purchaseControl.enabled && <View style={{ padding: 11, borderRadius: 9, backgroundColor: '#FFF2F0' }} accessibilityRole="alert">
        <Text style={{ color: '#A5281B', fontSize: 12, fontWeight: '800' }}>Achats temporairement suspendus</Text>
        <Text style={{ color: '#A5281B', fontSize: 11, lineHeight: 16, marginTop: 3 }}>{purchaseUnavailableMessage}</Text>
      </View>}
      {!paymentControl.enabled && <View style={{ padding: 11, borderRadius: 9, backgroundColor: '#FFF8E8' }} accessibilityRole="alert">
        <Text style={{ color: '#775915', fontSize: 11, lineHeight: 16 }}>
          {paymentUnavailableMessage} Le paiement à la livraison reste disponible lorsqu’il est proposé par la boutique.
        </Text>
      </View>}
      {paymentConfigError && <View style={s.paymentConfigNotice}>
        <Text style={s.paymentConfigNoticeText}>La configuration des moyens de paiement n’a pas pu être chargée.</Text>
        <Pressable onPress={() => { void refreshPaymentConfig(); }} accessibilityRole="button">
          <Text style={s.paymentConfigRetry}>Réessayer</Text>
        </Pressable>
      </View>}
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
      <SelectField
        label="Moyen de paiement"
        value={pay}
        options={paymentOptions.map((option) => ({
          value: option.key,
          label: option.name,
          description: option.subtitle,
          image: option.logo,
          icon: option.icon,
        }))}
        onChange={setPay}
        placeholder="Choisir un opérateur"
        disabled={paymentConfigLoading || paymentOptions.length === 0}
      />
      {maintenanceOperators.length > 0 && <Text style={s.paymentMaintenanceText}>
        {maintenanceOperators.map((operator) => `${operator.name} · maintenance`).join('  |  ')}
      </Text>}
      {paymentConfigLoading && <Text style={s.paymentMaintenanceText}>Chargement des moyens de paiement…</Text>}
      {!paymentConfigLoading && paymentConfig && !paymentOptions.length && !paymentConfigError && (
        <Text style={s.paymentMaintenanceText}>Aucun moyen de paiement actif n’est disponible dans ce pays pour cette commande.</Text>
      )}
      {pay && pay !== 'cash' && <View style={s.f}><Ionicons name="call-outline" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder={`Numéro ${paymentOptions.find((option) => option.key === pay)?.name || 'Mobile Money'}`} keyboardType="phone-pad" value={num} onChangeText={setNum} /></View>}
      <View style={s.sum}>
        <View style={s.r}><Text>Articles</Text><Text>{fcfa(total)}</Text></View>
        {negotiationSavings > 0 && <View style={s.r}><Text style={{ color: '#16844A', fontWeight: '700' }}>Prix négocié appliqué</Text><Text style={{ color: '#16844A', fontWeight: '700' }}>-{fcfa(negotiationSavings)}</Text></View>}
        {deliveryFee > 0 && <View style={s.r}><Text>Frais indiqués par la boutique</Text><Text>{fcfa(deliveryFee)}</Text></View>}
        {discount > 0 && <View style={s.r}><Text style={{ color: '#0BBE55', fontWeight: '700' }}>Réduction {appliedCode.code}</Text><Text style={{ color: '#0BBE55', fontWeight: '700' }}>-{fcfa(discount)}</Text></View>}
        {protectionFee > 0 && <View style={s.r}><Text>Frais de protection ({paymentConfig?.protectionFeePercent ?? 0} %)</Text><Text>{fcfa(protectionFee)}</Text></View>}
        <View style={s.r}><Text style={{ fontWeight: '800' }}>Total</Text><Text style={{ fontWeight: '900', fontSize: 18 }}>{fcfa(payableTotal)}</Text></View>
      </View>
      {!!err && <Text style={{ color: '#E11D48' }}>{err}</Text>}
      <Btn t={submitting ? 'Préparation du suivi…' : 'Confirmer la commande'} icon="shield-checkmark-outline" style={{ opacity: submitting || !purchaseControl.enabled ? 0.6 : 1 }} onPress={submit} disabled={submitting || !purchaseControl.enabled} />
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
          <View style={[s.locationSheet, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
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
              {deliveryFee > 0 && <View style={s.confirmRow}><Text>Frais indiqués par la boutique</Text><Text>{fcfa(deliveryFee)}</Text></View>}
              {discount > 0 && <View style={s.confirmRow}><Text>Réduction</Text><Text>-{fcfa(discount)}</Text></View>}
              {protectionFee > 0 && <View style={s.confirmRow}><Text>Frais de protection ({paymentConfig?.protectionFeePercent ?? 0} %)</Text><Text>{fcfa(protectionFee)}</Text></View>}
              <View style={s.confirmRow}><Text style={s.confirmTotalLabel}>Total</Text><Text style={s.confirmTotal}>{fcfa(payableTotal)}</Text></View>
              <Text style={s.confirmMethod}>Moyen choisi : {paymentOptions.find((option) => option.key === pay)?.name}</Text>
            </View>
            <Btn
              t={submitting ? 'Préparation…' : 'Confirmer la commande'}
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
    </ScrollView>
  );
}
const s = StyleSheet.create({
  paymentConfigNotice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, borderRadius: 12, backgroundColor: '#FFF7E8', borderWidth: 1, borderColor: '#E8D7B4' },
  paymentConfigNoticeText: { flex: 1, color: '#634B20', fontSize: 11, lineHeight: 16, fontWeight: '600' },
  paymentConfigRetry: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  paymentMaintenanceText: { color: '#856522', fontSize: 10, lineHeight: 15, fontWeight: '700' },
  pageIntro: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: colors.forest },
  pageIntroIcon: { width: 45, height: 45, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#294B3D' },
  eyebrow: { color: '#A5D6B6', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  pageTitle: { color: colors.white, fontSize: 19, fontWeight: '900', marginTop: 2 },
  pageSubtitle: { color: '#D0DFD7', fontSize: 11, lineHeight: 16, marginTop: 3 },
  pageProtectionText: { color: '#E7F0EA', fontSize: 10, lineHeight: 14, fontWeight: '600', marginTop: 5 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2, paddingVertical: 5 },
  stepDone: { color: colors.forest, fontSize: 9, fontWeight: '800' },
  stepCurrent: { color: '#304EDB', fontSize: 9, fontWeight: '900' },
  stepLater: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  stepLine: { flex: 1, height: 1, backgroundColor: colors.line },
  orderPreview: { gap: 9, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  orderPreviewHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 7, borderBottomWidth: 1, borderColor: colors.line },
  orderPreviewTitle: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '900' },
  orderPreviewCount: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  orderPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderPreviewCopy: { flex: 1, minWidth: 0, gap: 3 },
  orderPreviewName: { flex: 1, color: colors.forest, fontSize: 11, fontWeight: '700' },
  orderPreviewVariant: { color: colors.muted, fontSize: 10 },
  orderPreviewQty: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  orderPreviewPrice: { minWidth: 68, color: colors.forest, fontSize: 11, fontWeight: '800', textAlign: 'right' },
  orderPreviewMore: { color: colors.muted, fontSize: 10, marginTop: -3 },
  h: { fontSize: 17, fontWeight: '800', marginTop: 10 }, f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  promoTrigger: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 15, backgroundColor: '#F0FAF4', borderWidth: 1, borderColor: '#CBEBD8' },
  promoTriggerText: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '800' },
  locationSummary: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  locationSummaryIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.forest },
  locationSummaryCopy: { flex: 1, minWidth: 0, gap: 2 },
  locationSummaryTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  locationSummaryAddress: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  locationSummaryGps: { color: '#16844A', fontSize: 9, fontWeight: '800' },
  locationEdit: { color: '#304EDB', fontSize: 11, fontWeight: '800' },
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
  deliveryCard: { gap: 4, padding: 11, borderRadius: 13, backgroundColor: colors.softGreen },
  deliveryName: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  deliveryText: { color: colors.forest, fontSize: 11, lineHeight: 16 },
  shareIntro: { color: colors.muted, textAlign: 'center', lineHeight: 19 },
  courierCode: { color: colors.forest, fontSize: 17, fontWeight: '900', letterSpacing: 1, backgroundColor: colors.softGreen, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 12 },
  o: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  sum: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, gap: 8, marginTop: 8 }, r: { flexDirection: 'row', justifyContent: 'space-between' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'center', padding: 18 },
  promoBackdrop: { flex: 1, backgroundColor: 'rgba(12,20,36,0.52)', justifyContent: 'center', padding: 20 },
  promoModal: { backgroundColor: colors.white, borderRadius: 25, padding: 20, gap: 11, maxHeight: '90%' },
  promoIcon: { alignSelf: 'center', width: 57, height: 57, borderRadius: 18, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  promoModalTitle: { color: colors.forest, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  promoModalText: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  availableCode: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, marginBottom: 7, borderRadius: 13, backgroundColor: colors.surface },
  availableCodeName: { color: colors.forest, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  availableCodeMeta: { color: colors.muted, fontSize: 10, marginTop: 2 },
  availableCodeValue: { color: '#16844A', fontSize: 12, fontWeight: '900' },
  promoCancel: { paddingVertical: 5, color: colors.muted, textAlign: 'center', fontWeight: '700' },
  confirmModal: { backgroundColor: colors.white, borderRadius: 24, padding: 20, gap: 12, maxHeight: '92%' },
  confirmIcon: { alignSelf: 'center', backgroundColor: colors.black, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  confirmTitle: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  confirmIntro: { color: colors.muted, textAlign: 'center', lineHeight: 19 },
  confirmSummary: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 8 },
  confirmRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  confirmProductCopy: { flex: 1, minWidth: 0, gap: 3 },
  confirmProduct: { flex: 1, fontWeight: '600' }, confirmQty: { color: colors.muted, fontWeight: '700' },
  confirmExtra: { color: colors.muted, fontSize: 12 },
  confirmDivider: { height: 1, backgroundColor: '#DDE1E6', marginVertical: 2 },
  confirmTotalLabel: { fontWeight: '900' }, confirmTotal: { fontSize: 17, fontWeight: '900' },
  confirmMethod: { color: colors.muted, fontSize: 12, marginTop: 2 },
  supportLink: { textAlign: 'center', color: colors.forest, fontWeight: '800', paddingVertical: 4 },
  cancelConfirm: { textAlign: 'center', fontWeight: '700', paddingVertical: 4 },
  successPage: { flex: 1, backgroundColor: colors.canvas },
  successContent: { flexGrow: 1, gap: 13, padding: 16, paddingBottom: 26 },
  successHero: { alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 24, borderRadius: 23, backgroundColor: colors.forest },
  successMarkOuter: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#315541', borderWidth: 1, borderColor: '#517963' },
  successMark: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27, backgroundColor: colors.green },
  successEyebrow: { marginTop: 3, color: '#B7D8C3', fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  successTitle: { color: colors.white, fontSize: 23, lineHeight: 29, fontWeight: '900', textAlign: 'center' },
  successSubtitle: { maxWidth: 300, color: '#DDE9E1', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  successOrderCard: { gap: 10, padding: 15, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  successOrderTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  successOrderIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.forest },
  successOrderCopy: { flex: 1, minWidth: 0, gap: 3 },
  successOrderLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  successOrderId: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  successStatus: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 11, backgroundColor: '#E8F6EE' },
  successStatusText: { color: '#16844A', fontSize: 9, fontWeight: '800' },
  paymentPendingNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 13, borderRadius: 15, backgroundColor: '#FFF5DA', borderWidth: 1, borderColor: '#F1D99B' },
  paymentPendingCopy: { flex: 1, gap: 3 },
  paymentPendingTitle: { color: '#806624', fontSize: 12, fontWeight: '900' },
  paymentPendingText: { color: colors.forest, fontSize: 10, lineHeight: 15 },
  successDivider: { height: 1, backgroundColor: colors.line },
  successItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  successItemCopy: { flex: 1, minWidth: 0, gap: 3 },
  successItemName: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  successItemQty: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  successItemPrice: { minWidth: 70, color: colors.forest, fontSize: 11, fontWeight: '800', textAlign: 'right' },
  successMore: { color: colors.muted, fontSize: 10 },
  successMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  successMetaLabel: { color: colors.muted, fontSize: 11 },
  successMetaValue: { color: colors.forest, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  successTotalRow: { paddingTop: 9, borderTopWidth: 1, borderColor: colors.line },
  successTotalLabel: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  successTotalValue: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  digitalNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 13, borderRadius: 15, backgroundColor: '#FFF4DD', borderWidth: 1, borderColor: '#F1D99B' },
  digitalNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '700' },
  successTrackingCard: { gap: 10, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  successTrackingHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  successTrackingTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  successTrackingText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  successContinue: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  successContinueText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  ok: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.white }, t: { fontSize: 22, fontWeight: '800' },
});
