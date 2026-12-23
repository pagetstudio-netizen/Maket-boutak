import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Modal,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { hasBuyerConfirmedReceipt, isVerifiedPayment, paymentLabel, sellerNetAmount } from '../sellerLedger.mjs';
import { confirmAction, EmptyStateIllustration } from '../ui';
import { SellerPage, SellerPageTitle, SellerSectionTitle } from './SellerShared';
import { getShopProducts } from '../sellerShops.mjs';
import { canSellerCancelOrder, getSellerOrderActionLabel } from '../orderLifecycle.mjs';
import { getOrderReference, getPaymentReference, getTransactionReference } from '../orderReferences.mjs';
import { getCustomerRefundStatusMessage } from '../customerPaymentHistory.mjs';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';

const statusFilters = ['Tout', 'En cours', 'Livrées', 'Annulées'];

export function getSellerOrders(orders = [], productIds = null) {
  const allowedProductIds = productIds == null
    ? null
    : productIds instanceof Set
      ? productIds
      : new Set(productIds.map(String));
  return orders.flatMap((order) => {
    const items = (Array.isArray(order.items) ? order.items : [])
      .filter((item) => item?.p?.seller === 'me'
        && (!allowedProductIds || allowedProductIds.has(String(item.p?.id))));
    if (!items.length) return [];
    return [{
      ...order,
      sellerItems: items,
      sellerAmount: items.reduce(
        (sum, item) => sum + (Number(item.p?.price) || 0) * (Number(item.q) || 1),
        0,
      ),
    }];
  });
}

function orderTone(status) {
  const value = String(status || '').toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (value.includes('annul')) return 'cancelled';
  if (value.includes('livree')) return 'delivered';
  return 'pending';
}

function displayDate(order) {
  if (order.createdAt) {
    const parsed = new Date(order.createdAt);
    if (!Number.isNaN(parsed.getTime())) return parsed.toLocaleDateString('fr-FR');
  }
  return order.date || 'Date inconnue';
}

function paymentMethodName(order) {
  return ({
    mixx: 'Mixx by Yas',
    moov: 'Moov Money',
    tmoney: 'T-Money',
    flooz: 'Flooz',
    cash: 'Paiement à la livraison',
  })[order?.pay] || order?.payment?.provider || 'Non renseigné';
}

function paymentHistoryStatus(order) {
  const raw = String(order?.paymentStatus || order?.payment?.status || '').toLowerCase();
  if (['refunded', 'reversed'].includes(raw)) return { label: 'Remboursé', tone: 'cancelled' };
  if (['manual_pending', 'payout_pending', 'pending_review'].includes(order?.refundStatus)) return { label: 'Remboursement en attente', tone: 'pending' };
  if (order?.refundStatus === 'not_required' || raw === 'not_due') return { label: 'Non dû', tone: 'pending' };
  if (String(order?.status || '').toLowerCase().includes('annul')) return { label: 'À vérifier', tone: 'pending' };
  if (['pending', 'processing', 'created', 'initiated', 'awaiting_payment', 'in_progress'].includes(raw)) return { label: 'En attente', tone: 'pending' };
  if (!isVerifiedPayment(order)) return { label: 'À vérifier', tone: 'pending' };
  return hasBuyerConfirmedReceipt(order)
    ? { label: 'Disponible', tone: 'delivered' }
    : { label: 'En attente', tone: 'pending' };
}

function sellerPaymentMessage(order) {
  if (['manual_pending', 'payout_pending', 'pending_review', 'completed', 'not_required'].includes(order.refundStatus)) {
    return `Le client a été informé de l’annulation. ${getCustomerRefundStatusMessage(order)}`;
  }
  if (!isVerifiedPayment(order)) {
    return order.pay === 'cash'
      ? 'Paiement à la livraison : aucun paiement n’est confirmé pour le moment.'
      : 'Paiement en attente de vérification manuelle par TEKO. Ne considérez pas la commande comme payée avant confirmation.';
  }
  return hasBuyerConfirmedReceipt(order)
    ? 'La réception a été confirmée par le client. Le versement de vos produits est maintenant autorisé.'
    : 'Nous avons bien reçu le paiement de vos produits. Le montant reste en attente chez Tekomarket jusqu’à la confirmation de réception par le client.';
}

function transactionTimestamp(record) {
  const parsed = new Date(record?.createdAt || record?.date || '').getTime();
  if (Number.isFinite(parsed)) return parsed;
  const frenchDate = String(record?.date || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!frenchDate) return 0;
  return new Date(Number(frenchDate[3]), Number(frenchDate[2]) - 1, Number(frenchDate[1])).getTime();
}

function EmptyState({ title, detail }) {
  return (
    <View style={s.empty}>
      <EmptyStateIllustration
        variant={/résultat|trouv/i.test(title) ? 'lost' : 'default'}
        width={120}
        height={88}
      />
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyText}>{detail}</Text>
    </View>
  );
}

function HistoryHeader({ navigation, title, query, onChangeQuery, placeholder, variant }) {
  const isOrdersHeader = variant === 'orders';
  const isTransactionTitle = title === 'Historique des transactions';
  return (
    <View style={[s.historyHero, isOrdersHeader && s.ordersHero]}>
      <SellerPageTitle contentStyle={[s.historyHeroTop, isOrdersHeader && s.ordersHeaderTop]}>
        <BackButton
          onPress={() => goBackOrNavigate(navigation, 'Vendeur')}
          color={isOrdersHeader ? colors.forest : colors.white}
        />
        <View style={s.historyHeroCopy}>
          {!isOrdersHeader && <Text style={s.historyEyebrow}>ESPACE VENDEUR</Text>}
          <Text
            numberOfLines={isTransactionTitle ? 1 : undefined}
            adjustsFontSizeToFit={isTransactionTitle}
            minimumFontScale={isTransactionTitle ? 0.82 : undefined}
            style={[s.historyTitle, isOrdersHeader && s.ordersTitle, isTransactionTitle && s.transactionHeaderTitle]}
          >
            {title}
          </Text>
        </View>
      </SellerPageTitle>
      {isOrdersHeader && <View style={s.ordersDivider} />}
      <View style={[s.historySearch, isOrdersHeader && s.ordersSearch]}>
        <Ionicons name="search-outline" size={20} color={isOrdersHeader ? colors.muted : '#D9E6DD'} />
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          placeholder={placeholder}
          placeholderTextColor={isOrdersHeader ? colors.muted : '#D9E6DD'}
          style={[s.historySearchInput, isOrdersHeader && s.ordersSearchInput]}
          autoCapitalize="characters"
          returnKeyType="search"
        />
        {!!query && (
          <Pressable onPress={() => onChangeQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
            <Ionicons name="close-circle" size={19} color={isOrdersHeader ? colors.muted : '#D9E6DD'} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function HistoryCard({ icon, title, subtitle, status, tone = 'pending', amount, reference, onDetails, negative = false }) {
  const statusStyle = tone === 'delivered' ? s.historyStatusSuccess
    : tone === 'cancelled' ? s.historyStatusError : s.historyStatusPending;
  const statusIcon = tone === 'delivered' ? 'checkmark-circle'
    : tone === 'cancelled' ? 'close-circle' : 'time';
  return (
    <View style={s.historyCard}>
      <View style={s.historyCardMain}>
        <View style={s.historyCardIcon}><Ionicons name={icon} size={22} color={colors.forest} /></View>
        <View style={s.historyCardCopy}>
          <Text style={s.historyCardTitle} numberOfLines={1}>{title}</Text>
          <Text style={s.historyCardSubtitle} numberOfLines={2}>{subtitle}</Text>
          <View style={[s.historyStatus, statusStyle]}>
            <Ionicons name={statusIcon} size={13} color={tone === 'delivered' ? '#16844A' : tone === 'cancelled' ? '#B33D43' : '#9A7419'} />
            <Text style={[s.historyStatusText, tone === 'delivered' ? s.historyStatusTextSuccess : tone === 'cancelled' ? s.historyStatusTextError : s.historyStatusTextPending]} numberOfLines={1}>
              {status || 'Enregistrée'}
            </Text>
          </View>
        </View>
        <Text style={[s.historyAmount, negative && s.historyAmountNegative]} numberOfLines={1}>
          {negative ? `−${fcfa(Number(amount) || 0)}` : fcfa(Number(amount) || 0)}
        </Text>
      </View>
      <View style={s.historyDivider} />
      <View style={s.historyCardFooter}>
        <Text style={s.historyReference} numberOfLines={1}>Réf. : <Text style={s.historyReferenceValue}>{reference}</Text></Text>
        <Pressable onPress={onDetails} style={s.detailsButton} accessibilityRole="button">
          <Text style={s.detailsButtonText}>Détails</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.forest} />
        </Pressable>
      </View>
    </View>
  );
}

function DetailLine({ label, value, prominent = false }) {
  if (value == null || value === '') return null;
  return (
    <View style={[s.detailLine, prominent && s.detailLineProminent]}>
      <Text style={[s.detailLabel, prominent && s.detailLabelProminent]}>{label}</Text>
      <Text style={[s.detailValue, prominent && s.detailValueProminent]}>{value}</Text>
    </View>
  );
}

function DetailSheet({ visible, title, icon = 'receipt-outline', onClose, children }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.sheetLayer}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer les détails" />
        <View style={s.detailSheet}>
          <View style={s.sheetHandle} />
          <View style={s.detailSheetHeader}>
            <View style={s.detailSheetIcon}><Ionicons name={icon} size={22} color={colors.green} /></View>
            <Text style={s.detailSheetTitle}>{title}</Text>
            <Pressable onPress={onClose} style={s.sheetCloseIcon} accessibilityRole="button" accessibilityLabel="Fermer">
              <Ionicons name="close" size={21} color={colors.forest} />
            </Pressable>
          </View>
          <ScrollView style={s.detailSheetScroll} contentContainerStyle={s.detailSheetContent} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          <Pressable onPress={onClose} style={s.sheetCloseButton} accessibilityRole="button">
            <Text style={s.sheetCloseText}>Fermer</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function orderReminderMessage(order, shopName) {
  const details = order.sellerItems
    .map((item) => `• ${item.p?.name || 'Produit'}${item.p?.selectedVariant?.label ? ` (${item.p.selectedVariant.label})` : ''} × ${Number(item.q) || 1} — ${fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}`)
    .join('\n');
  return [
    `Bonjour, un message au sujet de votre commande TEKO ${getOrderReference(order)}.`,
    shopName ? `Boutique : ${shopName}` : null,
    `Date : ${displayDate(order)}`,
    'Articles :',
    details,
    `Montant des produits : ${fcfa(order.sellerAmount)}`,
    `État de la commande : ${order.status || 'Enregistrée'}`,
    'Merci de vérifier les détails de votre commande.',
  ].filter(Boolean).join('\n');
}

function OrderRow({ order, onRemind }) {
  const tone = orderTone(order.status);
  const paymentMessage = sellerPaymentMessage(order);
  const toneStyle = tone === 'delivered' ? s.badgeDelivered
    : tone === 'cancelled' ? s.badgeCancelled : s.badgePending;
  return (
    <View style={s.orderCard}>
      <View style={s.orderHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>COMMANDE</Text>
          <Text style={s.orderId}>{getOrderReference(order)}</Text>
        </View>
        <View style={[s.badge, toneStyle]}>
          <Text style={s.badgeText}>{order.status || 'Enregistrée'}</Text>
        </View>
      </View>
      <Text style={s.orderDate}>{displayDate(order)}</Text>
      {order.sellerItems.map((item, index) => (
        <View key={`${order.id}-${item.p?.id || index}-${item.p?.selectedVariant?.key || index}`} style={s.itemRow}>
          <View style={s.itemCopy}>
            <Text numberOfLines={1} style={s.itemName}>{item.p?.name || 'Produit'}</Text>
            {!!item.p?.selectedVariant?.label && <Text style={s.itemVariant}>{item.p.selectedVariant.label}</Text>}
          </View>
          <Text style={s.itemQty}>× {Number(item.q) || 1}</Text>
          <Text style={s.itemAmount}>{fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}</Text>
        </View>
      ))}
      <View style={s.orderTotal}>
        <Text style={s.orderTotalLabel}>Montant des produits</Text>
        <Text style={s.orderTotalValue}>{fcfa(order.sellerAmount)}</Text>
      </View>
      {paymentMessage && (
        <View style={s.paymentReceivedNotice}>
          <Ionicons name="shield-checkmark-outline" size={17} color={colors.forest} />
          <Text style={s.paymentReceivedText}>{paymentMessage}</Text>
        </View>
      )}
      {onRemind && (
        <View style={s.shareGroup}>
          <Pressable
            style={s.remindButton}
            onPress={onRemind}
            accessibilityRole="button"
            accessibilityLabel={`Relancer le client pour la commande ${getOrderReference(order)} via WhatsApp ou une autre application`}
          >
            <Ionicons name="share-social-outline" size={17} color={colors.forest} />
            <Text style={s.remindText}>Préparer la relance</Text>
          </Pressable>
          <Text style={s.shareHint}>Choisissez WhatsApp ou une autre app, puis le contact.</Text>
        </View>
      )}
    </View>
  );
}

export function SellerTransactions({ navigation }) {
  const { orders, sv, showActionFeedback, transitionSellerOrder, cancelSellerOrder } = useCart();
  const [filter, setFilter] = useState('Tout');
  const [query, setQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [cancelOrder, setCancelOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const shareInProgress = useRef(false);
  const lastShareStartedAt = useRef(0);
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const productIds = useMemo(() => new Set(shopProducts.map((product) => String(product.id))), [shopProducts]);
  const sellerOrders = useMemo(() => getSellerOrders(orders, productIds), [orders, productIds]);
  const filtered = sellerOrders.filter((order) => {
    const tone = orderTone(order.status);
    const matchesFilter = filter === 'Tout'
      || (filter === 'En cours' && tone === 'pending')
      || (filter === 'Livrées' && tone === 'delivered')
      || (filter === 'Annulées' && tone === 'cancelled');
    const search = query.trim().toLocaleLowerCase('fr');
    const matchesQuery = !search
       || String(order.id || '').toLocaleLowerCase('fr').includes(search)
       || getOrderReference(order).toLocaleLowerCase('fr').includes(search)
      || String(order.status || '').toLocaleLowerCase('fr').includes(search)
       || order.sellerItems.some((item) => (
         `${item.p?.name || ''} ${item.p?.selectedVariant?.label || ''}`.toLocaleLowerCase('fr').includes(search)
       ));
    return matchesFilter && matchesQuery;
  });
  const shareOrderReminder = async (order) => {
    if (shareInProgress.current || Date.now() - lastShareStartedAt.current < 1000) return;
    shareInProgress.current = true;
    lastShareStartedAt.current = Date.now();
    const title = `Commande TEKO ${getOrderReference(order)}`;
    const message = orderReminderMessage(order, sv.shop?.name);
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({ title, text: message });
          showActionFeedback('Relance prête', `Le message de la commande ${getOrderReference(order)} a été partagé.`, 'share-social-outline');
        } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message);
          showActionFeedback('Message copié', `La relance de la commande ${getOrderReference(order)} est prête à être envoyée.`, 'copy-outline');
        } else if (typeof window !== 'undefined') {
          window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
          showActionFeedback('WhatsApp ouvert', `La relance de la commande ${getOrderReference(order)} est prête.`, 'logo-whatsapp');
        } else {
          throw new Error('Le partage est indisponible sur cet appareil.');
        }
      } else {
        const result = await Share.share({ title, message });
        if (result.action === Share.sharedAction) showActionFeedback('Relance partagée', `Le message de la commande ${getOrderReference(order)} a été partagé.`, 'share-social-outline');
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      showActionFeedback('Partage indisponible', 'Le menu de partage n’a pas pu être ouvert. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      shareInProgress.current = false;
    }
  };

  return (
    <SellerPage navigation={navigation} active="transactions" safeAreaEdges={['top', 'bottom']}>
      <View style={s.ordersToolbar}>
        <HistoryHeader
          navigation={navigation}
          title="Commandes"
          query={query}
          onChangeQuery={setQuery}
          placeholder="Rechercher par référence…"
          variant="orders"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.statusFilterRow}
          accessibilityLabel="Filtres de statut des commandes"
        >
          {statusFilters.map((status) => {
            const selected = filter === status;
            return (
              <Pressable
                key={status}
                onPress={() => setFilter(status)}
                style={[s.statusFilter, selected && s.statusFilterSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[s.statusFilterText, selected && s.statusFilterTextSelected]}>{status}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <SellerSectionTitle>{filtered.length} commande{filtered.length === 1 ? '' : 's'}</SellerSectionTitle>
      {filtered.length
        ? filtered.map((order) => (
          <HistoryCard
            key={order.id}
            icon="receipt-outline"
            title={`Commande ${getOrderReference(order)}`}
            subtitle={`${order.sellerItems[0]?.p?.name || `${order.sellerItems.length} produit(s)`} · ${displayDate(order)}`}
            status={order.status || 'Enregistrée'}
            tone={orderTone(order.status)}
            amount={order.sellerAmount}
            reference={getOrderReference(order)}
            onDetails={() => setSelectedOrder(order)}
          />
        ))
        : <EmptyState
          title={query ? 'Aucun résultat trouvé' : 'Aucune commande vendeur'}
          detail={query ? 'Vérifiez la référence ou le nom du produit et réessayez.' : 'Les commandes associées à vos produits apparaîtront ici.'}
        />}
      <DetailSheet
        visible={Boolean(selectedOrder)}
        title="Détails de la commande"
        icon="receipt-outline"
        onClose={() => setSelectedOrder(null)}
      >
        {selectedOrder && (
          <>
            <DetailLine label="Référence" value={getOrderReference(selectedOrder)} />
            <DetailLine label="Référence de transaction" value={getTransactionReference(selectedOrder)} />
            <DetailLine label="Référence de paiement" value={getPaymentReference(selectedOrder)} />
            <DetailLine label="Date" value={displayDate(selectedOrder)} />
            <DetailLine label="État de la commande" value={selectedOrder.status || 'Enregistrée'} />
            <DetailLine label="Paiement" value={paymentLabel(selectedOrder)} />
            {selectedOrder.cancellationReason && <DetailLine label="Motif d’annulation" value={selectedOrder.cancellationReason} />}
            <Text style={s.detailSectionTitle}>Articles</Text>
            {selectedOrder.sellerItems.map((item, index) => (
              <View key={`${selectedOrder.id}-detail-${item.p?.id || index}-${item.p?.selectedVariant?.key || index}`} style={s.detailItem}>
                <View style={s.detailItemCopy}>
                  <Text style={s.detailItemName}>{item.p?.name || 'Produit'}</Text>
                  {!!item.p?.selectedVariant?.label && <Text style={s.itemVariant}>{item.p.selectedVariant.label}</Text>}
                </View>
                <Text style={s.detailItemQty}>× {Number(item.q) || 1}</Text>
                <Text style={s.detailItemPrice}>{fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}</Text>
              </View>
            ))}
            <DetailLine label="Montant des produits" value={fcfa(selectedOrder.sellerAmount)} prominent />
            {sellerPaymentMessage(selectedOrder) && (
              <View style={s.paymentReceivedNotice}>
                <Ionicons name="shield-checkmark-outline" size={17} color={colors.forest} />
                <Text style={s.paymentReceivedText}>{sellerPaymentMessage(selectedOrder)}</Text>
              </View>
            )}
            {getSellerOrderActionLabel(selectedOrder.status) && (
              <Pressable
                style={s.orderProgressAction}
                onPress={() => {
                  void transitionSellerOrder(selectedOrder.id).then((result) => {
                    if (result) setSelectedOrder(null);
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel={getSellerOrderActionLabel(selectedOrder.status)}
              >
                <Ionicons name="arrow-forward-circle-outline" size={18} color={colors.white} />
                <Text style={s.sheetActionText}>{getSellerOrderActionLabel(selectedOrder.status)}</Text>
              </Pressable>
            )}
            {canSellerCancelOrder(selectedOrder.status) && (
              <Pressable
                style={s.orderCancelAction}
                onPress={() => {
                  setCancelOrder(selectedOrder);
                  setCancelReason('');
                  setCancelError('');
                  setSelectedOrder(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Annuler la commande ${getOrderReference(selectedOrder)}`}
              >
                <Ionicons name="close-circle-outline" size={18} color="#A13D3D" />
                <Text style={s.orderCancelActionText}>Annuler la commande</Text>
              </Pressable>
            )}
            {orderTone(selectedOrder.status) !== 'cancelled' && (
              <Pressable
                style={s.sheetAction}
                onPress={() => { const order = selectedOrder; setSelectedOrder(null); shareOrderReminder(order); }}
                accessibilityRole="button"
              >
                <Ionicons name="share-social-outline" size={18} color={colors.white} />
                <Text style={s.sheetActionText}>Préparer une relance</Text>
              </Pressable>
            )}
          </>
        )}
      </DetailSheet>
      <Modal visible={Boolean(cancelOrder)} transparent animationType="slide" onRequestClose={() => setCancelOrder(null)}>
        <View style={s.cancelOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setCancelOrder(null)}
            accessibilityRole="button"
            accessibilityLabel="Fermer l’annulation"
          />
          <View style={s.cancelSheet}>
            <View style={s.sheetHandle} />
            <View style={s.cancelHeader}>
              <View style={s.cancelIcon}><Ionicons name="close-circle-outline" size={22} color="#A13D3D" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.cancelTitle}>Annuler la commande</Text>
                <Text style={s.cancelSubtitle}>Commande {getOrderReference(cancelOrder)}</Text>
              </View>
            </View>
            <Text style={s.cancelPrompt}>Indiquez le motif. Le client le verra dans le suivi de sa commande.</Text>
            <TextInput
              value={cancelReason}
              onChangeText={(value) => { setCancelReason(value.slice(0, 500)); setCancelError(''); }}
              placeholder="Motif obligatoire"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={500}
              style={s.cancelInput}
              accessibilityLabel="Motif obligatoire de l’annulation"
            />
            <Text style={s.cancelHelper}>Après l’annulation, TEKO vérifiera le paiement encaissé et traitera le remboursement via la route de retrait configurée.</Text>
            {!!cancelError && <Text style={s.cancelError}>{cancelError}</Text>}
            <Pressable
              style={s.cancelConfirmAction}
              onPress={() => {
                if (!cancelReason.trim()) {
                  setCancelError('Saisissez le motif avant de confirmer l’annulation.');
                  return;
                }
                void cancelSellerOrder(cancelOrder.id, cancelReason).then((saved) => {
                  if (!saved) return;
                  setCancelOrder(null);
                  setCancelReason('');
                  setCancelError('');
                });
              }}
              accessibilityRole="button"
            >
              <Ionicons name="close-circle-outline" size={18} color={colors.white} />
              <Text style={s.cancelConfirmText}>Confirmer l’annulation</Text>
            </Pressable>
            <Pressable onPress={() => setCancelOrder(null)} style={s.sheetCloseButton} accessibilityRole="button">
              <Text style={s.sheetCloseText}>Garder la commande</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SellerPage>
  );
}

export function SellerWallet({ navigation }) {
  const { orders, sv } = useCart();
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const productIds = useMemo(() => new Set(shopProducts.map((product) => String(product.id))), [shopProducts]);
  const sellerOrders = useMemo(() => getSellerOrders(orders, productIds), [orders, productIds]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Tout');
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const normalizedQuery = query.trim().toLocaleLowerCase('fr');
  const paymentFilters = ['Tout', 'En attente', 'Remboursement en attente', 'Disponible', 'À vérifier', 'Non dû', 'Remboursé'];
  const transactionEntries = [...sellerOrders]
    .sort((a, b) => transactionTimestamp(b) - transactionTimestamp(a));
  const filteredTransactions = transactionEntries.filter((data) => {
    const paymentStatus = paymentHistoryStatus(data);
    const matchesFilter = filter === 'Tout' || paymentStatus.label === filter;
    if (!matchesFilter) return false;
    if (!normalizedQuery) return true;
     const values = [data.id, getTransactionReference(data), data.status, paymentLabel(data), ...data.sellerItems.map((item) => item.p?.name)];
    return values.some((value) => String(value || '').toLocaleLowerCase('fr').includes(normalizedQuery));
  });

  return (
    <SellerPage navigation={navigation} active="wallet" safeAreaEdges={['top', 'bottom']}>
      <View style={s.ordersToolbar}>
        <HistoryHeader
          navigation={navigation}
          title="Historique des transactions"
          query={query}
          onChangeQuery={setQuery}
          placeholder="Rechercher une transaction…"
          variant="orders"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.statusFilterRow}
          accessibilityLabel="Filtres de statut des paiements"
        >
          {paymentFilters.map((status) => {
            const selected = filter === status;
            return (
              <Pressable
                key={status}
                onPress={() => setFilter(status)}
                style={[s.statusFilter, selected && s.statusFilterSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[s.statusFilterText, selected && s.statusFilterTextSelected]}>{status}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <SellerSectionTitle>{filteredTransactions.length} paiement{filteredTransactions.length === 1 ? '' : 's'}</SellerSectionTitle>
      {filteredTransactions.length ? filteredTransactions.map((data) => {
        const paymentStatus = paymentHistoryStatus(data);
        return (
          <HistoryCard
            key={`payment-${data.id}`}
            icon={isVerifiedPayment(data) ? 'card-outline' : 'time-outline'}
            title={`Paiement · ${getTransactionReference(data)}`}
            subtitle={`${displayDate(data)} · ${paymentLabel(data)}`}
            status={paymentStatus.label}
            tone={paymentStatus.tone}
            amount={sellerNetAmount(data)}
            reference={getTransactionReference(data)}
            onDetails={() => setSelectedTransaction(data)}
          />
        );
      }) : <EmptyState
        title={normalizedQuery ? 'Aucune transaction trouvée' : filter !== 'Tout' ? `Aucun paiement ${filter.toLocaleLowerCase('fr')}` : 'Aucune transaction'}
        detail={normalizedQuery
          ? 'Essayez une autre référence ou un autre terme.'
          : filter !== 'Tout'
            ? 'Aucun paiement ne correspond à ce statut pour le moment.'
            : 'Les paiements liés à vos commandes apparaîtront ici.'}
      />}
      <DetailSheet
        visible={Boolean(selectedTransaction)}
        title="Détails de la transaction"
        icon="card-outline"
        onClose={() => setSelectedTransaction(null)}
      >
        {selectedTransaction && (
          <>
            <DetailLine label="Opération" value="Paiement lié à une commande" />
            <DetailLine label="Référence" value={getTransactionReference(selectedTransaction)} />
            <DetailLine label="Référence de paiement" value={getPaymentReference(selectedTransaction)} />
            <DetailLine label="Date" value={displayDate(selectedTransaction)} />
            <DetailLine label="Moyen de paiement" value={paymentMethodName(selectedTransaction)} />
            <DetailLine label="Statut" value={paymentLabel(selectedTransaction)} />
            <DetailLine label="Montant vendeur" value={fcfa(sellerNetAmount(selectedTransaction))} prominent />
          </>
        )}
      </DetailSheet>
    </SellerPage>
  );
}

const toolLinks = [
  ['Commandes', 'receipt-outline', 'SellerTransactions'],
  ['Historique des transactions', 'wallet-outline', 'SellerWallet'],
  ['Localisations', 'location-outline', 'SellerLocations'],
  ['Produits', 'cube-outline', 'SellerProducts'],
  ['Codes de réduction', 'pricetag-outline', 'SellerCodes'],
  ['Inviter des amis', 'person-add-outline', 'ReferralWallet'],
  ['Statistiques', 'stats-chart-outline', 'SellerAnalytics'],
  ['Publicités', 'megaphone-outline', 'SellerAds'],
  ['Avis clients', 'star-outline', 'SellerReviews'],
  ['Certification', 'ribbon-outline', 'Certification'],
  ['Vérification d’identité', 'shield-checkmark-outline', 'SellerKyc'],
  ['Paramètres', 'settings-outline', 'Settings'],
  ['Informations personnelles', 'person-outline', 'SellerPersonalInfo'],
  ['Retour à la marketplace', 'storefront-outline', 'Client'],
];

function toolAccent(route) {
  const accents = {
    SellerTransactions: { color: '#477A86', background: '#E2EEF0' },
    SellerWallet: { color: '#B9622C', background: '#FBE8D9' },
    SellerLocations: { color: '#477A86', background: '#E2EEF0' },
    SellerProducts: { color: '#B9622C', background: '#FBE8D9' },
    SellerCodes: { color: '#B9622C', background: '#FBE8D9' },
    Invite: { color: '#716194', background: '#EEE9F5' },
    SellerAnalytics: { color: '#477A86', background: '#E2EEF0' },
    SellerAds: { color: '#B9622C', background: '#FBE8D9' },
    SellerReviews: { color: '#B9622C', background: '#FBE8D9' },
    Certification: { color: '#477A86', background: '#E2EEF0' },
    SellerKyc: { color: '#716194', background: '#EEE9F5' },
    Settings: { color: '#477A86', background: '#E2EEF0' },
    SellerPersonalInfo: { color: '#716194', background: '#EEE9F5' },
    Client: { color: '#B9622C', background: '#FBE8D9' },
  };
  return accents[route] || { color: colors.forest, background: colors.softGreen };
}

export function SellerTools({ navigation }) {
  return (
    <SellerPage navigation={navigation} active="more">
      <View style={s.pageHeader}>
        <Text style={s.eyebrow}>GESTION DE LA BOUTIQUE</Text>
        <Text style={s.pageTitle}>Menu vendeur</Text>
        <Text style={s.pageSubtitle}>Tous les outils de votre espace vendeur au même endroit.</Text>
      </View>
      <View style={s.toolsGrid}>
        {toolLinks.map(([label, icon, route]) => (
          <Pressable
            key={route}
            style={s.toolTile}
            onPress={() => route === 'Client'
              ? navigation.reset({ index: 0, routes: [{ name: 'Client' }] })
              : navigation.navigate(route)}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <View style={[s.toolIcon, { backgroundColor: toolAccent(route).background }]}><Ionicons name={icon} size={22} color={toolAccent(route).color} /></View>
            <Text style={s.toolLabel}>{label}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  historyHero: { gap: 15, padding: 16, borderRadius: 21, backgroundColor: colors.forest },
  historyHeroTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  historyHeroCopy: { flex: 1, minWidth: 0 },
  historyEyebrow: { color: '#B8D8C4', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  historyTitle: { color: colors.white, fontSize: 19, fontWeight: '900', marginTop: 2, textAlign: 'center' },
  historySearch: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: '#527262', backgroundColor: '#294B3D' },
  historySearchInput: { flex: 1, minWidth: 0, color: colors.white, fontSize: 13, paddingVertical: 10 },
  ordersHero: { gap: 8, padding: 0, borderRadius: 0, backgroundColor: 'transparent' },
  ordersHeaderTop: { minHeight: 38, gap: 8 },
  ordersDivider: { height: 1, backgroundColor: colors.line },
  ordersTitle: { color: colors.forest, fontSize: 21, marginTop: 0 },
  transactionHeaderTitle: { flexShrink: 1, minWidth: 0, fontSize: 20 },
  ordersSearch: { borderRadius: 24, borderColor: colors.line, backgroundColor: colors.white },
  ordersSearchInput: { color: colors.black },
  ordersToolbar: { gap: 6 },
  statusFilterRow: { alignItems: 'center', gap: 12, paddingVertical: 3, paddingRight: 8 },
  statusFilter: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 18 },
  statusFilterSelected: { backgroundColor: colors.softGreen },
  statusFilterText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  statusFilterTextSelected: { color: colors.forest },
  historyCard: { overflow: 'hidden', borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, elevation: 1, shadowColor: colors.forest, shadowOpacity: 0.06, shadowRadius: 7, shadowOffset: { width: 0, height: 3 } },
  historyCardMain: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 11 },
  historyCardIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  historyCardCopy: { flex: 1, minWidth: 0, gap: 4 },
  historyCardTitle: { color: colors.black, fontSize: 14, fontWeight: '900' },
  historyCardSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  historyAmount: { maxWidth: '38%', color: colors.forest, fontSize: 13, fontWeight: '900', textAlign: 'right' },
  historyAmountNegative: { color: '#C83C46' },
  historyStatus: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 10 },
  historyStatusSuccess: { backgroundColor: '#E8F6EE' },
  historyStatusError: { backgroundColor: '#FCEBED' },
  historyStatusPending: { backgroundColor: '#FFF5DA' },
  historyStatusText: { fontSize: 10, fontWeight: '800' },
  historyStatusTextSuccess: { color: '#16844A' },
  historyStatusTextError: { color: '#B33D43' },
  historyStatusTextPending: { color: '#8A6916' },
  historyDivider: { height: 1, marginHorizontal: 13, backgroundColor: colors.line },
  historyCardFooter: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 7 },
  historyReference: { flex: 1, color: colors.muted, fontSize: 10 },
  historyReferenceValue: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  detailsButton: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, borderRadius: 18, backgroundColor: colors.softGreen },
  detailsButtonText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  sheetLayer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(14,27,21,0.48)' },
  detailSheet: { width: '100%', maxHeight: '78%', minHeight: 300, paddingHorizontal: 18, paddingTop: 9, paddingBottom: 22, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white },
  sheetHandle: { alignSelf: 'center', width: 42, height: 5, marginBottom: 14, borderRadius: 3, backgroundColor: '#D8DED9' },
  detailSheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.line },
  detailSheetIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.forest },
  detailSheetTitle: { flex: 1, color: colors.forest, fontSize: 17, fontWeight: '900' },
  sheetCloseIcon: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.softGreen },
  detailSheetScroll: { flexGrow: 0, maxHeight: 420 },
  detailSheetContent: { gap: 10, paddingTop: 13, paddingBottom: 12 },
  detailLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, paddingVertical: 4 },
  detailLineProminent: { marginTop: 3, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  detailLabel: { flex: 1, color: colors.muted, fontSize: 12 },
  detailLabelProminent: { color: colors.forest, fontWeight: '800' },
  detailValue: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  detailValueProminent: { fontSize: 14, fontWeight: '900' },
  detailSectionTitle: { marginTop: 5, color: colors.forest, fontSize: 13, fontWeight: '900' },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line },
  detailItemCopy: { flex: 1, minWidth: 0, gap: 3 },
  detailItemName: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  detailItemQty: { color: colors.muted, fontSize: 11 },
  detailItemPrice: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  detailNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 13, backgroundColor: colors.softGreen },
  detailNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  sheetAction: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4, borderRadius: 13, backgroundColor: colors.forest },
  sheetActionText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  orderProgressAction: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4, borderRadius: 13, backgroundColor: colors.forest },
  orderCancelAction: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 3, borderRadius: 13, backgroundColor: '#FFF1F1', borderWidth: 1, borderColor: '#F3D4D4' },
  orderCancelActionText: { color: '#A13D3D', fontSize: 12, fontWeight: '900' },
  cancelOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(14,27,21,0.48)' },
  cancelSheet: { gap: 11, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 26, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white },
  cancelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cancelIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#FFF1F1' },
  cancelTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  cancelSubtitle: { color: colors.muted, fontSize: 11, marginTop: 2 },
  cancelPrompt: { color: colors.forest, fontSize: 12, lineHeight: 17, fontWeight: '700' },
  cancelInput: { minHeight: 90, maxHeight: 150, padding: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, color: colors.forest, fontSize: 13, textAlignVertical: 'top' },
  cancelHelper: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  cancelError: { color: '#A13D3D', fontSize: 11, fontWeight: '800' },
  cancelConfirmAction: { minHeight: 47, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: '#A13D3D' },
  cancelConfirmText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  sheetCloseButton: { minHeight: 45, alignItems: 'center', justifyContent: 'center', marginTop: 8, borderRadius: 14, backgroundColor: colors.softGreen },
  sheetCloseText: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  pageHeader: { gap: 4, paddingTop: 4 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  pageTitle: { color: colors.forest, fontSize: 24, fontWeight: '900' },
  pageSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  searchBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, color: colors.black, fontSize: 13, paddingVertical: 9 },
  orderCard: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 9 },
  orderHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderId: { color: colors.forest, fontSize: 15, fontWeight: '900', marginTop: 2 },
  orderDate: { color: colors.muted, fontSize: 12 },
  badge: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  badgePending: { backgroundColor: '#FFF4D8' },
  badgeDelivered: { backgroundColor: '#E7F4E5' },
  badgeCancelled: { backgroundColor: '#FCE8E8' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemCopy: { flex: 1, minWidth: 0, gap: 3 },
  itemName: { color: colors.forest, fontSize: 12, fontWeight: '600' },
  itemVariant: { color: colors.muted, fontSize: 10 },
  itemQty: { color: colors.muted, fontSize: 12 },
  itemAmount: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  orderTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: colors.line, paddingTop: 9 },
  orderTotalLabel: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  orderTotalValue: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  paymentReceivedNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 12, backgroundColor: colors.softGreen },
  paymentReceivedText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  remindButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.softGreen },
  remindText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  shareGroup: { gap: 4 },
  shareHint: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  empty: { alignItems: 'center', gap: 8, backgroundColor: colors.white, padding: 20, borderRadius: 18, borderWidth: 1, borderColor: colors.line },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  emptyTitle: { color: colors.forest, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  transactionCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  transactionIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  transactionCopy: { flex: 1, minWidth: 0, gap: 3 },
  transactionTitle: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  transactionMeta: { color: colors.muted, fontSize: 9, lineHeight: 13 },
  transactionAmount: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  inlineTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolsGrid: { gap: 8 },
  toolTile: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  toolIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  toolLabel: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700' },
});
