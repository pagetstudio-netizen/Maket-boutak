import React from 'react';
import { View, Text, Image, ScrollView, Share, Linking, Alert, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';

// Parrainage de DÉMONSTRATION : le code est généré localement, aucune récompense réelle n'est créditée.
const steps = [['share-social-outline', 'Partagez votre code', 'Envoyez-le à vos amis par WhatsApp ou SMS.'], ['person-add-outline', 'Vos amis s\'inscrivent', 'Ils saisissent votre code à la création du compte.'], ['gift-outline', 'Vous gagnez ensemble', 'Une réduction sera offerte aux deux après la première commande (démo).']];

export default function InviteScreen() {
  const { user } = useCart();
  const { width } = useWindowDimensions();
  const imageWidth = Math.min(width - 32, 500) * 0.68;
  const base = (user?.name || 'AMI').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 5) || 'AMI';
  const code = `TEKO-${base}${(user?.phone || '26').slice(-2)}`;
  const msg = `Rejoins-moi sur TEKO, la marketplace du Togo ! Utilise mon code ${code} à l'inscription.`;
  const wa = () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`).catch(() => Alert.alert('WhatsApp indisponible', 'Utilisez le bouton Partager.'));
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Image source={require('../../assets/invite.png')} resizeMode="contain" style={[s.img, { width: imageWidth, height: imageWidth * 560 / 1080 }]} />
      <Text style={s.t}>Invitez vos amis</Text>
      <Text style={{ color: colors.muted, lineHeight: 21 }}>Partagez votre code promo personnel et profitez d'avantages avec vos amis.{!user ? ' Connectez-vous pour obtenir votre propre code.' : ''}</Text>
      <View style={s.codeBox}>
        <Text style={{ color: colors.muted }}>Votre code promo</Text>
        <Text selectable style={s.code}>{code}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>Maintenez le doigt sur le code pour le copier</Text>
      </View>
      <Btn light icon="logo-whatsapp" t="Inviter via WhatsApp" onPress={wa} />
      <Btn icon="share-social-outline" t="Partager mon code" onPress={() => Share.share({ message: msg })} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[['Amis invités', '0'], ['Gains (démo)', '0 FCFA']].map(([l, v]) => <View key={l} style={s.stat}><Text style={{ fontSize: 20, fontWeight: '900' }}>{v}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>)}
      </View>
      <Text style={s.h}>Comment ça marche ?</Text>
      {steps.map(([ic, a, b], i) => (
        <View key={a} style={s.step}><View style={s.n}><Ionicons name={ic} size={20} color={colors.green} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i + 1}. {a}</Text><Text style={{ color: colors.muted }}>{b}</Text></View></View>
      ))}
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Version de démonstration : aucune récompense réelle n'est attribuée.</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  img: { alignSelf: 'center', borderRadius: 20 }, t: { fontSize: 26, fontWeight: '900' }, h: { fontSize: 18, fontWeight: '800', marginTop: 6 },
  codeBox: { backgroundColor: colors.black, borderRadius: 18, padding: 18, alignItems: 'center', gap: 6, borderWidth: 2, borderColor: colors.green, borderStyle: 'dashed' },
  code: { color: colors.green, fontSize: 30, fontWeight: '900', letterSpacing: 3 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, alignItems: 'center' },
  step: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 16, padding: 12 },
  n: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
