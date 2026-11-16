import React from 'react';
import { View, Text, Linking, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Btn } from '../ui';
import { openActionFeedback } from '../actionFeedback';

const open = (url, title, icon) => Linking.openURL(url)
  .then(() => openActionFeedback({
    kind: 'result',
    title,
    message: 'La demande a été transmise à votre application.',
    icon,
  }))
  .catch(() => openActionFeedback({
    kind: 'result',
    title: 'Impossible d’ouvrir',
    message: 'Aucune application disponible pour cette action.',
    icon: 'alert-circle-outline',
    tone: 'error',
  }));
export default function ContactScreen() {
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <View style={s.hero}><Ionicons name="headset-outline" size={44} color={colors.green} /><Text style={s.t}>Besoin d'aide ?</Text><Text style={{ color: colors.white, textAlign: 'center' }}>Notre équipe TEKO vous répond par WhatsApp, téléphone ou email.</Text></View>
      <View style={s.card}><Text style={s.l}>WhatsApp</Text><Text style={s.v}>+228 73 36 85 44</Text>
        <Btn light icon="logo-whatsapp" t="Écrire sur WhatsApp" onPress={() => open('https://wa.me/22873368544?text=' + encodeURIComponent('Bonjour TEKO, j\'ai besoin d\'aide.'), 'WhatsApp ouvert', 'logo-whatsapp')} /></View>
      <View style={s.card}><Text style={s.l}>Téléphone</Text><Text style={s.v}>+228 73 36 85 44</Text>
        <Btn icon="call-outline" t="Appeler" onPress={() => open('tel:+22873368544', 'Appel prêt', 'call-outline')} /></View>
      <View style={s.card}><Text style={s.l}>Email</Text><Text style={s.v}>responsable@teko.tg</Text>
        <Btn icon="mail-outline" t="Envoyer un email" onPress={() => open('mailto:responsable@teko.tg?subject=Assistance%20TEKO', 'E-mail prêt', 'mail-outline')} /></View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: colors.black, borderRadius: 20, padding: 22, alignItems: 'center', gap: 8 }, t: { color: colors.white, fontSize: 20, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, gap: 10 }, l: { color: colors.muted }, v: { fontSize: 18, fontWeight: '800' },
});
