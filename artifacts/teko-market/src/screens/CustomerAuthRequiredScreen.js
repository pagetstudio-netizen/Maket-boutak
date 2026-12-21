import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';

export default function CustomerAuthRequiredScreen({ navigation, target }) {
  const openAuth = (screen) => {
    const stackNavigation = navigation.getParent?.() || navigation;
    const params = { returnTo: target };
    stackNavigation.navigate(screen, params);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Image
              source={require('../../assets/customer-auth-avatar.png')}
              style={styles.avatar}
              resizeMode="cover"
              accessibilityLabel="Illustration du compte client"
            />
          </View>
          <Text style={styles.eyebrow}>ACCÈS À VOTRE ESPACE</Text>
          <Text style={styles.title}>Compte requis</Text>
          <Text style={styles.description}>
            Vous devez vous connecter pour accéder à cette page. Connectez-vous ou créez un compte pour continuer.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => openAuth('Login')}
            accessibilityRole="button"
          >
            <Ionicons name="log-in-outline" size={19} color={colors.white} />
            <Text style={styles.primaryButtonText}>Se connecter</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryButton}
            onPress={() => openAuth('Role')}
            accessibilityRole="button"
            testID="guest-sign-up"
          >
            <Ionicons name="person-add-outline" size={19} color={colors.forest} />
            <Text style={styles.secondaryButtonText}>Créer un compte</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22, paddingBottom: 38 },
  card: { width: '100%', maxWidth: 440, alignItems: 'center', padding: 24, borderRadius: 25, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  iconWrap: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 34, overflow: 'hidden', backgroundColor: colors.softGreen },
  avatar: { width: 68, height: 68, borderRadius: 34 },
  eyebrow: { marginTop: 19, color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, textAlign: 'center' },
  title: { marginTop: 7, color: colors.forest, fontSize: 27, fontWeight: '900', textAlign: 'center' },
  description: { maxWidth: 340, marginTop: 10, marginBottom: 22, color: '#66736C', fontSize: 14, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  primaryButton: { width: '100%', minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 17, backgroundColor: colors.forest },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: '900' },
  secondaryButton: { width: '100%', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 17, backgroundColor: colors.white },
  secondaryButtonText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
});
