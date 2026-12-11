import React, { useId } from 'react';
import { Image, ImageBackground, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { getShopBannerUri } from '../shopBanners.mjs';

export { getShopBannerUri } from '../shopBanners.mjs';

export const defaultShopBanner = require('../../attached_assets/image_1796947535411.png');

export default function ShopBanner({
  shop,
  bannerUri,
  logoUri,
  logoIcon = 'storefront-outline',
  logoColor = colors.softGreen,
  height = 140,
  logoSize = 58,
  showLogo = true,
  title,
  titleAccessory,
  style,
  onLogoPress,
  onLogoImageError,
}) {
  const gradientId = `shop-banner-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const resolvedBanner = bannerUri ?? getShopBannerUri(shop);
  const source = resolvedBanner ? { uri: resolvedBanner } : defaultShopBanner;
  const logo = (
    <View style={[s.logo, { width: logoSize, height: logoSize, borderRadius: logoSize / 2, backgroundColor: logoColor }]}>
      {logoUri ? (
        <Image source={{ uri: logoUri }} style={s.logoImage} resizeMode="cover" onError={onLogoImageError} />
      ) : (
        <Ionicons name={logoIcon} size={Math.round(logoSize * 0.46)} color={colors.black} />
      )}
    </View>
  );

  return (
    <ImageBackground source={source} resizeMode="cover" style={[s.banner, { height }, style]}>
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFillObject}
      >
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#073B20" stopOpacity={0.04} />
            <Stop offset="58%" stopColor="#087A42" stopOpacity={0.28} />
            <Stop offset="100%" stopColor="#062116" stopOpacity={0.88} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradientId})`} />
      </Svg>
      {showLogo && (
        <View style={s.logoCenter}>
          {onLogoPress ? (
            <Pressable
              onPress={onLogoPress}
              accessibilityRole="button"
              accessibilityLabel={`Agrandir le logo de la boutique ${shop?.name || ''}`.trim()}
            >
              {logo}
            </Pressable>
          ) : logo}
        </View>
      )}
      {!!title && (
        <View style={s.titleRow}>
          <Text numberOfLines={2} style={s.title}>{title}</Text>
          {titleAccessory}
        </View>
      )}
    </ImageBackground>
  );
}

const s = StyleSheet.create({
  banner: { width: '100%', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#16452D' },
  logoCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 3, borderColor: 'rgba(255,255,255,0.92)' },
  logoImage: { width: '100%', height: '100%' },
  titleRow: { position: 'absolute', left: 14, right: 14, bottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { flex: 1, minWidth: 0, color: colors.white, fontSize: 18, lineHeight: 22, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
});
