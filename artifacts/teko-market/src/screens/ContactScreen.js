import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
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

function ContactAction({ icon, label, onPress, primary = false, accessibilityLabel }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.action, primary ? styles.primaryAction : styles.secondaryAction]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
    >
      <Ionicons name={icon} size={19} color={primary ? colors.white : colors.forest} />
      <Text style={[styles.actionText, primary && styles.primaryActionText]}>{label}</Text>
    </Pressable>
  );
}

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

  const whatsappNumber = contact?.whatsappPhone
    ? digitsOnly(contact.whatsappPhone).replace(/^00/, '')
    : '';
  const supportLinks = [
    contact?.websiteUrl && {
      label: 'Site d’aide',
      url: contact.websiteUrl,
      icon: 'globe-outline',
    },
    contact?.otherContactUrl && {
      label: contact.otherContactLabel || 'Autre contact',
      url: contact.otherContactUrl,
      icon: 'open-outline',
    },
  ].filter(Boolean);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {loading && (
        <View style={styles.state}>
          <ActivityIndicator color={colors.forest} />
          <Text style={styles.stateText}>Chargement des coordonnées…</Text>
        </View>
      )}
      {!!loadError && (
        <View style={styles.state}>
          <Text style={styles.stateText}>{loadError}</Text>
          <Btn light icon="refresh-outline" t="Réessayer" onPress={() => void loadContact()} />
        </View>
      )}
      {!loading && !loadError && contact && (
        <>
          {contact.whatsappPhone ? (
            <View style={styles.messageCard}>
              <ContactAction
                primary
                icon="chatbubble-ellipses-outline"
                label="Écrire au service client"
                accessibilityLabel="Écrire au service client sur WhatsApp"
                onPress={() => open(
                  `https://wa.me/${whatsappNumber}?text=${encodeURIComponent('Bonjour TEKO, j’ai besoin d’aide.')}`,
                  'WhatsApp ouvert',
                  'logo-whatsapp',
                )}
              />
              {!!contact.message && <Text style={styles.messageText}>{contact.message}</Text>}
            </View>
          ) : null}

          {contact.phoneNumber ? (
            <View style={styles.contactCard}>
              <ContactAction
                icon="call-outline"
                label="Téléphone"
                accessibilityLabel={`Appeler le service client au ${contact.phoneNumber}`}
                onPress={() => open(phoneLink(contact.phoneNumber), 'Appel prêt', 'call-outline')}
              />
              {!!contact.hours && <Text style={styles.hoursText}>{contact.hours}</Text>}
            </View>
          ) : null}

          {contact.email ? (
            <View style={styles.contactCard}>
              <Text style={styles.cardTitle}>E-mail</Text>
              <Text style={styles.contactValue} selectable>{contact.email}</Text>
              <ContactAction
                icon="mail-outline"
                label="Envoyer un e-mail"
                onPress={() => open(
                  `mailto:${encodeURIComponent(contact.email)}?subject=${encodeURIComponent('Assistance TEKO')}`,
                  'E-mail prêt',
                  'mail-outline',
                )}
              />
            </View>
          ) : null}

          {supportLinks.length > 0 ? (
            <View style={styles.contactCard}>
              <Text style={styles.cardTitle}>Autres moyens de contact</Text>
              {supportLinks.map((link) => (
                <View key={link.label} style={styles.linkRow}>
                  <View style={styles.linkCopy}>
                    <Text style={styles.linkTitle}>{link.label}</Text>
                    <Text style={styles.linkUrl} selectable numberOfLines={2}>{link.url}</Text>
                  </View>
                  <Pressable
                    onPress={() => open(link.url, `${link.label} ouvert`, link.icon)}
                    style={styles.linkButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Ouvrir ${link.label}`}
                  >
                    <Ionicons name="arrow-up-right" size={19} color={colors.forest} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {!contact.whatsappPhone && !contact.phoneNumber && !contact.email && supportLinks.length === 0 && (
            <View style={styles.state}>
              <Text style={styles.stateText}>Aucun moyen de contact n’est actuellement configuré.</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 34, gap: 16 },
  messageCard: {
    alignItems: 'stretch',
    backgroundColor: '#F0F0F0',
    borderRadius: 24,
    padding: 18,
    gap: 17,
  },
  action: {
    minHeight: 56,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  primaryAction: { backgroundColor: '#4BAE27' },
  secondaryAction: { backgroundColor: '#F0F0F0' },
  actionText: { color: colors.forest, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  primaryActionText: { color: colors.white },
  messageText: { color: colors.forest, textAlign: 'center', fontSize: 15, lineHeight: 22 },
  contactCard: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    gap: 14,
  },
  hoursText: { color: colors.forest, fontSize: 14, lineHeight: 22, paddingHorizontal: 4 },
  cardTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  contactValue: { color: colors.forest, fontSize: 16, fontWeight: '700' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkCopy: { flex: 1, gap: 4 },
  linkTitle: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  linkUrl: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  linkButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F0F0F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  state: { backgroundColor: colors.surface, borderRadius: 16, padding: 18, alignItems: 'center', gap: 12 },
  stateText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
