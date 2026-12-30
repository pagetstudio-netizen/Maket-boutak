import React, { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Pressable } from '../TekoPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration } from '../ui';
import { getBuyerIdentity } from '../productReviews.mjs';
import { getOrderReference, getRefundReference } from '../orderReferences.mjs';
import ActionFeedbackToast from '../ActionFeedbackToast';
import {
  customerPaymentMatches,
  getCustomerPaymentAmount,
  getCustomerPaymentEntries,
  getCustomerPaymentReference,
  getCustomerTransactionReference,
  getCustomerPaymentStatus,
  getCustomerRefundStatusMessage,
} from '../customerPaymentHistory.mjs';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';

const paymentFilters = ['Tout', 'En attente', 'Remboursement en attente', 'Payé', 'À vérifier', 'Non dû', 'Remboursé', 'Échoué'];
const paymentMethods = {
  mixx: 'Mixx by Yas',
  moov: 'Moov Money',
  tmoney: 'T-Money',
  flooz: 'Flooz',
  cash: 'Paiement à la livraison',
};

function paymentMethod(order) {
  const candidates = [
    order?.pay,
    order?.payment?.operator,
    order?.payment?.method,
    order?.payment?.provider,
  ].map((value) => String(value || '').toLowerCase());
  const knownMethod = candidates.find((candidate) => paymentMethods[candidate]);
  if (knownMethod) return paymentMethods[knownMethod];
  return candidates.some(Boolean) ? 'Paiement mobile' : 'Non renseigné';
}

function paymentDate(order) {
  if (order?.createdAt) {
    const parsed = new Date(order.createdAt);
    if (!Number.isNaN(parsed.getTime())) return parsed.toLocaleDateString('fr-FR');
  }
  return order?.date || 'Date non renseignée';
}

function paymentTone(status) {
  if (status === 'Payé') return 'paid';
  if (status === 'Remboursé' || status === 'Échoué') return 'failed';
  if (status === 'En attente' || status === 'Remboursement en attente') return 'pending';
  return 'verify';
}

function PaymentStatus({ status }) {
  const tone = paymentTone(status);
  const icon = tone === 'paid' ? 'checkmark-circle' : tone === 'pending' ? 'time-outline' : tone === 'failed' ? 'close-circle-outline' : 'alert-circle-outline';
  return (
    <View style={[styles.status, styles[`status_${tone}`]]}>
      <Ionicons name={icon} size={14} color={styles[`statusColor_${tone}`].color} />
      <Text style={[styles.statusText, styles[`statusText_${tone}`]]}>{status}</Text>
    </View>
  );
}

function PaymentRow({ label, value, prominent = false, numberOfLines }) {
  if (value == null || value === '') return null;
  return (
    <View style={[styles.detailRow, prominent && styles.detailRowProminent]}>
      <Text style={[styles.detailLabel, prominent && styles.detailLabelProminent]}>{label}</Text>
      <Text numberOfLines={numberOfLines} style={[styles.detailValue, prominent && styles.detailValueProminent]}>{value}</Text>
    </View>
  );
}

export function ClientTransactionsScreen({ navigation }) {
  const { user, orders, paymentAttempts, refreshOrders } = useCart();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Tout');
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [copyToast, setCopyToast] = useState(null);
  const buyerId = getBuyerIdentity(user);
  useFocusEffect(useCallback(() => {
    void refreshOrders();
  }, [refreshOrders]));
  const payments = useMemo(
    () => getCustomerPaymentEntries(orders, buyerId, paymentAttempts),
    [buyerId, orders, paymentAttempts],
  );
  const filteredPayments = payments.filter((order) => customerPaymentMatches(order, filter, query));
  const closePaymentDetails = () => {
    setSelectedPayment(null);
    setCopyToast(null);
  };

  const copyReference = async (order) => {
    const reference = getCustomerPaymentReference(order);
    try {
      await Clipboard.setStringAsync(reference);
      setCopyToast({
        title: 'Référence copiée',
        message: reference,
        icon: 'copy-outline',
        tone: 'success',
      });
    } catch {
      setCopyToast({
        title: 'Copie impossible',
        message: 'La référence du paiement n’a pas pu être copiée.',
        icon: 'alert-circle-outline',
        tone: 'error',
      });
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={() => goBackOrNavigate(navigation, 'Client')} color={colors.forest} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.headerTitle}>Historique des transactions</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.search}>
          <Ionicons name="search-outline" size={20} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher une transaction…"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            returnKeyType="search"
            accessibilityLabel="Rechercher une transaction"
          />
          {!!query && <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche"><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable>}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} accessibilityLabel="Filtres de statut des paiements">
          {paymentFilters.map((status) => {
            const selected = filter === status;
            return (
              <Pressable
                key={status}
                onPress={() => setFilter(status)}
                style={[styles.filter, selected && styles.filterSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{status}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.count}>{filteredPayments.length} paiement{filteredPayments.length === 1 ? '' : 's'}</Text>
        {filteredPayments.length ? filteredPayments.map((order) => {
          const status = getCustomerPaymentStatus(order);
          return (
            <Pressable key={`payment-${order.id}`} style={styles.card} onPress={() => {
              setCopyToast(null);
              setSelectedPayment(order);
            }} accessibilityRole="button">
              <View style={styles.cardTop}>
                <View style={styles.paymentIcon}><Ionicons name="card-outline" size={20} color={colors.forest} /></View>
                <View style={styles.cardCopy}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{getCustomerPaymentReference(order)}</Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>{getCustomerTransactionReference(order)} · {paymentDate(order)} · {paymentMethod(order)}</Text>
                </View>
                <Text style={styles.amount}>{fcfa(getCustomerPaymentAmount(order))}</Text>
              </View>
              <View style={styles.cardBottom}>
                <PaymentStatus status={status} />
                <Text style={styles.orderReference}>
                  {order.orderId || order.orderReference
                    ? `Commande : ${order.orderReference || getOrderReference(order)}`
                    : 'Aucune commande créée'}
                </Text>
                <Ionicons name="chevron-forward" size={17} color={colors.muted} />
              </View>
            </Pressable>
          );
        }) : (
          <View style={styles.empty}>
            <EmptyStateIllustration variant={query || filter !== 'Tout' ? 'lost' : 'default'} width={150} height={110} />
            <Text style={styles.emptyTitle}>{query || filter !== 'Tout' ? 'Aucun paiement trouvé' : 'Aucune transaction'}</Text>
            <Text style={styles.emptyText}>
              {query || filter !== 'Tout'
                ? 'Essayez une autre référence ou un autre statut.'
                 : 'Les paiements confirmés et les tentatives en attente ou échouées apparaîtront ici.'}
            </Text>
          </View>
        )}
      </ScrollView>

      <Modal visible={Boolean(selectedPayment)} transparent animationType="slide" onRequestClose={closePaymentDetails}>
        <View style={[styles.detailOverlay, StyleSheet.absoluteFillObject]} collapsable={false}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={closePaymentDetails} accessibilityRole="button" accessibilityLabel="Fermer les détails du paiement" />
          <View style={styles.detailSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.detailHeader}>
              <View style={styles.detailIcon}><Ionicons name="card-outline" size={22} color={colors.forest} /></View>
              <Text style={styles.detailTitle}>Détails du paiement</Text>
              <Pressable onPress={closePaymentDetails} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={21} color={colors.forest} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.detailContent} showsVerticalScrollIndicator={false}>
              {selectedPayment && (
                <>
                  <PaymentRow label="Référence du paiement" value={getCustomerPaymentReference(selectedPayment)} numberOfLines={2} />
                  <PaymentRow label="Référence de transaction" value={getCustomerTransactionReference(selectedPayment)} numberOfLines={2} />
                  <PaymentRow
                    label="Référence de commande"
                    value={selectedPayment.orderId || selectedPayment.orderReference
                      ? selectedPayment.orderReference || getOrderReference(selectedPayment)
                      : 'Aucune commande créée'}
                  />
                  {selectedPayment.refundReference && <PaymentRow label="Référence du remboursement" value={getRefundReference(selectedPayment)} numberOfLines={2} />}
                  <PaymentRow label="Date" value={paymentDate(selectedPayment)} />
                  <PaymentRow label="Moyen de paiement" value={paymentMethod(selectedPayment)} />
                  <PaymentRow label="Statut du paiement" value={getCustomerPaymentStatus(selectedPayment)} />
                  {selectedPayment.cancelledBy === 'seller' && (
                    <PaymentRow label="Annulation par le vendeur" value={selectedPayment.cancellationReason || 'Motif non renseigné'} />
                  )}
                  <PaymentRow label="Sous-total" value={fcfa(Number(selectedPayment.subtotal) || 0)} />
                  <PaymentRow label="Livraison" value={fcfa(Number(selectedPayment.deliveryFee ?? selectedPayment.fee) || 0)} />
                  <PaymentRow label="Frais de protection" value={fcfa(Number(selectedPayment.protectionFee) || 0)} />
                  <PaymentRow label="Réduction" value={fcfa(Number(selectedPayment.discount) || 0)} />
                  <PaymentRow label="Montant total" value={fcfa(getCustomerPaymentAmount(selectedPayment))} prominent />
                  {['manual_pending', 'payout_pending', 'pending_review', 'completed', 'not_required'].includes(selectedPayment.refundStatus) && (
                    <View style={styles.manualRefundNotice}>
                      <Ionicons name={selectedPayment.refundStatus === 'completed' ? 'checkmark-circle-outline' : selectedPayment.refundStatus === 'not_required' ? 'information-circle-outline' : 'time-outline'} size={17} color={selectedPayment.refundStatus === 'completed' || selectedPayment.refundStatus === 'not_required' ? colors.forest : '#8A6916'} />
                      <Text style={styles.manualRefundText}>{getCustomerRefundStatusMessage(selectedPayment)}</Text>
                    </View>
                  )}
                  <Pressable onPress={() => copyReference(selectedPayment)} style={styles.copyButton} accessibilityRole="button">
                    <Ionicons name="copy-outline" size={18} color={colors.white} />
                    <Text style={styles.copyButtonText}>Copier la référence</Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
          </View>
          <ActionFeedbackToast toast={copyToast} onDismiss={() => setCopyToast(null)} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  headerTitle: { flex: 1, color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  headerSpacer: { width: 40 },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  search: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 25 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.black, fontSize: 14 },
  filters: { gap: 8, paddingVertical: 2 },
  filter: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#F0F2EF' },
  filterSelected: { backgroundColor: '#EAF4D9' },
  filterText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  filterTextSelected: { color: colors.forest, fontWeight: '900' },
  count: { color: colors.forest, fontSize: 16, fontWeight: '900', marginTop: 2 },
  card: { gap: 11, padding: 13, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  paymentIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  cardTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  cardMeta: { color: colors.muted, fontSize: 10 },
  amount: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 9, borderTopWidth: 1, borderTopColor: '#EEF0ED' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12 },
  status_paid: { backgroundColor: '#E8F6EC' },
  status_pending: { backgroundColor: '#FFF4D6' },
  status_verify: { backgroundColor: '#FFF4D6' },
  status_failed: { backgroundColor: '#FBEAE7' },
  statusColor_paid: { color: '#16844A' },
  statusColor_pending: { color: '#9A7419' },
  statusColor_verify: { color: '#9A7419' },
  statusColor_failed: { color: '#B33D43' },
  statusText: { fontSize: 9, fontWeight: '900' },
  statusText_paid: { color: '#16844A' },
  statusText_pending: { color: '#9A7419' },
  statusText_verify: { color: '#9A7419' },
  statusText_failed: { color: '#B33D43' },
  orderReference: { flex: 1, color: colors.muted, fontSize: 9, textAlign: 'right' },
  empty: { minHeight: 245, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18 },
  emptyTitle: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  detailOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,28,24,0.42)' },
  detailSheet: { maxHeight: '86%', backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 9, paddingBottom: 24 },
  sheetHandle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: '#D4DAD5', marginBottom: 10 },
  detailHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 10, marginBottom: 9 },
  detailIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  detailTitle: { flex: 1, color: colors.forest, fontSize: 16, fontWeight: '900' },
  closeButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.canvas },
  detailContent: { gap: 2, paddingBottom: 10 },
  detailRow: { minHeight: 39, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: '#F0F2EF' },
  detailRowProminent: { minHeight: 48, borderBottomWidth: 0, marginTop: 2 },
  detailLabel: { flex: 1, color: colors.muted, fontSize: 11 },
  detailLabelProminent: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  detailValue: { flex: 1, color: colors.forest, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  detailValueProminent: { fontSize: 16, fontWeight: '900' },
  copyButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: colors.forest, marginTop: 9 },
  copyButtonText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  manualRefundNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8, padding: 11, borderRadius: 13, backgroundColor: '#FFF5DA' },
  manualRefundText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '600' },
});
