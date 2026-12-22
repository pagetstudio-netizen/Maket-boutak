import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';

export default function OfflineScreen({ onRetry, retrying = false }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <View style={styles.iconBadge}>
          <Ionicons name="cloud-offline-outline" size={42} color={colors.forest} />
        </View>
        <Text style={styles.eyebrow}>TEKO MARKET</Text>
        <Text style={styles.title}>Aucun réseau détecté</Text>
        <Text style={styles.message}>
          Ton téléphone ne semble pas connecté au Wi-Fi ou aux données mobiles. Réactive le réseau ou réessaie. La page reviendra automatiquement dès que la connexion sera rétablie.
        </Text>
        <Pressable
          style={[styles.retryButton, retrying && styles.retryButtonDisabled]}
          onPress={onRetry}
          disabled={retrying}
          accessibilityRole="button"
          accessibilityLabel="Réessayer la connexion Internet"
          accessibilityState={{ disabled: retrying }}
        >
          <Ionicons name="refresh-outline" size={18} color={colors.white} />
          <Text style={styles.retryText}>{retrying ? 'Vérification…' : 'Réessayer'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', backgroundColor: '#F7F9FB' },
  content: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 32 },
  iconBadge: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.softGreen,
  },
  eyebrow: { marginTop: 22, color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.8 },
  title: {
    maxWidth: 350,
    marginTop: 12,
    color: colors.forest,
    fontSize: 25,
    lineHeight: 32,
    fontWeight: '900',
    textAlign: 'center',
  },
  message: {
    maxWidth: 330,
    marginTop: 11,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  retryButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 25,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: colors.forest,
  },
  retryButtonDisabled: { opacity: 0.7 },
  retryText: { color: colors.white, fontSize: 14, fontWeight: '800' },
});
