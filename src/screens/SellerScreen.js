import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration } from '../ui';
import { SellerPage } from './SellerShared';
import { getSellerOrders } from './SellerFinanceScreens';
import { getSellerDailySales, getSellerWalletSummary } from '../sellerLedger.mjs';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';

export default function SellerScreen({ navigation }) {
  const { user, sv, orders, selectShop, showActionFeedback, hasVerifiedKyc, publishShop, updateShop } = useCart();
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [balanceRefresh, setBalanceRefresh] = useState(0);
  const shop = sv.shop;
  const shopIsPublic = shop?.status === 'published' && shop.visibility !== 'private';
  const shops = sv.shops?.length ? sv.shops : shop ? [shop] : [];
  const shopCount = Math.max(shops.length, 1);
  const mine = getShopProducts(sv.products, shop?.id, shopCount);
  const productIds = new Set(mine.map((product) => String(product.id)));
  const sellerOrders = getSellerOrders(orders, productIds);
  const sellerCodes = getShopRecords(sv.sellerCodes, shop?.id, shopCount);
  const withdrawals = getShopRecords(sv.withdrawals, shop?.id, shopCount);
  const wallet = useMemo(
    () => getSellerWalletSummary(sellerOrders, withdrawals),
    [sellerOrders, withdrawals, balanceRefresh],
  );
  const todaySales = getSellerDailySales(sellerOrders);
  const locations = Array.isArray(shop?.locations) ? shop.locations : [];
  const shopReference = String(shop?.reference || shop?.id || '');
  const onboardingSteps = [
    { label: 'Créer votre boutique', done: Boolean(shop), route: 'SellerShop', icon: 'storefront-outline' },
    { label: 'Ajouter une localisation', done: locations.length > 0, route: 'SellerLocations', icon: 'location-outline' },
    { label: 'Ajouter un premier produit', done: mine.length > 0, route: 'SellerProducts', icon: 'cube-outline' },
    { label: 'Créer un code de réduction', done: sellerCodes.length > 0, route: 'SellerCodes', icon: 'pricetag-outline' },
  ];
  const completedSteps = onboardingSteps.filter((step) => step.done).length;
  const showOnboarding = completedSteps < onboardingSteps.length;
  const stats = [
    { label: 'Paiement bloqué TEKO', value: fcfa(wallet.pending), icon: 'wallet', iconColor: '#138F77', labelColor: colors.forest, route: 'SellerWallet' },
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
  const toggleShopVisibility = () => {
    if (shopIsPublic) return updateShop({ visibility: 'private' });
    if (shop?.status === 'published') return updateShop({ visibility: 'public' });
    if (hasVerifiedKyc) return publishShop();
    navigation.navigate('SellerKyc');
    return false;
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

      {shop && shop.status !== 'published' && (
        <View style={s.publishGate}>
          <View style={s.publishGateHeading}>
            <View style={s.publishGateIcon}>
              <Ionicons name={hasVerifiedKyc ? 'storefront-outline' : 'shield-checkmark-outline'} size={21} color={hasVerifiedKyc ? '#B9622C' : '#477A86'} />
            </View>
            <View style={s.publishGateCopy}>
              <Text style={s.publishGateTitle}>Votre boutique est en brouillon</Text>
              <Text style={s.publishGateText}>
                {hasVerifiedKyc
                  ? 'Votre identité est approuvée. Vous pouvez rendre votre boutique publique.'
                  : 'L’approbation KYC par TEKO est nécessaire avant toute publication.'}
              </Text>
            </View>
          </View>
          <Pressable
            style={s.publishGateButton}
            onPress={() => hasVerifiedKyc ? publishShop() : navigation.navigate('SellerKyc')}
            accessibilityRole="button"
          >
            <Text style={s.publishGateButtonText}>{hasVerifiedKyc ? 'Publier ma boutique' : 'Vérifier mon identité'}</Text>
            <Ionicons name={hasVerifiedKyc ? 'arrow-up-circle-outline' : 'arrow-forward'} size={18} color={colors.white} />
          </Pressable>
        </View>
      )}
      {shop && (
        <View style={s.shopVisibilityCard}>
          <View style={s.shopVisibilityIcon}>
            <Ionicons
              name={shopIsPublic ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.forest}
            />
          </View>
          <View style={s.shopVisibilityCopy}>
            <Text style={s.shopVisibilityTitle}>{shopIsPublic ? 'Boutique publique' : 'Boutique privée'}</Text>
            <Text style={s.shopVisibilityText}>
              {!shopIsPublic
                ? shop.status === 'published'
                  ? 'Votre boutique et ses produits sont masqués.'
                  : 'Votre boutique restera privée jusqu’à sa publication.'
                : 'Votre boutique et ses produits publics sont visibles.'}
            </Text>
          </View>
          <Pressable
            style={s.shopVisibilityAction}
            onPress={toggleShopVisibility}
            accessibilityRole="button"
            accessibilityLabel={shopIsPublic ? 'Passer la boutique en privé' : 'Rendre la boutique publique'}
          >
            <Text style={s.shopVisibilityActionText}>{shopIsPublic ? 'Privé' : 'Public'}</Text>
          </Pressable>
        </View>
      )}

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
            navigation.navigate('SellerWithdrawal');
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
              <Text style={s.orderMeta}>{order.id} • {order.date || 'Date inconnue'}</Text>
            </View>
            <Text style={s.orderAmount}>{fcfa(order.sellerAmount)}</Text>
          </Pressable>
        ))}
    </SellerPage>
  );
}
const s = StyleSheet.create({
  heading: { paddingTop: 1 },
  pageTitle: { color: colors.black, fontSize: 23, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 },
  publishGate: { gap: 12, padding: 14, borderRadius: 18, backgroundColor: '#FFF8F1', borderWidth: 1, borderColor: '#F1DDC9' },
  publishGateHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  publishGateIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#FBE8D9' },
  publishGateCopy: { flex: 1, gap: 4 },
  publishGateTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  publishGateText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  publishGateButton: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 13, borderRadius: 14, backgroundColor: colors.forest },
  publishGateButtonText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  shopVisibilityCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  shopVisibilityIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.surface },
  shopVisibilityCopy: { flex: 1, minWidth: 0, gap: 3 },
  shopVisibilityTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  shopVisibilityText: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  shopVisibilityAction: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  shopVisibilityActionText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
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
  stepCheck: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#AAB8B0', borderRadius: 13, backgroundColor: colors.white },
  stepCheckDone: { borderColor: colors.green, backgroundColor: colors.green },
  stepLabel: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  stepLabelDone: { color: colors.muted, textDecorationLine: 'line-through' },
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
});
