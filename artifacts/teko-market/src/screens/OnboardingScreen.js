import React, { useMemo, useState } from 'react';
import { Image, PanResponder, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';

const pages = [
  {
    title: 'Le marché local, dans votre poche',
    body: 'Découvrez des produits près de vous et soutenez les commerçants d’ici.',
    image: require('../../assets/onboarding/market-merchant-photo.jpg'),
    imageLabel: 'Une commerçante présente ses fruits et légumes sur son étal',
  },
  {
    title: 'Faites grandir votre boutique',
    body: 'Créez votre boutique, publiez vos produits et trouvez de nouveaux clients sur TEKO Market.',
    image: require('../../assets/optimized/market-vendor-photo.webp'),
    imageLabel: 'Une vendeuse présente ses légumes et tient un terminal de paiement',
  },
];

export default function OnboardingScreen({ navigation, onComplete }) {
  const [pageIndex, setPageIndex] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const insets = useSafeAreaInsets();
  const page = pages[pageIndex];
  const lastPage = pageIndex === pages.length - 1;
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => (
      Math.abs(gesture.dx) > 18
      && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2
      && ((gesture.dx < 0 && pageIndex < pages.length - 1) || (gesture.dx > 0 && pageIndex > 0))
    ),
    onPanResponderRelease: (_, gesture) => {
      if (Math.abs(gesture.dx) < 48 || Math.abs(gesture.dx) <= Math.abs(gesture.dy)) return;
      setPageIndex((current) => Math.min(
        pages.length - 1,
        Math.max(0, current + (gesture.dx < 0 ? 1 : -1)),
      ));
    },
  }), [pageIndex]);
  const finish = async (destination) => {
    if (finishing) return;
    setFinishing(true);
    try {
      if (onComplete) await onComplete(destination);
      else navigation.replace(destination);
    } catch {
      setFinishing(false);
    }
  };

  return (
    <View style={styles.screen} testID="onboarding-screen" {...panResponder.panHandlers}>
      <View style={styles.artwork}>
        <Image
          source={page.image}
          style={styles.image}
          resizeMode="cover"
          accessible
          accessibilityLabel={page.imageLabel}
          testID={`onboarding-image-${pageIndex + 1}`}
        />
        {pageIndex === 0 ? <View pointerEvents="none" style={styles.photoShade} /> : null}
      </View>

      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={`Étape ${pageIndex + 1} sur 2`}>
          {pages.map((_, index) => (
            <View
              key={index}
              testID={`onboarding-dot-${index + 1}`}
              accessibilityLabel={`Étape ${index + 1}${index === pageIndex ? ', en cours' : ''}`}
              style={[styles.dot, index === pageIndex && styles.activeDot]}
            />
          ))}
        </View>

        <View style={styles.copy}>
          <Text style={styles.title} accessibilityRole="header" testID="onboarding-title">{page.title}</Text>
          <Text style={styles.body} testID="onboarding-body">{page.body}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={lastPage ? 'Découvrir TEKO Market' : 'Suivant'}
          testID="onboarding-primary-action"
          onPress={() => {
            if (lastPage) void finish('Client');
            else setPageIndex(1);
          }}
          disabled={finishing}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.buttonPressed,
            finishing && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.primaryText}>{lastPage ? 'Découvrir TEKO Market' : 'Suivant'}</Text>
        </Pressable>

        {lastPage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Se connecter"
            testID="onboarding-login-action"
            onPress={() => void finish('Login')}
            disabled={finishing}
            hitSlop={8}
            style={({ pressed }) => [styles.loginButton, pressed && styles.loginPressed]}
          >
            <Text style={styles.loginText}>Se connecter</Text>
          </Pressable>
        ) : (
          <View style={styles.footerMark} accessibilityLabel="TEKO Market">
            <Text style={styles.footerMarkText}>TEKO <Text style={styles.footerMarket}>MARKET</Text></Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  artwork: {
    flex: 1.1,
    minHeight: 230,
    overflow: 'hidden',
    backgroundColor: colors.softGreen,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  photoShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(25, 53, 43, 0.08)',
  },
  sheet: {
    flex: 0.9,
    minHeight: 292,
    marginTop: -24,
    paddingTop: 27,
    paddingHorizontal: 28,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progress: {
    height: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#D9E0D9',
  },
  activeDot: {
    width: 23,
    backgroundColor: colors.green,
  },
  copy: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 1,
    marginTop: 13,
  },
  title: {
    maxWidth: 330,
    color: colors.forest,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    letterSpacing: -0.65,
    textAlign: 'center',
  },
  body: {
    maxWidth: 310,
    marginTop: 11,
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  primaryButton: {
    width: '100%',
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  buttonPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.985 }],
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  primaryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.1,
    textAlign: 'center',
  },
  loginButton: {
    minHeight: 35,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  loginPressed: {
    opacity: 0.62,
  },
  loginText: {
    color: colors.forest,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
    textDecorationColor: colors.green,
    textDecorationStyle: 'solid',
  },
  footerMark: {
    minHeight: 35,
    justifyContent: 'center',
  },
  footerMarkText: {
    color: colors.forest,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2.2,
  },
  footerMarket: {
    color: colors.muted,
    fontWeight: '600',
    letterSpacing: 1.5,
  },
});
