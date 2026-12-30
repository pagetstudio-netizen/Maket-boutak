import React from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Pressable } from '../TekoPressable';
import { StatusBar } from 'expo-status-bar';
import { useCart } from '../cart';

const collage = require('../../assets/optimized/role-collage.webp');
const welcomeArtwork = require('../../attached_assets/20261210_225344_1796944071416.png');

function RoleAction({ label, role, onPress, scale }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`signup-role-${role.toLowerCase()}`}
      onPress={() => onPress(role)}
      style={[styles.action, { height: 107 * scale, borderRadius: 22 * scale }]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.actionLabel, { paddingLeft: 16 * scale, fontSize: 40 * scale }]}>
        {label}
      </Text>
      <View style={[styles.arrowBlock, { width: 123 * scale, borderTopRightRadius: 18 * scale, borderBottomRightRadius: 18 * scale }]} pointerEvents="none">
        <Text style={[styles.arrow, { fontSize: 106 * scale, lineHeight: 112 * scale }]}>{'>'}</Text>
      </View>
    </Pressable>
  );
}

export default function RoleScreen({ navigation, route }) {
  const { pendingGoogleRegistration } = useCart();
  const { height, width } = useWindowDimensions();
  const scale = Math.min(width / 700, height / 1400);
  const panelTop = height * 0.43;
  const artworkWidth = width * 0.72;
  const artworkHeight = artworkWidth * 788 / 1400;
  const onChooseRole = (role) => {
    if (pendingGoogleRegistration?.idToken) {
      navigation.navigate('GoogleComplete', {
        role,
        returnTo: route?.params?.returnTo,
        returnParams: route?.params?.returnParams,
      });
      return;
    }
    navigation.navigate('Register', {
      role,
      roleSelected: true,
      returnTo: route?.params?.returnTo,
      returnParams: route?.params?.returnParams,
    });
  };

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <Image
        source={collage}
        style={[styles.collage, { height: Math.max(panelTop + 32, height * 0.48) }]}
        resizeMode="cover"
        accessible={false}
      />
      <View
        pointerEvents="none"
        style={[styles.panelBackground, { top: panelTop, borderTopLeftRadius: 16 * scale, borderTopRightRadius: 58 * scale }]}
      >
        <Svg style={styles.gradientSvg} preserveAspectRatio="none" viewBox="0 0 700 800">
          <Defs>
            <LinearGradient id="rolePanelGradient" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#0E1D06" />
              <Stop offset="68%" stopColor="#0E1D06" />
              <Stop offset="100%" stopColor="#198E5A" />
            </LinearGradient>
          </Defs>
          <Rect width="700" height="800" fill="url(#rolePanelGradient)" />
        </Svg>
      </View>
      <View
        style={[styles.panel, { top: panelTop, borderTopLeftRadius: 16 * scale, borderTopRightRadius: 58 * scale }]}
      >
        <Image
          source={welcomeArtwork}
          style={[styles.welcomeArtwork, { width: artworkWidth, height: artworkHeight, marginTop: 34 * scale }]}
          resizeMode="contain"
          accessibilityLabel="Bienvenue sur Teko maket! Choisissez comment vous souhaitez utiliser notre plateforme."
        />
        <View style={[styles.actions, { marginTop: 20 * scale, gap: 37 * scale }]}>
          <RoleAction label="Je souhaite acheter" role="Client" onPress={onChooseRole} scale={scale} />
          <RoleAction label="Je suis un vendeur" role="Vendeur" onPress={onChooseRole} scale={scale} />
        </View>
        <Text style={[styles.legal, { bottom: 90 * scale, fontSize: 16 * scale, lineHeight: 22 * scale }]}>
          En continuant, vous acceptez nos conditions d’utilisation et notre politique de confidentialité.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: '#061B0A' },
  collage: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%' },
  panelBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  gradientSvg: { width: '100%', height: '100%' },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 0,
  },
  welcomeArtwork: {
    aspectRatio: 1400 / 788,
  },
  actions: {
    alignSelf: 'flex-start',
    width: '91%',
    marginLeft: '3.1%',
    marginTop: 0,
  },
  action: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionLabel: {
    flex: 1,
    paddingRight: 5,
    color: '#102516',
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  arrowBlock: {
    height: '100%',
    backgroundColor: '#04FE52',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    marginTop: -5,
    color: '#000000',
    fontWeight: '900',
  },
  legal: {
    position: 'absolute',
    bottom: 80,
    width: '84%',
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '700',
  },
});
