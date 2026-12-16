import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { accent, colors } from '../theme';
import { checkAppUpdatePolicy, openUpdateStore } from '../appUpdateManager.mjs';

const ALLOWED_STATES = new Set(['disabled', 'current', 'recommended', 'required']);

function decisionKey(policy) {
  return `${policy?.platform || ''}:${policy?.currentVersion || ''}:${policy?.currentBuild || ''}`;
}

export default function AppUpdateGate({ children }) {
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState('checking');
  const [policy, setPolicy] = useState(null);
  const [recommendedVisible, setRecommendedVisible] = useState(false);
  const [storeError, setStoreError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const currentPhase = useRef('checking');
  const dismissedRecommendation = useRef('');
  const mounted = useRef(true);
  const requestSequence = useRef(0);

  const check = useCallback(async ({ showLoader = true } = {}) => {
    const requestId = requestSequence.current + 1;
    requestSequence.current = requestId;
    if (showLoader || currentPhase.current === 'checking') {
      setRetrying(true);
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
      currentPhase.current = 'error';
      setPhase('error');
      setStoreError(error?.code === 'API_NOT_CONFIGURED'
        ? 'Le service de mise à jour n’est pas configuré.'
        : 'Vérifiez votre connexion internet puis réessayez.');
    } finally {
      if (mounted.current && requestId === requestSequence.current) setRetrying(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void check();
    return () => { mounted.current = false; };
  }, [check]);

  useEffect(() => {
    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (previousState !== 'active' && nextState === 'active') {
        void check({ showLoader: true });
      }
      previousState = nextState;
    });
    return () => subscription.remove();
  }, [check]);

  const openStore = async () => {
    setStoreError('');
    try {
      await openUpdateStore(policy?.storeUrl);
    } catch {
      setStoreError(policy?.storeUrl
        ? 'Impossible d’ouvrir le store. Réessayez dans un instant.'
        : 'Le lien de téléchargement n’est pas configuré. Contactez le support TEKO.');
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

  return <View style={[styles.screen, { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) }]}>
    <ScrollView contentContainerStyle={styles.content} bounces={false}>
      <View style={styles.brandMark}>
        <Image source={require('../../assets/icon.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="TEKO" />
      </View>
      {phase === 'checking' ? <>
        <ActivityIndicator size="large" color={colors.black} />
        <Text style={styles.title}>Vérification de TEKO</Text>
        <Text style={styles.copy}>Nous vérifions la politique de version auprès du serveur.</Text>
      </> : phase === 'required' ? <>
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
        <Pressable style={styles.primaryButton} onPress={() => void check()} disabled={retrying} accessibilityRole="button" testID="button-update-retry">
          {retrying ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="refresh-outline" size={17} color={colors.white} />}
          <Text style={styles.primaryButtonText}>{retrying ? 'Vérification…' : 'Réessayer'}</Text>
        </Pressable>
      </>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas, justifyContent: 'center' },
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
