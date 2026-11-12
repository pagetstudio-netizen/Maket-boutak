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
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={s.head}>
        <View style={[s.av, x.logo && { backgroundColor: x.logo.color }]}><Ionicons name={x.logo ? x.logo.icon : 'storefront'} size={36} color={colors.black} /></View>
        <Text style={s.name}>{x.name}</Text>
        {x.cert ? <CertBadge /> : <Text style={{ color: colors.muted }}>Non certifié</Text>}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, alignItems: 'center' }}><Rating r={x.rating} /><Text style={{ color: colors.muted }}>{x.city}</Text></View>
      </View>
      <View style={{ padding: 16 }}>
        <Text style={{ color: colors.muted, lineHeight: 21 }}>{x.desc}</Text>
        {x.social && <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>{[['facebook', 'logo-facebook'], ['instagram', 'logo-instagram'], ['tiktok', 'logo-tiktok'], ['whatsapp', 'logo-whatsapp']].filter(([k]) => x.social[k]).map(([k, ic]) => (
          <Pressable key={k} style={s.soc} onPress={() => Linking.openURL(link(k, x.social[k])).catch(() => {})}><Ionicons name={ic} size={22} color={colors.green} /></Pressable>))}</View>}
        {!x.cert && <Btn style={{ marginTop: 14 }} t="Demander la certification" icon="ribbon-outline" onPress={() => navigation.navigate('Certification')} />}
        <Text style={s.h}>Produits ({list.length})</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{list.map((p) => <View key={p.id} style={{ width: '47.5%' }}><PCard p={p} /></View>)}</View>
      </View>
    </ScrollView>
  );
}
const link = (k, v) => (/^https?:/.test(v) ? v : k === 'whatsapp' ? `https://wa.me/${v.replace(/\D/g, '')}` : k === 'tiktok' ? `https://www.tiktok.com/@${v.replace('@', '')}` : `https://${k}.com/${v.replace('@', '')}`);
const s = StyleSheet.create({
  soc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  head: { backgroundColor: colors.black, alignItems: 'center', padding: 24, gap: 8 },
  av: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.white, fontSize: 22, fontWeight: '800' }, h: { fontSize: 18, fontWeight: '800', marginVertical: 16 },
});
