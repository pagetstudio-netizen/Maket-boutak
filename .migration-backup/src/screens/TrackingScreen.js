import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking, Share } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn, EmptyStateIllustration } from '../ui';
import TrackingMap from '../components/TrackingMap';
import { getTrackingSession } from '../trackingApi';
import { getReadableAddressLabel } from '../locationDisplay.mjs';
import { getCustomerPaymentStatus } from '../customerPaymentHistory.mjs';
import { getOrderStatusProgress } from '../orderLifecycle.mjs';
import { getOrderReference, getRefundReference } from '../orderReferences.mjs';

const steps = [
  'Commande reçue',
  'En préparation',
  'En livraison',
  'Livrée',
];

function normalizeStatus(status) {
  return String(status || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function statusProgress(status) {
  return getOrderStatusProgress(status);
}

function statusPresentation(status, order = null) {
  const value = normalizeStatus(status);
  if (value.includes('annul')) {
    const reason = order?.cancellationReason ? `Motif : ${order.cancellationReason}` : 'Aucun motif communiqué.';
    const refund = order?.refundStatus === 'manual_pending'
      ? `Le remboursement doit être traité manuellement par TEKO. Référence : ${getRefundReference(order)}.`
      : order?.refundStatus === 'not_required'
        ? 'Aucun remboursement n’est dû pour un paiement à la livraison non encaissé.'
        : 'Le paiement reste à vérifier par TEKO.';
    return { label: 'Annulée', title: 'Commande annulée', detail: `${reason} ${refund}`, icon: 'close-circle', tone: 'cancelled' };
  }
  if (value.includes('livree')) {
    return { label: 'Livrée', title: 'Commande livrée', detail: 'La commande est indiquée comme livrée.', icon: 'checkmark-circle', tone: 'done' };
  }
  if (value.includes('livraison') || value.includes('route') || value.includes('prise en charge')) {
    return { label: 'En livraison', title: 'Commande en livraison', detail: 'La commande est en cours de livraison.', icon: 'navigate-circle-outline', tone: 'active' };
  }
  if (value.includes('prepar')) {
    return { label: 'En préparation', title: 'Préparation en cours', detail: 'La boutique prépare cette commande.', icon: 'cube-outline', tone: 'active' };
  }
  if (value.includes('commande recue') || value.includes('confirm') || value.includes('enregistr')) {
    return { label: 'Commande reçue', title: 'Commande reçue', detail: 'La commande est enregistrée et attend sa préparation par le vendeur.', icon: 'checkmark-circle', tone: 'confirmed' };
  }
  return { label: status || 'Statut non communiqué', title: 'Suivi de la commande', detail: 'Aucune mise à jour supplémentaire n’a été communiquée.', icon: 'time-outline', tone: 'pending' };
}

export default function TrackingScreen({ route, navigation }) {
  const { orders, showActionFeedback } = useCart();
  const [selectedOrderId, setSelectedOrderId] = useState(route?.params?.orderId || null);
  const [selectingOrder, setSelectingOrder] = useState(!route?.params?.orderId);
  useEffect(() => {
    const orderId = route?.params?.orderId || null;
    setSelectedOrderId(orderId);
    setSelectingOrder(!orderId);
  }, [route?.params?.orderId]);
  const order = orders.find((item) => item.id === selectedOrderId) || null;
  const readableAddress = getReadableAddressLabel(order?.address);
  const selectableOrders = orders.filter((item) => {
    const value = normalizeStatus(item.status);
    return !value.includes('livree') && !value.includes('annul');
  });
  const coordinates = order?.deliveryCoordinates;
  const currentStep = order ? statusProgress(order.status) : -1;
  const currentStatus = statusPresentation(order?.status, order);
  const [live, setLive] = useState(null);

  useEffect(() => {
    const token = order?.trackingToken;
    setLive(null);
    if (!token) {
      return undefined;
    }
    let mounted = true;
    const refresh = () => getTrackingSession(token)
      .then((data) => { if (mounted) setLive(data); })
      .catch(() => { if (mounted) setLive({ unavailable: true }); });
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => { mounted = false; clearInterval(timer); };
  }, [order?.trackingToken]);

  const selectOrder = (selected) => {
    setSelectedOrderId(selected.id);
    setSelectingOrder(false);
    navigation.setParams({ orderId: selected.id });
  };
  const openOrderSelector = () => {
    setSelectedOrderId(null);
    setSelectingOrder(true);
    navigation.setParams({ orderId: null });
  };

  const openMap = async () => {
    if (!order) return;
    const query = coordinates
      ? `${coordinates.latitude},${coordinates.longitude}`
      : order?.address;
    if (!query) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    try {
      await Linking.openURL(url);
      showActionFeedback('Carte ouverte', `Localisation de la commande ${getOrderReference(order)}.`, 'map-outline');
    } catch {
      showActionFeedback('Carte indisponible', 'Vous pouvez rechercher cette adresse dans votre application de cartes.', 'alert-circle-outline', 'error');
    }
  };

  const shareAddress = async () => {
    if (!order) return;
    const query = coordinates
      ? `${coordinates.latitude},${coordinates.longitude}`
      : order?.address;
    if (!query) return;
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    try {
      const label = getReadableAddressLabel(order.address) || 'Position de livraison enregistrée';
      const result = await Share.share({ message: `Adresse de livraison de la commande ${getOrderReference(order)} : ${label}\n${mapUrl}` });
      if (result.action === Share.sharedAction) showActionFeedback('Adresse partagée', `Les détails de la commande ${getOrderReference(order)} ont été partagés.`, 'share-social-outline');
    } catch {
      showActionFeedback('Partage indisponible', 'Vous pouvez ouvrir l’adresse dans votre application de cartes.', 'alert-circle-outline', 'error');
    }
  };
  const shareCourierCode = async () => {
    if (!order?.courierToken) return;
    try {
      const result = await Share.share({ message: `Code de partage GPS pour la commande ${getOrderReference(order)} : ${order.courierToken}. Dans TEKO, ouvrez l’espace livreur et saisissez ce code.` });
      if (result.action === Share.sharedAction) showActionFeedback('Code partagé', `Le code GPS de la commande ${getOrderReference(order)} a été partagé.`, 'share-social-outline');
    } catch {
      showActionFeedback('Partage indisponible', 'Réessayez de partager le code GPS plus tard.', 'alert-circle-outline', 'error');
    }
  };

  return (
    <ScrollView style={s.root} contentContainerStyle={s.page}>
      {!order || selectingOrder ? (
        <>
          <View style={s.selectorHeader}>
            <View style={s.selectorIcon}><Ionicons name="location-outline" size={24} color={colors.green} /></View>
            <Text style={s.selectorEyebrow}>SUIVI DE COMMANDE</Text>
            <Text style={s.selectorTitle}>Choisir une commande</Text>
            <Text style={s.selectorNote}>Sélectionnez une commande en cours pour consulter son état et, si disponible, sa position.</Text>
          </View>
          {selectableOrders.length ? selectableOrders.map((item) => {
            const presentation = statusPresentation(item.status, item);
            return (
              <Pressable key={item.id} style={s.selectOrderCard} onPress={() => selectOrder(item)} accessibilityRole="button">
                <View style={s.selectOrderIcon}><Ionicons name="receipt-outline" size={21} color={colors.forest} /></View>
                <View style={s.selectOrderCopy}>
                  <Text style={s.selectOrderId}>Commande {getOrderReference(item)}</Text>
                  <Text style={s.selectOrderMeta}>{item.date || 'Date non renseignée'} · {presentation.label}</Text>
                  <Text style={s.selectOrderAvailability}>{item.deliveryRequired ? 'Modalités de livraison indiquées' : 'Modalités de livraison non indiquées'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={19} color={colors.forest} />
              </Pressable>
            );
          }) : (
            <View style={s.empty}>
              <EmptyStateIllustration variant="lost" width={190} height={140} />
              <Text style={s.title}>Aucune commande en cours</Text>
              <Text style={s.note}>Les commandes non livrées apparaîtront ici.</Text>
              <Btn t="Voir mes commandes" icon="receipt-outline" onPress={() => navigation.navigate('Client', { screen: 'Commandes' })} />
            </View>
          )}
        </>
      ) : (
        <>
          <View style={s.orderCard}>
            <View style={s.orderHeader}>
              <View style={s.orderIcon}><Ionicons name="receipt-outline" size={22} color={colors.green} /></View>
              <View style={s.orderHeaderCopy}>
                <Text style={s.orderEyebrow}>SUIVI DE COMMANDE</Text>
                <Text style={s.title}>Commande {getOrderReference(order)}</Text>
                <Text style={s.note}>Passée le {order.date || 'Date non renseignée'}</Text>
              </View>
              <Pressable onPress={openOrderSelector} style={s.changeOrderButton} accessibilityRole="button" accessibilityLabel="Choisir une autre commande">
                <Ionicons name="swap-horizontal-outline" size={19} color={colors.forest} />
                <Text style={s.changeOrderText}>Changer</Text>
              </Pressable>
            </View>
            <View style={[s.statusPanel, s[`statusPanel_${currentStatus.tone}`]]}>
              <Ionicons name={currentStatus.icon} size={22} color={currentStatus.tone === 'cancelled' ? '#A13D3D' : currentStatus.tone === 'done' ? '#387A4C' : colors.forest} />
              <View style={s.statusPanelCopy}>
                <Text style={s.statusPanelTitle}>{currentStatus.title}</Text>
                <Text style={s.statusPanelText}>{currentStatus.detail}</Text>
              </View>
              <Text style={[s.statusChip, s[`statusChip_${currentStatus.tone}`]]}>{currentStatus.label}</Text>
            </View>
            <View style={s.paymentPanel}>
              <Ionicons name="card-outline" size={17} color={colors.forest} />
              <View style={s.statusPanelCopy}>
                <Text style={s.paymentPanelTitle}>Paiement : {getCustomerPaymentStatus(order)}</Text>
                <Text style={s.paymentPanelText}>
                  {order.refundStatus === 'manual_pending'
                    ? 'Le remboursement éventuel reste à traiter manuellement par TEKO, sur le numéro utilisé pour le paiement.'
                    : 'Le statut du paiement est distinct du statut de livraison.'}
                </Text>
              </View>
            </View>
          </View>

          {order.deliveryRequired ? <>
            <View style={s.card}>
            <View style={s.sectionHeading}>
              <View style={s.pin}><Ionicons name="location" size={19} color={colors.forest} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.sectionTitle}>Point de livraison</Text>
                <Text style={s.address}>{readableAddress || (coordinates ? 'Position enregistrée — quartier ou ville à préciser' : 'Adresse non renseignée')}</Text>
              </View>
            </View>
            {coordinates ? (
              <Text style={s.coordinates}>Position précise enregistrée pour la carte</Text>
            ) : (
              <Text style={s.note}>Aucune coordonnée GPS n’a été enregistrée pour cette commande.</Text>
            )}
            {!!order.address && (
              <View style={s.actions}>
                <Pressable style={s.mapButton} onPress={openMap} accessibilityRole="button">
                  <Ionicons name="map-outline" size={19} color={colors.forest} />
                  <Text style={s.mapButtonText}>Ouvrir dans Maps</Text>
                  <Ionicons name="open-outline" size={17} color={colors.muted} />
                </Pressable>
                <Pressable style={s.shareButton} onPress={shareAddress} accessibilityRole="button">
                  <Ionicons name="share-social-outline" size={19} color={colors.forest} />
                  <Text style={s.mapButtonText}>Partager le point</Text>
                </Pressable>
              </View>
            )}
          </View>

            <View style={s.card}>
            <View style={s.mapHeading}>
              <Text style={s.sectionTitle}>Position du livreur</Text>
              <View style={s.livePill}>
                <View style={[s.liveDot, live?.unavailable && s.liveDotError, live?.courierOnline && s.liveDotOn]} />
                <Text style={s.liveText}>
                  {live?.unavailable ? 'Connexion indisponible' : live?.courierOnline ? 'En direct' : live?.courierLocation ? 'Dernier point reçu' : 'Aucune position reçue'}
                </Text>
              </View>
            </View>
            {order.trackingToken ? (
              <View style={s.mapFrame}><TrackingMap customerToken={order.trackingToken} /></View>
            ) : (
              <View style={s.mapPlaceholder}>
                <Ionicons name="map-outline" size={32} color={colors.muted} />
                <Text style={s.note}>Aucune position de livreur n’a encore été partagée.</Text>
              </View>
            )}
            <Text style={s.note}>
              La carte affiche les points de livraison et de position reçus. Aucun trajet routier n’est calculé.
            </Text>
            {order.courierToken && (
              <Pressable
                style={s.shareButton}
                onPress={shareCourierCode}
                accessibilityRole="button">
                <Ionicons name="share-social-outline" size={19} color={colors.forest} />
                <Text style={s.mapButtonText}>Partager le code au livreur</Text>
              </Pressable>
            )}
            {live?.unavailable && <Text style={s.error}>Connexion au suivi indisponible. Réessayez dans un instant.</Text>}
          </View>

            <View style={s.card}>
            <Text style={s.sectionTitle}>Étapes de livraison</Text>
            {steps.map((label, index) => {
              const done = index < currentStep;
              const active = index === currentStep;
              return (
                <View key={label} style={s.step}>
                  <View style={s.rail}>
                    <View style={[s.dot, (done || active) && s.dotActive]}>
                    {done ? <Ionicons name="checkmark" size={13} color={colors.forest} /> : null}
                    </View>
                    {index < steps.length - 1 && <View style={[s.connector, done && s.connectorActive]} />}
                  </View>
                  <Text style={[s.stepText, active && s.stepTextActive]}>{label}</Text>
                </View>
              );
            })}
              <Text style={s.updateNote}>
                Les étapes reflètent le statut communiqué pour la commande. La position GPS est actualisée séparément.
              </Text>
            </View>
          </> : (
            <View style={s.card}>
              <View style={s.sectionHeading}>
                <View style={s.pin}><Ionicons name="information-circle-outline" size={20} color={colors.forest} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.sectionTitle}>Suivi de livraison non configuré</Text>
                  <Text style={s.address}>La boutique n’a pas indiqué de modalités de livraison pour cette commande.</Text>
                </View>
              </View>
              <Text style={s.note}>Le statut de commande affiché ci-dessus provient de votre commande. Les informations de livraison apparaîtront si la boutique les ajoute.</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  page: { padding: 16, gap: 14, flexGrow: 1 },
  card: { backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 14 },
  selectorHeader: { alignItems: 'flex-start', gap: 7, padding: 19, borderRadius: 20, backgroundColor: colors.forest },
  selectorIcon: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#294B3D' },
  selectorEyebrow: { color: '#B7D8C3', fontSize: 9, fontWeight: '900', letterSpacing: 1.1, marginTop: 3 },
  selectorTitle: { color: colors.white, fontSize: 21, fontWeight: '900' },
  selectorNote: { color: '#DDE9E1', fontSize: 12, lineHeight: 18 },
  selectOrderCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  selectOrderIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.softGreen },
  selectOrderCopy: { flex: 1, minWidth: 0, gap: 3 },
  selectOrderId: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  selectOrderMeta: { color: colors.muted, fontSize: 11 },
  selectOrderAvailability: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  orderCard: { backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 13 },
  orderHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  orderIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.forest },
  orderHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  orderEyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  changeOrderButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 9, borderRadius: 13, backgroundColor: colors.softGreen },
  changeOrderText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  statusPanel: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 14 },
  statusPanel_confirmed: { backgroundColor: colors.softGreen },
  statusPanel_active: { backgroundColor: '#FFF5DA' },
  statusPanel_done: { backgroundColor: '#E8F6EE' },
  statusPanel_cancelled: { backgroundColor: '#FCEBED' },
  statusPanel_pending: { backgroundColor: colors.surface },
  paymentPanel: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 14, backgroundColor: colors.surface },
  paymentPanelTitle: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  paymentPanelText: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  statusPanelCopy: { flex: 1, minWidth: 0, gap: 2 },
  statusPanelTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  statusPanelText: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  statusChip: { overflow: 'hidden', borderRadius: 11, paddingHorizontal: 8, paddingVertical: 5, fontSize: 9, fontWeight: '900' },
  statusChip_confirmed: { color: colors.forest, backgroundColor: '#D7F2E1' },
  statusChip_active: { color: '#806624', backgroundColor: '#F9E6AE' },
  statusChip_done: { color: '#387A4C', backgroundColor: '#D4EFDF' },
  statusChip_cancelled: { color: '#A13D3D', backgroundColor: '#F6D7DB' },
  statusChip_pending: { color: colors.muted, backgroundColor: '#E8ECE9' },
  title: { color: colors.forest, fontSize: 21, fontWeight: '900' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  pin: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  address: { color: colors.black, fontSize: 14, lineHeight: 20, marginTop: 3 },
  coordinates: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  mapButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, backgroundColor: colors.softGreen, paddingHorizontal: 12 },
  actions: { gap: 8 },
  shareButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 14, backgroundColor: colors.surface, paddingHorizontal: 12 },
  mapHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted },
  liveDotOn: { backgroundColor: '#18A66A' },
  liveDotError: { backgroundColor: '#B42332' },
  liveText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  mapFrame: { height: 290, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  mapPlaceholder: { height: 190, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  error: { color: '#B42332', fontSize: 12, lineHeight: 17 },
  mapButtonText: { color: colors.forest, flex: 1, fontSize: 14, fontWeight: '700' },
  step: { flexDirection: 'row', alignItems: 'stretch', minHeight: 38, gap: 12 },
  rail: { width: 22, alignItems: 'center' },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  dotActive: { backgroundColor: colors.green, borderColor: colors.green },
  connector: { position: 'absolute', top: 19, bottom: -1, width: 2, backgroundColor: colors.line },
  connectorActive: { backgroundColor: colors.green },
  stepText: { color: colors.muted, fontSize: 14, paddingTop: 1 },
  stepTextActive: { color: colors.forest, fontWeight: '800' },
  updateNote: { backgroundColor: colors.surface, borderRadius: 14, color: colors.muted, fontSize: 12, lineHeight: 18, padding: 12, marginTop: 2 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
});
