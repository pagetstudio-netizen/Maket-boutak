import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Modal,
  Pressable,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { getSellerWalletSummary, hasBuyerConfirmedReceipt, isVerifiedPayment, paymentLabel, sellerNetAmount, withdrawalLabel } from '../sellerLedger.mjs';
import { Btn, confirmAction, EmptyStateIllustration, SelectField } from '../ui';
import { SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';

const statusFilters = ['Toutes', 'En cours', 'Livrées', 'Annulées'];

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
  const value = String(status || '').toLocaleLowerCase('fr');
  if (value.includes('livr')) return 'delivered';
  if (value.includes('annul')) return 'cancelled';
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
  if (String(order?.status || '').toLowerCase().includes('annul')) return { label: 'À vérifier', tone: 'cancelled' };
  if (!isVerifiedPayment(order)) return { label: 'Non vérifié', tone: 'cancelled' };
  return hasBuyerConfirmedReceipt(order)
    ? { label: 'Disponible', tone: 'delivered' }
    : { label: 'En attente', tone: 'pending' };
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

function HistoryHeader({ navigation, title, query, onChangeQuery, placeholder }) {
  return (
    <View style={s.historyHero}>
      <View style={s.historyHeroTop}>
        <Pressable
          onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Vendeur')}
          style={s.historyBack}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="arrow-back" size={23} color={colors.white} />
        </Pressable>
        <View style={s.historyHeroCopy}>
          <Text style={s.historyEyebrow}>ESPACE VENDEUR</Text>
          <Text style={s.historyTitle}>{title}</Text>
        </View>
      </View>
      <View style={s.historySearch}>
        <Ionicons name="search-outline" size={20} color="#D9E6DD" />
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          placeholder={placeholder}
          placeholderTextColor="#D9E6DD"
          style={s.historySearchInput}
          autoCapitalize="characters"
          returnKeyType="search"
        />
        {!!query && (
          <Pressable onPress={() => onChangeQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
            <Ionicons name="close-circle" size={19} color="#D9E6DD" />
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
    .map((item) => `• ${item.p?.name || 'Produit'} × ${Number(item.q) || 1} — ${fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}`)
    .join('\n');
  return [
    `Bonjour, un message au sujet de votre commande TEKO ${order.id}.`,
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
  const toneStyle = tone === 'delivered' ? s.badgeDelivered
    : tone === 'cancelled' ? s.badgeCancelled : s.badgePending;
  return (
    <View style={s.orderCard}>
      <View style={s.orderHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>COMMANDE</Text>
          <Text style={s.orderId}>{order.id}</Text>
        </View>
        <View style={[s.badge, toneStyle]}>
          <Text style={s.badgeText}>{order.status || 'Enregistrée'}</Text>
        </View>
      </View>
      <Text style={s.orderDate}>{displayDate(order)}</Text>
      {order.sellerItems.map((item, index) => (
        <View key={`${order.id}-${item.p?.id || index}`} style={s.itemRow}>
          <Text numberOfLines={1} style={s.itemName}>{item.p?.name || 'Produit'}</Text>
          <Text style={s.itemQty}>× {Number(item.q) || 1}</Text>
          <Text style={s.itemAmount}>{fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}</Text>
        </View>
      ))}
      <View style={s.orderTotal}>
        <Text style={s.orderTotalLabel}>Montant des produits</Text>
        <Text style={s.orderTotalValue}>{fcfa(order.sellerAmount)}</Text>
      </View>
      <Text style={s.notPayment}>Commande enregistrée · paiement réel non vérifié</Text>
      {onRemind && (
        <View style={s.shareGroup}>
          <Pressable
            style={s.remindButton}
            onPress={onRemind}
            accessibilityRole="button"
            accessibilityLabel={`Relancer le client pour la commande ${order.id} via WhatsApp ou une autre application`}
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
  const { orders, sv, showActionFeedback } = useCart();
  const [filter, setFilter] = useState('Toutes');
  const [query, setQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const shareInProgress = useRef(false);
  const lastShareStartedAt = useRef(0);
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const productIds = useMemo(() => new Set(shopProducts.map((product) => String(product.id))), [shopProducts]);
  const sellerOrders = useMemo(() => getSellerOrders(orders, productIds), [orders, productIds]);
  const filtered = sellerOrders.filter((order) => {
    const tone = orderTone(order.status);
    const matchesFilter = filter === 'Toutes'
      || (filter === 'En cours' && tone === 'pending')
      || (filter === 'Livrées' && tone === 'delivered')
      || (filter === 'Annulées' && tone === 'cancelled');
    const search = query.trim().toLocaleLowerCase('fr');
    const matchesQuery = !search
      || String(order.id || '').toLocaleLowerCase('fr').includes(search)
      || String(order.status || '').toLocaleLowerCase('fr').includes(search)
      || order.sellerItems.some((item) => String(item.p?.name || '').toLocaleLowerCase('fr').includes(search));
    return matchesFilter && matchesQuery;
  });
  const shareOrderReminder = async (order) => {
    if (shareInProgress.current || Date.now() - lastShareStartedAt.current < 1000) return;
    shareInProgress.current = true;
    lastShareStartedAt.current = Date.now();
    const title = `Commande TEKO ${order.id}`;
    const message = orderReminderMessage(order, sv.shop?.name);
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({ title, text: message });
          showActionFeedback('Relance prête', `Le message de la commande ${order.id} a été partagé.`, 'share-social-outline');
        } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message);
          showActionFeedback('Message copié', `La relance de la commande ${order.id} est prête à être envoyée.`, 'copy-outline');
        } else if (typeof window !== 'undefined') {
          window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
          showActionFeedback('WhatsApp ouvert', `La relance de la commande ${order.id} est prête.`, 'logo-whatsapp');
        } else {
          throw new Error('Le partage est indisponible sur cet appareil.');
        }
      } else {
        const result = await Share.share({ title, message });
        if (result.action === Share.sharedAction) showActionFeedback('Relance partagée', `Le message de la commande ${order.id} a été partagé.`, 'share-social-outline');
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      showActionFeedback('Partage indisponible', 'Le menu de partage n’a pas pu être ouvert. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      shareInProgress.current = false;
    }
  };

  return (
    <SellerPage navigation={navigation} active="transactions">
      <HistoryHeader
        navigation={navigation}
        title="Historique des commandes"
        query={query}
        onChangeQuery={setQuery}
        placeholder="Rechercher par référence…"
      />
      <SelectField
        label="Filtrer les commandes"
        value={filter}
        options={statusFilters}
        onChange={setFilter}
      />
      <SellerSectionTitle>{filtered.length} commande{filtered.length === 1 ? '' : 's'}</SellerSectionTitle>
      {filtered.length
        ? filtered.map((order) => (
          <HistoryCard
            key={order.id}
            icon="receipt-outline"
            title={`Commande ${order.id}`}
            subtitle={`${order.sellerItems[0]?.p?.name || `${order.sellerItems.length} produit(s)`} · ${displayDate(order)}`}
            status={order.status || 'Enregistrée'}
            tone={orderTone(order.status)}
            amount={order.sellerAmount}
            reference={order.id}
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
            <DetailLine label="Référence" value={selectedOrder.id} />
            <DetailLine label="Date" value={displayDate(selectedOrder)} />
            <DetailLine label="État de la commande" value={selectedOrder.status || 'Enregistrée'} />
            <DetailLine label="Paiement" value={paymentLabel(selectedOrder)} />
            <Text style={s.detailSectionTitle}>Articles</Text>
            {selectedOrder.sellerItems.map((item, index) => (
              <View key={`${selectedOrder.id}-detail-${item.p?.id || index}`} style={s.detailItem}>
                <Text style={s.detailItemName}>{item.p?.name || 'Produit'}</Text>
                <Text style={s.detailItemQty}>× {Number(item.q) || 1}</Text>
                <Text style={s.detailItemPrice}>{fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}</Text>
              </View>
            ))}
            <DetailLine label="Montant des produits" value={fcfa(selectedOrder.sellerAmount)} prominent />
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
    </SellerPage>
  );
}

export function SellerWallet({ navigation }) {
  const { orders, sv, user, addWithdrawal } = useCart();
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const productIds = useMemo(() => new Set(shopProducts.map((product) => String(product.id))), [shopProducts]);
  const sellerOrders = useMemo(() => getSellerOrders(orders, productIds), [orders, productIds]);
  const withdrawals = getShopRecords(sv.withdrawals, sv.shop?.id, shopCount);
  const summary = getSellerWalletSummary(sellerOrders, withdrawals);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const normalizedQuery = query.trim().toLocaleLowerCase('fr');
  const transactionEntries = [
    ...sellerOrders.map((order) => ({ type: 'payment', data: order })),
    ...withdrawals.map((withdrawal) => ({ type: 'withdrawal', data: withdrawal })),
  ].sort((a, b) => transactionTimestamp(b.data) - transactionTimestamp(a.data));
  const filteredTransactions = transactionEntries.filter(({ type, data }) => {
    if (!normalizedQuery) return true;
    const values = type === 'payment'
      ? [data.id, data.status, paymentLabel(data), ...data.sellerItems.map((item) => item.p?.name)]
      : [data.id, data.phone, data.status, withdrawalLabel(data.status)];
    return values.some((value) => String(value || '').toLocaleLowerCase('fr').includes(normalizedQuery));
  });
  const requestWithdrawal = () => {
    if (summary.available <= 0) return;
    if (!user?.phone) {
      setMessage('Ajoutez votre numéro dans Informations personnelles avant de demander un retrait.');
      navigation.navigate('SellerPersonalInfo');
      return;
    }
    confirmAction({
      title: 'Confirmer la demande de retrait ?',
      message: `${fcfa(summary.available)} seront réservés en attente de traitement pour le numéro ${user.phone}. Aucun transfert ne sera exécuté dans cette version.`,
      confirmLabel: 'Envoyer la demande',
      icon: 'wallet-outline',
      onConfirm: () => {
        addWithdrawal({ amount: summary.available, phone: user.phone });
        setMessage('Demande enregistrée localement. Aucun transfert réel n’a été effectué.');
      },
    });
  };

  return (
    <SellerPage navigation={navigation} active="wallet">
      <HistoryHeader
        navigation={navigation}
        title="Historique des transactions"
        query={query}
        onChangeQuery={setQuery}
        placeholder="Rechercher une transaction…"
      />
      <View style={s.walletHero}>
        <View style={s.walletIcon}><Ionicons name="wallet-outline" size={25} color={colors.green} /></View>
        <Text style={s.walletLabel}>Disponible pour retrait</Text>
        <Text style={s.walletUnavailable}>{fcfa(summary.available)}</Text>
        <Text style={s.walletHeroHint}>Uniquement après paiement vérifié et confirmation de réception.</Text>
      </View>
      <View style={s.walletCards}>
        <View style={s.walletCard}>
          <Text style={s.cardLabel}>Paiements vérifiés</Text>
          <Text style={s.cardAmount}>{fcfa(summary.paid)}</Text>
          <Text style={s.cardFoot}>{summary.paidCount} commande{summary.paidCount === 1 ? '' : 's'}</Text>
        </View>
        <View style={s.walletCard}>
          <Text style={s.cardLabel}>En attente du client</Text>
          <Text style={s.cardAmount}>{fcfa(summary.pending)}</Text>
          <Text style={s.cardFoot}>{summary.pendingCount} paiement{summary.pendingCount === 1 ? '' : 's'} payé{summary.pendingCount === 1 ? '' : 's'}</Text>
        </View>
        <View style={s.walletCard}>
          <Text style={s.cardLabel}>Demandes en cours</Text>
          <Text style={s.cardAmount}>{fcfa(summary.reserved)}</Text>
          <Text style={s.cardFoot}>Montant réservé</Text>
        </View>
        <View style={s.walletCard}>
          <Text style={s.cardLabel}>Déjà retiré</Text>
          <Text style={s.cardAmount}>{fcfa(summary.withdrawn)}</Text>
          <Text style={s.cardFoot}>{summary.withdrawalCount} opération{summary.withdrawalCount === 1 ? '' : 's'} enregistrée{summary.withdrawalCount === 1 ? '' : 's'}</Text>
        </View>
      </View>
      <SellerNotice title="Paiements réels non connectés" tone="warning">
        Une commande seule ne prouve pas qu’un paiement a été reçu. Les fonds restent en attente jusqu’à la confirmation explicite du client; aucun rappel ne libère l’argent automatiquement.
      </SellerNotice>
      <Pressable disabled={summary.available <= 0} onPress={requestWithdrawal} style={[s.withdrawButton, summary.available <= 0 && s.withdrawDisabled]} accessibilityRole="button">
        <Ionicons name="arrow-up-circle-outline" size={20} color={summary.available > 0 ? colors.green : colors.muted} />
        <Text style={[s.withdrawText, summary.available <= 0 && { color: colors.muted }]}>Demander un retrait</Text>
        <Ionicons name="chevron-forward" size={18} color={summary.available > 0 ? colors.green : colors.muted} />
      </Pressable>
      {!!message && <Text style={s.exportMessage} accessibilityLiveRegion="polite">{message}</Text>}

      <SellerSectionTitle>{filteredTransactions.length} opération{filteredTransactions.length === 1 ? '' : 's'}</SellerSectionTitle>
      {filteredTransactions.length ? filteredTransactions.map(({ type, data }) => {
        if (type === 'payment') {
          const paymentStatus = paymentHistoryStatus(data);
          return (
            <HistoryCard
              key={`payment-${data.id}`}
              icon={isVerifiedPayment(data) ? 'card-outline' : 'time-outline'}
              title={`Paiement · ${data.id}`}
              subtitle={`${displayDate(data)} · ${paymentLabel(data)}`}
              status={paymentStatus.label}
              tone={paymentStatus.tone}
              amount={sellerNetAmount(data)}
              reference={data.id}
              onDetails={() => setSelectedTransaction({ type: 'payment', data })}
            />
          );
        }
        const withdrawalTone = ['paid', 'completed'].includes(String(data.status || '').toLowerCase())
          ? 'delivered'
          : String(data.status || '').toLowerCase() === 'rejected' ? 'cancelled' : 'pending';
        return (
          <HistoryCard
            key={`withdrawal-${data.id}`}
            icon="arrow-up-outline"
            title="Retrait vendeur"
            subtitle={`${displayDate(data)} · ${withdrawalLabel(data.status)}`}
            status={withdrawalLabel(data.status)}
            tone={withdrawalTone}
            amount={data.amount}
            reference={data.id}
            negative
            onDetails={() => setSelectedTransaction({ type: 'withdrawal', data })}
          />
        );
      }) : <EmptyState
        title={normalizedQuery ? 'Aucune transaction trouvée' : 'Aucune transaction'}
        detail={normalizedQuery ? 'Essayez une autre référence ou un autre terme.' : 'Les paiements et les retraits apparaîtront ici.'}
      />}
      <Btn t="Rapport mensuel" icon="document-text-outline" onPress={() => navigation.navigate('SellerReports')} />
      <DetailSheet
        visible={Boolean(selectedTransaction)}
        title={selectedTransaction?.type === 'payment' ? 'Détails de la transaction' : 'Détails du retrait'}
        icon={selectedTransaction?.type === 'payment' ? 'card-outline' : 'arrow-up-outline'}
        onClose={() => setSelectedTransaction(null)}
      >
        {selectedTransaction?.type === 'payment' && (
          <>
            <DetailLine label="Opération" value="Paiement lié à une commande" />
            <DetailLine label="Référence" value={selectedTransaction.data.id} />
            <DetailLine label="Date" value={displayDate(selectedTransaction.data)} />
            <DetailLine label="Moyen de paiement" value={paymentMethodName(selectedTransaction.data)} />
            <DetailLine label="Statut" value={paymentLabel(selectedTransaction.data)} />
            <DetailLine label="Montant vendeur" value={fcfa(sellerNetAmount(selectedTransaction.data))} prominent />
            <View style={s.detailNotice}>
              <Ionicons name="information-circle-outline" size={18} color={colors.forest} />
              <Text style={s.detailNoticeText}>Le montant reste indisponible tant que le paiement n’est pas vérifié et que le client n’a pas confirmé la réception.</Text>
            </View>
          </>
        )}
        {selectedTransaction?.type === 'withdrawal' && (
          <>
            <DetailLine label="Opération" value="Retrait vendeur" />
            <DetailLine label="Référence" value={selectedTransaction.data.id} />
            <DetailLine label="Date" value={displayDate(selectedTransaction.data)} />
            <DetailLine label="Numéro de retrait" value={selectedTransaction.data.phone} />
            <DetailLine label="Statut" value={withdrawalLabel(selectedTransaction.data.status)} />
            <DetailLine label="Montant demandé" value={fcfa(Number(selectedTransaction.data.amount) || 0)} prominent />
            <View style={s.detailNotice}>
              <Ionicons name="information-circle-outline" size={18} color={colors.forest} />
              <Text style={s.detailNoticeText}>Cette demande est enregistrée dans l’application; aucun transfert réel n’est effectué dans cette version.</Text>
            </View>
          </>
        )}
      </DetailSheet>
    </SellerPage>
  );
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function orderMonth(order) {
  if (order.createdAt) {
    const parsed = new Date(order.createdAt);
    if (!Number.isNaN(parsed.getTime())) return monthKey(parsed);
  }
  const match = String(order.date || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return match ? `${match[3]}-${String(match[2]).padStart(2, '0')}` : '';
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function makeCsv(orders, label) {
  const rows = [
    ['Rapport des commandes TEKO', label],
    ['Information', 'Paiements réels non connectés : ce fichier ne constitue pas un relevé de revenus encaissés.'],
    ['Date', 'Commande', 'Produit', 'Quantité', 'Prix unitaire FCFA', 'Montant produits FCFA', 'État commande', 'Paiement réel'],
  ];
  orders.forEach((order) => order.sellerItems.forEach((item) => {
    const quantity = Number(item.q) || 1;
    const price = Number(item.p?.price) || 0;
    rows.push([
      displayDate(order),
      order.id,
      item.p?.name || 'Produit',
      quantity,
      price,
      price * quantity,
      order.status || 'Enregistrée',
      'Non connecté',
    ]);
  }));
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
}

export function SellerReports({ navigation }) {
  const { orders, sv, showActionFeedback } = useCart();
  const [selectedMonth, setSelectedMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const productIds = useMemo(() => new Set(shopProducts.map((product) => String(product.id))), [shopProducts]);
  const allSellerOrders = useMemo(() => getSellerOrders(orders, productIds), [orders, productIds]);
  const key = monthKey(selectedMonth);
  const reportOrders = allSellerOrders.filter((order) => orderMonth(order) === key);
  const total = reportOrders.reduce((sum, order) => sum + order.sellerAmount, 0);
  const label = selectedMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  const moveMonth = (offset) => {
    setSelectedMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
    setMessage('');
  };

  const exportReport = async () => {
    if (!reportOrders.length || exporting) return;
    setExporting(true);
    setMessage('');
    try {
      const csv = makeCsv(reportOrders, label);
      const fileName = `teko-rapport-commandes-${key}.csv`;
      if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const uri = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = uri;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(uri), 1000);
      } else {
        const directory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
        if (!directory) throw new Error('Aucun dossier temporaire n’est disponible.');
        const uri = `${directory}${fileName}`;
        await FileSystem.writeAsStringAsync(uri, csv, { encoding: FileSystem.EncodingType.UTF8 });
        if (!(await Sharing.isAvailableAsync())) throw new Error('Le partage de fichiers est indisponible sur cet appareil.');
        await Sharing.shareAsync(uri, { mimeType: 'text/csv', dialogTitle: `Rapport TEKO — ${label}` });
      }
      setMessage(`Rapport des commandes exporté pour ${label}.`);
      showActionFeedback('Rapport exporté', `Le rapport des commandes pour ${label} a été préparé.`, 'document-text-outline');
    } catch (error) {
      setMessage(error?.message || 'Le rapport n’a pas pu être exporté. Réessayez.');
      showActionFeedback('Export impossible', error?.message || 'Le rapport n’a pas pu être exporté. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SellerPage
      navigation={navigation}
      active="more"
      pageBackground={colors.canvas}
      footer={(
        <Pressable
          style={[s.reportFooterAction, (!reportOrders.length || exporting) && s.reportFooterActionDisabled]}
          onPress={exportReport}
          disabled={!reportOrders.length || exporting}
          accessibilityRole="button"
          accessibilityLabel="Télécharger le rapport mensuel CSV"
        >
          <Text style={s.reportFooterLabel}>{exporting ? 'Préparation…' : 'Télécharger le rapport CSV'}</Text>
          <View style={s.reportFooterIcon}>
            <Ionicons name="download-outline" size={23} color={colors.forest} />
          </View>
        </Pressable>
      )}
    >
      <View style={s.reportTopBar}>
        <Pressable
          style={s.reportBackButton}
          onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Vendeur')}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="arrow-back" size={21} color={colors.forest} />
        </Pressable>
        <View style={s.reportHeaderCopy}>
          <Text style={s.reportHeaderTitle}>Rapport mensuel</Text>
          <Text style={s.reportHeaderSubtitle}>Activité de la boutique</Text>
        </View>
        <View style={s.reportCalendarIcon}>
          <Ionicons name="calendar-outline" size={21} color={colors.forest} />
        </View>
      </View>
      <Text style={s.pageSubtitle}>Export des commandes enregistrées pour ce mois.</Text>
      <SellerNotice title="À propos du rapport" tone="warning">
        Ce rapport récapitule les commandes enregistrées. Il ne confirme pas l’encaissement des paiements.
      </SellerNotice>
      <View style={s.reportTabs}>
        <Pressable onPress={() => moveMonth(-1)} style={s.reportTab} accessibilityRole="button" accessibilityLabel="Mois précédent">
          <Text style={s.reportTabText}>Précédent</Text>
        </Pressable>
        <View style={[s.reportTab, s.reportTabActive]}>
          <Text style={s.reportTabActiveText} numberOfLines={1}>{label}</Text>
          <Text style={s.reportTabCount}>{reportOrders.length} commande{reportOrders.length === 1 ? '' : 's'}</Text>
        </View>
        <Pressable onPress={() => moveMonth(1)} style={s.reportTab} accessibilityRole="button" accessibilityLabel="Mois suivant">
          <Text style={s.reportTabText}>Suivant</Text>
        </Pressable>
      </View>
      <View style={s.reportTotal}>
        <Text style={s.cardLabel}>Montant des produits commandés</Text>
        <Text style={s.reportAmount}>{fcfa(total)}</Text>
        <Text style={s.cardFoot}>Montant de commande, non encaissé</Text>
      </View>
      {reportOrders.length
        ? reportOrders.map((order) => <OrderRow key={order.id} order={order} />)
        : <View style={s.reportEmpty}>
          <EmptyStateIllustration variant="default" width={136} height={100} />
          <Text style={s.reportEmptyTitle}>Aucune commande ce mois-ci</Text>
          <Text style={s.reportEmptyText}>Le rapport sera disponible après l’enregistrement de commandes contenant vos produits.</Text>
        </View>}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.exportMessage}>{message}</Text>}
    </SellerPage>
  );
}

const toolLinks = [
  ['Commandes', 'receipt-outline', 'SellerTransactions'],
  ['Transactions et retraits', 'wallet-outline', 'SellerWallet'],
  ['Localisations de la boutique', 'location-outline', 'SellerLocations'],
  ['Compléter ma boutique', 'options-outline', 'SellerShopDetails'],
  ['Produits', 'cube-outline', 'SellerProducts'],
  ['Stockage et médias', 'images-outline', 'SellerStorage'],
  ['Codes de réduction', 'pricetag-outline', 'SellerCodes'],
  ['Inviter des amis', 'person-add-outline', 'Invite'],
  ['Rapport mensuel', 'document-text-outline', 'SellerReports'],
  ['Publicités', 'megaphone-outline', 'SellerAds'],
  ['Avis clients', 'star-outline', 'SellerReviews'],
  ['Certification', 'ribbon-outline', 'Certification'],
  ['Vérification d’identité', 'shield-checkmark-outline', 'SellerKyc'],
  ['Paramètres', 'settings-outline', 'Settings'],
  ['Informations personnelles', 'person-outline', 'SellerPersonalInfo'],
  ['Retour à la marketplace', 'storefront-outline', 'Client'],
];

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
            <View style={s.toolIcon}><Ionicons name={icon} size={22} color={colors.forest} /></View>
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
  historyBack: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#294B3D' },
  historyHeroCopy: { flex: 1, minWidth: 0 },
  historyEyebrow: { color: '#B8D8C4', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  historyTitle: { color: colors.white, fontSize: 19, fontWeight: '900', marginTop: 2 },
  historySearch: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: '#527262', backgroundColor: '#294B3D' },
  historySearchInput: { flex: 1, minWidth: 0, color: colors.white, fontSize: 13, paddingVertical: 10 },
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
  detailItemName: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  detailItemQty: { color: colors.muted, fontSize: 11 },
  detailItemPrice: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  detailNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 13, backgroundColor: colors.softGreen },
  detailNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  sheetAction: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4, borderRadius: 13, backgroundColor: colors.forest },
  sheetActionText: { color: colors.white, fontSize: 13, fontWeight: '800' },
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
  itemName: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '600' },
  itemQty: { color: colors.muted, fontSize: 12 },
  itemAmount: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  orderTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: colors.line, paddingTop: 9 },
  orderTotalLabel: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  orderTotalValue: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  notPayment: { color: '#80510B', fontSize: 10, fontWeight: '700' },
  remindButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.softGreen },
  remindText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  shareGroup: { gap: 4 },
  shareHint: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  empty: { alignItems: 'center', gap: 8, backgroundColor: colors.white, padding: 20, borderRadius: 18, borderWidth: 1, borderColor: colors.line },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  emptyTitle: { color: colors.forest, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  walletHero: { alignItems: 'center', gap: 5, padding: 20, borderRadius: 20, backgroundColor: colors.forest },
  walletIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#294B3D' },
  walletLabel: { color: '#DDE9E1', fontSize: 12, fontWeight: '700', marginTop: 3 },
  walletUnavailable: { color: colors.green, fontSize: 23, fontWeight: '900' },
  walletHint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  walletHeroHint: { color: '#DDE9E1', fontSize: 10, lineHeight: 15, textAlign: 'center', maxWidth: 260 },
  walletCards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  walletCard: { flexGrow: 1, flexBasis: '48%', minWidth: 140, gap: 6, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 },
  withdrawButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.forest },
  withdrawDisabled: { backgroundColor: '#E8ECE9' },
  withdrawText: { flex: 1, color: colors.white, fontSize: 13, fontWeight: '800' },
  transactionCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  transactionIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  transactionCopy: { flex: 1, minWidth: 0, gap: 3 },
  transactionTitle: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  transactionMeta: { color: colors.muted, fontSize: 9, lineHeight: 13 },
  transactionAmount: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  cardLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  cardAmount: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  cardFoot: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  inlineTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reportTopBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reportBackButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  reportHeaderCopy: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  reportHeaderTitle: { color: colors.forest, fontSize: 20, fontWeight: '900' },
  reportHeaderSubtitle: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  reportCalendarIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  reportTabs: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  reportTab: { flex: 1, minWidth: 0, minHeight: 47, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 5, borderRadius: 12 },
  reportTabActive: { backgroundColor: colors.softGreen },
  reportTabText: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  reportTabActiveText: { maxWidth: '100%', color: colors.forest, fontSize: 12, fontWeight: '900', textTransform: 'capitalize' },
  reportTabCount: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  reportTotal: { gap: 5, padding: 15, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  reportAmount: { color: colors.forest, fontSize: 23, fontWeight: '900' },
  reportEmpty: { minHeight: 232, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20, borderRadius: 21, backgroundColor: '#EAE9EE' },
  reportEmptyTitle: { color: '#555A61', fontSize: 19, fontWeight: '900', textAlign: 'center' },
  reportEmptyText: { maxWidth: 300, color: colors.muted, fontSize: 13, fontWeight: '600', lineHeight: 18, textAlign: 'center' },
  reportFooterAction: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  reportFooterActionDisabled: { opacity: 0.48 },
  reportFooterLabel: { overflow: 'hidden', paddingHorizontal: 17, paddingVertical: 12, borderRadius: 24, backgroundColor: colors.forest, color: colors.white, fontSize: 14, fontWeight: '900' },
  reportFooterIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: colors.green, elevation: 3, shadowColor: colors.forest, shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  exportMessage: { color: colors.forest, fontSize: 12, lineHeight: 18 },
  toolsGrid: { gap: 8 },
  toolTile: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  toolIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  toolLabel: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700' },
});
