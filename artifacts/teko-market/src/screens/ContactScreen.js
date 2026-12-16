import React, { useCallback, useState } from 'react';
import { View, Text, Linking, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Btn } from '../ui';
import { openActionFeedback } from '../actionFeedback';
import { tekoApi } from '../tekoApi';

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
const digitsOnly = (value) => String(value || '').replace(/\D/g, '');
const phoneLink = (value) => {
  const digits = digitsOnly(value);
  return `tel:${digits.startsWith('00') ? `+${digits.slice(2)}` : `+${digits}`}`;
};

export default function ContactScreen() {
  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const loadContact = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await tekoApi('/v1/support/contact', { auth: false });
      if (!response?.contact) throw new Error('Les coordonnées du service client sont indisponibles.');
      setContact(response.contact);
    } catch {
      setLoadError('Impossible de charger les coordonnées du service client. Vérifiez votre connexion et réessayez.');
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void loadContact();
  }, [loadContact]));

  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <View style={s.hero}>
        <Ionicons name="headset-outline" size={44} color={colors.green} />
        <Text style={s.t}>{contact?.displayName || 'Service client TEKO'}</Text>
        {!!contact?.message && <Text style={s.heroMessage}>{contact.message}</Text>}
        {!!contact?.hours && <Text style={s.hours}>{contact.hours}</Text>}
      </View>
      {loading && <View style={s.state}><ActivityIndicator color={colors.forest} /><Text style={s.stateText}>Chargement des coordonnées…</Text></View>}
      {!!loadError && <View style={s.state}>
        <Text style={s.stateText}>{loadError}</Text>
        <Btn light icon="refresh-outline" t="Réessayer" onPress={() => void loadContact()} />
      </View>}
      {!loading && !loadError && contact && <>
        {!!contact.whatsappPhone && <View style={s.card}>
          <Text style={s.l}>WhatsApp</Text><Text style={s.v}>{contact.whatsappPhone}</Text>
          <Btn light icon="logo-whatsapp" t="Écrire sur WhatsApp" onPress={() => {
            const number = digitsOnly(contact.whatsappPhone).replace(/^00/, '');
            return open(`https://wa.me/${number}?text=${encodeURIComponent('Bonjour TEKO, j’ai besoin d’aide.')}`, 'WhatsApp ouvert', 'logo-whatsapp');
          }} />
        </View>}
        {!!contact.phoneNumber && <View style={s.card}>
          <Text style={s.l}>Téléphone</Text><Text style={s.v}>{contact.phoneNumber}</Text>
          <Btn icon="call-outline" t="Appeler" onPress={() => open(phoneLink(contact.phoneNumber), 'Appel prêt', 'call-outline')} />
        </View>}
        {!!contact.email && <View style={s.card}>
          <Text style={s.l}>E-mail</Text><Text style={s.v}>{contact.email}</Text>
          <Btn icon="mail-outline" t="Envoyer un e-mail" onPress={() => open(`mailto:${encodeURIComponent(contact.email)}?subject=${encodeURIComponent('Assistance TEKO')}`, 'E-mail prêt', 'mail-outline')} />
        </View>}
        {!!contact.websiteUrl && <View style={s.card}>
          <Text style={s.l}>Site d’aide</Text><Text style={s.v} selectable>{contact.websiteUrl}</Text>
          <Btn icon="globe-outline" t="Ouvrir le site d’aide" onPress={() => open(contact.websiteUrl, 'Site d’aide ouvert', 'globe-outline')} />
        </View>}
        {!!contact.otherContactLabel && !!contact.otherContactUrl && <View style={s.card}>
          <Text style={s.l}>{contact.otherContactLabel}</Text><Text style={s.v} selectable>{contact.otherContactUrl}</Text>
          <Btn icon="open-outline" t={`Ouvrir ${contact.otherContactLabel}`} onPress={() => open(contact.otherContactUrl, `${contact.otherContactLabel} ouvert`, 'open-outline')} />
        </View>}
        {!contact.whatsappPhone && !contact.phoneNumber && !contact.email && !contact.websiteUrl && !contact.otherContactUrl && <View style={s.state}>
          <Text style={s.stateText}>Aucun moyen de contact n’est actuellement configuré.</Text>
        </View>}
      </>}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: colors.black, borderRadius: 20, padding: 22, alignItems: 'center', gap: 8 }, t: { color: colors.white, fontSize: 20, fontWeight: '800' },
  heroMessage: { color: colors.white, textAlign: 'center', lineHeight: 20 },
  hours: { color: colors.green, textAlign: 'center', fontSize: 12, fontWeight: '700', marginTop: 2 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, gap: 10 }, l: { color: colors.muted }, v: { fontSize: 18, fontWeight: '800' },
  state: { backgroundColor: colors.surface, borderRadius: 14, padding: 16, alignItems: 'center', gap: 10 },
  stateText: { color: colors.muted, textAlign: 'center', lineHeight: 19 },
});
