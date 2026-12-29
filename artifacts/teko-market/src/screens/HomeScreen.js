import React, { useRef, useState } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Image, StyleSheet, useWindowDimensions, Modal, RefreshControl } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, catTint } from '../theme';
import { categories } from '../demo';
import { discoveryCategories } from '../marketDiscoveryCategories';
import { orderHomeCategories } from '../homeCategoryOrder.mjs';
import { useCart } from '../cart';
import { icons } from '../icons';
import { homeCategoryImages } from '../homeCategoryImages';
import { PCard } from '../ui';
import { getNextCategoryScrollOffset, isCategoryScrollAtEnd } from '../categoryScroll.mjs';
import { getHomeProductCatalog, hasUnshownProducts, takeUniqueProducts, takeUniqueShopCards } from '../homeProducts.mjs';
import { getSponsoredShopCards } from '../sponsoredShops.mjs';
import { getSponsoredProducts } from '../sponsoredProducts.mjs';
import { chunkSponsoredItems } from '../sponsoredCarousel.mjs';
import SponsoredShopsSection from '../components/SponsoredShopsSection';
import SponsoredProductsSection from '../components/SponsoredProductsSection';
import AccountAvatarButton from '../components/AccountAvatarButton';
import HomeBanners from '../components/HomeBanners';
import { useClientTabScroll } from '../clientTabScroll';
import { customerActionRequiresAuth } from '../customerAccess.mjs';
import { remoteVisual } from '../theme';
import { subscribeVisualUpdates } from '../appVisualIdentity.mjs';

const MAX_HOME_PRODUCTS = 30;
const homeCategories = orderHomeCategories([
  ...categories.filter((category) => ![
    'Mode',
    'Électronique',
    'Maison',
    'Maisons & villas',
    'Terrains & parcelles',
  ].includes(category.name)).map((category) => ({
    ...category,
    discoveryCategory: null,
    image: homeCategoryImages[category.name] || null,
  })),
  ...discoveryCategories.map((category) => ({
    name: category.label,
    icon: null,
    image: category.image,
    discoveryCategory: category.label,
  })),
]);

export default function HomeScreen({ navigation }) {
  const { user, followedShops, productReviews, catalog, refreshCatalog, recentlyViewedIds } = useCart();
  const onScroll = useClientTabScroll();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [, setVisualRevision] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [categoryScrollX, setCategoryScrollX] = useState(0);
  const categoryScrollRef = useRef(null);
  React.useEffect(() => subscribeVisualUpdates(() => setVisualRevision((value) => value + 1)), []);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshCatalog();
    } finally {
      setRefreshing(false);
    }
  };
  const menuBannerWidth = Math.max(180, Math.min(width * 0.82, 320) - 40);
  const categoryItemWidth = (width - 32) / 5;
  const categoryMaxScroll = Math.max(0, homeCategories.length * categoryItemWidth - (width - 32));
  const categoriesAtEnd = isCategoryScrollAtEnd(categoryScrollX, categoryMaxScroll, categoryItemWidth);
  const followedIds = followedShops;
  const homeProducts = getHomeProductCatalog(catalog.products || [], []);
  const homeShopsById = new Map((catalog.shops || []).map((shop) => [String(shop.id), shop]));
  const getProductShop = (product) => homeShopsById.get(String(product.shopId || product.shop?.id || '')) || product.shop;
  const homeProductsById = new Map(homeProducts.map((product) => [String(product.id), product]));
  const selectedProductIds = new Set();
  const recentlyViewedProducts = takeUniqueProducts(
    (recentlyViewedIds || []).map((id) => homeProductsById.get(String(id))).filter(Boolean),
    selectedProductIds,
    8,
  );
  const followedProducts = takeUniqueProducts(
    homeProducts.filter((product) => followedIds.includes(product.seller) || followedIds.includes(product.shopId)),
    selectedProductIds,
    5,
  );
  const sponsoredShopCards = getSponsoredShopCards({
    campaigns: catalog.ads || [],
    demoProducts: catalog.products || [],
    demoSellers: catalog.shops || [],
    productReviews,
  });
  const sponsoredShops = takeUniqueShopCards(
    sponsoredShopCards,
    new Set(),
    selectedProductIds,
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
  const selectedHomeProductCount = selectedProductIds.size;
  const remainingProducts = takeUniqueProducts(
    [...homeProducts].reverse(),
    selectedProductIds,
    MAX_HOME_PRODUCTS - selectedHomeProductCount,
  );
  const hasMoreHomeProducts = hasUnshownProducts(homeProducts, selectedProductIds);
  const go = (p) => navigation.navigate('Category', p);
  const submitSearch = () => go({ q: q.trim() });
  const openHomeCategory = (category) => {
    navigation.navigate('Market', {
      category: category.discoveryCategory ? null : category.name,
      discoveryCategory: category.discoveryCategory,
      selectionId: Date.now(),
    });
  };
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
    ['heart-outline', 'Mes favoris', () => runAuthenticatedMenuAction('favorites', () => navigation.getParent()?.navigate('Favoris'))],
    ['cart-outline', 'Mon panier', () => runAuthenticatedMenuAction('cart', () => navigation.navigate('Panier'))],
    ['gift-outline', 'Fidélité TEKO', () => runAuthenticatedMenuAction('referrals', () => navigation.getParent()?.navigate('LoyaltyWheel'))],
    ...(user?.id ? [
      ['chatbubbles-outline', 'Mes discussions', () => runAuthenticatedMenuAction('referrals', () => navigation.getParent()?.navigate('NegotiationsInbox'))],
    ] : []),
    ['share-social-outline', 'Inviter des amis', () => runAuthenticatedMenuAction('referrals', () => navigation.getParent()?.navigate('ReferralWallet'))],
    ['help-circle-outline', 'Centre d’aide', () => goRoot('Support')],
  ];
  const H = ({ t, onPress }) => (
    <View style={s.hr}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={s.bar} /><Text style={s.h2}>{t}</Text></View>{onPress && <Pressable style={s.more} onPress={onPress}><Text style={{ fontWeight: '700', fontSize: 12 }}>Voir tout</Text></Pressable>}</View>
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={s.fixedHeader}>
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
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 132 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} tintColor={colors.green} />}
      >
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
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.menuScrollContent}>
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
                <HomeBanners
                  navigation={navigation}
                  clientTabs
                  fallbackImageUrl={remoteVisual.homeHeroUrl}
                  containerWidth={menuBannerWidth}
                  onNavigate={() => setMenuOpen(false)}
                  testIDPrefix="home-menu-banner"
                />
              </ScrollView>
            </View>
          </View>
        </Modal>
        {!!remoteVisual.homeTagline && <Text style={{ marginTop: 12, color: colors.muted, fontSize: 13, lineHeight: 18 }}>
          {remoteVisual.homeTagline}
        </Text>}
        <HomeBanners navigation={navigation} clientTabs fallbackImageUrl={remoteVisual.homeHeroUrl} />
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
          {homeCategories.map((c, index) => {
            const categoryPhoto = c.image;
            const categoryImage = icons[c.name];
            return (
              <Pressable key={`${c.name}-${index}`} style={[s.categoryItem, { width: categoryItemWidth }]} onPress={() => openHomeCategory(c)}>
                <View style={categoryPhoto ? s.marketCategoryTile : [s.categoryTile, { backgroundColor: catTint[c.name] }]}>
                  {categoryPhoto
                    ? <Image source={categoryPhoto} style={s.marketCategoryPhoto} resizeMode="contain" />
                    : categoryImage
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
        {recentlyViewedProducts.length > 0 && (
          <FlatList
            horizontal
            data={recentlyViewedProducts}
            keyExtractor={(p) => `recent-${p.id}`}
            showsHorizontalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
            renderItem={({ item }) => <PCard p={item} w={160} showShopIdentity shopIdentity={getProductShop(item)} />}
          />
        )}
        {followedProducts.length > 0 && (
          <>
            <H t="Produits de vos boutiques suivies" />
            <FlatList horizontal data={followedProducts} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
              ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} showShopIdentity shopIdentity={getProductShop(item)} />} />
          </>
        )}
        <SponsoredProductsSection products={sponsoredProductBatches[0] || []} />
        <H t="Produits populaires" onPress={() => go({})} />
        <FlatList horizontal data={popularProducts} keyExtractor={(p) => String(p.id)} showsHorizontalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ width: 12 }} />} renderItem={({ item }) => <PCard p={item} w={160} showShopIdentity shopIdentity={getProductShop(item)} />} />
        {remainingProducts.length > 0 && (
          <>
            <H t="À découvrir" />
            <View style={s.grid}>{remainingProducts.map((p) => <PCard key={p.id} p={p} w="48%" showShopIdentity shopIdentity={getProductShop(p)} />)}</View>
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
  marketCategoryTile: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#EEF0ED', backgroundColor: '#F4F5F3' },
  marketCategoryPhoto: { width: 48, height: 48 },
  categoryIcon: { width: 34, height: 34 },
  categoryLabel: { maxWidth: '100%', color: colors.forest, fontSize: 10, lineHeight: 12, fontWeight: '700', marginTop: 5, textAlign: 'center' },
  bar: { width: 5, height: 21, borderRadius: 3, backgroundColor: colors.green }, more: { backgroundColor: colors.softGreen, paddingHorizontal: 12, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  marketLink: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.forest },
  marketLinkText: { flexShrink: 1, color: colors.white, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  fixedHeader: { paddingHorizontal: 16, paddingTop: 16, backgroundColor: colors.canvas, zIndex: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  menuButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 14, height: 48, borderWidth: 1, borderColor: colors.line },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.black, fontSize: 15 },
  avatar: { width: 44, height: 44, borderRadius: 16 },
  menuOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.45)' },
  menuPanel: { width: '82%', maxWidth: 320, backgroundColor: colors.canvas, paddingHorizontal: 20, paddingTop: 48, borderTopRightRadius: 26, borderBottomRightRadius: 26 },
  menuScrollContent: { paddingBottom: 32 },
  menuHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  menuTitle: { fontSize: 22, fontWeight: '800', color: colors.black },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.black },
  menuAccount: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, marginTop: 12, paddingHorizontal: 12, backgroundColor: colors.softGreen, borderRadius: 14 },
  hr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 13 }, h2: { fontSize: 19, fontWeight: '800', color: colors.forest },
  cat: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12, marginBottom: 10 },
  av: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
