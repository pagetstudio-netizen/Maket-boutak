import React, { useState, useLayoutEffect } from 'react';
import { View, Text, TextInput, FlatList, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, sellers, categories } from '../demo';
import { PCard } from '../ui';

const sorts = [['pop', 'Populaires'], ['asc', 'Prix croissant'], ['desc', 'Prix décroissant']];
const prices = [['all', 'Tous les prix', 0, 1e9], ['a', 'Moins de 5 000', 0, 5000], ['b', '5 000 à 20 000', 5000, 20000], ['c', 'Plus de 20 000', 20000, 1e9]];
const Chip = ({ t, on, onPress }) => <Pressable onPress={onPress} style={[s.chip, on && s.on]}><Text style={{ color: on ? colors.green : colors.black, fontWeight: '600' }}>{t}</Text></Pressable>;

export default function CategoryScreen({ route, navigation }) {
  const p0 = route.params || {};
  const [q, setQ] = useState(p0.q || ''); const [cat, setCat] = useState(p0.cat || null); const [sort, setSort] = useState('pop');
  const [certOnly, setCertOnly] = useState(false); const [top, setTop] = useState(false); const [pr, setPr] = useState('all'); const [showF, setShowF] = useState(!!p0.filter);
  useLayoutEffect(() => navigation.setOptions({ title: cat || 'Tous les produits' }), [cat]);
  const [, , lo, hi] = prices.find((x) => x[0] === pr);
  let list = products.filter((p) => (!cat || p.cat === cat) && p.name.toLowerCase().includes(q.toLowerCase()) && p.price >= lo && p.price < hi && (!top || p.rating >= 4.6));
  if (certOnly) list = list.filter((p) => sellers.find((x) => x.id === p.seller)?.cert);
  list = [...list].sort((a, b) => sort === 'asc' ? a.price - b.price : sort === 'desc' ? b.price - a.price : b.rating - a.rating);
  const nF = (cat ? 1 : 0) + (certOnly ? 1 : 0) + (top ? 1 : 0) + (pr !== 'all' ? 1 : 0);
  const reset = () => { setCat(null); setCertOnly(false); setTop(false); setPr('all'); };
  return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
       <View style={{ padding: 16, paddingBottom: 4 }}>
        <View style={s.search}><Ionicons name="search" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder="Rechercher" />
          <Pressable onPress={() => setShowF(!showF)} accessibilityLabel="Filtres"><Ionicons name="options-outline" size={22} color={colors.black} />{nF > 0 && <View style={s.badge}><Text style={{ fontSize: 10, fontWeight: '800' }}>{nF}</Text></View>}</Pressable></View>
        {showF && (
          <View style={s.panel}>
            <Text style={s.lab}>Catégorie</Text>
            <View style={s.wrap}><Chip t="Toutes" on={!cat} onPress={() => setCat(null)} />{categories.map((c) => <Chip key={c.name} t={c.name} on={cat === c.name} onPress={() => setCat(c.name)} />)}</View>
            <Text style={s.lab}>Prix (FCFA)</Text>
            <View style={s.wrap}>{prices.map(([k, t]) => <Chip key={k} t={t} on={pr === k} onPress={() => setPr(k)} />)}</View>
            <Text style={s.lab}>Autres</Text>
            <View style={s.wrap}><Chip t="Vendeurs certifiés" on={certOnly} onPress={() => setCertOnly(!certOnly)} /><Chip t="Note 4,6 et plus" on={top} onPress={() => setTop(!top)} /></View>
            <Pressable onPress={reset}><Text style={{ fontWeight: '700', textAlign: 'center', marginTop: 6 }}>Réinitialiser</Text></Pressable>
          </View>
        )}
        <FlatList horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} data={sorts} keyExtractor={(x) => x[0]}
          renderItem={({ item }) => <Chip t={item[1]} on={sort === item[0]} onPress={() => setSort(item[0])} />} />
        <Text style={{ color: colors.muted, marginTop: 8 }}>{list.length} produit(s)</Text>
      </View>
      <FlatList data={list} numColumns={2} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16 }} columnWrapperStyle={{ gap: 12 }}
        ListEmptyComponent={<Text style={{ textAlign: 'center', color: colors.muted, marginTop: 40 }}>Aucun produit trouvé.</Text>}
        renderItem={({ item }) => <PCard p={item} />} />
    </View>
  );
}
const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, paddingHorizontal: 13, height: 48 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginRight: 8 }, on: { backgroundColor: colors.forest, borderColor: colors.forest },
  panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, marginTop: 10 }, lab: { fontWeight: '800', color: colors.forest, marginVertical: 8 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { position: 'absolute', top: -6, right: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
