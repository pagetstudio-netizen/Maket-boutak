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
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.canvas }}>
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
          <View style={s.sellerCard}>
            <View style={s.sellerInfo}>
              <View style={s.av}><Ionicons name="storefront-outline" size={22} color={colors.green} /></View>
              <View style={s.sellerCopy}>
                <Text numberOfLines={1} style={s.sellerName}>{sel.name}</Text>
                <Text style={s.sellerCity}>{sel.city}</Text>
                <View style={s.sellerRating}><Rating r={sel.rating} /></View>
                {sel.cert && <CertBadge />}
              </View>
            </View>
            <Pressable
              style={s.sellerButton}
              onPress={() => navigation.navigate('SellerProfile', { id: sel.id })}
              accessibilityRole="button"
              accessibilityLabel={`Voir le détail de la boutique ${sel.name}`}>
              <Text style={s.sellerButtonText}>Voir le détail de la boutique</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.green} />
            </Pressable>
          </View>
          <Text style={s.h}>Avis clients</Text>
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
  r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, name: { fontSize: 23, fontWeight: '800', flex: 1, color: colors.forest },
  fav: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  price: { fontSize: 26, fontWeight: '900', color: colors.forest, marginVertical: 10 }, h: { fontSize: 18, fontWeight: '800', color: colors.forest, marginTop: 23, marginBottom: 10 },
  spec: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line },
  sellerCard: { gap: 14, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 },
  sellerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sellerCopy: { flex: 1, minWidth: 0, gap: 5 },
  sellerName: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  sellerCity: { color: colors.muted, fontSize: 12 },
  sellerRating: { alignSelf: 'flex-start' },
  sellerButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.forest },
  sellerButtonText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  av: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  rev: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 13, marginBottom: 8, gap: 4 },
  bar: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.canvas, borderTopWidth: 1, borderColor: colors.line },
});
