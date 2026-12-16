import React, { useRef, useState } from 'react';
import { AppState, Linking, View, Text, TextInput, FlatList, ScrollView, Image, StyleSheet, useWindowDimensions, Modal } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, catTint } from '../theme';
import { categories } from '../demo';
import { useCart } from '../cart';
import { icons } from '../icons';
import { PCard } from '../ui';
import { getNextCategoryScrollOffset, isCategoryScrollAtEnd } from '../categoryScroll.mjs';
import { getHomeProductCatalog, hasUnshownProducts, takeUniqueProducts } from '../homeProducts.mjs';
import { getSponsoredShopCards } from '../sponsoredShops.mjs';
import { getSponsoredProducts } from '../sponsoredProducts.mjs';
import { chunkSponsoredItems } from '../sponsoredCarousel.mjs';
import SponsoredShopsSection from '../components/SponsoredShopsSection';
import SponsoredProductsSection from '../components/SponsoredProductsSection';
import AccountAvatarButton from '../components/AccountAvatarButton';
import { useClientTabScroll } from '../clientTabScroll';
import { customerActionRequiresAuth } from '../customerAccess.mjs';
import { tekoApi } from '../tekoApi';
import { remoteVisual } from '../theme';
import { subscribeVisualUpdates } from '../appVisualIdentity.mjs';

const MAX_HOME_PRODUCTS = 30;

export default function HomeScreen({ navigation }) {
  const { user, followedShops, productReviews, catalog } = useCart();
  const onScroll = useClientTabScroll();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [banners, setBanners] = useState([]);
  const [failedBannerImages, setFailedBannerImages] = useState({});
  const [failedRemoteHero, setFailedRemoteHero] = useState(false);
  const [, setVisualRevision] = useState(0);
  const [selectedPromotion, setSelectedPromotion] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [categoryScrollX, setCategoryScrollX] = useState(0);
  const categoryScrollRef = useRef(null);
  const viewedBannerIds = useRef(new Set());
  React.useEffect(() => subscribeVisualUpdates(() => {
    setFailedRemoteHero(false);
    setVisualRevision((value) => value + 1);
  }), []);
  const bannerViewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 });
  const recordBannerEvent = (bannerId, eventType) => {
    const eventId = `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
    void tekoApi(`/v1/home-banners/${encodeURIComponent(bannerId)}/events`, {
      method: 'POST',
      auth: false,
      body: { eventId, eventType },
    }).catch(() => {});
  };
  const bannerViewabilityHandler = useRef(({ viewableItems }) => {
    for (const visible of viewableItems || []) {
      const id = visible.item?.id;
      if (!id || viewedBannerIds.current.has(id)) continue;
      viewedBannerIds.current.add(id);
      recordBannerEvent(id, 'impression');
    }
  });
  const bw = width - 32;
  const categoryItemWidth = (width - 32) / 5;
  const categoryMaxScroll = Math.max(0, categories.length * categoryItemWidth - (width - 32));
  const categoriesAtEnd = isCategoryScrollAtEnd(categoryScrollX, categoryMaxScroll, categoryItemWidth);
  const followedIds = followedShops;
  const homeProducts = getHomeProductCatalog(catalog.products || [], []);
  const sponsoredShops = getSponsoredShopCards({
    campaigns: catalog.ads || [],
    demoProducts: catalog.products || [],
    demoSellers: catalog.shops || [],
    productReviews,
  });
  const selectedProductIds = new Set();
  const followedProducts = takeUniqueProducts(
    homeProducts.filter((product) => followedIds.includes(product.seller) || followedIds.includes(product.shopId)),
    selectedProductIds,
    5,
  );
  const sponsoredProducts = takeUniqueProducts(getSponsoredProducts({
    campaigns: catalog.ads || [],
    demoProducts: catalog.products || [],
    sellerShops: catalog.shops || [],
  }), selectedProductIds, 6);
  const sponsoredShopBatches = chunkSponsoredItems(sponsoredShops);
  const sponsoredProductBatches = chunkSponsoredItems(sponsoredProducts);
  const popularProducts = takeUniqueProducts(
    [...homeProducts].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)),
    selectedProductIds,
    8,
  );
  const selectedHomeProductCount = followedProducts.length + sponsoredProducts.length + popularProducts.length;
  const remainingProducts = takeUniqueProducts(
    [...homeProducts].reverse(),
    selectedProductIds,
    MAX_HOME_PRODUCTS - selectedHomeProductCount,
  );
  const hasMoreHomeProducts = hasUnshownProducts(homeProducts, selectedProductIds);
  const go = (p) => navigation.navigate('Category', p);
  const openBanner = (banner) => {
    if (!banner?.clickable) return;
    recordBannerEvent(banner.id, 'click');
    const target = String(banner.actionTarget || '');
    if (banner.actionType === 'external') {
      void Linking.openURL(target).catch(() => {});
      return;
    }
    if (banner.actionType === 'product') {
      navigation.getParent()?.navigate('Product', { id: target });
      return;
    }
    if (banner.actionType === 'shop') {
      navigation.getParent()?.navigate('SellerProfile', { id: target });
      return;
    }
    if (banner.actionType === 'category') {
      go({ cat: target });
      return;
    }
    if (banner.actionType === 'promotion') {
      setSelectedPromotion(banner);
      return;
    }
    if (banner.actionType === 'page' || banner.actionType === 'internal') {
      if (target === 'Commandes' || target === 'Profil') navigation.navigate(target);
      else navigation.getParent()?.navigate(target);
    }
  };
  React.useEffect(() => {
    let active = true;
    const refreshBanners = async () => {
      try {
        const result = await tekoApi('/v1/home-banners', { auth: false });
        if (!active || !Array.isArray(result.items)) return;
        setBanners(result.items);
        setFailedBannerImages({});
        setPage((current) => Math.min(current, Math.max(0, result.items.length - 1)));
      } catch {
        // Keep the last successful response visible during a temporary outage.
      }
    };
    void refreshBanners();
    const timer = setInterval(refreshBanners, 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshBanners();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const submitSearch = () => go({ q: q.trim() });
  const scrollCategories = () => {
    const nextOffset = getNextCategoryScrollOffset(categoryScrollX, categoryItemWidth, categoryMaxScroll);
    setCategoryScrollX(nextOffset);
    categoryScrollRef.current?.scrollTo({ x: nextOffset, animated: true });
  };
  const updateCategoryScroll = (event) => setCategoryScrollX(event.nativeEvent.contentOffset.x);
  const goRoot = (screen, params) => {
    setMenuOpen(false);
    navigation.getParent()?.navigate(screen, params);
  };
  const runAuthenticatedMenuAction = (action, callback) => {
    setMenuOpen(false);
    if (customerActionRequiresAuth(action, Boolean(user?.id))) {
      navigation.getParent()?.navigate('Login');
      return;
    }
    callback();
  };
  const goToAccount = () => user ? navigation.navigate('Profil') : goRoot('Login');
  const menuItems = [
    ['grid-outline', 'Explorer les catégories', () => { setMenuOpen(false); go({}); }],
    ['options-outline', 'Filtres de produits', () => { setMenuOpen(false); go({ q, filter: true }); }],
    ['heart-outline', 'Mes favoris', () => runAuthenticatedMenuAction('favorites', () => navigation.getParent()?.navigate('Favoris'))],
    ['receipt-outline', 'Mes commandes', () => runAuthenticatedMenuAction('orders', () => navigation.navigate('Commandes'))],
    ['cart-outline', 'Mon panier', () => runAuthenticatedMenuAction('cart', () => navigation.getParent()?.navigate('Cart'))],
    ['share-social-outline', 'Inviter des amis', () => runAuthenticatedMenuAction('referrals', () => navigation.getParent()?.navigate('ReferralWallet'))],
    ['help-circle-outline', 'Assistance', () => goRoot('Support')],
  ];
  const H = ({ t, onPress }) => (
    <View style={s.hr}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={s.bar} /><Text style={s.h2}>{t}</Text></View>{onPress && <Pressable style={s.more} onPress={onPress}><Text style={{ fontWeight: '700', fontSize: 12 }}>Voir tout</Text></Pressable>}</View>
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 132 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>
        <View style={s.top}>
          <Pressable style={s.menuButton} onPress={() => setMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Ouvrir le menu">
            <Ionicons name="menu-outline" size={28} color={colors.black} />
          </Pressable>
          <View style={s.search}>
            <Pressable onPress={submitSearch} accessibilityRole="button" accessibilityLabel="Lancer la recherche">
              <Ionicons name="search" size={20} color={colors.muted} />
            </Pressable>
            <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Que cherchez-vous ?" placeholderTextColor={colors.muted} returnKeyType="search" onSubmitEditing={submitSearch} accessibilityLabel="Rechercher un produit ou une boutique" />
            {!!q && <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche"><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable>}
          </View>
          <AccountAvatarButton user={user} onPress={goToAccount} style={s.avatar} showEmojiAvatar />
        </View>
        <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
          <View style={s.menuOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setMenuOpen(false)} accessibilityLabel="Fermer le menu" />
            <View style={s.menuPanel}>
              <View style={s.menuHeading}>
                <Text style={s.menuTitle}>Menu</Text>
                <Pressable onPress={() => setMenuOpen(false)} accessibilityLabel="Fermer le menu">
                  <Ionicons name="close" size={26} color={colors.black} />
                </Pressable>
              </View>
              {menuItems.map(([icon, label, onPress]) => (
                <Pressable key={label} style={s.menuItem} onPress={onPress} accessibilityRole="button">
                  <Ionicons name={icon} size={21} color={colors.black} />
                  <Text style={s.menuLabel}>{label}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              ))}
              <Pressable style={s.menuAccount} onPress={goToAccount} accessibilityRole="button">
                <Ionicons name="person-circle-outline" size={22} color={colors.black} />
                <Text style={s.menuLabel}>{user ? 'Mon compte' : 'Se connecter'}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        {!!remoteVisual.homeTagline && <Text style={{ marginTop: 12, color: colors.muted, fontSize: 13, lineHeight: 18 }}>
          {remoteVisual.homeTagline}
        </Text>}
        {banners.length > 0 ? <>
          <FlatList
            data={banners}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            style={{ marginTop: 16 }}
            viewabilityConfig={bannerViewabilityConfig.current}
            onViewableItemsChanged={bannerViewabilityHandler.current}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / bw))}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => openBanner(item)}
                disabled={!item.clickable}
                accessibilityRole={item.clickable ? 'button' : 'image'}
                accessibilityLabel={[item.title, item.description].filter(Boolean).join('. ')}
                testID={`home-banner-${item.id}`}
              >
                {failedBannerImages[item.id] || !item.imageUrl
                  ? <View style={[s.bannerFallback, { width: bw, height: bw * 0.407 }]}><Ionicons name="storefront-outline" size={30} color={colors.forest} /><Text style={s.bannerFallbackText}>TEKO</Text></View>
                  : <Image
                    source={{ uri: item.imageUrl }}
                    style={{ width: bw, height: bw * 0.407, borderRadius: 20 }}
                    resizeMode="cover"
                    onError={() => setFailedBannerImages((current) => ({ ...current, [item.id]: true }))}
                    accessibilityIgnoresInvertColors
                  />}
              </Pressable>
            )}
          />
          <View style={s.dots}>{banners.map((item, i) => <View key={item.id} style={[s.dot, i === page && { backgroundColor: colors.black, width: 18 }]} />)}</View>
        </> : remoteVisual.homeHeroUrl && !failedRemoteHero ? <Image
          source={{ uri: remoteVisual.homeHeroUrl }}
          style={{ width: bw, height: bw * 0.407, marginTop: 16, borderRadius: 20 }}
          resizeMode="cover"
          onError={() => setFailedRemoteHero(true)}
          accessibilityLabel="Visuel TEKO"
        /> : null}
        <Modal visible={Boolean(selectedPromotion)} transparent animationType="fade" onRequestClose={() => setSelectedPromotion(null)}>
          <View style={s.promotionOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setSelectedPromotion(null)} accessibilityLabel="Fermer la promotion" />
            <View style={s.promotionCard}>
              <Pressable style={s.promotionClose} onPress={() => setSelectedPromotion(null)} accessibilityRole="button" accessibilityLabel="Fermer la promotion">
                <Ionicons name="close" size={22} color={colors.black} />
              </Pressable>
              {selectedPromotion?.imageUrl && !failedBannerImages[selectedPromotion.id] && <Image
                source={{ uri: selectedPromotion.imageUrl }}
                style={s.promotionImage}
                resizeMode="cover"
                onError={() => setFailedBannerImages((current) => ({ ...current, [selectedPromotion.id]: true }))}
              />}
              <Text style={s.promotionTitle}>{selectedPromotion?.title}</Text>
              {!!selectedPromotion?.description && <Text style={s.promotionDescription}>{selectedPromotion.description}</Text>}
            </View>
          </View>
        </Modal>
        <View style={s.categoryHeader}>
          <View style={s.categoryHeaderTitle}>
            <View style={s.bar} />
            <Text style={s.h2}>Catégories</Text>
          </View>
          <Pressable
            style={s.categoryScrollButton}
            onPress={scrollCategories}
            accessibilityRole="button"
            accessibilityLabel={categoriesAtEnd ? 'Revenir aux premières catégories' : 'Afficher la catégorie suivante'}
          >
            <Text style={s.categoryScrollButtonText}>{categoriesAtEnd ? 'Retour' : 'Défiler'}</Text>
            <Ionicons name={categoriesAtEnd ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.forest} />
          </Pressable>
        </View>
        <ScrollView
          ref={categoryScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScrollEndDrag={updateCategoryScroll}
          onMomentumScrollEnd={updateCategoryScroll}
          style={s.categoryStrip}
        >
          {categories.map((c) => {
            const categoryImage = icons[c.name];
            return (
              <Pressable key={c.name} style={[s.categoryItem, { width: categoryItemWidth }]} onPress={() => go({ cat: c.name })}>
                <View style={[s.categoryTile, { backgroundColor: catTint[c.name] }]}>
                  {categoryImage
                    ? <Image source={categoryImage} style={s.categoryIcon} resizeMode="contain" />
                    : <Ionicons name={c.icon || 'grid-outline'} size={31} color={colors.forest} />}
                </View>
                <Text numberOfLines={2} style={s.categoryLabel}>{c.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <SponsoredShopsSection
          shops={sponsoredShopBatches[0] || []}
          onOpenShop={(id) => navigation.navigate('SellerProfile', { id })}
        />
        {followedProducts.length > 0 && (
          <>
            <H t="Produits de vos boutiques suivies" />
            <FlatList horizontal data={followedProducts} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
              ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} />} />
          </>
        )}
        <SponsoredProductsSection products={sponsoredProductBatches[0] || []} />
        <H t="Produits populaires" onPress={() => go({})} />
        <FlatList horizontal data={popularProducts} keyExtractor={(p) => String(p.id)} showsHorizontalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} />} />
        {remainingProducts.length > 0 && (
          <>
            <H t="À découvrir" />
            <View style={s.grid}>{remainingProducts.map((p) => <PCard key={p.id} p={p} w="48%" />)}</View>
          </>
        )}
        {sponsoredShopBatches.slice(1).map((batch, index) => (
          <SponsoredShopsSection
            key={`sponsored-shops-${index + 1}`}
            shops={batch}
            onOpenShop={(id) => navigation.navigate('SellerProfile', { id })}
          />
        ))}
        {sponsoredProductBatches.slice(1).map((batch, index) => (
          <SponsoredProductsSection key={`sponsored-products-${index + 1}`} products={batch} />
        ))}
        {hasMoreHomeProducts && (
          <Pressable
            style={s.marketLink}
            onPress={() => navigation.navigate('Market')}
            accessibilityRole="button"
          >
            <Text style={s.marketLinkText}>Aller sur l’onglet Market pour voir tous les produits</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.white} />
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  tile: { width: 70, height: 70, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line }, ic: { width: 42, height: 42 },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 11, paddingBottom: 8 },
  categoryHeaderTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryScrollButton: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, borderRadius: 15, backgroundColor: colors.softGreen },
  categoryScrollButtonText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  categoryStrip: { flexGrow: 0 },
  categoryItem: { minHeight: 95, alignItems: 'center', paddingHorizontal: 2 },
  categoryTile: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  categoryIcon: { width: 34, height: 34 },
  categoryLabel: { maxWidth: '100%', color: colors.forest, fontSize: 10, lineHeight: 12, fontWeight: '700', marginTop: 5, textAlign: 'center' },
  bar: { width: 5, height: 21, borderRadius: 3, backgroundColor: colors.green }, more: { backgroundColor: colors.softGreen, paddingHorizontal: 12, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  marketLink: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.forest },
  marketLinkText: { flexShrink: 1, color: colors.white, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  menuButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 14, height: 48, borderWidth: 1, borderColor: colors.line },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.black, fontSize: 15 },
  avatar: { width: 44, height: 44, borderRadius: 16 },
  menuOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.45)' },
  menuPanel: { width: '82%', maxWidth: 320, backgroundColor: colors.canvas, paddingHorizontal: 20, paddingTop: 48, borderTopRightRadius: 26, borderBottomRightRadius: 26 },
  menuHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  menuTitle: { fontSize: 22, fontWeight: '800', color: colors.black },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.black },
  menuAccount: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, marginTop: 12, paddingHorizontal: 12, backgroundColor: colors.softGreen, borderRadius: 14 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D7D4CA' },
  bannerFallback: { borderRadius: 20, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', gap: 5 },
  bannerFallbackText: { color: colors.forest, fontSize: 13, fontWeight: '900', letterSpacing: 1.3 },
  promotionOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 22 },
  promotionCard: { backgroundColor: colors.white, borderRadius: 22, overflow: 'hidden', paddingBottom: 20 },
  promotionClose: { position: 'absolute', zIndex: 1, right: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  promotionImage: { width: '100%', aspectRatio: 1.85 },
  promotionTitle: { color: colors.black, fontSize: 20, fontWeight: '800', paddingHorizontal: 20, paddingTop: 18 },
  promotionDescription: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingHorizontal: 20, paddingTop: 8 },
  hr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 13 }, h2: { fontSize: 19, fontWeight: '800', color: colors.forest },
  cat: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12, marginBottom: 10 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
