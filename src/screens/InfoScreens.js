import React, { useState } from 'react';
import { View, Text, FlatList, Pressable, ScrollView, Switch, Alert, Share, StyleSheet } from 'react-native';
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

export function NotificationsScreen() {
  const { notifs } = useCart();
  return <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 10 }}>
    {notifs.map((n) => (
      <View key={n.id} style={[s.card, { flexDirection: 'row', gap: 12, alignItems: 'center' }]}><Ionicons name={n.icon} size={26} color={colors.black} />
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{n.t}</Text><Text style={{ color: colors.muted }}>{n.m}</Text></View></View>))}
    <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 8 }}>Notifications dans l'application. Les notifications push réelles demandent un build de développement (indisponible dans Expo Go).</Text>
  </ScrollView>;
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
  const { user, logout, orders, favs } = useCart();
  const go = (n, p) => () => navigation.navigate(n, p);
  const info = (t, m) => () => Alert.alert(t, m);
  return <Top t="Mon profil"><ScrollView contentContainerStyle={{ padding: 16 }}>
    <View style={s.head}><View style={s.av}><Ionicons name="person" size={32} color={colors.black} /></View>
      <View><Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{user ? user.name : 'Invité'}</Text><Text style={{ color: colors.green }}>{user ? `${user.role} • ${user.phone || user.email}` : 'Non connecté'}</Text></View></View>
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
      {[['Commandes', orders.length, 'receipt-outline'], ['Favoris', favs.length, 'heart-outline']].map(([l, n, ic]) => (
        <View key={l} style={[s.card, { flex: 1, alignItems: 'center', marginBottom: 0 }]}><Ionicons name={ic} size={20} /><Text style={{ fontWeight: '800', fontSize: 18 }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>))}
    </View>
    {!user && <View style={{ gap: 10, marginVertical: 12 }}><Btn t="Se connecter" icon="log-in-outline" onPress={go('Login')} /><Btn light t="Créer un compte" icon="person-add-outline" onPress={go('Register')} /></View>}
    <Row icon="receipt-outline" t="Mes commandes" onPress={go('Client', { screen: 'Commandes' })} />
    <Row icon="heart-outline" t="Mes favoris" onPress={go('Client', { screen: 'Favoris' })} />
    <Row icon="navigate-outline" t="Suivre une livraison" onPress={go('Tracking')} />
    <Row icon="ribbon-outline" t="Certification vendeur" onPress={go('Certification')} />
    {user?.role === 'Vendeur' && <Row icon="storefront-outline" t="Espace vendeur" onPress={go('Vendeur')} />}
    {user?.role === 'Livreur' && <Row icon="bicycle-outline" t="Espace livreur" onPress={go('Livreur')} />}
    <Row icon="logo-whatsapp" t="Contact et WhatsApp" onPress={go('Contact')} />
    <Row icon="help-circle-outline" t="Assistance" onPress={go('Support')} />
    <Row icon="notifications-outline" t="Notifications" onPress={go('Notifications')} />
    <Row icon="settings-outline" t="Paramètres" onPress={go('Settings')} />
    <Row icon="share-social-outline" t="Inviter des amis" onPress={go('Invite')} />
    <Row icon="document-text-outline" t="Conditions d'utilisation" onPress={info("Conditions d'utilisation", 'Version de démonstration : les conditions définitives seront publiées avec la version de production.')} />
    <Row icon="information-circle-outline" t="À propos de TEKO" onPress={info('TEKO', 'Marketplace multi-vendeurs du Togo. Version 0.3.0 (démonstration).')} />
    {user && <Row icon="log-out-outline" t="Déconnexion" onPress={() => { logout(); navigation.reset({ index: 0, routes: [{ name: 'Client' }] }); }} />}
  </ScrollView></Top>;
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center' }, h1: { fontSize: 24, fontWeight: '800', padding: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 10, gap: 6 }, r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.black, borderRadius: 20, padding: 18 },
  av: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
