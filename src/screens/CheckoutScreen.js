import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn } from '../ui';

// PARCOURS FICTIF : aucun paiement réel, aucun débit Mobile Money.
const deliveries = [['std', 'Standard (24-48 h)', 1500], ['exp', 'Express (même jour)', 2500]];
const pays = [['tmoney', 'T-Money', 'phone-portrait-outline'], ['flooz', 'Flooz', 'phone-portrait-outline'], ['cash', 'Paiement à la livraison', 'cash-outline']];

export default function CheckoutScreen({ navigation }) {
  const { items, total, placeOrder } = useCart();
  const [addr, setAddr] = useState(''); const [d, setD] = useState('std'); const [pay, setPay] = useState('tmoney'); const [num, setNum] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const fee = deliveries.find((x) => x[0] === d)[2];
  if (done) return (
    <View style={s.ok}><Ionicons name="checkmark-circle" size={84} color={colors.green} /><Text style={s.t}>Commande confirmée (démo)</Text>
      <Text style={{ color: colors.muted, textAlign: 'center' }}>N° {done.id} • {fcfa(done.total)}{'\n'}Aucun paiement réel n'a été effectué.</Text>
      <Btn t="Suivre la livraison" icon="bicycle-outline" onPress={() => navigation.replace('Tracking')} />
      <Btn light t="Retour à l'accueil" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Client' }] })} /></View>
  );
  if (!items.length) return <View style={s.ok}><Text>Votre panier est vide.</Text></View>;
  const submit = () => {
    if (!addr.trim()) return setErr('Indiquez votre adresse de livraison.');
    if (pay !== 'cash' && num.trim().length < 8) return setErr('Indiquez un numéro Mobile Money valide (démo).');
    setDone(placeOrder({ address: addr.trim(), pay, fee }));
  };
  const Opt = ({ on, t, r, ic, onPress }) => (
    <Pressable onPress={onPress} style={[s.o, on && { borderColor: colors.black, borderWidth: 2 }]}>
      {ic && <Ionicons name={ic} size={20} />}<Text style={{ flex: 1, fontWeight: '600' }}>{t}</Text>{r && <Text>{r}</Text>}
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} />
    </Pressable>
  );
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h}>Adresse de livraison</Text>
      <View style={s.f}><Ionicons name="location-outline" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder="Quartier, rue, repère (ex. Bè-Kpota, Lomé)" value={addr} onChangeText={setAddr} /></View>
      <Text style={s.h}>Livraison</Text>
      {deliveries.map(([k, t, p]) => <Opt key={k} on={d === k} t={t} r={fcfa(p)} onPress={() => setD(k)} />)}
      <Text style={s.h}>Paiement</Text>
      {pays.map(([k, t, ic]) => <Opt key={k} on={pay === k} t={t} ic={ic} onPress={() => setPay(k)} />)}
      {pay !== 'cash' && <View style={s.f}><Ionicons name="call-outline" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder={`Numéro ${pay === 'tmoney' ? 'T-Money' : 'Flooz'}`} keyboardType="phone-pad" value={num} onChangeText={setNum} /></View>}
      <View style={s.sum}>
        <View style={s.r}><Text>Articles</Text><Text>{fcfa(total)}</Text></View>
        <View style={s.r}><Text>Livraison</Text><Text>{fcfa(fee)}</Text></View>
        <View style={s.r}><Text style={{ fontWeight: '800' }}>Total</Text><Text style={{ fontWeight: '900', fontSize: 18 }}>{fcfa(total + fee)}</Text></View>
      </View>
      {!!err && <Text style={{ color: '#E11D48' }}>{err}</Text>}
      <Btn t="Confirmer la commande (démo)" icon="shield-checkmark-outline" onPress={submit} />
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Simulation : aucun argent ne sera débité.</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  h: { fontSize: 17, fontWeight: '800', marginTop: 10 }, f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  o: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  sum: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, gap: 8, marginTop: 8 }, r: { flexDirection: 'row', justifyContent: 'space-between' },
  ok: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.white }, t: { fontSize: 22, fontWeight: '800' },
});
