import React from 'react';
import { View, Text, FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { products, sellers, fcfa } from '../demo';
import { useCart } from '../cart';
import { Img, Btn, Rating, CertBadge } from '../ui';

export default function ProductScreen({ route, navigation }) {
  const p = products.find((x) => x.id === route.params.id);
  const sel = sellers.find((x) => x.id === p.seller);
  const { favs, toggleFav, add } = useCart();
  const { width } = useWindowDimensions();
  const f = favs.includes(p.id);
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView>
        <FlatList horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={p.gallery} keyExtractor={(_, i) => String(i)}
          renderItem={({ item, index }) => <Img uri={item || p.image} icon={p.icon} n={(parseInt(p.id, 10) || 1) + index} size={90} style={{ width, height: 280 }} />} />
        <View style={{ padding: 16 }}>
          <View style={s.r}><Text style={s.name}>{p.name}</Text>
            <Pressable onPress={() => toggleFav(p.id)} style={s.fav}><Ionicons name={f ? 'heart' : 'heart-outline'} size={22} color={f ? '#E11D48' : colors.black} /></Pressable></View>
          <Rating r={p.rating} />
          <Text style={s.price}>{fcfa(p.price)}</Text>
          {p.promo > 0 && <Text style={{ color: '#FF5C8A', fontWeight: '700', marginBottom: 8 }}>{fcfa(p.oldPrice)} barré, soit -{p.promo}%</Text>}
          <Text style={{ color: colors.muted, lineHeight: 21 }}>{p.desc}</Text>
          <Text style={s.h}>Caractéristiques</Text>
          {p.specs.map(([k, v]) => <View key={k} style={s.spec}><Text style={{ color: colors.muted }}>{k}</Text><Text style={{ fontWeight: '600' }}>{v}</Text></View>)}
          <Text style={s.h}>Vendeur</Text>
          <Pressable style={s.seller} onPress={() => navigation.navigate('SellerProfile', { id: sel.id })}>
            <View style={s.av}><Ionicons name="storefront-outline" size={22} color={colors.green} /></View>
            <View style={{ flex: 1, gap: 3 }}><Text style={{ fontWeight: '700' }}>{sel.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{sel.city}</Text>{sel.cert && <CertBadge />}</View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <Text style={s.h}>Avis clients (fictifs)</Text>
          {p.reviews.map(([n, r, t]) => <View key={n} style={s.rev}><View style={s.r}><Text style={{ fontWeight: '700' }}>{n}</Text><Rating r={r} /></View><Text style={{ color: colors.muted }}>{t}</Text></View>)}
        </View>
      </ScrollView>
      <View style={s.bar}>
        <Btn light t="Ajouter" icon="cart-outline" style={{ flex: 1 }} onPress={() => { add(p); navigation.navigate('Client', { screen: 'Panier' }); }} />
        <Btn t="Acheter" icon="flash-outline" style={{ flex: 1 }} onPress={() => { add(p); navigation.navigate('Checkout'); }} />
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, name: { fontSize: 22, fontWeight: '800', flex: 1 },
  fav: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  price: { fontSize: 24, fontWeight: '900', marginVertical: 10 }, h: { fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 10 },
  spec: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderColor: colors.surface },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  rev: { backgroundColor: colors.surface, borderRadius: 14, padding: 12, marginBottom: 8, gap: 4 },
  bar: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderColor: colors.surface },
});
