import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn } from '../ui';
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
    ['Produits', mine.length, 'cube-outline'],
    ['Commandes', sellerOrders.length, 'receipt-outline'],
    ['Montant des commandes', fcfa(orderVolume), 'stats-chart-outline'],
    ['Pubs actives', sv.ads?.length || 0, 'megaphone-outline'],
  ];
  return (
    <SellerPage navigation={navigation} active="dashboard" user={user} shop={shop}>
      <View style={s.hero}>
        <View style={[s.logo, { backgroundColor: shop?.logo?.color || colors.green }]}>
          <Ionicons name={shop?.logo?.icon || (user ? 'person-outline' : 'storefront')} size={25} color={colors.black} />
        </View>
        <View style={s.heroCopy}>
          <Text style={s.h} numberOfLines={1}>{shop?.name || user?.name || 'Espace vendeur'}</Text>
          {shop?.city ? <Text style={s.shopLocation} numberOfLines={1}>{shop.city}</Text> : null}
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
        <Btn
          light
          t="Créer ma boutique"
          icon="storefront-outline"
          onPress={() => navigation.navigate('SellerShop')}
        />
      )}
      <View style={s.overviewTitle}>
        <Text style={s.eyebrow}>VOTRE ACTIVITÉ</Text>
        <Text style={s.t}>En un coup d’œil</Text>
      </View>
      <View style={s.grid}>
        {stats.map(([label, value, icon]) => (
          <View key={label} style={s.stat}>
            <View style={s.statTop}>
              <Text style={s.statLabel}>{label}</Text>
              <View style={s.statIcon}><Ionicons name={icon} size={17} color={colors.forest} /></View>
            </View>
            <Text style={s.sv} numberOfLines={1}>{value}</Text>
          </View>
        ))}
      </View>
      <Text style={s.statsNote}>Le montant indiqué correspond aux commandes enregistrées.</Text>
      <View style={s.sectionHeader}>
        <View style={s.ordersTitle}>
          <Text style={s.eyebrow}>SUIVI</Text>
          <Text style={s.t}>Commandes récentes</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('SellerTransactions')} accessibilityRole="button">
          <Text style={s.link}>Tout voir</Text>
        </Pressable>
      </View>
      {sellerOrders.length === 0
        ? <View style={s.empty}>
            <View style={s.emptyIcon}><Ionicons name="receipt-outline" size={21} color={colors.forest} /></View>
            <View style={s.emptyCopy}>
              <Text style={s.emptyTitle}>Pas encore de commande</Text>
              <Text style={s.emptyText}>Vos nouvelles commandes apparaîtront ici.</Text>
            </View>
          </View>
        : sellerOrders.slice(0, 4).map((order) => (
          <View key={order.id} style={s.orderRow}>
            <Ionicons name="receipt-outline" size={22} color={colors.forest} />
            <View style={s.orderCopy}>
              <Text numberOfLines={1} style={s.orderName}>{order.sellerItems.map((item) => item.p.name).join(', ')}</Text>
              <Text style={s.orderMeta}>{order.id} • {order.date || 'Date inconnue'}</Text>
            </View>
            <Text style={s.orderAmount}>{fcfa(order.sellerAmount)}</Text>
          </View>
        ))}
    </SellerPage>
  );
}
const s = StyleSheet.create({
  hero: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.white, borderRadius: 19, padding: 14, borderWidth: 1, borderColor: colors.line },
  logo: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  heroCopy: { flex: 1, minWidth: 0, gap: 3 },
  h: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  shopLocation: { color: colors.muted, fontSize: 11 },
  statusRow: { flexDirection: 'row', gap: 6, marginTop: 2, flexWrap: 'wrap' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 4 },
  statusPending: { backgroundColor: '#FFF4DB' },
  statusVerified: { backgroundColor: '#E7F5EC' },
  statusText: { fontSize: 10, fontWeight: '700' },
  statusTextPending: { color: '#8A6418' },
  statusTextVerified: { color: '#167348' },
  overviewTitle: { gap: 2, marginTop: 3 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  t: { fontSize: 17, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48%', minHeight: 92, backgroundColor: colors.white, borderRadius: 17, padding: 13, gap: 6, borderWidth: 1, borderColor: colors.line },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  statLabel: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 14 },
  statIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  sv: { color: colors.forest, fontSize: 19, fontWeight: '900' },
  statsNote: { marginTop: -7, color: colors.muted, fontSize: 10, lineHeight: 14 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  ordersTitle: { gap: 2 },
  link: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line },
  emptyIcon: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  emptyCopy: { flex: 1, gap: 3 },
  emptyTitle: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  emptyText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line },
  orderCopy: { flex: 1, minWidth: 0, gap: 3 },
  orderName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  orderMeta: { color: colors.muted, fontSize: 10 },
  orderAmount: { color: colors.forest, fontSize: 12, fontWeight: '800' },
});
