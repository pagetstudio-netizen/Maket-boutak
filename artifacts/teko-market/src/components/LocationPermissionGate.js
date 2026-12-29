import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';
import { getBrowserLocationPermissionState, getCurrentLocationPayload } from '../currentLocation';
import { hasContinuedWithoutLocation, markContinuedWithoutLocation } from '../onboardingState.mjs';

const LocationPermissionGate = forwardRef(function LocationPermissionGate(
  { enabled, onLocationReady, onLocationBlocked, onLocationSkipped },
  ref,
) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('checking');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [dismissalLoaded, setDismissalLoaded] = useState(false);
  const [continuedWithoutLocation, setContinuedWithoutLocation] = useState(false);
  const [settingsOpenFailed, setSettingsOpenFailed] = useState(false);
  const busyRef = useRef(false);
  const startedByUserRef = useRef(false);
  const continuedWithoutLocationRef = useRef(false);
  const onLocationReadyRef = useRef(onLocationReady);
  const onLocationBlockedRef = useRef(onLocationBlocked);
  const onLocationSkippedRef = useRef(onLocationSkipped);

  useEffect(() => {
    onLocationReadyRef.current = onLocationReady;
  }, [onLocationReady]);
  useEffect(() => {
    onLocationBlockedRef.current = onLocationBlocked;
  }, [onLocationBlocked]);
  useEffect(() => {
    onLocationSkippedRef.current = onLocationSkipped;
  }, [onLocationSkipped]);

  useEffect(() => {
    let active = true;
    hasContinuedWithoutLocation().then((continued) => {
      if (!active) return;
      continuedWithoutLocationRef.current = continued;
      setContinuedWithoutLocation(continued);
      setDismissalLoaded(true);
    }).catch(() => {
      if (active) setDismissalLoaded(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (enabled && dismissalLoaded && continuedWithoutLocation) {
      onLocationSkippedRef.current?.();
    }
  }, [continuedWithoutLocation, dismissalLoaded, enabled]);

  const locate = useCallback(async (permission) => {
    setPermissionGranted(Boolean(permission?.granted));
    setStatus('locating');
    try {
      const location = await getCurrentLocationPayload();
      onLocationReadyRef.current?.(location);
      setCanAskAgain(Boolean(permission?.canAskAgain));
      setStatus('ready');
    } catch (error) {
      onLocationBlockedRef.current?.();
      if (continuedWithoutLocationRef.current) onLocationSkippedRef.current?.();
      const permissionDenied = error?.code === 'LOCATION_PERMISSION_REQUIRED';
      setPermissionGranted(Boolean(permission?.granted) && !permissionDenied);
      if (permissionDenied) setCanAskAgain(Platform.OS !== 'web' && Boolean(permission?.canAskAgain));
      setStatus(permissionDenied
        ? 'denied'
        : error?.code === 'LOCATION_SERVICES_DISABLED'
          ? 'services-disabled'
          : 'error');
    }
  }, []);

  const checkPermission = useCallback(async ({ requestUndetermined = false, fromButton = false } = {}) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      if (Platform.OS === 'web') {
        if (!fromButton) {
          const browserPermission = await getBrowserLocationPermissionState();
          if (browserPermission === 'granted') {
            setCanAskAgain(true);
            await locate({ canAskAgain: true });
          } else {
            setCanAskAgain(browserPermission !== 'denied');
            onLocationBlockedRef.current?.();
            if (continuedWithoutLocationRef.current) onLocationSkippedRef.current?.();
            setStatus(browserPermission === 'denied' ? 'denied' : 'needs-action');
          }
          return;
        }
        // Browser settings cannot be opened from a webpage. Make the geolocation
        // call directly in this button gesture so the browser can show its prompt.
        setStatus('requesting');
        await locate({ canAskAgain: true });
        return;
      }

      let permission;
      if (fromButton) {
        setStatus('requesting');
        permission = await Location.requestForegroundPermissionsAsync();
        setCanAskAgain(Boolean(permission.canAskAgain));
      } else {
        permission = await Location.getForegroundPermissionsAsync();
        setCanAskAgain(Boolean(permission.canAskAgain));
      }
      setPermissionGranted(Boolean(permission.granted));
      if (
        !permission.granted
        && !fromButton
        && requestUndetermined
        && Platform.OS !== 'web'
        && permission.status === 'undetermined'
        && permission.canAskAgain
      ) {
        // Returning native users may still need the OS prompt before the explanation page.
        setStatus('requesting-initial');
        permission = await Location.requestForegroundPermissionsAsync();
        setCanAskAgain(Boolean(permission.canAskAgain));
        setPermissionGranted(Boolean(permission.granted));
      }

      if (!permission.granted) {
        setPermissionGranted(false);
        onLocationBlockedRef.current?.();
        if (continuedWithoutLocationRef.current) onLocationSkippedRef.current?.();
        setStatus(Platform.OS === 'web' && permission.status === 'undetermined' ? 'needs-action' : 'denied');
        return;
      }
      await locate(permission);
    } catch {
      setPermissionGranted(false);
      onLocationBlockedRef.current?.();
      if (continuedWithoutLocationRef.current) onLocationSkippedRef.current?.();
      setStatus('error');
    } finally {
      busyRef.current = false;
    }
  }, [locate]);

  useImperativeHandle(ref, () => ({
    startFromUserGesture() {
      startedByUserRef.current = true;
      return checkPermission({ requestUndetermined: true, fromButton: true });
    },
  }), [checkPermission]);

  useEffect(() => {
    if (enabled && !startedByUserRef.current) {
      void checkPermission({ requestUndetermined: true });
    }
  }, [enabled, checkPermission]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (enabled && nextState === 'active') void checkPermission();
    });
    return () => subscription.remove();
  }, [checkPermission, enabled]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return undefined;
    }
    let active = true;
    let browserPermission;
    navigator.permissions.query({ name: 'geolocation' }).then((permission) => {
      if (!active) return;
      browserPermission = permission;
      permission.onchange = () => {
        setCanAskAgain(permission.state !== 'denied');
        if (permission.state === 'granted') {
          void checkPermission();
        } else if (continuedWithoutLocationRef.current) {
          onLocationSkippedRef.current?.();
        } else {
          onLocationBlockedRef.current?.();
          setStatus(permission.state === 'denied' ? 'denied' : 'needs-action');
        }
      };
    }).catch(() => {});
    return () => {
      active = false;
      if (browserPermission) browserPermission.onchange = null;
    };
  }, [checkPermission, enabled]);

  const openSettings = async () => {
    if (Platform.OS === 'web') return;
    setSettingsOpenFailed(false);
    try {
      await Linking.openSettings();
    } catch {
      setSettingsOpenFailed(true);
    }
  };

  const continueWithoutPermission = async () => {
    continuedWithoutLocationRef.current = true;
    setContinuedWithoutLocation(true);
    onLocationSkippedRef.current?.();
    await markContinuedWithoutLocation();
  };

  const showGate = enabled
    && dismissalLoaded
    && !continuedWithoutLocation
    && ['needs-action', 'denied', 'error', 'services-disabled'].includes(status);

  const enableAndroidLocation = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus('requesting');
    try {
      await Location.enableNetworkProviderAsync();
      const permission = await Location.getForegroundPermissionsAsync();
      setPermissionGranted(Boolean(permission.granted));
      if (permission.granted) {
        await locate(permission);
      } else {
        setStatus('denied');
      }
    } catch {
      setStatus('services-disabled');
    } finally {
      busyRef.current = false;
    }
  };

  const handlePrimaryAction = () => {
    if (Platform.OS === 'web') {
      void checkPermission({ fromButton: true });
    } else if (status === 'services-disabled' && Platform.OS === 'android') {
      void enableAndroidLocation();
    } else if (status === 'services-disabled') {
      void openSettings();
    } else if (status === 'error' && permissionGranted) {
      void openSettings();
    } else if (permissionGranted) {
      void checkPermission();
    } else if (!canAskAgain) {
      void openSettings();
    } else {
      void checkPermission({ fromButton: true });
    }
  };
  const primaryLabel = status === 'services-disabled'
    ? Platform.OS === 'android' ? 'Activer le GPS' : 'Ouvrir les paramètres'
    : status === 'error' && (permissionGranted || Platform.OS === 'web')
      ? 'Réessayer'
      : canAskAgain
        ? 'Autoriser la localisation'
        : 'Ouvrir les paramètres';
  const description = status === 'services-disabled'
    ? Platform.OS === 'android'
      ? 'La localisation du téléphone est désactivée. Activez le GPS pour que TEKO puisse détecter votre position.'
      : 'La localisation du téléphone est désactivée. Activez-la dans les réglages, puis revenez dans TEKO.'
    : status === 'error'
      ? Platform.OS === 'web'
        ? 'Votre navigateur n’a pas pu transmettre votre position. Réessayez ou continuez sans autorisation.'
        : 'TEKO n’a pas pu obtenir la position de votre téléphone. Vérifiez que la localisation est activée, puis réessayez.'
      : 'Cette application utilise votre position pour afficher les boutiques près de chez vous et permettre aux vendeurs de gérer la livraison de vos commandes. De plus, elle détecte automatiquement votre zone pour vous offrir une expérience optimale.';
  const title = status === 'services-disabled'
    ? 'Localisation désactivée'
    : status === 'error'
      ? 'Position indisponible'
      : 'Autoriser votre localisation';

  return (
    <Modal
      visible={showGate}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={() => {}}
    >
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 18) }]}>
        <ScrollView contentContainerStyle={styles.content} bounces={false}>
          <View style={styles.illustration} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.mapShape}>
              <View style={[styles.mapPanel, styles.mapPanelLeft]} />
              <View style={[styles.mapPanel, styles.mapPanelCenter]} />
              <View style={[styles.mapPanel, styles.mapPanelRight]} />
              <View style={styles.mapFoldLine} />
            </View>
            <View style={styles.pin}>
              <Ionicons name="location" size={46} color="#FFFFFF" />
            </View>
          </View>

          <View style={styles.copy}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.description}>{description}</Text>
            {Platform.OS === 'web' && ['denied', 'error'].includes(status) && (
              <Text style={styles.browserHelp} testID="browser-location-help">
                Dans les réglages du site de votre navigateur, autorisez la localisation pour cette adresse. Revenez ici puis appuyez sur « Réessayer ».
              </Text>
            )}
            {Platform.OS !== 'web' && status === 'denied' && !canAskAgain && (
              <Text style={styles.browserHelp}>
                Dans les réglages de l’application TEKO, activez la localisation pendant l’utilisation, puis revenez dans TEKO.
              </Text>
            )}
            {settingsOpenFailed && (
              <Text style={styles.browserHelp}>
                Les réglages ne se sont pas ouverts. Ouvrez les réglages de l’application TEKO et autorisez la localisation.
              </Text>
            )}
          </View>

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, status === 'locating' && styles.disabled]}
              onPress={handlePrimaryAction}
              disabled={status === 'locating' || status === 'requesting'}
              accessibilityRole="button"
              accessibilityLabel={primaryLabel}
              testID="location-permission-primary"
            >
              <Text style={styles.primaryText}>{primaryLabel}</Text>
            </Pressable>
            <Pressable
              style={styles.settingsButton}
              onPress={() => void continueWithoutPermission()}
              accessibilityRole="button"
              accessibilityLabel="Continuer sans autorisation"
            >
              <Text style={styles.settingsText}>Continuer sans autorisation</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
});

export default LocationPermissionGate;

const styles = {
  screen: { flex: 1, backgroundColor: '#FFFFFF', paddingHorizontal: 24 },
  content: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
  illustration: { height: 230, alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  mapShape: {
    width: 250, height: 150, flexDirection: 'row', overflow: 'hidden',
    borderRadius: 22, transform: [{ rotate: '-7deg' }], backgroundColor: '#B7E9F0',
  },
  mapPanel: { flex: 1 },
  mapPanelLeft: { backgroundColor: '#8AD8E7', transform: [{ skewY: '-9deg' }] },
  mapPanelCenter: { backgroundColor: '#36D16A', borderLeftWidth: 8, borderRightWidth: 8, borderColor: '#F6C642' },
  mapPanelRight: { backgroundColor: '#2CA8D5', transform: [{ skewY: '10deg' }] },
  mapFoldLine: { position: 'absolute', left: '33%', top: 0, bottom: 0, width: 2, backgroundColor: '#FFFFFF55' },
  pin: {
    position: 'absolute', top: 8, width: 92, height: 104, borderRadius: 48,
    backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center',
    borderWidth: 7, borderColor: '#FFFFFF', elevation: 5,
  },
  copy: { alignItems: 'center', gap: 14 },
  title: { color: '#151A17', fontSize: 25, fontWeight: '800', textAlign: 'center' },
  description: { color: '#343B37', fontSize: 16, lineHeight: 24, textAlign: 'center' },
  browserHelp: { color: '#68736D', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 2 },
  actions: { gap: 14, marginTop: 28 },
  primaryButton: {
    minHeight: 58, borderRadius: 16, backgroundColor: colors.forest,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20,
  },
  pressed: { opacity: 0.86 },
  disabled: { opacity: 0.72 },
  primaryText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  settingsButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  settingsText: { color: '#68736D', fontSize: 15, fontWeight: '600' },
};
