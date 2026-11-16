import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration } from '../ui';
import { SellerPage } from './SellerShared';
import { getSellerOrders } from './SellerFinanceScreens';
import { getSellerWalletSummary } from '../sellerLedger.mjs';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';

export default function SellerScreen({ navigation }) {
  const { user, sv, orders, selectShop } = useCart();
  const shop = sv.shop;
  const shops = sv.shops?.length ? sv.shops : shop ? [shop] : [];
  const shopCount = Math.max(shops.length, 1);
  const mine = getShopProducts(sv.products, shop?.id, shopCount);
  const productIds = new Set(mine.map((product) => String(product.id)));
  const sellerOrders = getSellerOrders(orders, productIds);
  const sellerCodes = getShopRecords(sv.sellerCodes, shop?.id, shopCount);
  const withdrawals = getShopRecords(sv.withdrawals, shop?.id, shopCount);
  const wallet = getSellerWalletSummary(sellerOrders, withdrawals);
  const locations = Array.isArray(shop?.locations) ? shop.locations : [];
  const onboardingSteps = [
    { label: 'Créer votre boutique', done: Boolean(shop), route: 'SellerShop', icon: 'storefront-outline' },
    { label: 'Ajouter une localisation', done: locations.length > 0, route: 'SellerLocations', icon: 'location-outline' },
    { label: 'Ajouter un premier produit', done: mine.length > 0, route: 'SellerProducts', icon: 'cube-outline' },
    { label: 'Créer un code de réduction', done: sellerCodes.length > 0, route: 'SellerCodes', icon: 'pricetag-outline' },
  ];
  const completedSteps = onboardingSteps.filter((step) => step.done).length;
  const showOnboarding = completedSteps < onboardingSteps.length;
  const stats = [
    { label: 'Paiements bloqués TEKO', value: fcfa(wallet.pending), icon: 'lock-closed-outline', foot: `${wallet.pendingCount} en attente`, tint: '#E2F4E9', route: 'SellerWallet' },
    { label: 'Ventes confirmées', value: fcfa(wallet.released), icon: 'checkmark-circle-outline', foot: 'réception confirmée', tint: '#EAF3EE', route: 'SellerWallet' },
    { label: 'Produits', value: mine.length, icon: 'cube-outline', foot: 'dans cette boutique', tint: '#F0F5E9', route: 'SellerProducts' },
    { label: 'Commandes', value: sellerOrders.length, icon: 'receipt-outline', foot: 'liées à cette boutique', tint: '#E8F1F1', route: 'SellerTransactions' },
  ];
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
        <Text style={s.eyebrow}>ESPACE VENDEUR</Text>
        <Text style={s.pageTitle}>Tableau de bord</Text>
      </View>

      <Pressable
        style={s.balanceCard}
        onPress={() => navigation.navigate('SellerWallet')}
        accessibilityRole="button"
        accessibilityLabel={`Solde disponible ${fcfa(wallet.available)}. Ouvrir les transactions et retraits.`}
      >
        <View style={s.balanceTop}>
          <View style={s.balanceLabelRow}>
            <View style={s.balanceDot} />
            <Text style={s.balanceLabel}>SOLDE DISPONIBLE</Text>
          </View>
          <View style={s.balanceIcon}><Ionicons name="wallet-outline" size={19} color={colors.green} /></View>
        </View>
        <Text style={s.balanceAmount}>{fcfa(wallet.available)}</Text>
        <View style={s.balanceFooter}>
          <Text style={s.balanceHint}>Retirable après confirmation de réception</Text>
          <Ionicons name="arrow-forward-circle-outline" size={20} color={colors.green} />
        </View>
      </Pressable>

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
            {onboardingSteps.map((step) => (
              <Pressable
                key={step.label}
                style={s.onboardingRow}
                onPress={() => {
                  if (!shop && step.route !== 'SellerShop') navigation.navigate('SellerShop');
                  else navigation.navigate(step.route);
                }}
                accessibilityRole="button"
                accessibilityState={{ checked: step.done }}
              >
                <View style={[s.stepCheck, step.done && s.stepCheckDone]}>
                  <Ionicons name={step.done ? 'checkmark' : step.icon} size={16} color={step.done ? colors.white : colors.forest} />
                </View>
                <Text style={[s.stepLabel, step.done && s.stepLabelDone]}>{step.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <View style={s.sectionHeading}>
        <View>
          <Text style={s.eyebrow}>VOTRE ACTIVITÉ</Text>
          <Text style={s.sectionTitle}>Résumé de la boutique</Text>
        </View>
        <View style={s.periodPill}><View style={s.periodDot} /><Text style={s.periodText}>En direct</Text></View>
      </View>

      <View style={s.statsGrid}>
        {stats.map(({ label, value, icon, foot, tint, route }) => (
          <Pressable
            key={label}
            style={s.statCard}
            onPress={() => navigation.navigate(route)}
            accessibilityRole="button"
          >
            <View style={s.statTop}>
              <Text style={s.statLabel}>{label}</Text>
              <View style={[s.statIcon, { backgroundColor: tint }]}>
                <Ionicons name={icon} size={18} color={colors.forest} />
              </View>
            </View>
            <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
            <Text style={s.statFoot}>{foot}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.fundsNote}>
        <Ionicons name="shield-checkmark-outline" size={16} color={colors.forest} />
        <Text style={s.fundsNoteText}>Un paiement vérifié reste en attente jusqu’à la confirmation de réception du client, puis rejoint le solde disponible. Les retraits réels ne sont pas encore connectés.</Text>
      </View>

      <View style={s.sectionHeader}>
        <View style={s.sectionTitleCopy}>
          <Text style={s.eyebrow}>SUIVI DES VENTES</Text>
          <Text style={s.sectionTitle}>Dernières commandes</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('SellerTransactions')} style={s.viewAll} accessibilityRole="button">
          <Text style={s.link}>Voir plus</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.forest} />
        </Pressable>
      </View>
      {sellerOrders.length === 0
        ? (
          <View style={s.empty}>
            <EmptyStateIllustration variant="default" width={66} height={54} />
            <View style={s.emptyCopy}>
              <Text style={s.emptyTitle}>Aucune vente pour le moment</Text>
              <Text style={s.emptyText}>Les commandes de {shop?.name || 'votre boutique'} apparaîtront ici.</Text>
            </View>
          </View>
        )
        : sellerOrders.slice(0, 4).map((order) => (
          <Pressable key={order.id} style={s.orderRow} onPress={() => navigation.navigate('SellerTransactions')} accessibilityRole="button">
            <View style={s.orderIcon}><Ionicons name="receipt-outline" size={18} color={colors.forest} /></View>
            <View style={s.orderCopy}>
              <Text numberOfLines={1} style={s.orderName}>{order.sellerItems.map((item) => item.p?.name).filter(Boolean).join(', ') || 'Commande vendeur'}</Text>
              <Text style={s.orderMeta}>{order.id} • {order.date || 'Date inconnue'}</Text>
            </View>
            <Text style={s.orderAmount}>{fcfa(order.sellerAmount)}</Text>
          </Pressable>
        ))}
    </SellerPage>
  );
}
const s = StyleSheet.create({
  heading: { gap: 3, paddingTop: 1 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  pageTitle: { color: colors.forest, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4 },
  balanceCard: { gap: 12, padding: 17, borderRadius: 21, backgroundColor: colors.forest },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  balanceLabel: { color: '#D5E6D9', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  balanceIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#294B3D' },
  balanceAmount: { color: colors.white, fontSize: 29, fontWeight: '900', letterSpacing: -0.4 },
  balanceFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#365848' },
  balanceHint: { flex: 1, color: '#D5E6D9', fontSize: 10, lineHeight: 15 },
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
  stepCheck: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#AAB8B0', borderRadius: 13, backgroundColor: colors.white },
  stepCheckDone: { borderColor: colors.green, backgroundColor: colors.green },
  stepLabel: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  stepLabelDone: { color: colors.muted, textDecorationLine: 'line-through' },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 1 },
  sectionTitle: { marginTop: 3, color: colors.forest, fontSize: 18, fontWeight: '900', letterSpacing: -0.2 },
  periodPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12, backgroundColor: colors.softGreen },
  periodDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green },
  periodText: { color: colors.forest, fontSize: 9, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48%', minHeight: 104, justifyContent: 'space-between', padding: 12, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, shadowColor: colors.forest, shadowOpacity: 0.035, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  statLabel: { flex: 1, color: colors.muted, fontSize: 10, lineHeight: 14, fontWeight: '700' },
  statIcon: { width: 31, height: 31, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statValue: { marginTop: 8, color: colors.forest, fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  statFoot: { marginTop: 3, color: colors.muted, fontSize: 9 },
  fundsNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: -4, padding: 11, borderRadius: 13, backgroundColor: '#EAF3EE' },
  fundsNoteText: { flex: 1, color: colors.forest, fontSize: 10, lineHeight: 15 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 5 },
  sectionTitleCopy: { gap: 1 },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5 },
  link: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 80, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  emptyIcon: { width: 45, height: 45, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  emptyCopy: { flex: 1, gap: 4 },
  emptyTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  emptyText: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line },
  orderIcon: { width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  orderCopy: { flex: 1, minWidth: 0, gap: 3 },
  orderName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  orderMeta: { color: colors.muted, fontSize: 10 },
  orderAmount: { color: colors.forest, fontSize: 12, fontWeight: '800' },
});
