import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Switch, ScrollView, StyleSheet, AppState } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme';
import { sendCourierLocation, stopCourierLocation } from '../trackingApi';
import { useCart } from '../cart';

const missions = [
  { id: 'm1', route: 'Lomé Tech → Adidogomé', km: '3,2 km', gain: '1 500 FCFA' },
  { id: 'm2', route: 'Boutique Akossiwa → Bè', km: '2,1 km', gain: '1 200 FCFA' },
];

export default function CourierScreen() {
  const { showActionFeedback } = useCart();
  const [online, setOnline] = useState(true);
  const [code, setCode] = useState('');
  const [sharing, setSharing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState('');
  const subscription = useRef(null);
  const activeToken = useRef('');
  const lastPostedAt = useRef(0);

  const stopSharing = useCallback(async (statusMessage = '') => {
    const token = activeToken.current;
    subscription.current?.remove();
    subscription.current = null;
    activeToken.current = '';
    lastPostedAt.current = 0;
    setSharing(false);
    if (token) await stopCourierLocation(token).catch(() => {});
    if (statusMessage) setMessage(statusMessage);
  }, []);

  const startSharing = async () => {
    const token = code.trim();
    if (token.length < 20) {
      setMessage('Saisissez le code de suivi fourni par le client.');
      showActionFeedback('Code incomplet', 'Saisissez le code de suivi fourni par le client.', 'alert-circle-outline', 'warning');
      return;
    }
    setStarting(true);
    setMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setMessage('Autorisez la localisation pendant l’utilisation pour partager votre position.');
        showActionFeedback('Localisation nécessaire', 'Autorisez la localisation pendant l’utilisation pour partager votre position.', 'location-outline', 'warning');
        return;
      }
      const firstPosition = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await sendCourierLocation(token, firstPosition);
      lastPostedAt.current = Date.now();
      activeToken.current = token;
      subscription.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
        (position) => {
          if (Date.now() - lastPostedAt.current < 3500) return;
          lastPostedAt.current = Date.now();
          sendCourierLocation(token, position)
            .then(() => setMessage('Votre position est partagée avec le client.'))
            .catch(() => setMessage('Connexion interrompue. Vérifiez votre réseau.'));
        },
      );
      setSharing(true);
      setMessage('Votre position est partagée avec le client.');
      showActionFeedback('Position partagée', 'Le client peut maintenant voir votre dernière position.', 'navigate-outline');
    } catch {
      await stopSharing();
      setMessage('Impossible de démarrer le partage. Vérifiez le code et votre connexion.');
      showActionFeedback('Partage impossible', 'Vérifiez le code de suivi et votre connexion.', 'alert-circle-outline', 'error');
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && activeToken.current) {
        stopSharing('Le partage s’arrête lorsque l’application passe en arrière-plan.');
      }
    });
    return () => listener.remove();
  }, [stopSharing]);

  useFocusEffect(useCallback(() => () => {
    stopSharing();
  }, [stopSharing]));
  const toggleAvailability = (value) => {
    setOnline(value);
    showActionFeedback(value ? 'Disponible pour les missions' : 'Indisponible', value ? 'Vous pouvez recevoir des missions.' : 'Vous ne recevrez plus de missions pour le moment.', 'bicycle-outline');
  };
  const stopFromButton = async () => {
    await stopSharing('Partage de position arrêté.');
    showActionFeedback('Partage arrêté', 'Votre position n’est plus transmise.', 'navigate-outline', 'warning');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.white }} contentContainerStyle={{ padding: 16 }}>
      <View style={s.row}>
        <Text style={{ fontWeight: '700', flex: 1 }}>Disponible pour des missions</Text>
        <Switch value={online} onValueChange={toggleAvailability} trackColor={{ true: colors.black }} thumbColor={online ? colors.green : '#ccc'} />
      </View>
      <View style={s.shareCard}>
        <View style={s.shareHeading}>
          <View style={s.shareIcon}><Ionicons name="navigate" size={20} color={colors.forest} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.shareTitle}>Partager ma position</Text>
            <Text style={s.shareHint}>Collez le code transmis par le client.</Text>
          </View>
        </View>
        <TextInput
          style={s.codeInput}
          value={code}
          onChangeText={setCode}
          placeholder="Code de suivi"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!sharing && !starting}
          accessibilityLabel="Code de suivi fourni par le client"
        />
        <Pressable
          style={[s.shareButton, sharing && s.stopButton, (starting || (!sharing && code.trim().length < 20)) && s.disabled]}
          onPress={sharing ? stopFromButton : startSharing}
          disabled={starting || (!sharing && code.trim().length < 20)}
          accessibilityRole="button">
          <Ionicons name={sharing ? 'stop-circle-outline' : 'locate-outline'} size={19} color={sharing ? '#B42332' : colors.forest} />
          <Text style={[s.shareButtonText, sharing && { color: '#B42332' }]}>
            {starting ? 'Connexion en cours…' : sharing ? 'Arrêter le partage' : 'Démarrer le partage GPS'}
          </Text>
        </Pressable>
        {!!message && <Text style={s.message}>{message}</Text>}
        <Text style={s.privacy}>Le partage s’arrête si vous quittez l’application ou l’espace livreur.</Text>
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
  shareCard: { backgroundColor: colors.canvas, borderColor: colors.line, borderWidth: 1, borderRadius: 20, padding: 16, marginTop: 18, gap: 12 },
  shareHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  shareIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  shareTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  shareHint: { color: colors.muted, fontSize: 12, marginTop: 3 },
  codeInput: { height: 48, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  shareButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: colors.softGreen },
  shareButtonText: { color: colors.forest, fontWeight: '800' },
  stopButton: { backgroundColor: '#FFF0F1' },
  disabled: { opacity: 0.5 },
  message: { color: colors.forest, fontSize: 13, lineHeight: 18 },
  privacy: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  h2: { fontSize: 18, fontWeight: '800', marginVertical: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 12 },
  btn: { flex: 1, height: 46, borderRadius: 12, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  out: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.black },
});
