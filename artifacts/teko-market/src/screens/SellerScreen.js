import React, { useMemo, useRef, useState } from 'react';
import { Modal, Platform, Share, View, Text, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration } from '../ui';
import { SellerPage } from './SellerShared';
import { getSellerOrders } from './SellerFinanceScreens';
import { getSellerDailySales, getSellerWalletSummary } from '../sellerLedger.mjs';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';
import { SellerWithdrawalModal } from './SellerWithdrawalModal';
import { getOrderReference } from '../orderReferences.mjs';
import { getShopShareUrl, recordShopShareEvent } from '../shareLinks.mjs';
import {
  getSellerGrowthReminderRoute,
  isSellerGrowthReminder,
  selectSellerGrowthReminder,
} from '../sellerGrowthReminders.mjs';

export default function SellerScreen({ navigation }) {
  const {
    user,
    sv,
    orders,
    selectShop,
    showActionFeedback,
    hasVerifiedKyc,
    notifs,
    settings,
    markNotificationRead,
  } = useCart();
  const insets = useSafeAreaInsets();
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [balanceRefresh, setBalanceRefresh] = useState(0);
  const [withdrawalModalVisible, setWithdrawalModalVisible] = useState(false);
  const [sharingShop, setSharingShop] = useState(false);
  const shareInProgress = useRef(false);
  const shop = sv.shop;
  const shops = sv.shops?.length ? sv.shops : shop ? [shop] : [];
  const shopCount = Math.max(shops.length, 1);
  const mine = getShopProducts(sv.products, shop?.id, shopCount);
  const productIds = new Set(mine.map((product) => String(product.id)));
  const sellerOrders = getSellerOrders(orders, productIds);
  const withdrawals = getShopRecords(sv.withdrawals, shop?.id, shopCount);
  const wallet = useMemo(
    () => getSellerWalletSummary(sellerOrders, withdrawals),
    [sellerOrders, withdrawals, balanceRefresh],
  );
  const todaySales = getSellerDailySales(sellerOrders);
  const shopReference = String(shop?.reference || shop?.id || '');
  const onboardingSteps = [
    { label: 'Vérifier votre identité', done: hasVerifiedKyc },
    { label: 'Créer votre boutique', done: Boolean(shop) },
    { label: 'Ajouter un premier produit', done: mine.length > 0 },
  ];
  const completedSteps = onboardingSteps.filter((step) => step.done).length;
  const showOnboarding = completedSteps < onboardingSteps.length;
  const growthReminder = selectSellerGrowthReminder(notifs, user, settings);
  const stats = [
    { label: 'En attente', value: fcfa(wallet.pending), icon: 'wallet', iconColor: '#138F77', labelColor: colors.forest, route: 'SellerWallet' },
    { label: 'Ventes du jour', value: fcfa(todaySales), icon: 'chart-line', iconColor: '#2D9E8A', labelColor: colors.muted, route: 'SellerWallet' },
    { label: 'Produits', value: mine.length, icon: 'cubes', iconColor: '#188B62', labelColor: colors.muted, route: 'SellerProducts' },
    { label: 'Commandes', value: sellerOrders.length, icon: 'file-invoice', iconColor: '#C69A4E', labelColor: colors.muted, route: 'SellerTransactions' },
  ];

  const copyShopReference = async (event) => {
    event.stopPropagation();
    if (!shopReference) return;
    try {
      await Clipboard.setStringAsync(shopReference);
      showActionFeedback('Identifiant copié !', shopReference, 'copy-outline');
    } catch {
      showActionFeedback('Copie impossible', 'L’identifiant de la boutique n’a pas pu être copié.', 'alert-circle-outline', 'error');
    }
  };
  const shareOwnShop = async () => {
    if (!shop || shareInProgress.current) return;
    if (shop.status !== 'published' || shop.visibility === 'private') {
      showActionFeedback('Boutique non publique', 'Publiez votre boutique et rendez-la visible avant de partager son lien.', 'storefront-outline', 'warning');
      return;
    }
    shareInProgress.current = true;
    setSharingShop(true);
    try {
      const url = await getShopShareUrl(shop.id);
      const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : Platform.OS === 'web' ? 'web' : 'other';
      void recordShopShareEvent(shop.id, 'link_generated', platform).catch(() => {});
      const message = `Découvrez la boutique ${shop.name} sur TEKO.\n\nVoir la boutique : ${url}`;
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
        showActionFeedback('Lien copié', 'Le lien de votre boutique est prêt à être partagé.', 'copy-outline');
        return;
      }
      const result = await Share.share({ title: shop.name, message });
      if (result.action === Share.sharedAction) {
        showActionFeedback('Boutique partagée', `Le lien de ${shop.name} a été partagé.`, 'share-social-outline');
      }
    } catch {
      showActionFeedback('Partage indisponible', 'Le lien de la boutique n’a pas pu être partagé. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      shareInProgress.current = false;
      setSharingShop(false);
    }
  };
  const dismissGrowthReminders = () => {
    for (const notification of notifs) {
      if (isSellerGrowthReminder(notification) && !notification.read) {
        void markNotificationRead(notification.id);
      }
    }
  };
  const openGrowthReminderAction = () => {
    const routeName = getSellerGrowthReminderRoute(growthReminder);
    const targetShopId = growthReminder?.data?.shopId;
    dismissGrowthReminders();
    if (targetShopId && String(targetShopId) !== String(shop?.id || '')) {
      selectShop(targetShopId);
    }
    navigation.navigate(
      routeName,
      routeName === 'SellerShop' && !targetShopId ? { createNew: true } : undefined,
    );
  };
  return (
    <SellerPage
      navigation={navigation}
      active="dashboard"
      user={user}
      shop={shop}
      shops={shops}
      onSelectShop={selectShop}
      onAddShop={() => navigation.push('SellerShop', { createNew: true })}
    >
      <View style={s.heading}>
        <Text style={s.pageTitle}>Tableau de bord</Text>
      </View>

      <View style={s.balanceCard}>
        <View pointerEvents="none" style={s.balanceDecoration}>
          <View style={s.balanceOrb} />
          <View style={s.balanceOrbSmall} />
        </View>
        <View style={s.balanceTop}>
          <Pressable
            style={s.balanceInfo}
            onPress={() => navigation.navigate('SellerWallet')}
            accessibilityRole="button"
            accessibilityLabel={`Solde disponible ${fcfa(wallet.available)}. Ouvrir les transactions et retraits.`}
          >
            <View style={s.balanceLabelRow}>
              <View style={s.balanceDot} />
              <Text style={s.balanceLabel}>Solde disponible</Text>
            </View>
            <Text style={s.balanceAmount}>{balanceHidden ? '•••••• FCFA' : fcfa(wallet.available)}</Text>
          </Pressable>
          <View style={s.balanceActions}>
            <Pressable
              style={s.balanceActionButton}
              onPress={(event) => {
                event.stopPropagation();
                setBalanceHidden((hidden) => !hidden);
              }}
              accessibilityRole="button"
              accessibilityLabel={balanceHidden ? 'Afficher le solde' : 'Masquer le solde'}
            >
              <Ionicons name={balanceHidden ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.white} />
            </Pressable>
            <Pressable
              style={s.balanceActionButton}
              onPress={(event) => {
                event.stopPropagation();
                setBalanceRefresh((count) => count + 1);
              }}
              accessibilityRole="button"
              accessibilityLabel="Actualiser le solde"
            >
              <Ionicons name="refresh-outline" size={19} color={colors.white} />
            </Pressable>
          </View>
        </View>
        <Pressable
          style={s.withdrawAction}
          onPress={(event) => {
            event.stopPropagation();
            setWithdrawalModalVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Retirer de l'argent"
        >
          <Text style={s.withdrawActionText}>Retirer de l’argent</Text>
          <Ionicons name="arrow-down" size={19} color={colors.forest} />
        </Pressable>
        <Pressable
          style={s.shopIdPill}
          onPress={copyShopReference}
          disabled={!shopReference}
          accessibilityRole="button"
          accessibilityLabel={shopReference ? `Copier la référence de la boutique ${shopReference}` : 'Référence de boutique indisponible'}
        >
          <Text style={s.shopIdText} numberOfLines={1}>
            Réf. boutique : {shopReference ? `${shopReference.slice(0, 15)}${shopReference.length > 15 ? '…' : ''}` : '—'}
          </Text>
          {Boolean(shopReference) && <Ionicons name="copy-outline" size={16} color={colors.white} />}
        </Pressable>
      </View>

      {shop && (
        <Pressable
          style={s.shareShopCard}
          onPress={shareOwnShop}
          disabled={sharingShop}
          accessibilityRole="button"
          accessibilityLabel={`Partager la boutique ${shop.name}`}
          accessibilityState={{ disabled: sharingShop }}
        >
          <View style={s.shareShopIcon}>
            <Ionicons name="share-social-outline" size={21} color={colors.forest} />
          </View>
          <View style={s.shareShopCopy}>
            <Text style={s.shareShopTitle}>{sharingShop ? 'Préparation du partage…' : 'Partager ma boutique'}</Text>
            <Text style={s.shareShopHint}>
              {shop.status === 'published' && shop.visibility !== 'private'
                ? 'Envoyez votre lien TEKO à vos clients.'
                : 'Publiez la boutique pour pouvoir partager son lien.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={19} color={colors.muted} />
        </Pressable>
      )}

      {!shop && !hasVerifiedKyc && (
        <View style={s.withdrawalKycNotice}>
          <View style={s.withdrawalKycIcon}>
            <Ionicons name="id-card-outline" size={21} color="#80611B" />
          </View>
          <View style={s.withdrawalKycCopy}>
            <Text style={s.withdrawalKycTitle}>Vérification d’identité obligatoire</Text>
            <Text style={s.withdrawalKycText}>La vérification KYC est obligatoire pour demander un retrait.</Text>
          </View>
          <Pressable
            style={s.withdrawalKycButton}
            onPress={() => navigation.navigate('SellerKyc')}
            accessibilityRole="button"
          >
            <Text style={s.withdrawalKycButtonText}>Vérifier</Text>
          </Pressable>
        </View>
      )}

      {showOnboarding && (
        <View style={s.onboardingCard}>
          <View style={s.onboardingHeading}>
            <View style={s.onboardingHeadingCopy}>
              <Text style={s.onboardingTitle}>Démarrage de votre boutique</Text>
              <Text style={s.onboardingSubtitle}>Quelques étapes pour préparer votre espace.</Text>
            </View>
            <Text style={s.onboardingCount}>{completedSteps}/{onboardingSteps.length}</Text>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${(completedSteps / onboardingSteps.length) * 100}%` }]} />
          </View>
          <View style={s.onboardingList}>
            {onboardingSteps.map((step, index) => (
              <View
                key={step.label}
                style={s.onboardingRow}
                accessibilityLabel={`Étape ${index + 1} : ${step.label}. ${step.done ? 'Terminée' : 'À faire'}.`}
              >
                <View style={[s.stepNumber, step.done && s.stepNumberDone]}>
                  <Text style={[s.stepNumberText, step.done && s.stepNumberTextDone]}>{index + 1}</Text>
                </View>
                <Text style={[s.stepLabel, step.done && s.stepLabelDone]}>{step.label}</Text>
                <View style={s.stepStatus}>
                  <Ionicons name={step.done ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={step.done ? '#188B62' : colors.muted} />
                  <Text style={[s.stepStatusText, step.done && s.stepStatusTextDone]}>{step.done ? 'Terminé' : 'À faire'}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={s.statsGrid}>
        {stats.map(({ label, value, icon, iconColor, labelColor, route }) => (
          <Pressable
            key={label}
            style={s.statCard}
            onPress={() => navigation.navigate(route)}
            accessibilityRole="button"
          >
            <View style={s.statTop}>
              <Text style={[s.statLabel, { color: labelColor }]}>{label}</Text>
              <View style={s.statIcon}><FontAwesome5 name={icon} size={17} color={iconColor} /></View>
            </View>
            <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
          </Pressable>
        ))}
      </View>

      <View style={s.sectionHeader}>
        <View style={s.sectionTitleCopy}>
          <Text style={s.sectionTitle}>Dernière commande</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('SellerTransactions')} style={s.viewAll} accessibilityRole="button">
          <Text style={s.link}>Voir plus</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.black} />
        </Pressable>
      </View>
      {sellerOrders.length === 0
        ? (
          <View style={s.empty}>
            <EmptyStateIllustration variant="lost" width={280} height={204} />
            <Text style={s.emptyTitle}>Aucune vente pour le moment</Text>
          </View>
        )
        : sellerOrders.slice(0, 4).map((order) => (
          <Pressable key={order.id} style={s.orderRow} onPress={() => navigation.navigate('SellerTransactions')} accessibilityRole="button">
            <View style={s.orderIcon}><Ionicons name="receipt-outline" size={18} color={colors.forest} /></View>
            <View style={s.orderCopy}>
              <Text numberOfLines={1} style={s.orderName}>{order.sellerItems.map((item) => item.p?.name).filter(Boolean).join(', ') || 'Commande vendeur'}</Text>
              <Text style={s.orderMeta}>{getOrderReference(order)} • {order.date || 'Date inconnue'}</Text>
            </View>
            <Text style={s.orderAmount}>{fcfa(order.sellerAmount)}</Text>
          </Pressable>
        ))}
      <SellerWithdrawalModal
        navigation={navigation}
        visible={withdrawalModalVisible}
        onClose={() => setWithdrawalModalVisible(false)}
      />
      <Modal
        visible={Boolean(growthReminder)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={dismissGrowthReminders}
      >
        <View style={s.growthReminderOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={dismissGrowthReminders}
            accessibilityRole="button"
            accessibilityLabel="Fermer le rappel vendeur"
          />
          <View style={[s.growthReminderCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={s.growthReminderIcon}>
              <Ionicons
                name={growthReminder?.icon || 'notifications-outline'}
                size={26}
                color={colors.forest}
              />
            </View>
            <Text style={s.growthReminderTitle}>{growthReminder?.title}</Text>
            <Text style={s.growthReminderBody}>{growthReminder?.body}</Text>
            <Pressable
              style={s.growthReminderAction}
              onPress={openGrowthReminderAction}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir l’action recommandée"
              testID="seller-growth-reminder-action"
            >
              <Text style={s.growthReminderActionText}>Continuer</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.forest} />
            </Pressable>
            <Pressable
              style={s.growthReminderDismiss}
              onPress={dismissGrowthReminders}
              accessibilityRole="button"
              accessibilityLabel="Afficher ce rappel plus tard"
              testID="seller-growth-reminder-dismiss"
            >
              <Text style={s.growthReminderDismissText}>Plus tard</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SellerPage>
  );
}
const s = StyleSheet.create({
  heading: { paddingTop: 1 },
  pageTitle: { color: colors.black, fontSize: 23, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 },
  balanceCard: { position: 'relative', overflow: 'hidden', gap: 11, minHeight: 166, padding: 18, borderRadius: 23, backgroundColor: colors.forest },
  balanceDecoration: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  balanceOrb: { position: 'absolute', width: 142, height: 142, top: 34, right: -22, borderRadius: 72, borderWidth: 22, borderColor: 'rgba(255,255,255,0.075)' },
  balanceOrbSmall: { position: 'absolute', width: 88, height: 88, top: -46, right: 75, borderRadius: 44, borderWidth: 15, borderColor: 'rgba(185,243,106,0.13)' },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceInfo: { flex: 1, gap: 11 },
  balanceLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  balanceLabel: { color: '#E0ECE4', fontSize: 12, fontWeight: '700' },
  balanceActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceActionButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.12)' },
  balanceAmount: { color: colors.white, fontSize: 31, lineHeight: 38, fontWeight: '900', letterSpacing: -0.5 },
  shareShopCard: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 17, borderWidth: 1, borderColor: '#CBE8D8', backgroundColor: '#F1FAF4' },
  shareShopIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white },
  shareShopCopy: { flex: 1, minWidth: 0, gap: 3 },
  shareShopTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  shareShopHint: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  withdrawAction: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 24, backgroundColor: colors.green },
  withdrawActionText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  shopIdPill: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.11)' },
  shopIdText: { flexShrink: 1, color: '#E0ECE4', fontSize: 10, fontWeight: '700' },
  withdrawalKycNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 17, backgroundColor: '#FFF4C9', borderWidth: 1, borderColor: '#F1D779' },
  withdrawalKycIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#FFFFFF' },
  withdrawalKycCopy: { flex: 1, gap: 3 },
  withdrawalKycTitle: { color: '#594719', fontSize: 12, fontWeight: '900' },
  withdrawalKycText: { color: '#67582D', fontSize: 10, lineHeight: 15 },
  withdrawalKycButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.white },
  withdrawalKycButtonText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  onboardingCard: { padding: 14, borderRadius: 19, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  onboardingHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  onboardingHeadingCopy: { flex: 1, gap: 3 },
  onboardingTitle: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  onboardingSubtitle: { color: colors.muted, fontSize: 10 },
  onboardingCount: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  progressTrack: { height: 7, marginTop: 11, marginBottom: 5, overflow: 'hidden', borderRadius: 6, backgroundColor: '#E8ECE9' },
  progressFill: { height: '100%', borderRadius: 6, backgroundColor: colors.green },
  onboardingList: { gap: 2 },
  onboardingRow: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#EEF1EF' },
  stepNumber: { width: 27, height: 27, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#AAB8B0', borderRadius: 14, backgroundColor: colors.white },
  stepNumberDone: { borderColor: colors.green, backgroundColor: colors.green },
  stepNumberText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  stepNumberTextDone: { color: colors.black },
  stepLabel: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  stepLabelDone: { color: colors.muted, textDecorationLine: 'line-through' },
  stepStatus: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepStatusText: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  stepStatusTextDone: { color: '#188B62' },
  sectionTitle: { color: colors.black, fontSize: 17, fontWeight: '900', letterSpacing: -0.2 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 13 },
  statCard: { width: '48%', minHeight: 108, justifyContent: 'space-between', padding: 12, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E7E7E7', shadowColor: colors.black, shadowOpacity: 0.075, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  statLabel: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 15, fontWeight: '800' },
  statIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  statValue: { marginTop: 8, color: colors.black, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  sectionTitleCopy: { gap: 1 },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: '#F0F1F2' },
  link: { color: colors.black, fontSize: 11, fontWeight: '900' },
  empty: { alignItems: 'center', gap: 7, paddingTop: 4, paddingBottom: 12 },
  emptyTitle: { color: colors.muted, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line },
  orderIcon: { width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  orderCopy: { flex: 1, minWidth: 0, gap: 3 },
  orderName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  orderMeta: { color: colors.muted, fontSize: 10 },
  orderAmount: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  growthReminderOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,28,24,0.42)' },
  growthReminderCard: { width: '100%', maxWidth: 440, alignSelf: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingTop: 24, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.white },
  growthReminderIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: colors.softGreen },
  growthReminderTitle: { color: colors.forest, fontSize: 19, lineHeight: 25, fontWeight: '900', textAlign: 'center' },
  growthReminderBody: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  growthReminderAction: { width: '100%', minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 5, borderRadius: 25, backgroundColor: colors.green },
  growthReminderActionText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  growthReminderDismiss: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 14 },
  growthReminderDismissText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
});
