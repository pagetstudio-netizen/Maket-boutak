import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BackButton } from '../components/BackButton';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { colors, settingsPalette } from '../theme';
import { confirmAction } from '../ui';
import { tekoApi } from '../tekoApi';

function deviceTitle(device) {
  const model = String(device.modelName || '').trim();
  const maker = String(device.manufacturer || device.brand || '').trim();
  if (model && maker && !model.toLocaleLowerCase('fr').includes(maker.toLocaleLowerCase('fr'))) {
    return `${maker} ${model}`;
  }
  if (model) return model;
  if (maker) return maker;
  return device.platform === 'ios' ? 'Appareil Apple' : device.platform === 'android' ? 'Appareil Android' : 'Appareil non identifié';
}

function devicePlatform(device) {
  const platform = device.platform === 'ios' ? 'iPhone' : device.platform === 'android' ? 'Android' : 'Plateforme non identifiée';
  return device.osVersion ? `${platform} · ${device.osVersion}` : platform;
}

function formatDeviceDate(value) {
  const date = new Date(value || '');
  if (!Number.isFinite(date.getTime())) return 'Date non disponible';
  return date.toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ConnectedDevicesScreen({ navigation }) {
  const { showActionFeedback } = useCart();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busyDeviceId, setBusyDeviceId] = useState('');

  const loadDevices = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const response = await tekoApi('/v1/me/devices');
      setDevices(Array.isArray(response.devices) ? response.devices : []);
      setLoadError('');
    } catch {
      setLoadError('Impossible de charger les appareils connectés. Réessayez.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadDevices();
  }, [loadDevices]));

  const toggleTrust = async (device, trusted) => {
    if (!device.canTrust || busyDeviceId) return;
    setBusyDeviceId(device.deviceId);
    try {
      const response = await tekoApi(
        `/v1/me/devices/${encodeURIComponent(device.deviceId)}/trust`,
        { method: 'PATCH', body: { trusted } },
      );
      setDevices(Array.isArray(response.devices) ? response.devices : []);
      showActionFeedback(
        trusted ? 'Appareil de confiance' : 'Appareil retiré des appareils de confiance',
        deviceTitle(device),
        trusted ? 'shield-checkmark-outline' : 'shield-outline',
      );
    } catch {
      showActionFeedback('Modification impossible', 'Le statut de confiance n’a pas pu être modifié. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      setBusyDeviceId('');
    }
  };

  const disconnectDevice = async (device) => {
    if (device.isCurrent || busyDeviceId) return;
    setBusyDeviceId(device.deviceId);
    try {
      await tekoApi(`/v1/me/devices/${encodeURIComponent(device.deviceId)}`, { method: 'DELETE' });
      setDevices((current) => current.filter((item) => item.deviceId !== device.deviceId));
      showActionFeedback('Appareil déconnecté', `${deviceTitle(device)} ne peut plus accéder à ce compte.`, 'log-out-outline');
    } catch (error) {
      const message = error?.code === 'DEVICE_MANAGEMENT_UNAVAILABLE'
        ? 'Pour des raisons de sécurité, cette action n’est pas disponible pour le moment.'
        : 'Impossible de déconnecter cet appareil. Réessayez.';
      showActionFeedback('Déconnexion impossible', message, 'shield-outline', 'error');
    } finally {
      setBusyDeviceId('');
    }
  };

  const confirmDisconnect = (device) => confirmAction({
    title: `Déconnecter ${deviceTitle(device)} ?`,
    message: 'La session de cet appareil sera fermée. Il devra se reconnecter pour accéder à ce compte.',
    confirmLabel: 'Déconnecter',
    cancelLabel: 'Annuler',
    icon: 'phone-portrait-outline',
    onConfirm: () => { void disconnectDevice(device); },
  });

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={() => navigation.goBack()} style={styles.backButton} color={colors.forest} inset={false} />
        <Text style={styles.headerTitle}>Appareils connectés</Text>
        <View style={styles.backButton} />
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadDevices({ quiet: true });
            }}
            tintColor={colors.forest}
            colors={[colors.forest]}
          />
        )}
      >
        <Text style={styles.intro}>Consultez les appareils connectés à votre compte et gérez leur accès.</Text>
        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={settingsPalette.accent} />
            <Text style={styles.stateText}>Chargement des appareils…</Text>
          </View>
        ) : loadError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={28} color={settingsPalette.danger} />
            <Text style={styles.stateTitle}>Chargement impossible</Text>
            <Text style={styles.stateText}>{loadError}</Text>
            <Pressable onPress={() => void loadDevices()} style={styles.retryButton} accessibilityRole="button" testID="connected-devices-retry">
              <Text style={styles.retryText}>Réessayer</Text>
            </Pressable>
          </View>
        ) : devices.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="phone-portrait-outline" size={30} color={colors.muted} />
            <Text style={styles.stateTitle}>Aucun appareil connecté</Text>
            <Text style={styles.stateText}>Les appareils actifs sur votre compte apparaîtront ici.</Text>
          </View>
        ) : devices.map((device) => {
          const busy = busyDeviceId === device.deviceId;
          const title = deviceTitle(device);
          return (
            <View key={device.deviceId} style={styles.deviceCard}>
              <View style={styles.deviceHeading}>
                <View style={styles.deviceIcon}>
                  <Ionicons name={device.platform === 'ios' ? 'phone-portrait-outline' : 'phone-portrait-outline'} size={23} color={colors.forest} />
                </View>
                <View style={styles.deviceCopy}>
                  <Text style={styles.deviceTitle}>{title}</Text>
                  <Text style={styles.deviceMeta}>{devicePlatform(device)}</Text>
                </View>
                {device.isCurrent && <View style={styles.currentBadge}><Text style={styles.currentBadgeText}>Cet appareil</Text></View>}
              </View>
              <View style={styles.lastSeenRow}>
                <Text style={styles.lastSeenLabel}>Dernière activité</Text>
                <Text style={styles.lastSeenValue}>{formatDeviceDate(device.lastSeenAt)}</Text>
              </View>
              {Number(device.activeSessionCount) > 1 && (
                <Text style={styles.sessionCount}>{device.activeSessionCount} sessions actives sur cet appareil</Text>
              )}
              {device.canTrust && (
                <View style={styles.trustRow}>
                  <View style={styles.trustCopy}>
                    <Text style={styles.trustTitle}>Appareil de confiance</Text>
                    <Text style={styles.trustHint}>{device.trusted ? 'Cet appareil est marqué comme fiable.' : 'Marquez-le si vous le reconnaissez.'}</Text>
                  </View>
                  <Switch
                    value={Boolean(device.trusted)}
                    onValueChange={(value) => { void toggleTrust(device, value); }}
                    disabled={busyDeviceId !== ''}
                    trackColor={{ false: settingsPalette.disabled, true: settingsPalette.accent }}
                    thumbColor={colors.white}
                    accessibilityLabel={`${device.trusted ? 'Retirer' : 'Marquer'} ${title} comme appareil de confiance`}
                    testID={`trust-device-${device.deviceId}`}
                  />
                </View>
              )}
              {!device.isCurrent && (
                <Pressable
                  onPress={() => confirmDisconnect(device)}
                  style={[styles.disconnectButton, busy && styles.disabledButton]}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Déconnecter ${title}`}
                  testID={`disconnect-device-${device.deviceId}`}
                >
                  {busy ? <ActivityIndicator size="small" color={settingsPalette.danger} /> : <Ionicons name="log-out-outline" size={18} color={settingsPalette.danger} />}
                  <Text style={styles.disconnectText}>{busy ? 'Déconnexion…' : 'Déconnecter cet appareil'}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
        <View style={styles.securityNote}>
          <Ionicons name="shield-checkmark-outline" size={18} color={settingsPalette.accent} />
          <Text style={styles.securityNoteText}>Si vous ne reconnaissez pas un appareil, déconnectez-le et changez votre mot de passe.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  backButton: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { color: colors.forest, fontSize: 17, fontWeight: '800', flex: 1, textAlign: 'center' },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  intro: { color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: 2 },
  stateCard: { minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  stateTitle: { color: colors.forest, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  retryButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 12, backgroundColor: colors.forest },
  retryText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  deviceCard: { padding: 15, gap: 14, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  deviceHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  deviceIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.canvas },
  deviceCopy: { flex: 1, minWidth: 0, gap: 3 },
  deviceTitle: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  deviceMeta: { color: colors.muted, fontSize: 12 },
  currentBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, backgroundColor: '#E8F5E9' },
  currentBadgeText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  lastSeenRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  lastSeenLabel: { color: colors.muted, fontSize: 12 },
  lastSeenValue: { color: colors.forest, fontSize: 12, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  sessionCount: { color: colors.muted, fontSize: 11 },
  trustRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  trustCopy: { flex: 1, gap: 3 },
  trustTitle: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  trustHint: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  disconnectButton: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: '#F1D2D2', backgroundColor: '#FFF8F8' },
  disabledButton: { opacity: 0.6 },
  disconnectText: { color: settingsPalette.danger, fontSize: 13, fontWeight: '700' },
  securityNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 13, borderRadius: 14, backgroundColor: '#EAF5EE' },
  securityNoteText: { flex: 1, color: colors.forest, fontSize: 12, lineHeight: 17 },
});
