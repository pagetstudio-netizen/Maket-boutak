import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration } from '../ui';
import { SellerPage } from './SellerShared';
import { getSellerOrders } from './SellerFinanceScreens';

// Tableau de bord vendeur alimenté par les données disponibles dans l’application.
export default function SellerScreen({ navigation }) {
  const { user, sv, orders, hasVerifiedKyc } = useCart();
  const shop = sv.shop;
  const mine = sv.products || [];
  const sellerOrders = getSellerOrders(orders);
  const orderVolume = sellerOrders.reduce((sum, order) => sum + order.sellerAmount, 0);
  const stats = [
    { label: 'Produits', value: mine.length, icon: 'cube-outline', foot: 'dans votre catalogue', tint: '#EAF4D9' },
    { label: 'Commandes', value: sellerOrders.length, icon: 'receipt-outline', foot: 'à suivre', tint: '#F8EBCB' },
    { label: 'Montant des commandes', value: fcfa(orderVolume), icon: 'stats-chart-outline', foot: 'valeur enregistrée', tint: '#E2EEF0' },
    { label: 'Pubs actives', value: sv.ads?.length || 0, icon: 'megaphone-outline', foot: 'sur TEKO Ads', tint: '#F9E3DC' },
  ];
  return (
    <SellerPage navigation={navigation} active="dashboard" user={user} shop={shop}>
      <View style={s.intro}>
        <View style={s.introCopy}>
          <Text style={s.eyebrow}>TABLEAU DE BORD</Text>
          <Text style={s.pageTitle}>Votre activité</Text>
          <Text style={s.introText}>Boutique, commandes et indicateurs au même endroit.</Text>
        </View>
        <View style={s.introMark}>
          <Ionicons name="storefront-outline" size={25} color={colors.forest} />
          <View style={s.introMarkDot} />
        </View>
      </View>

      <View style={s.shopCard}>
        <View style={[s.logo, { backgroundColor: shop?.logo?.color || colors.green }]}>
          <Ionicons name={shop?.logo?.icon || 'storefront'} size={25} color={colors.black} />
        </View>
        <View style={s.shopCopy}>
          <Text style={s.shopEyebrow}>MA BOUTIQUE</Text>
          <Text style={s.shopName} numberOfLines={1}>{shop?.name || 'Votre boutique'}</Text>
          {shop?.city ? (
            <View style={s.locationRow}>
              <Ionicons name="location-outline" size={13} color={colors.muted} />
              <Text style={s.shopLocation} numberOfLines={1}>{shop.city}</Text>
            </View>
          ) : (
            <Text style={s.shopLocation}>Votre espace vendeur</Text>
          )}
          <View style={s.statusRow}>
            <View style={[s.statusPill, hasVerifiedKyc ? s.statusVerified : s.statusPending]}>
              <Ionicons name={hasVerifiedKyc ? 'shield-checkmark-outline' : 'shield-outline'} size={13} color={hasVerifiedKyc ? '#167348' : '#8A6418'} />
              <Text style={[s.statusText, hasVerifiedKyc ? s.statusTextVerified : s.statusTextPending]}>
                {hasVerifiedKyc ? 'Identité vérifiée' : 'Identité non vérifiée'}
              </Text>
            </View>
            {sv.cert && (
              <View style={[s.statusPill, s.statusVerified]}>
                <Ionicons name="checkmark-circle-outline" size={13} color="#167348" />
                <Text style={[s.statusText, s.statusTextVerified]}>Certifié</Text>
              </View>
            )}
          </View>
        </View>
      </View>
      {!shop && (
        <Pressable
          style={s.createShop}
          onPress={() => navigation.navigate('SellerShop')}
          accessibilityRole="button"
        >
          <View style={s.createShopIcon}><Ionicons name="add" size={22} color={colors.forest} /></View>
          <View style={s.createShopCopy}>
            <Text style={s.createShopTitle}>Créer ma boutique</Text>
            <Text style={s.createShopSub}>Présentez vos produits sur TEKO</Text>
          </View>
          <Ionicons name="arrow-forward" size={19} color={colors.forest} />
        </Pressable>
      )}

      <View style={s.sectionHeading}>
        <View>
          <Text style={s.eyebrow}>VOTRE ACTIVITÉ</Text>
          <Text style={s.sectionTitle}>Les chiffres clés</Text>
        </View>
        <View style={s.periodPill}><View style={s.periodDot} /><Text style={s.periodText}>À ce jour</Text></View>
      </View>

      <View style={s.statsGrid}>
        {stats.map(({ label, value, icon, foot, tint }) => (
          <View key={label} style={s.statCard}>
            <View style={s.statTop}>
              <Text style={s.statLabel}>{label}</Text>
              <View style={[s.statIcon, { backgroundColor: tint }]}>
                <Ionicons name={icon} size={18} color={colors.forest} />
              </View>
            </View>
            <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
            <Text style={s.statFoot}>{foot}</Text>
          </View>
        ))}
      </View>
      <View style={s.statsNote}>
        <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
        <Text style={s.statsNoteText}>Le montant correspond aux commandes enregistrées, pas aux paiements reçus.</Text>
      </View>

      <View style={s.sectionHeader}>
        <View style={s.sectionTitleCopy}>
          <Text style={s.eyebrow}>SUIVI DES VENTES</Text>
          <Text style={s.sectionTitle}>Commandes récentes</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('SellerTransactions')} style={s.viewAll} accessibilityRole="button">
          <Text style={s.link}>Tout voir</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.forest} />
        </Pressable>
      </View>
      {sellerOrders.length === 0
        ? (
          <View style={s.empty}>
            <EmptyStateIllustration variant="default" width={66} height={54} />
            <View style={s.emptyCopy}>
              <Text style={s.emptyTitle}>Pas encore de commande</Text>
              <Text style={s.emptyText}>Les commandes associées à vos produits apparaîtront ici.</Text>
            </View>
          </View>
        )
        : sellerOrders.slice(0, 4).map((order) => (
          <View key={order.id} style={s.orderRow}>
            <View style={s.orderIcon}><Ionicons name="receipt-outline" size={18} color={colors.forest} /></View>
            <View style={s.orderCopy}>
              <Text numberOfLines={1} style={s.orderName}>{order.sellerItems.map((item) => item.p?.name).filter(Boolean).join(', ') || 'Commande vendeur'}</Text>
              <Text style={s.orderMeta}>{order.id} • {order.date || 'Date inconnue'}</Text>
            </View>
            <Text style={s.orderAmount}>{fcfa(order.sellerAmount)}</Text>
          </View>
        ))}
    </SellerPage>
  );
}
const s = StyleSheet.create({
  intro: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 17, borderRadius: 20, backgroundColor: colors.forest, overflow: 'hidden' },
  introCopy: { flex: 1, minWidth: 0, gap: 5 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  pageTitle: { color: colors.white, fontSize: 22, lineHeight: 27, fontWeight: '900', letterSpacing: -0.4 },
  introText: { color: '#D5E1D8', fontSize: 11, lineHeight: 16 },
  introMark: { width: 49, height: 49, alignItems: 'center', justifyContent: 'center', position: 'relative', borderRadius: 17, backgroundColor: colors.green },
  introMarkDot: { position: 'absolute', width: 8, height: 8, right: 7, top: 7, borderRadius: 4, borderWidth: 2, borderColor: colors.green, backgroundColor: colors.forest },
  shopCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 19, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, shadowColor: colors.forest, shadowOpacity: 0.04, shadowRadius: 9, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  logo: { width: 54, height: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  shopCopy: { flex: 1, minWidth: 0, gap: 4 },
  shopEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.9 },
  shopName: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  shopLocation: { color: colors.muted, fontSize: 10 },
  statusRow: { flexDirection: 'row', gap: 6, marginTop: 2, flexWrap: 'wrap' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
  statusPending: { backgroundColor: '#FFF4DB' },
  statusVerified: { backgroundColor: '#E7F5EC' },
  statusText: { fontSize: 9, fontWeight: '800' },
  statusTextPending: { color: '#8A6418' },
  statusTextVerified: { color: '#167348' },
  createShop: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 17, backgroundColor: '#EAF4D9', borderWidth: 1, borderColor: '#D7E8C3' },
  createShopIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.green },
  createShopCopy: { flex: 1, gap: 3 },
  createShopTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  createShopSub: { color: colors.muted, fontSize: 10 },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 3 },
  sectionTitle: { marginTop: 3, color: colors.forest, fontSize: 18, fontWeight: '900', letterSpacing: -0.2 },
  periodPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  periodDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#5E9B54' },
  periodText: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48%', minHeight: 103, justifyContent: 'space-between', padding: 12, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, shadowColor: colors.forest, shadowOpacity: 0.035, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  statLabel: { flex: 1, color: colors.muted, fontSize: 10, lineHeight: 14, fontWeight: '700' },
  statIcon: { width: 31, height: 31, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statValue: { marginTop: 8, color: colors.forest, fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  statFoot: { marginTop: 3, color: colors.muted, fontSize: 9 },
  statsNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: -4, paddingHorizontal: 2 },
  statsNoteText: { flex: 1, color: colors.muted, fontSize: 10, lineHeight: 15 },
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
