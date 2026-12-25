import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';

export default function OfflineScreen({ onRetry, retrying = false }) {
  return (
    <View style={styles.screen}>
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
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.content}>
          <Text style={styles.title}>Aucune connexion internet</Text>
          <Text style={styles.message}>
            Si vous pensez qu'il s'agit d'une erreur, veuillez vérifier votre connexion et réessayer.
          </Text>
          <Pressable
            style={[styles.retryButton, retrying && styles.retryButtonDisabled]}
            onPress={onRetry}
            disabled={retrying}
            accessibilityRole="button"
            accessibilityLabel="Réessayer la connexion Internet"
            accessibilityState={{ disabled: retrying }}
          >
            {retrying && <ActivityIndicator size="small" color={colors.white} />}
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.black },
  safeArea: { flex: 1 },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  title: {
    maxWidth: 390,
    color: colors.white,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    maxWidth: 390,
    marginTop: 14,
    color: colors.white,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  retryButton: {
    width: '100%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 28,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: colors.offlineAction,
  },
  retryButtonDisabled: { opacity: 0.7 },
  retryText: { color: colors.white, fontSize: 16, fontWeight: '700' },
});
