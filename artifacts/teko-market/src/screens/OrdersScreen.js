import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../TekoPressable';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { ORDER_REPORT_REASONS, useCart } from '../cart';
import { fcfa } from '../demo';
import { Btn, confirmAction, EmptyStateIllustration, Img, SelectField } from '../ui';
import { canConfirmReceipt, getBuyerIdentity } from '../productReviews.mjs';
import { hasBuyerConfirmedReceipt, isVerifiedPayment } from '../sellerLedger.mjs';
import { getCustomerPaymentStatus, getCustomerRefundStatusMessage } from '../customerPaymentHistory.mjs';
import { getOrderReference } from '../orderReferences.mjs';
import { useClientTabScroll } from '../clientTabScroll';

const filters = ['Toutes', 'En cours', 'Livrées'];
const statusIconColors = {
  confirmed: colors.forest,
  preparing: '#8C702C',
  route: '#8C702C',
  delivered: '#387A4C',
  cancelled: '#A13D3D',
};

function statusTone(status) {
  const value = String(status || '').toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (value.includes('annul')) return 'cancelled';
  if (value.includes('livree')) return 'delivered';
  if (value.includes('route') || value.includes('prise en charge')) return 'route';
  if (value.includes('livraison')) return 'route';
  if (value.includes('prépar')) return 'preparing';
  return 'confirmed';
}

function StatusBadge({ status }) {
  const tone = statusTone(status);
  const icon = tone === 'delivered' ? 'checkmark-circle' : tone === 'route' ? 'bicycle-outline' : tone === 'cancelled' ? 'close-circle-outline' : 'time-outline';
  return (
    <View style={[s.statusBadge, s[`status_${tone}`]]}>
      <Ionicons name={icon} size={13} color={statusIconColors[tone]} />
      <Text style={[s.statusText, s[`statusText_${tone}`]]} numberOfLines={1}>{status || 'Statut non renseigné'}</Text>
    </View>
  );
}

function OrderCard({ order, buyerId, onTrack, onReport, onConfirmReceipt }) {
  const items = Array.isArray(order.items) ? order.items : [];
  const tone = statusTone(order.status);
  const providerId = String(order.providerId || order.paymentProviderId || '').toLowerCase();
  const paymentStatus = String(order.paymentStatus || '').toLowerCase();
  const awaitingAutomaticPayment = ['gomboplus', 'feexpay'].includes(providerId)
    && !['paid', 'refunded'].includes(paymentStatus);
  const itemCount = items.reduce((count, item) => count + (Number(item.q) || 1), 0);
  const previewItems = items.slice(0, 2);
  const hiddenItems = Math.max(0, items.length - previewItems.length);

  return (
    <View style={s.card}>
      <View style={s.cardHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.overline}>COMMANDE</Text>
          <Text style={s.orderId}>{getOrderReference(order)}</Text>
        </View>
        <StatusBadge status={order.status} />
      </View>

      <View style={s.metaRow}>
        <Ionicons name="calendar-outline" size={14} color={colors.muted} />
        <Text style={s.metaText}>{order.date || 'Date non renseignée'}</Text>
        <View style={s.metaDot} />
        <Text style={s.metaText}>{itemCount} article{itemCount === 1 ? '' : 's'}</Text>
      </View>
      <View style={s.paymentState}>
        <Ionicons name="card-outline" size={14} color={colors.muted} />
        <Text style={s.paymentStateText}>Paiement : {getCustomerPaymentStatus(order)}</Text>
      </View>

      {previewItems.map((item, index) => (
        <View key={`${order.id}-${item.p?.id || item.p?.name || index}-${item.p?.selectedVariant?.key || index}`} style={s.productRow}>
          <Img
            uri={item.p?.image}
            icon={item.p?.icon || 'cube-outline'}
            n={index}
            size={18}
            style={s.thumb}
          />
          <View style={s.productCopy}>
            <Text style={s.productName} numberOfLines={1}>{item.p?.name || 'Article'}</Text>
            {!!item.p?.selectedVariant?.label && <Text style={s.productVariant}>{item.p.selectedVariant.label}</Text>}
            <Text style={s.productMeta}>{Number(item.q) || 1} × {fcfa(item.p?.price || 0)}</Text>
          </View>
        </View>
      ))}
      {hiddenItems > 0 && (
        <Text style={s.moreItems}>et {hiddenItems} autre{hiddenItems === 1 ? '' : 's'} article{hiddenItems === 1 ? '' : 's'}</Text>
      )}

      <View style={s.cardFooter}>
        {order.deliveryRequired && order.address ? (
          <View style={s.addressRow}>
            <Ionicons name="location-outline" size={15} color={colors.muted} />
            <Text style={s.addressText} numberOfLines={1}>{order.address}</Text>
          </View>
        ) : <View />}
        <View style={s.totalBlock}>
          <Text style={s.totalLabel}>Total</Text>
          <Text style={s.totalValue}>{fcfa(order.total || 0)}</Text>
        </View>
      </View>

      {tone === 'cancelled' && (
        <View style={s.cancellationNotice}>
          <Text style={s.cancellationTitle}>Le vendeur a annulé votre commande.</Text>
          <Text style={s.cancellationText}>Motif : {order.cancellationReason || 'Aucun motif n’a été renseigné.'}</Text>
          <Text style={s.cancellationText}>{getCustomerRefundStatusMessage(order)}</Text>
        </View>
      )}
      {awaitingAutomaticPayment && (
        <View style={[s.autoPaymentNotice, paymentStatus === 'failed' && s.autoPaymentFailedNotice]}>
          <Ionicons
            name={paymentStatus === 'failed' ? 'alert-circle-outline' : 'time-outline'}
            size={17}
            color={paymentStatus === 'failed' ? '#A13D3D' : colors.forest}
          />
          <Text style={[s.autoPaymentNoticeText, paymentStatus === 'failed' && s.autoPaymentFailedNoticeText]}>
            {paymentStatus === 'failed'
              ? 'Le paiement a échoué : le vendeur n’a pas reçu cette commande.'
              : 'Le paiement est en vérification. Le vendeur recevra la commande après confirmation. Ne relancez pas le paiement entre-temps.'}
          </Text>
        </View>
      )}
      {tone === 'delivered' && isVerifiedPayment(order) && !hasBuyerConfirmedReceipt(order) && (
        <View style={s.receiptHoldNote}>
          <Ionicons name="shield-checkmark-outline" size={17} color={colors.forest} />
          <Text style={s.receiptHoldText}>Si vous avez reçu votre colis, cliquez sur « Recevoir mon colis » pour régler le paiement au vendeur.</Text>
        </View>
      )}
      {tone !== 'delivered' && tone !== 'cancelled' && !awaitingAutomaticPayment && <Pressable
        style={s.trackButton}
        onPress={() => onTrack(order)}
        accessibilityRole="button"
        accessibilityLabel={`Suivre la commande ${getOrderReference(order)}`}>
        <Text style={s.trackButtonText}>Suivre la commande</Text>
        <Ionicons name="arrow-forward" size={17} color={colors.forest} />
      </Pressable>}
      {tone === 'delivered' && canConfirmReceipt(order, buyerId) && (
        <Pressable
          style={s.receiptButton}
          onPress={() => onConfirmReceipt(order)}
          accessibilityRole="button"
          accessibilityLabel={`Recevoir et confirmer la commande ${getOrderReference(order)}`}
        >
          <Ionicons name="checkmark-circle-outline" size={17} color={colors.forest} />
          <Text style={s.receiptButtonText}>Recevoir mon colis</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.forest} />
        </Pressable>
      )}
      {tone === 'delivered' && hasBuyerConfirmedReceipt(order) && (
        <View style={s.receiptConfirmed}>
          <Ionicons name="checkmark-circle" size={16} color="#16844A" />
          <Text style={s.receiptConfirmedText}>Réception confirmée · avis vérifié possible</Text>
        </View>
      )}
      <Pressable
        style={s.reportButton}
        onPress={() => onReport(order)}
        accessibilityRole="button"
        accessibilityLabel={`Signaler un problème pour la commande ${getOrderReference(order)}`}
      >
        <Ionicons name="flag-outline" size={17} color="#A13D3D" />
        <Text style={s.reportButtonText}>Signaler un problème</Text>
        <Ionicons name="chevron-forward" size={16} color="#A13D3D" />
      </Pressable>
    </View>
  );
}

function EmptyState({ hasOrders, onDiscover, onReset }) {
  return (
    <View style={s.emptyState}>
      <EmptyStateIllustration variant={hasOrders ? 'lost' : 'default'} width={180} height={132} style={{ marginBottom: 9 }} />
      <Text style={s.emptyTitle}>{hasOrders ? 'Aucun résultat' : 'Aucune commande pour le moment'}</Text>
      <Text style={s.emptyDescription}>
        {hasOrders
          ? 'Essayez un autre numéro de commande ou un nom de produit.'
          : 'Vos achats et leur suivi apparaîtront ici après votre première commande.'}
      </Text>
      {hasOrders
        ? <Pressable style={s.resetButton} onPress={onReset} accessibilityRole="button"><Text style={s.resetText}>Effacer les filtres</Text></Pressable>
        : <Btn t="Découvrir les produits" icon="arrow-forward" onPress={onDiscover} />}
    </View>
  );
}

export function OrdersScreen({ navigation }) {
  const onScroll = useClientTabScroll();
  const insets = useSafeAreaInsets();
  const { orders, refreshOrders, submitOrderReport, user, confirmReceipt, count } = useCart();
  const buyerId = getBuyerIdentity(user);
  useFocusEffect(useCallback(() => {
    void refreshOrders();
  }, [refreshOrders]));
  const customerOrders = useMemo(
    () => buyerId ? orders.filter((order) => order.buyerId === buyerId) : [],
    [buyerId, orders],
  );
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('Toutes');
  const [reportOrder, setReportOrder] = useState(null);
  const [reportIssues, setReportIssues] = useState([]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportError, setReportError] = useState('');

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr');
    return customerOrders.filter((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const matchesSearch = !term || [
        order.id,
        getOrderReference(order),
        order.status,
        order.address,
        ...items.map(({ p }) => p?.name),
        ...items.map(({ p }) => p?.selectedVariant?.label),
      ].filter(Boolean).some((value) => String(value).toLocaleLowerCase('fr').includes(term));
      const tone = statusTone(order.status);
      const matchesFilter = activeFilter === 'Toutes'
        || (activeFilter === 'Livrées' ? tone === 'delivered' : tone !== 'delivered' && tone !== 'cancelled');
      return matchesSearch && matchesFilter;
    });
  }, [activeFilter, customerOrders, search]);

  const resetFilters = () => { setSearch(''); setActiveFilter('Toutes'); };
  const openReport = (order) => {
    setReportOrder(order);
    setReportIssues([]);
    setReportDetails('');
    setReportError('');
  };
  const closeReport = () => {
    setReportOrder(null);
    setReportIssues([]);
    setReportDetails('');
    setReportError('');
  };
  const toggleReportIssue = (issue) => {
    setReportIssues((current) => current.includes(issue)
      ? current.filter((item) => item !== issue)
      : [...current, issue]);
    setReportError('');
  };
  const sendReport = async () => {
    if (!reportOrder || !reportIssues.length) {
      setReportError('Sélectionnez au moins un problème.');
      return;
    }
    const payload = { orderId: reportOrder.id, issues: reportIssues, details: reportDetails };
    const saved = await submitOrderReport(payload);
    if (saved) closeReport();
    else setReportError('Le signalement n’a pas été enregistré. Réessayez.');
  };

  return (
    <SafeAreaView edges={['top']} style={s.root}>
      <View style={s.header}>
        <View style={s.headerOrderIcon} accessibilityElementsHidden>
          <Ionicons name="receipt-outline" size={23} color={colors.forest} />
          {customerOrders.length > 0 && (
            <View style={s.headerOrderBadge}>
              <Text style={s.headerOrderBadgeText}>{customerOrders.length > 99 ? '99+' : customerOrders.length}</Text>
            </View>
          )}
        </View>
        <View pointerEvents="none" style={s.headerTitleLayer}>
          <Text style={s.headerTitle}>Mes commandes</Text>
        </View>
        <View style={s.headerActions}>
          <Pressable
            onPress={() => navigation.navigate('Client', { screen: 'Panier' })}
            style={s.headerAction}
            accessibilityRole="button"
            accessibilityLabel={`Ouvrir le panier${count ? `, ${count} article${count === 1 ? '' : 's'}` : ''}`}
            testID="orders-cart"
          >
            <Ionicons name="cart-outline" size={24} color={colors.forest} />
            {Number(count) > 0 && (
              <View style={s.cartBadge}>
                <Text style={s.cartBadgeText}>{Number(count) > 99 ? '99+' : count}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {customerOrders.length === 0 ? (
        <EmptyState hasOrders={false} onDiscover={() => navigation.navigate('Category', {})} />
      ) : (
        <>
          <View style={s.tools}>
            <View style={s.searchBox}>
              <Ionicons name="search-outline" size={19} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                style={s.searchInput}
                placeholder="N° de commande ou article"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                autoCorrect={false}
                accessibilityLabel="Rechercher dans mes commandes"
              />
              {!!search && (
                <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
                  <Ionicons name="close-circle" size={19} color={colors.muted} />
                </Pressable>
              )}
            </View>
            <SelectField
              label="Filtrer les commandes"
              value={activeFilter}
              options={filters.map((filter) => ({
                value: filter,
                label: filter,
                description: filter === 'Toutes' ? `${customerOrders.length} commande(s)` : undefined,
              }))}
              onChange={setActiveFilter}
            />
          </View>

          <View style={s.listHeader}>
            <Text style={s.listTitle}>{activeFilter === 'Toutes' ? 'Récemment' : activeFilter}</Text>
            <Text style={s.resultCount}>{filteredOrders.length} résultat{filteredOrders.length === 1 ? '' : 's'}</Text>
          </View>

          <FlatList
            data={filteredOrders}
            keyExtractor={(order, index) => `${order.id}-${index}`}
            renderItem={({ item }) => (
              <OrderCard
                order={item}
                buyerId={buyerId}
                onTrack={(selected) => navigation.navigate('Tracking', { orderId: selected.id })}
                onReport={openReport}
                onConfirmReceipt={(selected) => confirmAction({
                  title: 'Confirmer la réception ?',
                message: `Confirmez uniquement si vous avez bien reçu et vérifié les articles de la commande ${getOrderReference(selected)}.`,
                  confirmLabel: 'Oui, reçu',
                  icon: 'checkmark-circle-outline',
                  onConfirm: () => confirmReceipt(selected.id),
                })}
              />
            )}
            ListEmptyComponent={<EmptyState hasOrders onReset={resetFilters} />}
            contentContainerStyle={s.listContent}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
          />
        </>
      )}
      <Modal visible={Boolean(reportOrder)} transparent animationType="slide" onRequestClose={closeReport}>
        <View style={s.reportOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={closeReport}
            accessibilityRole="button"
            accessibilityLabel="Fermer le signalement"
          />
          <KeyboardAvoidingView
            style={[s.reportSheet, { paddingBottom: 24 + insets.bottom }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            accessibilityViewIsModal
          >
            <View style={s.sheetHandle} />
            <View style={s.reportHeader}>
              <View style={s.reportIcon}><Ionicons name="flag-outline" size={22} color={colors.white} /></View>
              <View style={s.reportHeaderCopy}>
                <Text style={s.reportTitle}>Signaler un problème</Text>
                <Text style={s.reportSubtitle}>Commande {reportOrder ? getOrderReference(reportOrder) : ''}</Text>
              </View>
              <Pressable onPress={closeReport} style={s.reportClose} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={21} color={colors.forest} />
              </Pressable>
            </View>
            <Text style={s.reportPrompt}>Quels problèmes avez-vous rencontrés ?</Text>
            <ScrollView style={s.reportReasons} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {ORDER_REPORT_REASONS.map((issue) => {
                const selected = reportIssues.includes(issue);
                return (
                  <Pressable
                    key={issue}
                    style={[s.reportReason, selected && s.reportReasonSelected]}
                    onPress={() => toggleReportIssue(issue)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                  >
                    <View style={[s.reportCheckbox, selected && s.reportCheckboxSelected]}>
                      {selected && <Ionicons name="checkmark" size={14} color={colors.white} />}
                    </View>
                    <Text style={[s.reportReasonText, selected && s.reportReasonTextSelected]}>{issue}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              value={reportDetails}
              onChangeText={setReportDetails}
              placeholder="Précisions complémentaires (facultatif)"
              placeholderTextColor={colors.muted}
              style={s.reportInput}
              multiline
              maxLength={500}
              textAlignVertical="top"
              accessibilityLabel="Précisions sur le problème"
            />
            <Text style={s.reportPrivacyNote}>Votre signalement est transmis à TEKO et attend son examen.</Text>
            {!!reportError && <Text style={s.reportError}>{reportError}</Text>}
            <Pressable
              style={[s.sendReportButton, !reportIssues.length && s.sendReportDisabled]}
              onPress={sendReport}
              accessibilityRole="button"
              accessibilityState={{ disabled: !reportIssues.length }}
            >
              <Ionicons name="send-outline" size={18} color={colors.green} />
              <Text style={s.sendReportText}>Envoyer le signalement</Text>
            </Pressable>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { height: 54, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white },
  headerOrderIcon: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  headerOrderBadge: { position: 'absolute', top: 3, right: 2, minWidth: 17, height: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderRadius: 9, backgroundColor: colors.green },
  headerOrderBadgeText: { color: colors.forest, fontSize: 9, lineHeight: 12, fontWeight: '900' },
  headerTitleLayer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: colors.forest, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerAction: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  cartBadge: { position: 'absolute', top: 3, right: 2, minWidth: 17, height: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderRadius: 9, backgroundColor: colors.green },
  cartBadgeText: { color: colors.forest, fontSize: 9, lineHeight: 12, fontWeight: '900' },
  tools: { paddingHorizontal: 16, paddingBottom: 8 },
  searchBox: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.forest, fontSize: 14 },
  listHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 2, paddingBottom: 10 },
  listTitle: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  resultCount: { color: colors.muted, fontSize: 11 },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 },
  card: { marginBottom: 12, padding: 15, gap: 11, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  overline: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  orderId: { color: colors.forest, fontSize: 16, fontWeight: '900', marginTop: 3 },
  statusBadge: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 145, paddingHorizontal: 9, borderRadius: 15 },
  status_confirmed: { backgroundColor: colors.softGreen },
  status_preparing: { backgroundColor: '#F5EEDC' },
  status_route: { backgroundColor: '#F5EEDC' },
  status_delivered: { backgroundColor: '#E6F1E8' },
  status_cancelled: { backgroundColor: '#FCE8E8' },
  statusText: { fontSize: 11, fontWeight: '800' },
  statusText_confirmed: { color: colors.forest },
  statusText_preparing: { color: '#806624' },
  statusText_route: { color: '#806624' },
  statusText_delivered: { color: '#387A4C' },
  statusText_cancelled: { color: '#A13D3D' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { color: colors.muted, fontSize: 11 },
  metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.muted, marginHorizontal: 1 },
  paymentState: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  paymentStateText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 44, height: 44, borderRadius: 11 },
  productCopy: { flex: 1, minWidth: 0, gap: 3 },
  productName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  productVariant: { color: colors.muted, fontSize: 10 },
  productMeta: { color: colors.muted, fontSize: 10 },
  moreItems: { color: colors.muted, fontSize: 11, marginLeft: 54, marginTop: -5 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  addressRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addressText: { flex: 1, color: colors.muted, fontSize: 10 },
  totalBlock: { alignItems: 'flex-end', gap: 2 },
  totalLabel: { color: colors.muted, fontSize: 9 },
  totalValue: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  trackButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.softGreen },
  trackButtonText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  receiptButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#B9DDC1', backgroundColor: '#F0FAF4' },
  receiptButtonText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  receiptConfirmed: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 11, backgroundColor: '#E6F1E8' },
  receiptConfirmedText: { color: '#387A4C', fontSize: 11, fontWeight: '800' },
  receiptHoldNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 12, backgroundColor: colors.softGreen },
  receiptHoldText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  autoPaymentNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 12, backgroundColor: colors.softGreen },
  autoPaymentNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  autoPaymentFailedNotice: { backgroundColor: '#FFF1F1' },
  autoPaymentFailedNoticeText: { color: '#A13D3D' },
  cancellationNotice: { gap: 5, padding: 12, borderRadius: 12, backgroundColor: '#FFF1F1', borderWidth: 1, borderColor: '#F3D4D4' },
  cancellationTitle: { color: '#A13D3D', fontSize: 12, fontWeight: '900' },
  cancellationText: { color: '#703F3F', fontSize: 11, lineHeight: 16 },
  reportButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FFF5F4' },
  reportButtonText: { flex: 1, color: '#A13D3D', fontSize: 12, fontWeight: '800' },
  reportOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(13,23,18,0.5)' },
  reportSheet: { maxHeight: '88%', paddingHorizontal: 18, paddingTop: 9, paddingBottom: 24, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white },
  sheetHandle: { alignSelf: 'center', width: 42, height: 5, marginBottom: 14, borderRadius: 3, backgroundColor: '#D8DED9' },
  reportHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 13, borderBottomWidth: 1, borderColor: colors.line },
  reportIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.forest },
  reportHeaderCopy: { flex: 1, minWidth: 0, gap: 3 },
  reportTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  reportSubtitle: { color: colors.muted, fontSize: 11 },
  reportClose: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.softGreen },
  reportPrompt: { color: colors.forest, fontSize: 13, fontWeight: '800', marginTop: 13, marginBottom: 7 },
  reportReasons: { maxHeight: 280 },
  reportReason: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 7, paddingHorizontal: 11, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'transparent' },
  reportReasonSelected: { backgroundColor: '#F0FAF4', borderColor: '#A7DDBA' },
  reportCheckbox: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', borderRadius: 7, borderWidth: 1.5, borderColor: '#AEBBB1', backgroundColor: colors.white },
  reportCheckboxSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  reportReasonText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '600' },
  reportReasonTextSelected: { fontWeight: '800' },
  reportInput: { minHeight: 72, maxHeight: 100, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.line, color: colors.forest, fontSize: 12, backgroundColor: colors.white },
  reportPrivacyNote: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 8 },
  reportError: { color: '#A13D3D', fontSize: 11, fontWeight: '700', marginTop: 5 },
  sendReportButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 11, borderRadius: 14, backgroundColor: colors.forest },
  sendReportDisabled: { opacity: 0.48 },
  sendReportText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  emptyState: { flex: 1, minHeight: 290, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 32 },
  emptyIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.softGreen, marginBottom: 15 },
  emptyTitle: { color: colors.forest, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  emptyDescription: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7, marginBottom: 18 },
  resetButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  resetText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
});
