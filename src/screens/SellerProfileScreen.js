import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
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
        <View style={s.av}><Ionicons name="storefront" size={36} color={colors.black} /></View>
        <Text style={s.name}>{x.name}</Text>
        {x.cert ? <CertBadge /> : <Text style={{ color: colors.muted }}>Non certifié</Text>}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, alignItems: 'center' }}><Rating r={x.rating} /><Text style={{ color: colors.muted }}>{x.city}</Text></View>
      </View>
      <View style={{ padding: 16 }}>
        <Text style={{ color: colors.muted, lineHeight: 21 }}>{x.desc}</Text>
        {!x.cert && <Btn style={{ marginTop: 14 }} t="Demander la certification" icon="ribbon-outline" onPress={() => navigation.navigate('Certification')} />}
        <Text style={s.h}>Produits ({list.length})</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{list.map((p) => <View key={p.id} style={{ width: '47.5%' }}><PCard p={p} /></View>)}</View>
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  head: { backgroundColor: colors.black, alignItems: 'center', padding: 24, gap: 8 },
  av: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.white, fontSize: 22, fontWeight: '800' }, h: { fontSize: 18, fontWeight: '800', marginVertical: 16 },
});
