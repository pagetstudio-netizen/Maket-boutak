import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Btn } from '../ui';

// SIMULATION GPS : trajet et position du livreur FICTIFS (aucune géolocalisation réelle).
const steps = ['Commande confirmée', 'Préparation par le vendeur', 'Prise en charge par le livreur', 'En route', 'Livrée'];
const route = [[0.12, 0.82], [0.12, 0.5], [0.5, 0.5], [0.5, 0.2], [0.86, 0.2]];
const DURATION = 40; // secondes de simulation

export default function TrackingScreen() {
  const [t, setT] = useState(0); const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => { const id = setInterval(() => setT((v) => Math.min(1, v + 1 / DURATION)), 1000); return () => clearInterval(id); }, []);
  const pts = route.map(([x, y]) => [x * box.w, y * box.h]);
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let d = t * total, k = 0; while (k < lens.length - 1 && d > lens[k]) { d -= lens[k]; k++; }
  const f = lens[k] ? d / lens[k] : 0;
  const pos = pts.length > 1 ? [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f] : [0, 0];
  const cur = t < 0.1 ? 1 : t < 0.2 ? 2 : t < 1 ? 3 : 4;
  const Seg = ({ a, b }) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    return <View style={{ position: 'absolute', left: (a[0] + b[0]) / 2 - len / 2, top: (a[1] + b[1]) / 2 - 2, width: len, height: 4, borderRadius: 2, backgroundColor: colors.green, transform: [{ rotate: `${ang}deg` }] }} />;
  };
  const Pin = ({ p, ic, bg }) => <View style={[s.pin, { left: p[0] - 18, top: p[1] - 18, backgroundColor: bg }]}><Ionicons name={ic} size={18} color={colors.black} /></View>;
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16 }}>
      <View style={s.map} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {[0.25, 0.5, 0.75].map((v) => <View key={v} style={[s.gl, { top: `${v * 100}%`, left: 0, right: 0, height: 1 }]} />)}
        {[0.25, 0.5, 0.75].map((v) => <View key={'c' + v} style={[s.gl, { left: `${v * 100}%`, top: 0, bottom: 0, width: 1 }]} />)}
        {box.w > 0 && <>{pts.slice(1).map((p, i) => <Seg key={i} a={pts[i]} b={p} />)}
          <Pin p={pts[0]} ic="storefront" bg={colors.white} /><Pin p={pts[pts.length - 1]} ic="home" bg={colors.white} /><Pin p={pos} ic="bicycle" bg={colors.green} /></>}
      </View>
      <Text style={s.note}>Simulation GPS (démo) : position fictive, aucune géolocalisation réelle.</Text>
      <View style={s.info}>
        <View style={s.av}><Ionicons name="person" size={22} color={colors.green} /></View>
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '800' }}>Koffi (livreur fictif)</Text><Text style={{ color: colors.muted }}>{t >= 1 ? 'Colis livré' : `Arrivée estimée : ${Math.max(1, Math.ceil((1 - t) * 12))} min`}</Text></View>
        <Text style={{ fontWeight: '900', fontSize: 16 }}>{Math.round(t * 100)} %</Text>
      </View>
      {steps.map((x, i) => (
        <View key={x} style={s.step}>
          <View style={[s.dot, i <= cur && { backgroundColor: colors.green }]}><Ionicons name={i <= cur ? 'checkmark' : 'ellipse-outline'} size={16} color={colors.black} /></View>
          <Text style={{ fontWeight: i === cur ? '800' : '400' }}>{x}</Text>
        </View>
      ))}
      <Btn light t="Relancer la simulation" icon="refresh" onPress={() => setT(0)} style={{ marginTop: 12 }} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  map: { height: 280, borderRadius: 20, backgroundColor: colors.black, overflow: 'hidden' }, gl: { position: 'absolute', backgroundColor: '#1F2937' },
  pin: { position: 'absolute', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.black },
  note: { color: colors.muted, fontSize: 12, textAlign: 'center', marginVertical: 8 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12, marginBottom: 12 },
  av: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  dot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
