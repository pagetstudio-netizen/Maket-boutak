import React from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { Pressable } from '../TekoPressable';

const colors = {
  green: '#02CA39',
  white: '#FFFFFF',
  black: '#000000',
  muted: '#525252',
  orange: '#FF5202',
  button: '#D25D56',
};

export default function WelcomeScreen({ navigation }) {
  const { width, height } = useWindowDimensions();
  const buttonHeight = Math.max(38, height * 0.05);
  const buttonTop = Math.max(height * 0.79, width * 1.54 + 8);
  const buttonBottom = `${Math.max(3, Math.min(16, ((height - buttonTop - buttonHeight) / height) * 100))}%`;

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <Svg
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        viewBox="0 0 700 1400"
        preserveAspectRatio="none"
      >
        <Path d="M0 0H700V324C530 170 220 150 0 173Z" fill={colors.green} />
        <Path d="M0 1008C85 1100 335 1168 700 949V1400H0Z" fill={colors.green} />
      </Svg>

      <View style={styles.copy}>
        <Text style={styles.title}>Bienvenue</Text>
        <Text style={styles.title}>
          Sur <Text style={styles.brand}>TEKO MARKET</Text>
        </Text>
        <Text style={styles.description}>
          Découvre des produits près de chez toi,{'\n'}
          commande en quelques gestes ou crée ta{'\n'}
          boutique en ligne.
        </Text>
      </View>

      <Image
        source={require('../../assets/welcome-shopper.png')}
        style={styles.shopper}
        resizeMode="stretch"
        accessibilityLabel="Femme avec des sacs de courses"
      />

      <Pressable
        style={[styles.startButton, { bottom: buttonBottom }]}
        onPress={() => navigation.replace('Vendeur')}
        accessibilityRole="button"
        accessibilityLabel="Allons-y, ouvrir le tableau de bord vendeur"
      >
        <Text style={styles.startButtonText}>allons-y</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.white },
  copy: { position: 'absolute', top: '16.5%', left: '4%', width: '62%', zIndex: 1 },
  title: { color: colors.black, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  brand: { color: colors.orange, fontWeight: '700' },
  description: {
    width: '100%',
    marginTop: 19,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  shopper: { position: 'absolute', bottom: 0, left: 0, width: '61%', height: '61%', zIndex: 1 },
  startButton: {
    position: 'absolute',
    zIndex: 2,
    right: '2.7%',
    bottom: '16%',
    width: '38%',
    height: '5%',
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: colors.button,
  },
  startButtonText: { color: colors.white, fontSize: 20, fontWeight: '900', textAlign: 'center' },
});
