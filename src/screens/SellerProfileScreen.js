import React from 'react';
import { View, Text, ScrollView, Pressable, Linking, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, sellers } from '../demo';
import { PCard, CertBadge, Btn, Rating } from '../ui';

export default function SellerProfileScreen({ route, navigation }) {
  const x = sellers.find((v) => v.id === route.params.id);
  const list = products.filter((p) => p.seller === x.id);
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={s.page}>
      <View style={s.head}>
        <View style={[s.av, x.logo && { backgroundColor: x.logo.color }]}><Ionicons name={x.logo ? x.logo.icon : 'storefront'} size={36} color={colors.black} /></View>
        <Text style={s.name}>{x.name}</Text>
        {x.cert ? <CertBadge large /> : <Text style={s.uncertified}>Profil non certifié</Text>}
        <View style={s.metaRow}>
          <Rating r={x.rating} />
          <View style={s.location}><Ionicons name="location-outline" size={14} color={colors.muted} /><Text style={s.city}>{x.city}</Text></View>
        </View>
      </View>
      <View style={s.content}>
        <View style={s.aboutCard}>
          <Text style={s.aboutTitle}>À propos de la boutique</Text>
          <Text style={s.description}>{x.desc}</Text>
        </View>
        {x.social && <View style={s.socialRow}>{[['facebook', 'logo-facebook'], ['instagram', 'logo-instagram'], ['tiktok', 'logo-tiktok'], ['whatsapp', 'logo-whatsapp']].filter(([k]) => x.social[k]).map(([k, ic]) => (
          <Pressable key={k} style={s.soc} onPress={() => Linking.openURL(link(k, x.social[k])).catch(() => {})}><Ionicons name={ic} size={22} color={colors.green} /></Pressable>))}</View>}
        {!x.cert && <Btn style={s.certButton} t="Demander la certification" icon="ribbon-outline" onPress={() => navigation.navigate('Certification')} />}
        <View style={s.productsHeader}>
          <Text style={s.h}>Produits de la boutique</Text>
          <Text style={s.productCount}>{list.length}</Text>
        </View>
        <View style={s.products}>{list.map((p) => <View key={p.id} style={s.product}><PCard p={p} /></View>)}</View>
      </View>
    </ScrollView>
  );
}
const link = (k, v) => (/^https?:/.test(v) ? v : k === 'whatsapp' ? `https://wa.me/${v.replace(/\D/g, '')}` : k === 'tiktok' ? `https://www.tiktok.com/@${v.replace('@', '')}` : `https://${k}.com/${v.replace('@', '')}`);
const s = StyleSheet.create({
  page: { paddingBottom: 24 },
  head: { backgroundColor: colors.black, alignItems: 'center', paddingHorizontal: 22, paddingTop: 28, paddingBottom: 24, gap: 10 },
  av: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  name: { maxWidth: '100%', color: colors.white, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  uncertified: { color: '#D6DDD8', fontSize: 12, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
  location: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  city: { color: '#D6DDD8', fontSize: 12 },
  content: { padding: 16 },
  aboutCard: { alignItems: 'center', padding: 16, borderRadius: 16, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line },
  aboutTitle: { color: colors.forest, fontSize: 15, fontWeight: '800', textAlign: 'center', marginBottom: 7 },
  description: { color: colors.muted, lineHeight: 21, textAlign: 'center' },
  socialRow: { flexDirection: 'row', gap: 10, justifyContent: 'center', marginTop: 14 },
  soc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  certButton: { marginTop: 14 },
  productsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
  h: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  productCount: { minWidth: 28, height: 28, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden', borderRadius: 14, paddingHorizontal: 8, backgroundColor: colors.softGreen, color: colors.forest, fontSize: 12, fontWeight: '800' },
  products: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  product: { width: '48.5%' },
});
