import React, { useState } from 'react';
import { View, Text, Switch, Pressable, ScrollView, StyleSheet } from 'react-native';
import { colors } from '../theme';

const missions = [
  { id: 'm1', route: 'Lomé Tech → Adidogomé', km: '3,2 km', gain: '1 500 FCFA' },
  { id: 'm2', route: 'Boutique Akossiwa → Bè', km: '2,1 km', gain: '1 200 FCFA' },
];

export default function CourierScreen() {
  const [online, setOnline] = useState(true);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.white }} contentContainerStyle={{ padding: 16 }}>
      <View style={s.row}>
        <Text style={{ fontWeight: '700', flex: 1 }}>Disponible pour des missions</Text>
        <Switch value={online} onValueChange={setOnline} trackColor={{ true: colors.black }} thumbColor={online ? colors.green : '#ccc'} />
      </View>
      <Text style={s.h2}>Missions proposées</Text>
      {missions.map((m) => (
        <View key={m.id} style={s.card}>
          <Text style={{ fontWeight: '800' }}>{m.route}</Text>
          <Text style={{ color: colors.muted, marginVertical: 4 }}>{m.km} • Gain : {m.gain}</Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
            <Pressable style={[s.btn, s.out]}><Text style={{ fontWeight: '700' }}>Refuser</Text></Pressable>
            <Pressable style={s.btn}><Text style={{ color: colors.green, fontWeight: '700' }}>Accepter</Text></Pressable>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  h2: { fontSize: 18, fontWeight: '800', marginVertical: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 12 },
  btn: { flex: 1, height: 46, borderRadius: 12, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  out: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.black },
});
