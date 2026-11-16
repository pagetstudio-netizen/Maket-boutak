import React, { useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet, Alert, Platform } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, accent } from './theme';
import { fcfa } from './demo';
import { useCart } from './cart';

const tints = ['#19352B', '#294B3D', '#385C4C'];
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
export function confirmAction({ title, message, confirmLabel = 'Confirmer', onConfirm }) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}
export const Rating = ({ r }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
    <Ionicons name="star" size={13} color="#F5B301" /><Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', minWidth: 30 }}>{r.toFixed(1).replace('.', ',')}</Text>
  </View>
);
export const CertBadge = ({ large = false }) => (
  <View style={[u.cert, large && u.certLarge]}>
    <MaterialIcons name="verified" size={large ? 24 : 19} color="#2563EB" />
    <Text style={[u.certText, large && u.certTextLarge]}>Boutique certifiée</Text>
  </View>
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
        <Img uri={p.image} icon={p.icon} n={parseInt(p.id, 10) || 1} style={u.img} />
        {p.sponsored && <View style={u.ad}><Text style={{ fontSize: 10, fontWeight: '800' }}>Sponsorisé</Text></View>}
        {p.promo > 0 && <View style={u.promo}><Text style={u.promoT}>-{p.promo}%</Text></View>}
        <Pressable
          style={u.heart}
          onPress={(event) => {
            event.stopPropagation();
            if (f) confirmAction({ title: 'Retirer des favoris ?', message: p.name, confirmLabel: 'Retirer', onConfirm: () => toggleFav(p.id) });
            else toggleFav(p.id);
          }}
          accessibilityRole="button"
          accessibilityLabel={f ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
          <Ionicons name={f ? 'heart' : 'heart-outline'} size={18} color={f ? '#E11D48' : colors.black} />
        </Pressable>
      </View>
      <Text numberOfLines={1} style={{ fontWeight: '700', marginTop: 8 }}>{p.name}</Text>
      {p.rating != null && p.rating !== '' && Number.isFinite(Number(p.rating)) && <Rating r={Number(p.rating)} />}
      <View style={u.pr}>
        <View><Text style={{ fontWeight: '800', fontSize: 12 }}>{fcfa(p.price)}</Text>{p.promo > 0 && <Text style={u.old}>{fcfa(p.oldPrice)}</Text>}</View>
        <Pressable style={u.add} onPress={() => add(p)} accessibilityLabel="Ajouter au panier"><Ionicons name="add" size={18} color={colors.black} /></Pressable>
      </View>
    </Pressable>
  );
}
const u = StyleSheet.create({
  btn: { flexDirection: 'row', gap: 8, height: 52, borderRadius: 16, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, shadowColor: '#19352B', shadowOpacity: 0.15, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  light: { backgroundColor: colors.green }, btnT: { color: colors.green, fontWeight: '700', fontSize: 15 },
  cert: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  certLarge: { minHeight: 42, gap: 9, paddingHorizontal: 15, paddingVertical: 8, alignSelf: 'center' },
  certText: { color: '#1D4ED8', fontSize: 11, fontWeight: '800' },
  certTextLarge: { fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderBottomWidth: 1, borderColor: colors.line },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: colors.line, elevation: 2, shadowColor: '#294B3D', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  promo: { position: 'absolute', left: 6, top: 6, backgroundColor: accent.coral, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }, promoT: { color: colors.white, fontSize: 11, fontWeight: '800' },
  ad: { position: 'absolute', left: 6, bottom: 6, backgroundColor: accent.gold, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, zIndex: 2 },
  old: { color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' },
  img: { height: 124, borderRadius: 15, overflow: 'hidden' },
  heart: { position: 'absolute', right: 7, top: 7, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  pr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  add: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
