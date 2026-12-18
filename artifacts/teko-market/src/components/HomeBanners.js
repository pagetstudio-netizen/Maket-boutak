import React, { useEffect, useRef, useState } from 'react';
import { AppState, FlatList, Image, Linking, Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { tekoApi } from '../tekoApi';
import { resolveHomeBannerDestination } from '../homeBannerNavigation.mjs';
import { chooseHomeBannersAfterRefresh, OFFICIAL_HOME_BANNER_FALLBACKS } from '../homeBannerFallbacks.mjs';

const officialBannerImages = {
  mode: require('../../assets/ads/ad1.png'),
  electronics: require('../../assets/ads/ad2.png'),
  certified: require('../../assets/ads/ad3.png'),
};
const bundledOfficialBanners = OFFICIAL_HOME_BANNER_FALLBACKS.map((banner) => ({
  ...banner,
  imageSource: officialBannerImages[banner.imageKey],
}));

export default function HomeBanners({
  navigation,
  clientTabs = false,
  fallbackImageUrl,
  testIDPrefix = 'home-banner',
  containerWidth,
  onNavigate,
}) {
  const { width } = useWindowDimensions();
  const isFocused = useIsFocused();
  const [banners, setBanners] = useState(bundledOfficialBanners);
  const [page, setPage] = useState(0);
  const [failedImages, setFailedImages] = useState({});
  const [failedFallback, setFailedFallback] = useState(false);
  const [selectedPromotion, setSelectedPromotion] = useState(null);
  const viewedBannerIds = useRef(new Set());
  const focusedRef = useRef(isFocused);
  focusedRef.current = isFocused;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 });
  const bannerWidth = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : width - 32;
  const rootNavigation = clientTabs ? navigation?.getParent?.() || navigation : navigation;

  useEffect(() => {
    if (!isFocused) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const result = await tekoApi('/v1/home-banners', { auth: false });
        if (!active || !Array.isArray(result.items)) return;
        setBanners((current) => chooseHomeBannersAfterRefresh(result, current, bundledOfficialBanners));
        setFailedImages({});
        setPage((current) => Math.min(current, Math.max(0, result.items.length - 1)));
      } catch {
        // Preserve the last successful set while offline.
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [isFocused]);

  useEffect(() => setFailedFallback(false), [fallbackImageUrl]);

  const recordEvent = (bannerId, eventType) => {
    const eventId = `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
    void tekoApi(`/v1/home-banners/${encodeURIComponent(bannerId)}/events`, {
      method: 'POST',
      auth: false,
      body: { eventId, eventType },
    }).catch(() => {});
  };

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (!focusedRef.current) return;
    for (const visible of viewableItems || []) {
      const id = visible.item?.id;
      if (!id || visible.item?.isBundledFallback || viewedBannerIds.current.has(id)) continue;
      viewedBannerIds.current.add(id);
      recordEvent(id, 'impression');
    }
  });

  const openBanner = (banner) => {
    const destination = resolveHomeBannerDestination(banner, clientTabs);
    if (!destination) return;
    if (!banner.isBundledFallback) recordEvent(banner.id, 'click');
    if (destination.type === 'external') {
      onNavigate?.();
      void Linking.openURL(destination.url).catch(() => {});
      return;
    }
    if (destination.type === 'promotion') {
      setSelectedPromotion(banner);
      return;
    }
    onNavigate?.();
    rootNavigation?.navigate(destination.route, destination.params);
  };

  if (banners.length === 0) {
    return fallbackImageUrl && !failedFallback
      ? <Image
        source={{ uri: fallbackImageUrl }}
        style={[styles.bannerImage, { width: bannerWidth, height: bannerWidth * 0.407, marginTop: 16 }]}
        resizeMode="cover"
        onError={() => setFailedFallback(true)}
        accessibilityLabel="Visuel TEKO"
      />
      : null;
  }

  return (
    <View>
      <FlatList
        data={banners}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        style={{ marginTop: 16 }}
        viewabilityConfig={viewabilityConfig.current}
        onViewableItemsChanged={onViewableItemsChanged.current}
        onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / bannerWidth))}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openBanner(item)}
            disabled={!item.clickable}
            accessibilityRole={item.clickable ? 'button' : 'image'}
            accessibilityLabel={[item.title, item.description].filter(Boolean).join('. ')}
            testID={`${testIDPrefix}-${item.id}`}
          >
            {failedImages[item.id] || (!item.imageSource && !item.imageUrl)
              ? <View style={[styles.bannerFallback, { width: bannerWidth, height: bannerWidth * 0.407 }]}>
                <Ionicons name="storefront-outline" size={30} color={colors.forest} />
                <Text style={styles.bannerFallbackText}>TEKO</Text>
              </View>
              : <Image
                source={item.imageSource || { uri: item.imageUrl }}
                style={[styles.bannerImage, { width: bannerWidth, height: bannerWidth * 0.407 }]}
                resizeMode="cover"
                onError={() => setFailedImages((current) => ({ ...current, [item.id]: true }))}
                accessibilityIgnoresInvertColors
              />}
          </Pressable>
        )}
      />
      <View style={styles.dots}>
        {banners.map((item, index) => <View key={item.id} style={[styles.dot, index === page && styles.activeDot]} />)}
      </View>
      <Modal visible={Boolean(selectedPromotion)} transparent animationType="fade" onRequestClose={() => setSelectedPromotion(null)}>
        <View style={styles.promotionOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setSelectedPromotion(null)} accessibilityLabel="Fermer la promotion" />
          <View style={styles.promotionCard}>
            <Pressable style={styles.promotionClose} onPress={() => setSelectedPromotion(null)} accessibilityRole="button" accessibilityLabel="Fermer la promotion">
              <Ionicons name="close" size={22} color={colors.black} />
            </Pressable>
            {(selectedPromotion?.imageSource || selectedPromotion?.imageUrl) && !failedImages[selectedPromotion.id] && <Image
              source={selectedPromotion.imageSource || { uri: selectedPromotion.imageUrl }}
              style={styles.promotionImage}
              resizeMode="cover"
              onError={() => setFailedImages((current) => ({ ...current, [selectedPromotion.id]: true }))}
            />}
            <Text style={styles.promotionTitle}>{selectedPromotion?.title}</Text>
            {!!selectedPromotion?.description && <Text style={styles.promotionDescription}>{selectedPromotion.description}</Text>}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerImage: { borderRadius: 20 },
  bannerFallback: { borderRadius: 20, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', gap: 5 },
  bannerFallbackText: { color: colors.forest, fontSize: 13, fontWeight: '900', letterSpacing: 1.3 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 9 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#C8CDCA' },
  activeDot: { backgroundColor: colors.black, width: 18 },
  promotionOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 22 },
  promotionCard: { backgroundColor: colors.white, borderRadius: 22, overflow: 'hidden', paddingBottom: 20 },
  promotionClose: { position: 'absolute', zIndex: 1, right: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  promotionImage: { width: '100%', aspectRatio: 1.85 },
  promotionTitle: { color: colors.black, fontSize: 20, fontWeight: '800', paddingHorizontal: 20, paddingTop: 18 },
  promotionDescription: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingHorizontal: 20, paddingTop: 8 },
});
