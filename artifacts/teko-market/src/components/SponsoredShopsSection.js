import React, { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';
import { getSponsoredCarouselNavigation } from '../sponsoredCarousel.mjs';
import { getProductImageAspectRatio } from '../productImageLayout.mjs';

function imageSource(image) {
  if (!image) return null;
  if (typeof image === 'string') return { uri: image };
  if (typeof image === 'object' && image.uri) return image;
  return image;
}

function shopLogo(shop) {
  if (typeof shop.logo === 'string') return { uri: shop.logo };
  if (shop.logo?.uri || shop.logo?.image) return { uri: shop.logo.uri || shop.logo.image };
  if (typeof shop.avatar === 'string') return { uri: shop.avatar };
  if (typeof shop.photo === 'string') return { uri: shop.photo };
  return null;
}

function SponsoredShopCard({ item, width, onOpenShop, navigationControl }) {
  const { shop, products } = item;
  const logo = shopLogo(shop);
  const rating = Number(shop.rating);
  const reviewCount = Number(shop.reviewCount);
  const hasRating = reviewCount > 0 && Number.isFinite(rating) && rating > 0;
  const carouselButton = navigationControl && (
    <Pressable
      style={s.carouselArrowButton}
      onPress={navigationControl.onPress}
      accessibilityRole="button"
      accessibilityLabel={navigationControl.direction === 'back' ? 'Revenir aux boutiques précédentes' : 'Afficher la boutique suivante'}
    >
      <Ionicons
        name={navigationControl.direction === 'back' ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={colors.forest}
      />
    </Pressable>
  );

  return (
    <View style={[s.card, { width }]}>
      <View style={s.heading}>
        {navigationControl?.side === 'left' && carouselButton}
        <View style={s.avatar}>
          {logo
            ? <Image source={logo} style={s.avatarImage} />
            : <Ionicons name="storefront-outline" size={24} color={colors.forest} />}
        </View>
        <View style={s.shopDetails}>
          <View style={s.nameRow}>
              <Text numberOfLines={1} style={s.shopName}>{shop.name || 'Boutique TEKO'}</Text>
              {shop.cert && <MaterialIcons name="verified" size={18} color="#2481C5" accessibilityLabel="Boutique certifiée" />}
          </View>
          <View style={s.badges}>
            <View style={s.sponsoredBadge}>
              <Ionicons name="megaphone-outline" size={12} color="#A94F25" />
              <Text style={s.sponsoredText}>Sponsorisé</Text>
            </View>
            {hasRating && (
              <View style={s.rating}>
                <Ionicons name="star" size={12} color="#E4A521" />
                <Text style={s.ratingText}>{rating.toFixed(1)}</Text>
              </View>
            )}
          </View>
        </View>
        {navigationControl?.side === 'right' && carouselButton}
      </View>

      {products.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.products}>
          {products.map((product) => {
            const source = imageSource(product.image || product.images?.[0] || product.gallery?.[0]);
            const productImageStyle = [s.productImage, { aspectRatio: getProductImageAspectRatio(product) || 1 }];
            return (
              <View key={product.id} style={s.product}>
                {source
                  ? <Image source={source} style={productImageStyle} resizeMode="contain" />
                  : <View style={[...productImageStyle, s.imageFallback]}><Ionicons name={product.icon || 'cube-outline'} size={24} color={colors.forest} /></View>}
                <Text numberOfLines={1} style={s.productName}>{product.name}</Text>
              </View>
            );
          })}
        </ScrollView>
      )}

      <View style={s.footer}>
        <View style={s.descriptionWrap}>
          <Text numberOfLines={2} style={s.description}>
            {shop.description || shop.desc || 'Découvrez les produits de cette boutique.'}
          </Text>
          {!!shop.city && <Text numberOfLines={1} style={s.location}>{shop.city}</Text>}
        </View>
        <Pressable
          style={s.shopButton}
          onPress={() => onOpenShop(item.shopId)}
          accessibilityRole="button"
          accessibilityLabel={`Voir la boutique ${shop.name || ''}`}
        >
          <Text style={s.shopButtonText}>Voir la boutique</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.forest} />
        </Pressable>
      </View>
    </View>
  );
}

export default function SponsoredShopsSection({ shops, onOpenShop }) {
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(350, Math.max(260, screenWidth - 76));
  const scrollStep = cardWidth + 12;
  const carouselRef = useRef(null);
  const [scrollMetrics, setScrollMetrics] = useState({ offset: 0, viewportWidth: 0, contentWidth: 0 });
  if (!shops.length) return null;
  const maxOffset = Math.max(0, scrollMetrics.contentWidth - scrollMetrics.viewportWidth);
  const navigation = getSponsoredCarouselNavigation(scrollMetrics.offset, maxOffset, scrollStep);
  const activeIndex = Math.min(shops.length - 1, Math.max(0, Math.round(scrollMetrics.offset / scrollStep)));
  const updateOffset = (event) => {
    const offset = event.nativeEvent.contentOffset.x;
    setScrollMetrics((current) => current.offset === offset ? current : { ...current, offset });
  };
  const scrollCarousel = () => carouselRef.current?.scrollTo({ x: navigation.target, animated: true });

  return (
    <View style={s.section}>
      <View style={s.sectionHeading}>
        <View style={s.sectionIcon}><Ionicons name="star" size={15} color={colors.white} /></View>
        <Text style={s.sectionTitle}>Boutiques sponsorisées</Text>
      </View>
      <ScrollView
        ref={carouselRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.carousel}
        onLayout={(event) => setScrollMetrics((current) => ({ ...current, viewportWidth: event.nativeEvent.layout.width }))}
        onContentSizeChange={(contentWidth) => setScrollMetrics((current) => ({ ...current, contentWidth }))}
        onScroll={updateOffset}
        onMomentumScrollEnd={updateOffset}
        scrollEventThrottle={16}
      >
        {shops.map((item, index) => (
          <SponsoredShopCard
            key={item.shopId}
            item={item}
            width={cardWidth}
            onOpenShop={onOpenShop}
            navigationControl={navigation.visible && index === activeIndex ? {
              side: navigation.side,
              direction: navigation.direction,
              onPress: scrollCarousel,
            } : null}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  section: { marginTop: 24 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionIcon: { width: 22, height: 22, borderRadius: 7, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  carousel: { gap: 12, paddingRight: 16 },
  card: { padding: 13, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  carouselArrowButton: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.softGreen },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  shopDetails: { flex: 1, minWidth: 0, gap: 5 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shopName: { flexShrink: 1, minWidth: 0, color: colors.black, fontSize: 15, fontWeight: '800' },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  sponsoredBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 10, backgroundColor: '#FFF0E5', paddingHorizontal: 7, paddingVertical: 4 },
  sponsoredText: { color: '#A94F25', fontSize: 10, fontWeight: '800' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { color: '#725A1B', fontSize: 11, fontWeight: '800' },
  products: { gap: 8, paddingTop: 13 },
  product: { width: 88, gap: 5 },
  productImage: { width: 88, borderRadius: 12, backgroundColor: colors.softGreen },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  productName: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  descriptionWrap: { flex: 1, minWidth: 0 },
  description: { color: colors.black, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  location: { color: colors.muted, fontSize: 11, marginTop: 2 },
  shopButton: { minHeight: 38, borderRadius: 20, backgroundColor: colors.softGreen, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  shopButtonText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
});
