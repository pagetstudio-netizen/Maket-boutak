import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, tints } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn } from '../ui';
import { SellerNotice, SellerPage } from './SellerShared';
import { getSellerOrders } from './SellerFinanceScreens';

// Tableau de bord vendeur (données locales : produits, commandes passées dans cette session).
const kyc = { unavailable: ['Identité non vérifiée', '#8A6418'], verified: ['Identité vérifiée', '#0BBE55'] };
const tiles = [['Boutique', 'storefront-outline', 'SellerShop'], ['Produits', 'cube-outline', 'SellerProducts'],
  ['Codes promo', 'pricetag-outline', 'SellerCodes'], ['Paramètres', 'settings-outline', 'Settings'],
  ['TEKO Ads', 'megaphone-outline', 'SellerAds'], ['Certification', 'ribbon-outline', 'Certification'],
  ['Avis', 'star-outline', 'SellerReviews'], ['Mon profil', 'person-outline', 'ProfileEdit']];

export default function SellerScreen({ navigation }) {
  const { user, sv, orders, hasVerifiedKyc } = useCart();
  const shop = sv.shop;
  const mine = sv.products || [];
  const sellerOrders = getSellerOrders(orders);
  const orderVolume = sellerOrders.reduce((sum, order) => sum + order.sellerAmount, 0);
  const steps = [
    ['Consulter la vérification d’identité', hasVerifiedKyc, 'SellerKyc'],
    ['Préparer ma boutique', !!shop, 'SellerShop'],
    ['Préparer un produit', mine.length > 0, 'SellerProducts'],
    ['Créer un code de réduction', (sv.sellerCodes || []).length > 0, 'SellerCodes'],
  ];
  const done = steps.filter((x) => x[1]).length; const k = kyc[hasVerifiedKyc ? 'verified' : 'unavailable'];
  const stats = [
    ['Produits', mine.length, 'cube-outline'],
    ['Commandes', sellerOrders.length, 'receipt-outline'],
    ['Volume commandes', fcfa(orderVolume), 'stats-chart-outline'],
    ['Pubs actives', sv.ads.length, 'megaphone-outline'],
  ];
  return (
    <SellerPage navigation={navigation} active="dashboard">
      <View style={s.hero}>
        <View style={[s.logo, { backgroundColor: shop?.logo?.color || colors.green }]}><Ionicons name={shop?.logo?.icon || 'storefront'} size={34} color={colors.black} /></View>
        <View style={{ flex: 1 }}><Text style={s.h}>{shop ? shop.name : `Bienvenue${user ? `, ${user.name}` : ''}`}</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <View style={[s.pill, { backgroundColor: k[1] }]}><Text style={s.pt}>{k[0]}</Text></View>
            {shop && <View style={[s.pill, { backgroundColor: '#4B5F54' }]}><Text style={s.pt}>Brouillon local</Text></View>}
            {sv.cert && <View style={[s.pill, { backgroundColor: colors.green }]}><Text style={[s.pt, { color: colors.black }]}>Certifié</Text></View>}</View></View>
      </View>
      {!hasVerifiedKyc && (
        <SellerNotice title="Le KYC n’est pas requis pour créer une boutique de test" tone="info">
          La vérification d’identité reste disponible séparément. Les boutiques créées ici restent des brouillons locaux, privés et non synchronisés.
        </SellerNotice>
      )}
      {!shop && (
        <Btn
          light
          t="Créer ma boutique pour tester"
          icon="storefront-outline"
          onPress={() => navigation.navigate('SellerShop')}
        />
      )}
      <SellerNotice title="Les paiements ne sont pas encore connectés" tone="warning">
        Le volume affiché correspond aux commandes enregistrées, pas à des revenus encaissés. Les soldes et retraits restent indisponibles.
      </SellerNotice>
      <View style={s.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={s.t}>Démarrage de votre boutique</Text><Text style={{ fontWeight: '800' }}>{done}/4</Text></View>
        <View style={s.bar}><View style={[s.fill, { width: `${done * 25}%` }]} /></View>
        {steps.map(([t, ok, to]) => (
          <Pressable key={t} style={s.step} onPress={() => navigation.navigate(to)}><Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={ok ? '#0BBE55' : colors.muted} />
            <Text style={{ flex: 1, textDecorationLine: ok ? 'line-through' : 'none', color: ok ? colors.muted : colors.black }}>{t}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Pressable>))}
      </View>
      <View style={s.grid}>{stats.map(([l, v, ic]) => <View key={l} style={s.stat}><Ionicons name={ic} size={20} color={colors.green} /><Text style={s.sv} numberOfLines={1}>{v}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>)}</View>
      <View style={s.sectionHeader}>
        <Text style={s.t}>Actions rapides</Text>
        <Pressable onPress={() => navigation.navigate('SellerReports')} accessibilityRole="button">
          <Text style={s.link}>Rapport mensuel</Text>
        </Pressable>
      </View>
      <View style={s.grid}>{[
        ['Commandes', 'receipt-outline', 'SellerTransactions'],
        ['Solde', 'wallet-outline', 'SellerWallet'],
        ['Rapport', 'document-text-outline', 'SellerReports'],
        ['Boutique', 'storefront-outline', 'SellerShop'],
        ['Produits', 'cube-outline', 'SellerProducts'],
        ['Tous les outils', 'menu-outline', 'SellerTools'],
      ].map(([l, ic, to], i) => (
        <Pressable key={l} style={s.tile} onPress={() => navigation.navigate(to)}><View style={[s.ti, { backgroundColor: tints[i % tints.length] }]}><Ionicons name={ic} size={26} color={colors.black} /></View><Text style={{ fontWeight: '700', fontSize: 12, textAlign: 'center' }}>{l}</Text></Pressable>))}</View>
      <Text style={s.t}>Raccourcis boutique</Text>
      <View style={s.grid}>{tiles.map(([l, ic, to], i) => (
        <Pressable key={l} style={s.tile} onPress={() => navigation.navigate(to)}><View style={[s.ti, { backgroundColor: tints[i % tints.length] }]}><Ionicons name={ic} size={26} color={colors.black} /></View><Text style={{ fontWeight: '700', fontSize: 12 }}>{l}</Text></Pressable>))}</View>
      <View style={s.sectionHeader}>
        <Text style={s.t}>Commandes récentes</Text>
        <Pressable onPress={() => navigation.navigate('SellerTransactions')} accessibilityRole="button">
          <Text style={s.link}>Tout voir</Text>
        </Pressable>
      </View>
      {sellerOrders.length === 0
        ? <Text style={{ color: colors.muted, lineHeight: 18 }}>Aucune commande contenant vos produits pour le moment. Les produits en brouillon ne sont pas encore visibles par les clients.</Text>
        : sellerOrders.slice(0, 4).map((order) => (
          <View key={order.id} style={s.step}>
            <Ionicons name="receipt-outline" size={22} color={colors.forest} />
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontWeight: '700' }}>{order.sellerItems.map((item) => item.p.name).join(', ')}</Text><Text style={{ color: colors.muted }}>{order.id} • {order.date || 'Date inconnue'}</Text></View>
            <Text style={{ fontWeight: '800' }}>{fcfa(order.sellerAmount)}</Text>
          </View>
        ))}
    </SellerPage>
  );
}
const s = StyleSheet.create({
  hero: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.black, borderRadius: 22, padding: 18 }, logo: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  h: { color: colors.white, fontSize: 19, fontWeight: '800' }, pill: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 }, pt: { color: colors.white, fontSize: 11, fontWeight: '800' },
  card: { backgroundColor: colors.white, borderRadius: 18, padding: 14, gap: 8, borderWidth: 1, borderColor: '#EEF0F3' }, t: { fontSize: 17, fontWeight: '800' },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surface }, fill: { height: 8, borderRadius: 4, backgroundColor: colors.green }, step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, stat: { width: '48%', backgroundColor: colors.black, borderRadius: 16, padding: 14, gap: 4 }, sv: { color: colors.white, fontSize: 17, fontWeight: '800' },
  tile: { width: '31%', backgroundColor: colors.white, borderRadius: 16, padding: 12, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#EEF0F3' }, ti: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  link: { color: colors.forest, fontSize: 12, fontWeight: '800' },
});
