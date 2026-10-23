import React, { useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors } from './theme';
import { fcfa } from './demo';
import { useCart } from './cart';

const tints = ['#000000', '#0B1F13', '#111827'];
// Image avec remplacement automatique (icône) si l'URL est absente ou ne charge pas.
export function Img({ uri, icon = 'image-outline', style, size = 44, n = 0 }) {
  const [bad, setBad] = useState(false);
  if (uri && !bad) return <Image source={typeof uri === 'string' ? { uri } : uri} style={style} resizeMode="cover" onError={() => setBad(true)} />;
  return <View style={[style, { backgroundColor: tints[n % 3], alignItems: 'center', justifyContent: 'center' }]}><Ionicons name={icon} size={size} color={colors.green} /></View>;
}
export const Btn = ({ t, onPress, light, icon, style }) => (
  <Pressable onPress={onPress} style={[u.btn, light && u.light, style]}>
    {icon && <Ionicons name={icon} size={18} color={light ? colors.black : colors.green} />}
    <Text style={[u.btnT, light && { color: colors.black }]}>{t}</Text>
  </Pressable>
);
export const Rating = ({ r }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
    <Ionicons name="star" size={13} color="#F5B301" /><Text style={{ fontSize: 12 }}>{r.toFixed(1)}</Text>
  </View>
);
export const CertBadge = () => (
  <View style={u.cert}><Ionicons name="shield-checkmark" size={12} color={colors.black} /><Text style={{ fontSize: 11, fontWeight: '700' }}>Vendeur certifié</Text></View>
);
export function Row({ icon, t, onPress, right }) {
  return (
    <Pressable onPress={onPress} style={u.row}>
      <Ionicons name={icon} size={22} color={colors.black} /><Text style={{ flex: 1, fontSize: 15 }}>{t}</Text>
      {right || <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}
export function PCard({ p, w }) {
  const nav = useNavigation();
  const { favs, toggleFav, add } = useCart();
  const f = favs.includes(p.id);
  return (
    <Pressable style={[u.card, w ? { width: w } : { flex: 1 }]} onPress={() => nav.navigate('Product', { id: p.id })}>
      <View>
        <Img uri={p.image} icon={p.icon} n={+p.id} style={u.img} />
        <Pressable style={u.heart} onPress={() => toggleFav(p.id)} accessibilityLabel="Favori">
          <Ionicons name={f ? 'heart' : 'heart-outline'} size={18} color={f ? '#E11D48' : colors.black} />
        </Pressable>
      </View>
      <Text numberOfLines={1} style={{ fontWeight: '700', marginTop: 8 }}>{p.name}</Text>
      <Rating r={p.rating} />
      <View style={u.pr}>
        <Text style={{ fontWeight: '800', fontSize: 12 }}>{fcfa(p.price)}</Text>
        <Pressable style={u.add} onPress={() => add(p)} accessibilityLabel="Ajouter au panier"><Ionicons name="add" size={18} color={colors.black} /></Pressable>
      </View>
    </Pressable>
  );
}
const u = StyleSheet.create({
  btn: { flexDirection: 'row', gap: 8, height: 50, borderRadius: 14, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  light: { backgroundColor: colors.green }, btnT: { color: colors.green, fontWeight: '700', fontSize: 15 },
  cert: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.green, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, borderBottomWidth: 1, borderColor: colors.surface },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 10, marginBottom: 12 },
  img: { height: 110, borderRadius: 14, overflow: 'hidden' },
  heart: { position: 'absolute', right: 6, top: 6, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  pr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  add: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
