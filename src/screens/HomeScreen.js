import React, { useState } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Pressable, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, tints, catTint } from '../theme';
import { categories, products, ads } from '../demo';
import { useCart } from '../cart';
import { icons } from '../icons';
import { PCard } from '../ui';

export default function HomeScreen({ navigation }) {
  const { user } = useCart();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const bw = width - 32;
  const go = (p) => navigation.navigate('Category', p);
  const shortcuts = [
    ['Catalogue', 'catalogue', () => go({})], ['Commandes', 'commandes', () => navigation.navigate('Commandes')],
    ['Favoris', 'favoris', () => navigation.navigate('Favoris')], ['Suivi', 'suivi', () => navigation.navigate('Tracking')],
    ['Panier', 'panier', () => navigation.navigate('Panier')], ['Inviter', 'inviter', () => navigation.navigate('Invite')],
    ['Assistance', 'assistance', () => navigation.navigate('Support')], ['Contact', 'contact', () => navigation.navigate('Contact')],
  ];
  const H = ({ t, onPress }) => (
    <View style={s.hr}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={s.bar} /><Text style={s.h2}>{t}</Text></View>{onPress && <Pressable style={s.more} onPress={onPress}><Text style={{ fontWeight: '700', fontSize: 12 }}>Voir tout</Text></Pressable>}</View>
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: '#F7F9FB' }}>
      <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        <View style={s.top}>
          <View><Text style={{ color: colors.muted }}>Bonjour{user ? `, ${user.name}` : ''}</Text><Text style={s.logo}>TEKO</Text></View>
          <Pressable style={s.bell} onPress={() => navigation.navigate('Notifications')}><Ionicons name="notifications-outline" size={22} color={colors.green} /></Pressable>
        </View>
        <View style={s.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder="Rechercher un produit ou une boutique" returnKeyType="search" onSubmitEditing={() => go({ q })} />
          <Pressable onPress={() => go({ q, filter: true })} accessibilityLabel="Filtres"><Ionicons name="options-outline" size={20} color={colors.black} /></Pressable>
        </View>
        <FlatList data={ads} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(_, i) => String(i)} style={{ marginTop: 16 }}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / bw))}
          renderItem={({ item }) => (
            <Pressable onPress={() => go({ cat: item.cat })}><Image source={item.img} style={{ width: bw, height: bw * 0.407, borderRadius: 20 }} /></Pressable>
          )} />
        <View style={s.dots}>{ads.map((_, i) => <View key={i} style={[s.dot, i === page && { backgroundColor: colors.black, width: 18 }]} />)}</View>
        <View style={s.short}>
          {shortcuts.map(([label, key, onPress], i) => (
            <Pressable key={key} style={s.shortItem} onPress={onPress} accessibilityLabel={label}>
              <View style={[s.tile, { backgroundColor: tints[i % tints.length] }]}><Image source={icons[key]} style={s.ic} resizeMode="contain" /></View>
              <Text numberOfLines={1} style={s.shortT}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <H t="Catégories" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {categories.map((c) => (
            <Pressable key={c.name} style={{ alignItems: 'center', width: 92 }} onPress={() => go({ cat: c.name })}>
              <View style={[s.tile, { backgroundColor: catTint[c.name] }]}><Image source={icons[c.name]} style={s.ic} resizeMode="contain" /></View>
              <Text numberOfLines={1} style={{ fontSize: 12, marginTop: 6, textAlign: 'center' }}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {products.some((p) => p.sponsored) && <><H t="TEKO Ads" /><FlatList horizontal data={products.filter((p) => p.sponsored)} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} />} /></>}
        <H t="Produits populaires" onPress={() => go({})} />
        <FlatList horizontal data={[...products].sort((a, b) => b.rating - a.rating).slice(0, 8)} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} />} />
        <H t="Nouveautés" onPress={() => go({})} />
        <View style={s.grid}>{[...products].reverse().slice(0, 8).map((p) => <PCard key={p.id} p={p} w="48%" />)}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  short: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, rowGap: 14 }, shortItem: { width: '25%', alignItems: 'center' },
  shortT: { fontSize: 12, fontWeight: '600', marginTop: 6, textAlign: 'center', minWidth: 70 },
  tile: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, ic: { width: 42, height: 42 },
  bar: { width: 5, height: 20, borderRadius: 3, backgroundColor: colors.green }, more: { backgroundColor: '#E8FFF0', paddingHorizontal: 12, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  logo: { fontSize: 28, fontWeight: '900' }, bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, paddingHorizontal: 12, height: 48 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D1D5DB' },
  hr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 12 }, h2: { fontSize: 18, fontWeight: '800' },
  cat: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12, marginBottom: 10 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
