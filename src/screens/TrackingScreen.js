import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking, Alert, Pressable, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';
import TrackingMap from '../components/TrackingMap';
import { getTrackingSession } from '../trackingApi';

const steps = [
  'Commande confirmée',
  'Préparation par le vendeur',
  'Remise au livreur',
  'En route',
  'Livrée',
];

const statusIndex = {
  confirmée: 0,
  'en préparation': 1,
  préparée: 2,
  'prise en charge': 2,
  'en route': 3,
  livrée: 4,
};

export default function TrackingScreen({ route, navigation }) {
  const { orders } = useCart();
  const order = orders.find((item) => item.id === route?.params?.orderId) || orders[0];
  const coordinates = order?.deliveryCoordinates;
  const currentStep = order ? (statusIndex[order.status?.toLowerCase()] ?? 0) : -1;
  const [live, setLive] = useState(null);

  useEffect(() => {
    const token = order?.trackingToken;
    if (!token) {
      setLive(null);
      return undefined;
    }
    let mounted = true;
    const refresh = () => getTrackingSession(token)
      .then((data) => { if (mounted) setLive(data); })
      .catch(() => { if (mounted) setLive({ unavailable: true }); });
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => { mounted = false; clearInterval(timer); };
  }, [order?.trackingToken]);

  const openMap = async () => {
    const query = coordinates
      ? `${coordinates.latitude},${coordinates.longitude}`
      : order?.address;
    if (!query) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Carte indisponible', 'Vous pouvez rechercher cette adresse dans votre application de cartes.');
    }
  };

  const shareAddress = async () => {
    const query = coordinates
      ? `${coordinates.latitude},${coordinates.longitude}`
      : order?.address;
    if (!query) return;
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    try {
      await Share.share({ message: `Adresse de livraison de la commande ${order.id} : ${order.address || query}\n${mapUrl}` });
    } catch {
      Alert.alert('Partage indisponible', 'Vous pouvez ouvrir l’adresse dans votre application de cartes.');
    }
  };

  return (
    <ScrollView style={s.root} contentContainerStyle={s.page}>
      {!order ? (
        <View style={s.empty}>
          <View style={s.emptyIcon}><Ionicons name="location-outline" size={32} color={colors.green} /></View>
          <Text style={s.title}>Aucune commande à suivre</Text>
          <Text style={s.note}>Vos commandes confirmées apparaîtront ici.</Text>
          <Btn t="Voir mes commandes" icon="receipt-outline" onPress={() => navigation.navigate('Client', { screen: 'Commandes' })} />
        </View>
      ) : (
        <>
          <View style={s.orderCard}>
            <View style={s.status}>
              <Ionicons name="checkmark-circle" size={17} color={colors.forest} />
              <Text style={s.statusText}>{order.status || 'Commande reçue'}</Text>
            </View>
            <Text style={s.title}>Commande {order.id}</Text>
            <Text style={s.note}>Passée le {order.date}</Text>
          </View>

          <View style={s.card}>
            <View style={s.sectionHeading}>
              <View style={s.pin}><Ionicons name="location" size={19} color={colors.forest} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.sectionTitle}>Point de livraison</Text>
                <Text style={s.address}>{order.address || 'Adresse non renseignée'}</Text>
              </View>
            </View>
            {coordinates ? (
              <Text style={s.coordinates}>
                GPS {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
              </Text>
            ) : (
              <Text style={s.note}>Aucune coordonnée GPS n’a été enregistrée pour cette commande.</Text>
            )}
            {!!order.address && (
              <View style={s.actions}>
                <Pressable style={s.mapButton} onPress={openMap} accessibilityRole="button">
                  <Ionicons name="map-outline" size={19} color={colors.forest} />
                  <Text style={s.mapButtonText}>Ouvrir dans Maps</Text>
                  <Ionicons name="open-outline" size={17} color={colors.muted} />
                </Pressable>
                <Pressable style={s.shareButton} onPress={shareAddress} accessibilityRole="button">
                  <Ionicons name="share-social-outline" size={19} color={colors.forest} />
                  <Text style={s.mapButtonText}>Partager le point</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View style={s.card}>
            <View style={s.mapHeading}>
              <Text style={s.sectionTitle}>Position du livreur</Text>
              <View style={s.livePill}>
                <View style={[s.liveDot, live?.courierOnline && s.liveDotOn]} />
                <Text style={s.liveText}>
                  {live?.courierOnline ? 'En direct' : live?.courierLocation ? 'Dernier point' : 'En attente'}
                </Text>
              </View>
            </View>
            {order.trackingToken ? (
              <View style={s.mapFrame}><TrackingMap customerToken={order.trackingToken} /></View>
            ) : (
              <View style={s.mapPlaceholder}>
                <Ionicons name="map-outline" size={32} color={colors.muted} />
                <Text style={s.note}>La carte s’affichera quand le suivi sera prêt.</Text>
              </View>
            )}
            <Text style={s.note}>
              La carte affiche le point de livraison et la dernière position partagée. Le trajet routier n’est pas tracé.
            </Text>
            {order.courierToken && (
              <Pressable
                style={s.shareButton}
                onPress={() => Share.share({ message: `Code de partage GPS pour la commande ${order.id} : ${order.courierToken}. Dans TEKO, ouvrez l’espace livreur et saisissez ce code.` })}
                accessibilityRole="button">
                <Ionicons name="share-social-outline" size={19} color={colors.forest} />
                <Text style={s.mapButtonText}>Partager le code au livreur</Text>
              </Pressable>
            )}
            {live?.unavailable && <Text style={s.error}>Connexion au suivi indisponible. Réessayez dans un instant.</Text>}
          </View>

          <View style={s.card}>
            <Text style={s.sectionTitle}>Étapes de livraison</Text>
            {steps.map((label, index) => {
              const done = index < currentStep;
              const active = index === currentStep;
              return (
                <View key={label} style={s.step}>
                  <View style={s.rail}>
                    <View style={[s.dot, (done || active) && s.dotActive]}>
                      {done ? <Ionicons name="checkmark" size={13} color={colors.forest} /> : null}
                    </View>
                    {index < steps.length - 1 && <View style={[s.connector, done && s.connectorActive]} />}
                  </View>
                  <Text style={[s.stepText, active && s.stepTextActive]}>{label}</Text>
                </View>
              );
            })}
            <Text style={s.updateNote}>
              La position GPS est actualisée séparément des étapes de commande.
            </Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  page: { padding: 16, gap: 14, flexGrow: 1 },
  card: { backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 14 },
  orderCard: { backgroundColor: colors.forest, borderRadius: 20, padding: 18, gap: 8 },
  status: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.green, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  statusText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  title: { color: colors.forest, fontSize: 21, fontWeight: '900' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  pin: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  address: { color: colors.black, fontSize: 14, lineHeight: 20, marginTop: 3 },
  coordinates: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  mapButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, backgroundColor: colors.softGreen, paddingHorizontal: 12 },
  actions: { gap: 8 },
  shareButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 14, backgroundColor: colors.surface, paddingHorizontal: 12 },
  mapHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted },
  liveDotOn: { backgroundColor: '#18A66A' },
  liveText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  mapFrame: { height: 290, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  mapPlaceholder: { height: 190, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  error: { color: '#B42332', fontSize: 12, lineHeight: 17 },
  mapButtonText: { color: colors.forest, flex: 1, fontSize: 14, fontWeight: '700' },
  step: { flexDirection: 'row', alignItems: 'stretch', minHeight: 38, gap: 12 },
  rail: { width: 22, alignItems: 'center' },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  dotActive: { backgroundColor: colors.green, borderColor: colors.green },
  connector: { position: 'absolute', top: 19, bottom: -1, width: 2, backgroundColor: colors.line },
  connectorActive: { backgroundColor: colors.green },
  stepText: { color: colors.muted, fontSize: 14, paddingTop: 1 },
  stepTextActive: { color: colors.forest, fontWeight: '800' },
  updateNote: { backgroundColor: colors.surface, borderRadius: 14, color: colors.muted, fontSize: 12, lineHeight: 18, padding: 12, marginTop: 2 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
});
