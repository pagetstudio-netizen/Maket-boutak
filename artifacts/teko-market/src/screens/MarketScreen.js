import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { categories } from '../demo';
import { useCart } from '../cart';
import { colors } from '../theme';
import {
  getMarketShops,
  filterMarketShops,
  splitMarketShopsBySponsored,
} from '../marketShops.mjs';
import { chunkSponsoredItems } from '../sponsoredCarousel.mjs';
import SponsoredShopsSection from '../components/SponsoredShopsSection';
import { getSponsoredShopCards } from '../sponsoredShops.mjs';
import { useClientTabScroll } from '../clientTabScroll';
import { PCard } from '../ui';
import EmptyStateIllustration from '../components/EmptyStateIllustration';
import { getHomeProductCatalog } from '../homeProducts.mjs';
import { filterMarketProducts } from '../marketProducts.mjs';

const allCategories = ['Tout', ...categories.map((item) => item.name)];

const discoveryCategories = [
  { label: 'Mode homme', filter: ['Mode', 'Pagnes'], image: require('../../attached_assets/2e9bfe13ce9cecfbfad8010b843651f6@resize_w214_nl_1797283615301.webp') },
  { label: 'Mobiles & gadgets', filter: 'Électronique', image: require('../../attached_assets/b3ae45e4ea16d61f0f6cf98ed623bb67@resize_w214_nl_1797283615462.webp') },
  { label: 'Accessoires mobiles', filter: 'Électronique', image: require('../../attached_assets/9f2080fe651867bceb3a4d0f474247b3@resize_w214_nl_1797283615492.webp') },
  { label: 'Divertissement maison', filter: 'Électronique', image: require('../../attached_assets/f88a53eadc71460a50ba49316235a5a5@resize_w214_nl_1797283615534.webp') },
  { label: 'Mode femme', filter: ['Mode', 'Pagnes'], image: require('../../attached_assets/372cf1ccdb799772760d819408df35ba@resize_w214_nl_(1)_1797283615646.webp') },
  { label: 'Santé & soins personnels', filter: 'Beauté', image: require('../../assets/market-category-personal-care.webp') },
  { label: 'Maquillage & parfums', filter: 'Beauté', image: require('../../assets/market-category-makeup.webp') },
  { label: 'Électroménager', filter: 'Maison', image: require('../../attached_assets/d31d29d2f160baeb7592964cd9090a52@resize_w214_nl_1797283615554.webp') },
  { label: 'Accessoires femme', filter: ['Mode', 'Pagnes'], image: require('../../attached_assets/9ab43516f83df1b1bc400edf56bccac7@resize_w214_nl_1797283615736.webp') },
  { label: 'Chaussures femme', filter: ['Mode', 'Pagnes'], image: require('../../assets/market-category-shoes.webp') },
  { label: 'Animaux', filter: 'Animaux', image: require('../../attached_assets/e5b8744b3e1839a74a0fb37ae03fd525@resize_w214_nl_1797283615714.webp') },
  { label: 'Audio', filter: 'Électronique', image: require('../../attached_assets/a116f9d1bba1320f6af1da6ea8163ffe@resize_w214_nl_1797283615695.webp') },
  { label: 'Auto & motos', filter: 'Auto & motos', image: require('../../assets/market-category-motors.webp') },
  { label: 'Loisirs & papeterie', filter: 'Loisirs & papeterie', image: require('../../attached_assets/a737581aaa07e6297b43da92b4734e94@resize_w214_nl_1797283615664.webp') },
  { label: 'Jeux vidéo', filter: ['Produits digitaux', 'Électronique'], image: require('../../attached_assets/0e6683c898fca05fbb5297fa271367dc@resize_w214_nl_1797283615680.webp') },
];

export default function MarketScreen({ navigation, route }) {
  const { catalog, productReviews, refreshCatalog } = useCart();
  const { width } = useWindowDimensions();
  const onScroll = useClientTabScroll();
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshCatalog();
    } finally {
      setRefreshing(false);
    }
  };
  const [searchText, setSearchText] = useState('');
  const requestedCategory = route?.params?.category;
  const [activeCategory, setActiveCategory] = useState(
    requestedCategory && allCategories.includes(requestedCategory) ? requestedCategory : 'Tout',
  );
  const [activeDiscoveryCategory, setActiveDiscoveryCategory] = useState(null);
  useEffect(() => {
    if (requestedCategory && allCategories.includes(requestedCategory)) {
      setActiveCategory(requestedCategory);
      setActiveDiscoveryCategory(null);
    }
  }, [requestedCategory, route?.params?.selectionId]);
  const selectedDiscoveryCategory = discoveryCategories.find((category) => category.label === activeDiscoveryCategory);
  const activeProductCategory = selectedDiscoveryCategory?.filter || activeCategory;
  const products = useMemo(
    () => getHomeProductCatalog(catalog.products || [], []),
    [catalog.products],
  );
  const marketShopsById = useMemo(
    () => new Map((catalog.shops || []).map((shop) => [String(shop.id), shop])),
    [catalog.shops],
  );
  const visibleProducts = useMemo(
    () => filterMarketProducts(products, { query, category: activeProductCategory }),
    [products, query, activeProductCategory],
  );
  const shopList = useMemo(() => getMarketShops({
    demoSellers: [],
    demoProducts: [],
    sessionShops: catalog.shops || [],
  }), [catalog.shops]);
  const visibleShops = useMemo(
    () => filterMarketShops(shopList, { query, category: activeCategory }),
    [shopList, query, activeCategory],
  );
  const sponsoredShopCards = useMemo(() => getSponsoredShopCards({
    campaigns: catalog.ads || [],
    demoProducts: catalog.products || [],
    demoSellers: catalog.shops || [],
    productReviews,
  }), [catalog.ads, catalog.products, catalog.shops, productReviews]);
  const { sponsored: sponsoredShops } = useMemo(
    () => splitMarketShopsBySponsored(visibleShops, sponsoredShopCards),
    [visibleShops, sponsoredShopCards],
  );
  const sponsoredShopBatches = useMemo(
    () => chunkSponsoredItems(sponsoredShops),
    [sponsoredShops],
  );

  const submitSearch = () => setQuery(searchText.trim());
  const stickyControls = (
    <View style={s.sticky} key="controls">
      <View style={s.searchRow}>
        <View style={s.search}>
          <Ionicons name="search-outline" size={19} color="#7D8780" />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Rechercher un produit"
            placeholderTextColor="#858D88"
            style={s.searchInput}
            returnKeyType="search"
            onSubmitEditing={submitSearch}
            accessibilityLabel="Rechercher un produit"
          />
          <Pressable style={s.searchAction} onPress={submitSearch} accessibilityRole="button" accessibilityLabel="Rechercher des produits">
            <Text style={s.searchActionText}>Rechercher</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryRow}>
        {allCategories.map((name, index) => {
          const selected = !activeDiscoveryCategory && activeCategory === name;
          return (
            <Pressable
              key={`${name}-${index}`}
              onPress={() => { setActiveCategory(name); setActiveDiscoveryCategory(null); }}
              style={[s.categoryChip, selected && s.categoryChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Filtrer par catégorie ${name}`}
            >
              <Text style={[s.categoryText, selected && s.categoryTextActive]}>{name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
  return (
    <SafeAreaView edges={['top']} style={s.root}>
      <ScrollView
        stickyHeaderIndices={[0]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} tintColor={colors.green} />}
        contentContainerStyle={{ paddingBottom: 122, backgroundColor: '#FFFFFF' }}
      >
        {stickyControls}
        <View style={s.results}>
          <View style={s.discovery}>
            <View style={s.discoveryHeading}>
              <Text style={s.discoveryTitle}>Catégories</Text>
              <Text style={s.discoveryHint}>Défiler</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.discoveryRow}
              accessibilityLabel="Catégories à découvrir"
            >
              {discoveryCategories.map((category) => {
                const selected = activeDiscoveryCategory === category.label;
                return (
                  <Pressable
                    key={category.label}
                    onPress={() => {
                      setActiveCategory('Tout');
                      setActiveDiscoveryCategory(category.label);
                    }}
                    style={s.discoveryTile}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Filtrer par ${category.label}`}
                  >
                    <View style={[s.discoveryImageWrap, selected && s.discoveryImageWrapActive]}>
                      <Image source={category.image} style={s.discoveryImage} resizeMode="contain" />
                    </View>
                    <Text style={[s.discoveryLabel, selected && s.discoveryLabelActive]} numberOfLines={2}>
                      {category.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <SponsoredShopsSection
            shops={sponsoredShopBatches[0] || []}
            onOpenShop={(id) => navigation.navigate('SellerProfile', { id })}
          />
          <View style={s.productsHeading}>
            <Text style={s.productsTitle}>Produits à découvrir</Text>
            <Text style={s.productCount}>{visibleProducts.length} produit{visibleProducts.length === 1 ? '' : 's'}</Text>
          </View>
          {visibleProducts.length > 0 && (
            <View style={s.productGrid}>
              {visibleProducts.map((product) => (
                <View key={String(product.id)} style={[s.productCell, { width: (width - 44) / 2 }]}>
                  <PCard
                    p={product}
                    showShopIdentity
                    shopIdentity={marketShopsById.get(String(product.shopId || product.shop?.id || '')) || product.shop}
                  />
                </View>
              ))}
            </View>
          )}
          {sponsoredShopBatches.slice(1).map((batch, index) => (
            <SponsoredShopsSection
              key={`sponsored-shops-${index + 1}`}
              shops={batch}
              onOpenShop={(id) => navigation.navigate('SellerProfile', { id })}
            />
          ))}
          {visibleProducts.length === 0 ? (
            <View style={s.empty}>
              <EmptyStateIllustration variant="lost" width={190} height={140} />
              <Text style={s.emptyTitle}>Aucun produit trouvé</Text>
              <Text style={s.emptyCopy}>Modifiez votre recherche ou choisissez une autre catégorie.</Text>
              {(query || activeCategory !== 'Tout' || activeDiscoveryCategory) && (
                <Pressable
                  onPress={() => { setQuery(''); setSearchText(''); setActiveCategory('Tout'); setActiveDiscoveryCategory(null); }}
                  style={s.resetButton}
                  accessibilityRole="button"
                >
                  <Text style={s.resetText}>Effacer les filtres</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sticky: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#ECEEEC' },
  search: { flex: 1, minWidth: 0, height: 46, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 12, paddingRight: 5, borderRadius: 13, backgroundColor: '#F3F4F3', borderWidth: 1, borderColor: '#E9EBE9' },
  searchInput: { flex: 1, minWidth: 0, color: '#25332B', paddingVertical: 0, fontSize: 13 },
  searchAction: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 10 },
  searchActionText: { color: '#35413A', fontSize: 11, fontWeight: '800' },
  categoryRow: { gap: 8, paddingTop: 10, paddingRight: 16 },
  categoryChip: { minHeight: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 18, backgroundColor: '#F0F1F0' },
  categoryChipActive: { backgroundColor: '#D9DDDA' },
  categoryText: { color: '#59625D', fontSize: 11, fontWeight: '700' },
  categoryTextActive: { color: '#35413A', fontWeight: '800' },
  discovery: { marginHorizontal: -16, paddingTop: 17, paddingBottom: 2, borderBottomWidth: 1, borderBottomColor: '#F0F1EF' },
  discoveryHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 10 },
  discoveryTitle: { color: '#25332B', fontSize: 15, fontWeight: '800' },
  discoveryHint: { color: '#969E98', fontSize: 10, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  discoveryRow: { gap: 8, paddingHorizontal: 16, paddingBottom: 13 },
  discoveryTile: { width: 92, alignItems: 'center' },
  discoveryImageWrap: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 36, backgroundColor: '#F4F5F3', borderWidth: 1, borderColor: '#EEF0ED' },
  discoveryImageWrapActive: { backgroundColor: '#E9F0E9', borderColor: colors.forest },
  discoveryImage: { width: 66, height: 66 },
  discoveryLabel: { minHeight: 34, marginTop: 6, color: '#515D55', fontSize: 10, lineHeight: 14, fontWeight: '700', textAlign: 'center' },
  discoveryLabelActive: { color: colors.forest, fontWeight: '800' },
  results: { paddingHorizontal: 16, paddingTop: 14 },
  productsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 12 },
  productsTitle: { color: '#25332B', fontSize: 18, fontWeight: '800' },
  productCount: { color: '#78817B', fontSize: 11, fontWeight: '700' },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  productCell: { minWidth: 0 },
  empty: { minHeight: 250, alignItems: 'center', justifyContent: 'center', padding: 25, borderRadius: 18, borderWidth: 1, borderColor: '#E7E9E7', backgroundColor: '#FAFBFA' },
  emptyMark: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#EFF1EF', marginBottom: 12 },
  emptyTitle: { color: '#26342C', fontSize: 16, fontWeight: '800' },
  emptyCopy: { maxWidth: 270, color: '#737D76', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  resetButton: { marginTop: 13, minHeight: 38, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#26342C' },
  resetText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
