import React, { useState, useLayoutEffect } from 'react';
import { View, Text, TextInput, FlatList, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, sellers } from '../demo';
import { PCard } from '../ui';

const sorts = [['pop', 'Populaires'], ['asc', 'Prix croissant'], ['desc', 'Prix décroissant']];
export default function CategoryScreen({ route, navigation }) {
  const { cat, q: q0 } = route.params || {};
  const [q, setQ] = useState(q0 || '');
  const [sort, setSort] = useState('pop');
  const [certOnly, setCertOnly] = useState(false);
  useLayoutEffect(() => navigation.setOptions({ title: cat || 'Tous les produits' }), [cat]);
  let list = products.filter((p) => (!cat || p.cat === cat) && p.name.toLowerCase().includes(q.toLowerCase()));
  if (certOnly) list = list.filter((p) => sellers.find((x) => x.id === p.seller)?.cert);
  list = [...list].sort((a, b) => sort === 'asc' ? a.price - b.price : sort === 'desc' ? b.price - a.price : b.rating - a.rating);
  const Chip = ({ t, on, onPress }) => <Pressable onPress={onPress} style={[s.chip, on && s.on]}><Text style={{ color: on ? colors.green : colors.black, fontWeight: '600' }}>{t}</Text></Pressable>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <View style={s.search}><Ionicons name="search" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder="Rechercher" /></View>
        <FlatList horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} data={sorts} keyExtractor={(x) => x[0]}
          ListFooterComponent={<Chip t="Vendeurs certifiés" on={certOnly} onPress={() => setCertOnly(!certOnly)} />}
          renderItem={({ item }) => <Chip t={item[1]} on={sort === item[0]} onPress={() => setSort(item[0])} />} />
      </View>
      <FlatList data={list} numColumns={2} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16 }} columnWrapperStyle={{ gap: 12 }}
        ListEmptyComponent={<Text style={{ textAlign: 'center', color: colors.muted, marginTop: 40 }}>Aucun produit trouvé.</Text>}
        renderItem={({ item }) => <PCard p={item} />} />
    </View>
  );
}
const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 12, height: 46 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginRight: 8 }, on: { backgroundColor: colors.black },
});
