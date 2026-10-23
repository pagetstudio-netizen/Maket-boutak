import React, { useState } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Pressable, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { categories, products, sellers, ads } from '../demo';
import { useCart } from '../cart';
import { PCard, CertBadge } from '../ui';

export default function HomeScreen({ navigation }) {
  const { user } = useCart();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const bw = width - 32;
  const go = (p) => navigation.navigate('Category', p);
  const H = ({ t, onPress }) => (
    <View style={s.hr}><Text style={s.h2}>{t}</Text>{onPress && <Pressable onPress={onPress}><Text style={{ fontWeight: '700' }}>Voir tout</Text></Pressable>}</View>
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        <View style={s.top}>
          <View><Text style={{ color: colors.muted }}>Bonjour{user ? `, ${user.name}` : ''}</Text><Text style={s.logo}>TEKO</Text></View>
          <Pressable style={s.bell} onPress={() => navigation.navigate('Notifications')}><Ionicons name="notifications-outline" size={22} color={colors.green} /></Pressable>
        </View>
        <View style={s.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder="Rechercher un produit ou une boutique" returnKeyType="search" onSubmitEditing={() => go({ q })} />
          <Pressable onPress={() => go({ q })}><Ionicons name="options-outline" size={20} color={colors.black} /></Pressable>
        </View>
        <FlatList data={ads} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(_, i) => String(i)} style={{ marginTop: 16 }}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / bw))}
          renderItem={({ item }) => (
            <Pressable onPress={() => go({ cat: item.cat })}><Image source={item.img} style={{ width: bw, height: bw * 0.407, borderRadius: 20 }} /></Pressable>
          )} />
        <View style={s.dots}>{ads.map((_, i) => <View key={i} style={[s.dot, i === page && { backgroundColor: colors.black, width: 18 }]} />)}</View>
        <H t="Catégories" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {categories.map((c) => (
            <Pressable key={c.name} style={{ alignItems: 'center', marginRight: 16 }} onPress={() => go({ cat: c.name })}>
              <View style={s.cat}><Ionicons name={c.icon} size={26} color={colors.green} /></View>
              <Text style={{ fontSize: 12, marginTop: 6 }}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <H t="Produits populaires" onPress={() => go({})} />
        <FlatList horizontal data={[...products].sort((a, b) => b.rating - a.rating).slice(0, 8)} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} />} />
        <H t="Nouveautés" onPress={() => go({})} />
        <FlatList horizontal data={[...products].reverse().slice(0, 8)} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} />} />
        <H t="Vendeurs certifiés" />
        {sellers.filter((x) => x.cert).map((x) => (
          <Pressable key={x.id} style={s.seller} onPress={() => navigation.navigate('SellerProfile', { id: x.id })}>
            <View style={s.av}><Ionicons name="storefront-outline" size={22} color={colors.green} /></View>
            <View style={{ flex: 1, gap: 3 }}><Text style={{ fontWeight: '700' }}>{x.name}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{x.city}</Text><CertBadge /></View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  logo: { fontSize: 28, fontWeight: '900' }, bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 12, height: 48 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D1D5DB' },
  hr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 12 }, h2: { fontSize: 18, fontWeight: '800' },
  cat: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12, marginBottom: 10 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
