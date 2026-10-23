import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, fcfa } from '../demo';

const Stat = ({ icon, value, label }) => (
  <View style={s.stat}>
    <Ionicons name={icon} size={22} color={colors.green} />
    <Text style={s.val}>{value}</Text>
    <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
  </View>
);

export default function SellerScreen({ navigation }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat icon="trending-up" value="248 500 FCFA" label="Revenus du mois" />
          <Stat icon="receipt-outline" value="7" label="Commandes à traiter" />
        </View>
        <Pressable style={[s.fab, { position: 'relative', right: 0, bottom: 0, marginTop: 16, justifyContent: 'center' }]} onPress={() => navigation.navigate('Certification')}><Ionicons name="ribbon-outline" size={20} color={colors.green} /><Text style={{ color: colors.green, fontWeight: '700' }}>Demander la certification</Text></Pressable>
        <Text style={s.h2}>Mes produits</Text>
        {products.slice(0, 4).map((p) => (
          <View key={p.id} style={s.item}>
            <View style={s.ico}><Ionicons name={p.icon} size={20} color={colors.green} /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{p.name}</Text>
              <Text style={{ color: colors.muted }}>{fcfa(p.price)} • Stock : 12</Text>
            </View>
            <Ionicons name="create-outline" size={20} />
          </View>
        ))}
      </ScrollView>
      <Pressable style={s.fab}>
        <Ionicons name="camera-outline" size={20} color={colors.green} />
        <Text style={{ color: colors.green, fontWeight: '700' }}>Publier un produit</Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  stat: { flex: 1, backgroundColor: colors.black, borderRadius: 18, padding: 16, gap: 6 },
  val: { color: colors.white, fontSize: 18, fontWeight: '800' },
  h2: { fontSize: 18, fontWeight: '800', marginVertical: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  ico: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 16, bottom: 24, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.black, paddingHorizontal: 18, height: 52, borderRadius: 26 },
});
