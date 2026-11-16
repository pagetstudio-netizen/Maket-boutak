import React, { useRef } from 'react';
import { View, Text, ScrollView, Share, Linking, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';

// Parrainage de DÉMONSTRATION : le code est généré localement, aucune récompense réelle n'est créditée.
const steps = [['share-social-outline', 'Partagez votre code', 'Envoyez-le à vos amis par WhatsApp ou SMS.'], ['person-add-outline', 'Vos amis s\'inscrivent', 'Ils saisissent votre code à la création du compte.'], ['gift-outline', 'Vous gagnez ensemble', 'Une réduction sera offerte aux deux après la première commande.']];

export default function InviteScreen() {
  const { user, showActionFeedback } = useCart();
  const shareInProgress = useRef(false);
  const lastShareStartedAt = useRef(0);
  const base = (user?.name || 'AMI').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 5) || 'AMI';
  const code = `TEKO-${base}${(user?.phone || '26').slice(-2)}`;
  const msg = `Rejoins-moi sur Tekomarket, l’application togolaise qui rapproche clients, vendeurs et livreurs ! Découvre des produits près de chez toi, commande en quelques gestes ou crée ta boutique en ligne pour présenter tes articles à de nouveaux clients. Avec Tekomarket, le commerce local avance ensemble. Inscris-toi avec mon code de parrainage : ${code}. À très vite sur Tekomarket !`;
  const wa = async () => {
    if (shareInProgress.current || Date.now() - lastShareStartedAt.current < 1000) return;
    shareInProgress.current = true;
    lastShareStartedAt.current = Date.now();
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`);
      showActionFeedback('WhatsApp ouvert', 'Votre invitation est prête à être envoyée.', 'logo-whatsapp');
    } catch {
      showActionFeedback('WhatsApp indisponible', 'Utilisez le bouton de partage pour envoyer votre invitation.', 'alert-circle-outline', 'error');
    } finally {
      shareInProgress.current = false;
    }
  };
  const shareCode = async () => {
    if (shareInProgress.current || Date.now() - lastShareStartedAt.current < 1000) return;
    shareInProgress.current = true;
    lastShareStartedAt.current = Date.now();
    try {
      const result = await Share.share({ message: msg });
      if (result.action === Share.sharedAction) {
        showActionFeedback('Invitation partagée', 'Votre message a été transmis.', 'share-social-outline');
      }
    } catch {
      showActionFeedback('Partage indisponible', 'Réessayez dans quelques instants.', 'alert-circle-outline', 'error');
    } finally {
      shareInProgress.current = false;
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={s.intro}>
        <Text style={s.t}>Invitez vos amis</Text>
        <Text style={s.introText}>Partagez votre code promo personnel et profitez d'avantages avec vos amis.{!user ? ' Connectez-vous pour obtenir votre propre code.' : ''}</Text>
      </View>
      <View style={s.codeBox}>
        <Text style={{ color: colors.muted }}>Votre code promo</Text>
        <Text selectable style={s.code}>{code}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>Maintenez le doigt sur le code pour le copier</Text>
      </View>
      <Btn light icon="logo-whatsapp" t="Partager via WhatsApp" onPress={wa} />
      <Btn icon="share-social-outline" t="Partager mon code" onPress={shareCode} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[['Amis invités', '0'], ['Gains', '0 FCFA']].map(([l, v]) => <View key={l} style={s.stat}><Text style={{ fontSize: 20, fontWeight: '900' }}>{v}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>)}
      </View>
      <Text style={s.h}>Comment ça marche ?</Text>
      {steps.map(([ic, a, b], i) => (
        <View key={a} style={s.step}><View style={s.n}><Ionicons name={ic} size={20} color={colors.green} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i + 1}. {a}</Text><Text style={{ color: colors.muted }}>{b}</Text></View></View>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  intro: { backgroundColor: '#F2FFF7', borderColor: '#D7F4E2', borderWidth: 1, borderRadius: 18, padding: 16, gap: 8 },
  t: { fontSize: 22, fontWeight: '900', color: colors.black }, introText: { color: colors.muted, lineHeight: 21 },
  h: { fontSize: 18, fontWeight: '800', marginTop: 6 },
  codeBox: { backgroundColor: colors.black, borderRadius: 18, padding: 18, alignItems: 'center', gap: 6, borderWidth: 2, borderColor: colors.green, borderStyle: 'dashed' },
  code: { color: colors.green, fontSize: 30, fontWeight: '900', letterSpacing: 3 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, alignItems: 'center' },
  step: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 16, padding: 12 },
  n: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
