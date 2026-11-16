import React, { useMemo, useState } from 'react';
import {
  Platform,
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
import { getSellerWalletSummary, isVerifiedPayment, paymentLabel, sellerNetAmount, withdrawalLabel } from '../sellerLedger.mjs';
import { Btn, confirmAction } from '../ui';
import { SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';

const statusFilters = ['Toutes', 'En cours', 'Livrées', 'Annulées'];

export function getSellerOrders(orders = []) {
  return orders.flatMap((order) => {
    const items = (Array.isArray(order.items) ? order.items : [])
      .filter((item) => item?.p?.seller === 'me');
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

function EmptyState({ title, detail }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Ionicons name="receipt-outline" size={25} color={colors.forest} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyText}>{detail}</Text>
    </View>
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
  const { orders, sv } = useCart();
  const [filter, setFilter] = useState('Toutes');
  const [query, setQuery] = useState('');
  const [shareFeedback, setShareFeedback] = useState('');
  const sellerOrders = useMemo(() => getSellerOrders(orders), [orders]);
  const filtered = sellerOrders.filter((order) => {
    const tone = orderTone(order.status);
    const matchesFilter = filter === 'Toutes'
      || (filter === 'En cours' && tone === 'pending')
      || (filter === 'Livrées' && tone === 'delivered')
      || (filter === 'Annulées' && tone === 'cancelled');
    return matchesFilter && String(order.id || '').toLowerCase().includes(query.trim().toLowerCase());
  });
  const shareOrderReminder = async (order) => {
    setShareFeedback('');
    const title = `Commande TEKO ${order.id}`;
    const message = orderReminderMessage(order, sv.shop?.name);
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({ title, text: message });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message);
          setShareFeedback('Message copié. Collez-le dans WhatsApp ou une autre application.');
        } else if (typeof window !== 'undefined') {
          window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
          setShareFeedback('WhatsApp s’ouvre pour choisir le destinataire.');
        } else {
          throw new Error('Le partage est indisponible sur cet appareil.');
        }
      } else {
        await Share.share({ title, message });
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setShareFeedback('Le menu de partage n’a pas pu être ouvert. Réessayez.');
    }
  };

  return (
    <SellerPage navigation={navigation} active="transactions">
      <View style={s.pageHeader}>
        <Text style={s.eyebrow}>SUIVI DE L’ACTIVITÉ</Text>
        <Text style={s.pageTitle}>Mes commandes</Text>
        <Text style={s.pageSubtitle}>Les commandes sont listées séparément des paiements réellement encaissés.</Text>
      </View>
      <SellerNotice title="Aucun paiement réel n’est encore connecté" tone="warning">
        Cette liste récapitule les commandes associées à vos produits. Elle ne confirme pas qu’un paiement a été reçu.
      </SellerNotice>
      <SellerNotice title="Envoi manuel">
        Le numéro WhatsApp du client n’est pas enregistré ici. Vérifiez le destinataire dans l’application de partage avant l’envoi.
      </SellerNotice>
      <View style={s.searchBox}>
        <Ionicons name="search-outline" size={19} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Rechercher par référence"
          placeholderTextColor={colors.muted}
          style={s.searchInput}
          autoCapitalize="characters"
          returnKeyType="search"
          accessibilityLabel="Rechercher une commande par référence"
        />
        {!!query && <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche"><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable>}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        {statusFilters.map((value) => (
          <Pressable
            key={value}
            onPress={() => setFilter(value)}
            style={[s.filter, filter === value && s.filterActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
          >
            <Text style={[s.filterText, filter === value && s.filterTextActive]}>{value}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <SellerSectionTitle>{filtered.length} commande{filtered.length === 1 ? '' : 's'}</SellerSectionTitle>
      {filtered.length
        ? filtered.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            onRemind={orderTone(order.status) === 'cancelled' ? null : () => shareOrderReminder(order)}
          />
        ))
        : <EmptyState
          title={query ? 'Aucune référence trouvée' : 'Aucune commande vendeur'}
          detail={query ? 'Vérifiez la référence et réessayez.' : 'Les commandes associées à vos produits apparaîtront ici.'}
        />}
      {!!shareFeedback && <Text accessibilityLiveRegion="polite" style={s.shareFeedback}>{shareFeedback}</Text>}
      <Btn light t="Voir mon solde" icon="wallet-outline" onPress={() => navigation.navigate('SellerWallet')} />
    </SellerPage>
  );
}

export function SellerWallet({ navigation }) {
  const { orders, sv, user, addWithdrawal } = useCart();
  const sellerOrders = useMemo(() => getSellerOrders(orders), [orders]);
  const withdrawals = sv.withdrawals || [];
  const summary = getSellerWalletSummary(sellerOrders, withdrawals);
  const [message, setMessage] = useState('');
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
      onConfirm: () => {
        addWithdrawal({ amount: summary.available, phone: user.phone });
        setMessage('Demande enregistrée localement. Aucun transfert réel n’a été effectué.');
      },
    });
  };

  return (
    <SellerPage navigation={navigation} active="wallet">
      <View style={s.pageHeader}>
        <Text style={s.eyebrow}>ACTIVITÉ FINANCIÈRE</Text>
        <Text style={s.pageTitle}>Transactions et retraits</Text>
        <Text style={s.pageSubtitle}>Chaque paiement est lié à sa commande et à la confirmation de réception du client.</Text>
      </View>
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

      <SellerSectionTitle>Historique des paiements</SellerSectionTitle>
      {sellerOrders.length ? sellerOrders.map((order) => (
        <View key={`payment-${order.id}`} style={s.transactionCard}>
          <View style={s.transactionIcon}><Ionicons name={isVerifiedPayment(order) ? 'card-outline' : 'time-outline'} size={20} color={colors.forest} /></View>
          <View style={s.transactionCopy}>
            <Text style={s.transactionTitle}>Commande {order.id}</Text>
            <Text style={s.transactionMeta}>Montant de commande · {displayDate(order)} · {paymentLabel(order)}</Text>
          </View>
          <Text style={s.transactionAmount}>{fcfa(sellerNetAmount(order))}</Text>
        </View>
      )) : <EmptyState title="Aucun paiement" detail="Les opérations liées à vos commandes apparaîtront ici." />}

      <SellerSectionTitle>Historique des retraits</SellerSectionTitle>
      {withdrawals.length ? withdrawals.map((withdrawal) => (
        <View key={withdrawal.id} style={s.transactionCard}>
          <View style={[s.transactionIcon, { backgroundColor: '#F2EEE4' }]}><Ionicons name="arrow-up-outline" size={20} color={colors.forest} /></View>
          <View style={s.transactionCopy}>
            <Text style={s.transactionTitle}>Demande {withdrawal.id}</Text>
            <Text style={s.transactionMeta}>{displayDate(withdrawal)} · {withdrawalLabel(withdrawal.status)}</Text>
            {!!withdrawal.phone && <Text style={s.transactionMeta}>{withdrawal.phone}</Text>}
          </View>
          <Text style={s.transactionAmount}>{fcfa(Number(withdrawal.amount) || 0)}</Text>
        </View>
      )) : <EmptyState title="Aucun retrait demandé" detail="Les demandes de retrait seront listées ici." />}
      <Btn light t="Consulter les commandes" icon="receipt-outline" onPress={() => navigation.navigate('SellerTransactions')} />
      <Btn t="Rapport mensuel" icon="document-text-outline" onPress={() => navigation.navigate('SellerReports')} />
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
  const { orders } = useCart();
  const [selectedMonth, setSelectedMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const allSellerOrders = useMemo(() => getSellerOrders(orders), [orders]);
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
    } catch (error) {
      setMessage(error?.message || 'Le rapport n’a pas pu être exporté. Réessayez.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SellerPage navigation={navigation} active="more">
      <View style={s.pageHeader}>
        <Text style={s.eyebrow}>ACTIVITÉ DE LA BOUTIQUE</Text>
        <Text style={s.pageTitle}>Rapport mensuel</Text>
        <Text style={s.pageSubtitle}>Export des commandes enregistrées pour ce mois.</Text>
      </View>
      <SellerNotice title="À propos du rapport" tone="warning">
        Ce rapport récapitule les commandes enregistrées. Il ne confirme pas l’encaissement des paiements.
      </SellerNotice>
      <View style={s.monthPicker}>
        <Pressable onPress={() => moveMonth(-1)} style={s.monthArrow} accessibilityRole="button" accessibilityLabel="Mois précédent">
          <Ionicons name="chevron-back" size={20} color={colors.forest} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.monthLabel}>{label}</Text>
          <Text style={s.monthCaption}>{reportOrders.length} commande{reportOrders.length === 1 ? '' : 's'}</Text>
        </View>
        <Pressable onPress={() => moveMonth(1)} style={s.monthArrow} accessibilityRole="button" accessibilityLabel="Mois suivant">
          <Ionicons name="chevron-forward" size={20} color={colors.forest} />
        </Pressable>
      </View>
      <View style={s.reportTotal}>
        <Text style={s.cardLabel}>Montant des produits commandés</Text>
        <Text style={s.reportAmount}>{fcfa(total)}</Text>
        <Text style={s.cardFoot}>Montant de commande, non encaissé</Text>
      </View>
      {reportOrders.length
        ? reportOrders.map((order) => <OrderRow key={order.id} order={order} />)
        : <EmptyState title="Aucune commande ce mois-ci" detail="Le rapport sera disponible après l’enregistrement de commandes contenant vos produits." />}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.exportMessage}>{message}</Text>}
      <Btn
        t={exporting ? 'Préparation…' : 'Télécharger le rapport CSV'}
        icon="download-outline"
        style={{ opacity: reportOrders.length && !exporting ? 1 : 0.45 }}
        onPress={exportReport}
      />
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
  pageHeader: { gap: 4, paddingTop: 4 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  pageTitle: { color: colors.forest, fontSize: 24, fontWeight: '900' },
  pageSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  searchBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, color: colors.black, fontSize: 13, paddingVertical: 9 },
  filters: { gap: 8, paddingVertical: 2 },
  filter: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  filterActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  filterText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: colors.green },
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
  shareFeedback: { color: colors.forest, fontSize: 12, lineHeight: 17 },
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
  monthPicker: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16 },
  monthArrow: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { color: colors.forest, fontSize: 15, fontWeight: '900', textTransform: 'capitalize' },
  monthCaption: { color: colors.muted, fontSize: 11, marginTop: 2 },
  reportTotal: { padding: 16, borderRadius: 18, backgroundColor: colors.forest, gap: 5 },
  reportAmount: { color: colors.green, fontSize: 23, fontWeight: '900' },
  exportMessage: { color: colors.forest, fontSize: 12, lineHeight: 18 },
  toolsGrid: { gap: 8 },
  toolTile: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  toolIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  toolLabel: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700' },
});
