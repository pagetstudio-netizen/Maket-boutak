import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  ActivityIndicator,
  BackHandler,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { accent, colors } from '../theme';
import {
  checkAppUpdatePolicy,
  consumePrimedAppUpdatePolicy,
  openUpdateStore,
} from '../appUpdateManager.mjs';
import { resolveUpdateStoreTarget } from '../updateStoreTarget.mjs';
import { isNetworkRequestUnavailable } from '../networkStatus.mjs';
import OfflineScreen from './OfflineScreen';

const ALLOWED_STATES = new Set(['disabled', 'current', 'recommended', 'required']);
const UPDATE_SERVICE_UNAVAILABLE = 'Impossible de contacter le service TEKO pour vérifier la version. Réessaie dans un instant.';
const IOS_STORE_DEPLOYING = 'La mise à jour sur l’App Store est en cours de déploiement. Merci de réessayer bientôt.';
const ANDROID_STORE_UNAVAILABLE = 'Le lien de mise à jour n’est pas encore disponible. Merci de réessayer bientôt.';
const STORE_OPEN_FAILED = 'Impossible d’ouvrir le store. Réessayez dans un instant.';

function decisionKey(policy) {
  return `${policy?.platform || ''}:${policy?.currentVersion || ''}:${policy?.currentBuild || ''}`;
}

function getInitialGateState() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    return { primed: true, phase: 'ready', policy: null, recommendedVisible: false, storeError: '' };
  }
  const primed = consumePrimedAppUpdatePolicy();
  if (!primed) {
    return { primed: false, phase: 'checking', policy: null, recommendedVisible: false, storeError: '' };
  }
  if (primed.error) {
    return {
      primed: true,
      phase: isNetworkRequestUnavailable(primed.error) ? 'offline' : 'error',
      policy: null,
      recommendedVisible: false,
      storeError: primed.error?.code === 'API_NOT_CONFIGURED'
        ? 'Le service de mise à jour n’est pas configuré.'
        : UPDATE_SERVICE_UNAVAILABLE,
    };
  }
  if (!ALLOWED_STATES.has(primed.policy?.status)) {
    return {
      primed: true,
      phase: 'error',
      policy: null,
      recommendedVisible: false,
      storeError: UPDATE_SERVICE_UNAVAILABLE,
    };
  }
  return {
    primed: true,
    phase: primed.policy.status === 'required' ? 'required' : 'ready',
    policy: primed.policy,
    recommendedVisible: primed.policy.status === 'recommended',
    storeError: '',
  };
}

export default function AppUpdateGate({ children, networkRetryCount = 0 }) {
  const insets = useSafeAreaInsets();
  const initial = useRef(null);
  if (initial.current === null) initial.current = getInitialGateState();
  const [phase, setPhase] = useState(initial.current.phase);
  const [policy, setPolicy] = useState(initial.current.policy);
  const [recommendedVisible, setRecommendedVisible] = useState(initial.current.recommendedVisible);
  const [storeError, setStoreError] = useState(initial.current.storeError);
  const [retrying, setRetrying] = useState(false);
  const currentPhase = useRef(initial.current.phase);
  const dismissedRecommendation = useRef('');
  const mounted = useRef(true);
  const requestSequence = useRef(0);

  const check = useCallback(async ({ showLoader = false } = {}) => {
    const requestId = requestSequence.current + 1;
    requestSequence.current = requestId;
    setRetrying(true);
    if (showLoader && currentPhase.current === 'checking') {
      currentPhase.current = 'checking';
      setPhase('checking');
    }
    setStoreError('');
    try {
      const next = await checkAppUpdatePolicy();
      if (!ALLOWED_STATES.has(next.status)) throw new Error('UPDATE_POLICY_INVALID');
      if (!mounted.current || requestId !== requestSequence.current) return;
      setPolicy(next);
      currentPhase.current = next.status === 'required' ? 'required' : 'ready';
      setPhase(currentPhase.current);
      if (next.status === 'recommended') {
        const key = decisionKey(next);
        setRecommendedVisible(dismissedRecommendation.current !== key);
      } else {
        setRecommendedVisible(false);
      }
    } catch (error) {
      if (!mounted.current || requestId !== requestSequence.current) return;
      if (!showLoader && currentPhase.current === 'ready') return;
      if (isNetworkRequestUnavailable(error)) {
        currentPhase.current = 'offline';
        setPhase('offline');
        setStoreError('');
      } else {
        currentPhase.current = 'error';
        setPhase('error');
        setStoreError(error?.code === 'API_NOT_CONFIGURED'
          ? 'Le service de mise à jour n’est pas configuré.'
          : UPDATE_SERVICE_UNAVAILABLE);
      }
    } finally {
      if (mounted.current && requestId === requestSequence.current) setRetrying(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!initial.current.primed) {
      void check({ showLoader: true });
    }
    return () => { mounted.current = false; };
  }, [check]);

  useEffect(() => {
    if (networkRetryCount > 0 && ['checking', 'error', 'offline'].includes(currentPhase.current)) {
      void check({ showLoader: true });
    }
  }, [check, networkRetryCount]);

  useEffect(() => {
    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (previousState !== 'active' && nextState === 'active') {
        void check({ showLoader: false });
      }
      previousState = nextState;
    });
    return () => subscription.remove();
  }, [check]);

  useEffect(() => {
    if (phase !== 'required' || Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [phase]);

  const openStore = async () => {
    if (retrying) return;
    setStoreError('');
    setRetrying(true);
    try {
      const latest = await checkAppUpdatePolicy({ record: false });
      if (!ALLOWED_STATES.has(latest.status)) throw new Error('UPDATE_POLICY_INVALID');
      setPolicy(latest);
      if (latest.status !== 'required') {
        currentPhase.current = 'ready';
        setPhase('ready');
        setRecommendedVisible(
          latest.status === 'recommended'
          && dismissedRecommendation.current !== decisionKey(latest),
        );
        return;
      }
      currentPhase.current = 'required';
      setPhase('required');
      setRecommendedVisible(false);
      const target = resolveUpdateStoreTarget(latest, Platform.OS);
      if (target.status !== 'ready') {
        setStoreError(target.status === 'ios-not-deployed' || target.status === 'ios-link-missing'
          ? IOS_STORE_DEPLOYING
          : ANDROID_STORE_UNAVAILABLE);
        return;
      }
      try {
        await openUpdateStore(target.url);
      } catch {
        setStoreError(STORE_OPEN_FAILED);
      }
    } catch (error) {
      if (isNetworkRequestUnavailable(error)) {
        currentPhase.current = 'offline';
        setPhase('offline');
        setRecommendedVisible(false);
        setStoreError('');
      } else {
        setStoreError(error?.code === 'API_NOT_CONFIGURED'
          ? 'Le service de mise à jour n’est pas configuré.'
          : UPDATE_SERVICE_UNAVAILABLE);
      }
    } finally {
      setRetrying(false);
    }
  };

  const dismissRecommendation = () => {
    dismissedRecommendation.current = decisionKey(policy);
    setRecommendedVisible(false);
  };

  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return children;
  if (phase === 'ready' && policy?.status !== 'required') {
    return <>
      {children}
      <Modal
        visible={recommendedVisible}
        transparent
        animationType="fade"
        onRequestClose={dismissRecommendation}
        statusBarTranslucent
      >
        <View style={styles.modalBackdrop}>
        <ScrollView style={styles.recommendedCard} contentContainerStyle={[styles.recommendedContent, { paddingBottom: Math.max(24, insets.bottom + 12) }]} bounces={false}>
            <View style={styles.iconBadge}><Ionicons name="arrow-up-circle-outline" size={27} color={colors.black} /></View>
            <Text style={styles.recommendedTitle}>{policy?.title || 'Nouvelle version disponible'}</Text>
            {policy?.bannerUrl ? <Image source={{ uri: policy.bannerUrl }} style={styles.banner} resizeMode="cover" /> : null}
            <Text style={styles.copy}>{policy?.message || 'Une nouvelle version de TEKO est disponible.'}</Text>
            <Pressable style={styles.primaryButton} onPress={openStore} accessibilityRole="button" testID="button-update-recommended">
              <Text style={styles.primaryButtonText}>Mettre à jour</Text>
              <Ionicons name="open-outline" size={17} color={colors.white} />
            </Pressable>
            {storeError ? <Text style={styles.errorText} accessibilityRole="alert">{storeError}</Text> : null}
            <Pressable style={styles.laterButton} onPress={dismissRecommendation} accessibilityRole="button" testID="button-update-later">
              <Text style={styles.laterButtonText}>Plus tard</Text>
            </Pressable>
        </ScrollView>
        </View>
      </Modal>
    </>;
  }

  if (phase === 'checking') {
    return (
      <View style={styles.splashScreen}>
        <Image
          source={require('../../assets/icon.png')}
          style={styles.splashLogo}
          resizeMode="contain"
          accessibilityLabel="Logo de TEKO"
        />
        <View style={styles.splashLoading}>
          <View style={styles.splashProgressTrack}>
            <View style={styles.splashProgressFill} />
          </View>
        </View>
      </View>
    );
  }

  if (phase === 'offline') {
    return <OfflineScreen onRetry={() => void check({ showLoader: true })} retrying={retrying} />;
  }

  if (phase === 'required') {
    return (
      <View style={styles.requiredScreen}>
        <StatusBar style="light" />
        <Image
          source={require('../../assets/offline-shopkeeper.jpg')}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessible={false}
          accessibilityElementsHidden
        />
        <Image
          source={require('../../assets/offline-gradient.png')}
          style={StyleSheet.absoluteFill}
          resizeMode="stretch"
          accessible={false}
          accessibilityElementsHidden
        />
        <View style={[
          styles.requiredContent,
          { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) },
        ]}>
          <Text style={styles.requiredTitle}>Mise à jour obligatoire</Text>
          <Text style={styles.requiredMessage}>
            Une nouvelle version de l'application est disponible. Veuillez mettre à jour pour continuer.
          </Text>
          <Pressable
            style={[styles.requiredButton, retrying && styles.requiredButtonDisabled]}
            onPress={openStore}
            disabled={retrying}
            accessibilityRole="button"
            accessibilityLabel="Mettre à jour l’application"
            accessibilityState={{ disabled: retrying }}
            testID="button-update-required"
          >
            {retrying && <ActivityIndicator size="small" color={colors.white} />}
            <Text style={styles.requiredButtonText}>Mettre à jour</Text>
          </Pressable>
          {storeError ? <Text style={styles.requiredError} accessibilityRole="alert">{storeError}</Text> : null}
        </View>
      </View>
    );
  }

  return <View style={[styles.screen, { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) }]}>
    <ScrollView contentContainerStyle={styles.content} bounces={false}>
      <View style={styles.brandMark}>
        <Image source={require('../../assets/icon.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="TEKO" />
      </View>
      {phase === 'required' ? <>
        <View style={styles.requiredIcon}><Ionicons name="cloud-download-outline" size={28} color={colors.black} /></View>
        <Text style={styles.title}>Mise à jour nécessaire</Text>
        {policy?.bannerUrl ? <Image source={{ uri: policy.bannerUrl }} style={styles.banner} resizeMode="cover" /> : null}
        <Text style={styles.copy}>{policy?.message || 'Installez la version minimale autorisée pour continuer à utiliser TEKO.'}</Text>
        <Text style={styles.versionText}>Version requise {policy?.minimumVersion || '—'} · build {policy?.minimumBuild || '—'}</Text>
        <Pressable style={styles.primaryButton} onPress={openStore} accessibilityRole="button" testID="button-update-required">
          <Text style={styles.primaryButtonText}>Mettre à jour maintenant</Text>
          <Ionicons name="open-outline" size={17} color={colors.white} />
        </Pressable>
        <Text style={styles.helperText}>Au retour, TEKO vérifie automatiquement la version installée. Le clic sur ce bouton ne retire pas le blocage.</Text>
        {storeError ? <Text style={styles.errorText} accessibilityRole="alert">{storeError}</Text> : null}
      </> : <>
        <View style={styles.requiredIcon}><Ionicons name="cloud-offline-outline" size={26} color={colors.black} /></View>
        <Text style={styles.title}>Vérification impossible</Text>
        <Text style={styles.copy}>{storeError || 'TEKO ne peut pas confirmer la règle de version pour le moment.'}</Text>
        <Pressable style={styles.primaryButton} onPress={() => void check({ showLoader: false })} disabled={retrying} accessibilityRole="button" testID="button-update-retry">
          {retrying ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="refresh-outline" size={17} color={colors.white} />}
          <Text style={styles.primaryButtonText}>{retrying ? 'Vérification…' : 'Réessayer'}</Text>
        </Pressable>
      </>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  splashScreen: { flex: 1, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  splashLogo: { width: 144, height: 144 },
  splashLoading: { position: 'absolute', left: 28, right: 28, bottom: 48 },
  splashProgressTrack: { height: 5, overflow: 'hidden', borderRadius: 3, backgroundColor: '#E7E9E7' },
  splashProgressFill: { width: '92%', height: '100%', borderRadius: 3, backgroundColor: colors.green },
  screen: { flex: 1, backgroundColor: colors.canvas, justifyContent: 'center' },
  requiredScreen: { flex: 1, overflow: 'hidden', backgroundColor: colors.black },
  requiredContent: {
    flex: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  requiredTitle: {
    maxWidth: 390,
    color: colors.white,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: '800',
    textAlign: 'center',
  },
  requiredMessage: {
    maxWidth: 390,
    marginTop: 14,
    color: colors.white,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  requiredButton: {
    width: '100%',
    minHeight: 56,
    marginTop: 28,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: colors.offlineAction,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  requiredButtonDisabled: { opacity: 0.72 },
  requiredButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  requiredError: {
    width: '100%',
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.34)',
    color: colors.white,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, paddingVertical: 28 },
  brandMark: { width: 74, height: 74, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 26, borderWidth: 1, borderColor: colors.line },
  logo: { width: 56, height: 56 },
  requiredIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title: { color: colors.black, fontSize: 23, lineHeight: 29, fontWeight: '800', textAlign: 'center', marginTop: 18 },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 11, maxWidth: 420 },
  versionText: { color: colors.black, fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 14 },
  helperText: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 13, maxWidth: 390 },
  banner: { width: '100%', maxWidth: 420, height: 150, borderRadius: 14, marginTop: 18, backgroundColor: colors.white },
  primaryButton: { minHeight: 50, borderRadius: 12, paddingHorizontal: 18, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9, marginTop: 24, minWidth: 220 },
  primaryButtonText: { color: colors.white, fontSize: 14, fontWeight: '800' },
  errorText: { color: accent.coral, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 12, maxWidth: 400 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(25,53,43,0.8)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  recommendedCard: { width: '100%', maxWidth: 440, maxHeight: '90%', borderRadius: 20, backgroundColor: colors.white },
  recommendedContent: { paddingHorizontal: 23, paddingTop: 24, alignItems: 'center' },
  iconBadge: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  recommendedTitle: { color: colors.black, fontSize: 21, fontWeight: '800', textAlign: 'center', marginTop: 16 },
  laterButton: { marginTop: 12, minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  laterButtonText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
});
