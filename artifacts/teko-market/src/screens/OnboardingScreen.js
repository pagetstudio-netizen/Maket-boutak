import React, { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
  const pagerRef = useRef(null);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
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
  const goToPage = (index) => {
    pagerRef.current?.scrollTo({ x: width * index, animated: true });
  };
  const syncPageIndex = (event) => {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
    const boundedIndex = Math.min(pages.length - 1, Math.max(0, nextIndex));
    setPageIndex((current) => current === boundedIndex ? current : boundedIndex);
  };

  return (
    <ScrollView
      ref={pagerRef}
      horizontal
      pagingEnabled
      bounces={false}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      style={styles.pager}
      contentContainerStyle={styles.pagerContent}
      onScroll={syncPageIndex}
      onMomentumScrollEnd={syncPageIndex}
      testID="onboarding-pager"
    >
      {pages.map((page, index) => {
        const lastPage = index === pages.length - 1;
        return (
          <View key={page.title} style={[styles.screen, { width }]} testID={`onboarding-screen-${index + 1}`}>
            <View style={styles.artwork}>
              <Image
                source={page.image}
                style={styles.image}
                resizeMode="cover"
                accessible
                accessibilityLabel={page.imageLabel}
                testID={`onboarding-image-${index + 1}`}
              />
              {index === 0 ? <View pointerEvents="none" style={styles.photoShade} /> : null}
            </View>

            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
              <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={`Étape ${index + 1} sur 2`}>
                {pages.map((_, dotIndex) => (
                  <View
                    key={dotIndex}
                    testID={`onboarding-dot-${index + 1}-${dotIndex + 1}`}
                    accessibilityLabel={`Étape ${dotIndex + 1}${dotIndex === pageIndex ? ', en cours' : ''}`}
                    style={[styles.dot, dotIndex === pageIndex && styles.activeDot]}
                  />
                ))}
              </View>

              <View style={styles.copy}>
                <Text style={styles.title} accessibilityRole="header" testID={`onboarding-title-${index + 1}`}>{page.title}</Text>
                <Text style={styles.body} testID={`onboarding-body-${index + 1}`}>{page.body}</Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={lastPage ? 'Découvrir TEKO Market' : 'Suivant'}
                testID={`onboarding-primary-action-${index + 1}`}
                onPress={() => {
                  if (lastPage) void finish('Client');
                  else goToPage(index + 1);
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
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pager: {
    flex: 1,
  },
  pagerContent: {
    flexGrow: 1,
  },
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
