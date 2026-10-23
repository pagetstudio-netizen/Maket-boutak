import React, { useState } from 'react';
import { View, Text, FlatList, Pressable, ScrollView, Switch, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { products, fcfa } from '../demo';
import { useCart } from '../cart';
import { PCard, Row, Btn } from '../ui';

const Empty = ({ icon, t }) => <View style={s.c}><Ionicons name={icon} size={60} color={colors.muted} /><Text style={{ color: colors.muted, marginTop: 10 }}>{t}</Text></View>;
const Top = ({ t, children }) => <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.white }}><Text style={s.h1}>{t}</Text>{children}</SafeAreaView>;

export function FavoritesScreen() {
  const { favs } = useCart();
  const list = products.filter((p) => favs.includes(p.id));
  return <Top t="Mes favoris">{list.length ? <FlatList data={list} numColumns={2} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16 }} columnWrapperStyle={{ gap: 12 }} renderItem={({ item }) => <PCard p={item} />} /> : <Empty icon="heart-outline" t="Aucun favori pour le moment." />}</Top>;
}

export function OrdersScreen({ navigation }) {
  const { orders } = useCart();
  return <Top t="Mes commandes">{orders.length ? <FlatList data={orders} keyExtractor={(o) => o.id} contentContainerStyle={{ padding: 16 }} renderItem={({ item: o }) => (
    <Pressable style={s.card} onPress={() => navigation.navigate('Tracking')}>
      <View style={s.r}><Text style={{ fontWeight: '800' }}>{o.id}</Text><Text style={{ color: colors.muted }}>{o.date}</Text></View>
      <Text style={{ color: colors.muted }}>{o.items.length} article(s) • {fcfa(o.total)}</Text>
      <View style={s.r}><Text style={{ fontWeight: '700' }}>{o.status}</Text><Text style={{ fontWeight: '700' }}>Suivre</Text></View>
    </Pressable>)} /> : <Empty icon="receipt-outline" t="Aucune commande pour le moment." />}</Top>;
}

const notifs = [['pricetag-outline', 'Promotions de la semaine', "Jusqu'à -30% sur la mode et les pagnes."], ['shield-checkmark-outline', 'Vendeurs certifiés', 'De nouveaux vendeurs ont rejoint TEKO.'], ['bicycle-outline', 'Livraison', 'Vos commandes apparaîtront ici (démo).']];
export function NotificationsScreen() {
  return <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 10 }}>{notifs.map(([ic, t, d]) => (
    <View key={t} style={[s.card, { flexDirection: 'row', gap: 12, alignItems: 'center' }]}><Ionicons name={ic} size={26} color={colors.black} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t}</Text><Text style={{ color: colors.muted }}>{d}</Text></View></View>))}</ScrollView>;
}

const faq = [['Comment passer commande ?', 'Ajoutez des produits au panier puis suivez les étapes de commande.'], ['Quels paiements ?', 'T-Money, Flooz et paiement à la livraison (simulation dans cette version).'], ['Comment devenir vendeur certifié ?', 'Depuis la boutique, utilisez « Demander la certification » (démo).']];
export function SupportScreen() {
  const [o, setO] = useState(null);
  return <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16 }}>{faq.map(([q, a], i) => (
    <Pressable key={q} onPress={() => setO(o === i ? null : i)} style={s.card}><View style={s.r}><Text style={{ fontWeight: '700', flex: 1 }}>{q}</Text><Ionicons name={o === i ? 'chevron-up' : 'chevron-down'} size={18} /></View>{o === i && <Text style={{ color: colors.muted, marginTop: 8 }}>{a}</Text>}</Pressable>))}
    <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 16 }}>Contact (fictif) : support@teko.example</Text></ScrollView>;
}

export function SettingsScreen() {
  const [n, setN] = useState(true); const [p, setP] = useState(true);
  return <View style={{ flex: 1, backgroundColor: colors.white, padding: 16 }}>
    <Row icon="notifications-outline" t="Notifications" right={<Switch value={n} onValueChange={setN} trackColor={{ true: colors.black }} thumbColor={n ? colors.green : '#ccc'} />} />
    <Row icon="pricetag-outline" t="Offres promotionnelles" right={<Switch value={p} onValueChange={setP} trackColor={{ true: colors.black }} thumbColor={p ? colors.green : '#ccc'} />} />
    <Row icon="language-outline" t="Langue" right={<Text>Français</Text>} />
    <Row icon="information-circle-outline" t="Version" right={<Text>0.2.0 (démo)</Text>} /></View>;
}

export function ProfileScreen({ navigation }) {
  const { user, logout } = useCart();
  const nav = (n, p) => () => navigation.navigate(n, p);
  return <Top t="Mon profil"><ScrollView contentContainerStyle={{ padding: 16 }}>
    <View style={s.head}><View style={s.av}><Ionicons name="person" size={32} color={colors.black} /></View>
      <View><Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{user ? user.name : 'Invité'}</Text><Text style={{ color: colors.green }}>{user ? `${user.role} • ${user.phone}` : 'Non connecté'}</Text></View></View>
    {!user && <Btn t="Se connecter" onPress={nav('Login')} style={{ marginVertical: 12 }} />}
    <Row icon="notifications-outline" t="Notifications" onPress={nav('Notifications')} />
    {user?.role === 'Vendeur' && <Row icon="storefront-outline" t="Espace vendeur" onPress={nav('Vendeur')} />}
    {user?.role === 'Livreur' && <Row icon="bicycle-outline" t="Espace livreur" onPress={nav('Livreur')} />}
    <Row icon="help-circle-outline" t="Assistance" onPress={nav('Support')} />
    <Row icon="settings-outline" t="Paramètres" onPress={nav('Settings')} />
    {user && <Row icon="log-out-outline" t="Déconnexion" onPress={() => { logout(); navigation.reset({ index: 0, routes: [{ name: 'Role' }] }); }} />}
  </ScrollView></Top>;
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center' }, h1: { fontSize: 24, fontWeight: '800', padding: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 10, gap: 6 }, r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.black, borderRadius: 20, padding: 18 },
  av: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
