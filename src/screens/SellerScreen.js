import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, tints } from '../theme';
import { products, fcfa } from '../demo';
import { useCart } from '../cart';

// Tableau de bord vendeur (données locales : produits, commandes passées dans cette session).
const kyc = { unavailable: ['Vérification après Supabase', '#6B7280'], verified: ['KYC vérifié', '#0BBE55'] };
const tiles = [['Boutique', 'storefront-outline', 'SellerShop'], ['Produits', 'cube-outline', 'SellerProducts'], ['TEKO Ads', 'megaphone-outline', 'SellerAds'],
  ['Codes promo', 'pricetag-outline', 'SellerCodes'], ['Certification', 'ribbon-outline', 'Certification'], ['Avis', 'star-outline', 'SellerReviews'],
  ['Mon profil', 'person-outline', 'ProfileEdit'], ['Paramètres', 'settings-outline', 'Settings']];

export default function SellerScreen({ navigation }) {
  const { user, sv, orders, hasVerifiedKyc } = useCart(); const shop = sv.shop;
  const mine = products.filter((p) => p.seller === 'me');
  const sold = orders.flatMap((o) => o.items.filter((i) => i.p.seller === 'me').map((i) => ({ ...i, o })));
  const steps = [['Vérifier mon identité (KYC)', hasVerifiedKyc, 'SellerKyc'], ['Créer ma boutique', !!shop, 'SellerShop'], ['Publier un produit', mine.length > 0, 'SellerProductForm'], ['Devenir vendeur certifié', !!sv.cert, 'Certification']];
  const done = steps.filter((x) => x[1]).length; const k = kyc[hasVerifiedKyc ? 'verified' : 'unavailable'];
  const stats = [['Produits', mine.length, 'cube-outline'], ['Ventes', sold.length, 'receipt-outline'], ['Revenus', fcfa(sold.reduce((a, i) => a + i.p.price * i.q, 0)), 'cash-outline'], ['Pubs actives', sv.ads.length, 'megaphone-outline']];
  return (
    <ScrollView style={{ backgroundColor: '#F7F9FB' }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={s.hero}>
        <View style={[s.logo, { backgroundColor: shop?.logo.color || colors.green }]}><Ionicons name={shop?.logo.icon || 'storefront'} size={34} color={colors.black} /></View>
        <View style={{ flex: 1 }}><Text style={s.h}>{shop ? shop.name : `Bienvenue${user ? `, ${user.name}` : ''}`}</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <View style={[s.pill, { backgroundColor: k[1] }]}><Text style={s.pt}>{k[0]}</Text></View>
            {sv.cert && <View style={[s.pill, { backgroundColor: colors.green }]}><Text style={[s.pt, { color: colors.black }]}>Certifié</Text></View>}</View></View>
      </View>
      <View style={s.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={s.t}>Démarrage de votre boutique</Text><Text style={{ fontWeight: '800' }}>{done}/4</Text></View>
        <View style={s.bar}><View style={[s.fill, { width: `${done * 25}%` }]} /></View>
        {steps.map(([t, ok, to]) => (
          <Pressable key={t} style={s.step} onPress={() => navigation.navigate(to)}><Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={ok ? '#0BBE55' : colors.muted} />
            <Text style={{ flex: 1, textDecorationLine: ok ? 'line-through' : 'none', color: ok ? colors.muted : colors.black }}>{t}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Pressable>))}
      </View>
      <View style={s.grid}>{stats.map(([l, v, ic]) => <View key={l} style={s.stat}><Ionicons name={ic} size={20} color={colors.green} /><Text style={s.sv} numberOfLines={1}>{v}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>)}</View>
      <Text style={s.t}>Gérer</Text>
      <View style={s.grid}>{tiles.map(([l, ic, to], i) => (
        <Pressable key={l} style={s.tile} onPress={() => navigation.navigate(to)}><View style={[s.ti, { backgroundColor: tints[i % tints.length] }]}><Ionicons name={ic} size={26} color={colors.black} /></View><Text style={{ fontWeight: '700', fontSize: 12 }}>{l}</Text></Pressable>))}</View>
      <Text style={s.t}>Commandes récentes</Text>
      {sold.length === 0 ? <Text style={{ color: colors.muted }}>Aucune commande sur vos produits pour le moment.</Text> : sold.slice(0, 4).map((i, n) => (
        <View key={n} style={s.step}><Ionicons name="receipt-outline" size={22} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i.p.name} × {i.q}</Text><Text style={{ color: colors.muted }}>{i.o.id} • {i.o.date}</Text></View><Text style={{ fontWeight: '800' }}>{fcfa(i.p.price * i.q)}</Text></View>))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  hero: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.black, borderRadius: 22, padding: 18 }, logo: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  h: { color: colors.white, fontSize: 19, fontWeight: '800' }, pill: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 }, pt: { color: colors.white, fontSize: 11, fontWeight: '800' },
  card: { backgroundColor: colors.white, borderRadius: 18, padding: 14, gap: 8, borderWidth: 1, borderColor: '#EEF0F3' }, t: { fontSize: 17, fontWeight: '800' },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surface }, fill: { height: 8, borderRadius: 4, backgroundColor: colors.green }, step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, stat: { width: '48%', backgroundColor: colors.black, borderRadius: 16, padding: 14, gap: 4 }, sv: { color: colors.white, fontSize: 17, fontWeight: '800' },
  tile: { width: '31%', backgroundColor: colors.white, borderRadius: 16, padding: 12, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#EEF0F3' }, ti: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
