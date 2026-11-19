import React, { useState, useLayoutEffect } from 'react';
import { View, Text, TextInput, FlatList, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, sellers, categories } from '../demo';
import { EmptyStateIllustration, PCard, SelectField } from '../ui';

const sorts = [['pop', 'Populaires'], ['asc', 'Prix croissant'], ['desc', 'Prix décroissant']];
const prices = [['all', 'Tous les prix', 0, 1e9], ['a', 'Moins de 5 000', 0, 5000], ['b', '5 000 à 20 000', 5000, 20000], ['c', 'Plus de 20 000', 20000, 1e9]];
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
            <SelectField
              label="Catégorie"
              value={cat || 'all'}
              options={[{ value: 'all', label: 'Toutes les catégories' }, ...categories.map((category) => ({ value: category.name, label: category.name, icon: category.icon }))]}
              onChange={(value) => setCat(value === 'all' ? null : value)}
              searchable
            />
            <SelectField
              label="Prix (FCFA)"
              value={pr}
              options={prices.map(([value, label]) => ({ value, label }))}
              onChange={setPr}
            />
            <SelectField
              label="Autres filtres"
              value={[...(certOnly ? ['certified'] : []), ...(top ? ['top'] : [])]}
              options={[
                { value: 'certified', label: 'Vendeurs certifiés', icon: 'checkmark-circle-outline' },
                { value: 'top', label: 'Note 4,6 et plus', icon: 'star-outline' },
              ]}
              onChange={(values) => { setCertOnly(values.includes('certified')); setTop(values.includes('top')); }}
              multiple
              placeholder="Aucun filtre supplémentaire"
            />
            <Pressable onPress={reset}><Text style={{ fontWeight: '700', textAlign: 'center', marginTop: 6 }}>Réinitialiser</Text></Pressable>
          </View>
        )}
        <SelectField
          label="Trier par"
          value={sort}
          options={sorts.map(([value, label]) => ({ value, label }))}
          onChange={setSort}
        />
        <Text style={{ color: colors.muted, marginTop: 8 }}>{list.length} produit(s)</Text>
      </View>
      <FlatList data={list} numColumns={2} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16 }} columnWrapperStyle={{ gap: 12 }}
        ListEmptyComponent={<View style={s.emptyResults}><EmptyStateIllustration variant="lost" width={190} height={140} /><Text style={s.emptyText}>Aucun produit trouvé. Essayez d’autres mots ou filtres.</Text></View>}
        renderItem={({ item }) => <PCard p={item} />} />
    </View>
  );
}
const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, paddingHorizontal: 13, height: 48 },
  panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, marginTop: 10, gap: 12 },
  badge: { position: 'absolute', top: -6, right: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  emptyResults: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 25, gap: 9 },
  emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
});
