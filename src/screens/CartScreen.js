import React from 'react';
import { View, Text, FlatList, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Img, Btn } from '../ui';

export default function CartScreen({ navigation }) {
  const { items, setQty, remove, total } = useCart();
  const Q = ({ ic, d, id }) => <Pressable style={s.q} onPress={() => setQty(id, d)}><Ionicons name={ic} size={16} color={colors.black} /></Pressable>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.white }}>
      <Text style={s.h1}>Mon panier</Text>
      {items.length === 0 ? (
        <View style={s.empty}><Ionicons name="cart-outline" size={64} color={colors.muted} /><Text style={{ color: colors.muted, marginVertical: 12 }}>Votre panier est vide.</Text>
          <Btn t="Découvrir les produits" onPress={() => navigation.navigate('Category', {})} /></View>
      ) : (
        <>
          <FlatList data={items} keyExtractor={(i) => i.p.id} contentContainerStyle={{ padding: 16 }}
            renderItem={({ item: { p, q } }) => (
              <View style={s.item}>
                <Img uri={p.image} icon={p.icon} n={parseInt(p.id, 10) || 1} size={24} style={s.ico} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontWeight: '700' }} numberOfLines={1}>{p.name}</Text><Text style={{ color: colors.muted }}>{fcfa(p.price)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Q ic="remove" d={-1} id={p.id} /><Text style={{ fontWeight: '700' }}>{q}</Text><Q ic="add" d={1} id={p.id} /></View>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 10 }}><Text style={{ fontWeight: '800' }}>{fcfa(p.price * q)}</Text>
                  <Pressable onPress={() => remove(p.id)} accessibilityLabel="Supprimer"><Ionicons name="trash-outline" size={20} color="#E11D48" /></Pressable></View>
              </View>
            )} />
          <View style={{ padding: 16 }}>
            <View style={s.tot}><Text style={{ fontSize: 16 }}>Sous-total</Text><Text style={{ fontSize: 20, fontWeight: '900' }}>{fcfa(total)}</Text></View>
            <Btn t="Passer la commande" icon="arrow-forward" onPress={() => navigation.navigate('Checkout')} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '800', padding: 16 }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.surface },
  ico: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden' }, q: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  tot: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
});
