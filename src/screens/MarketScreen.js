import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { categories, products, sellers } from '../demo';
import { useCart } from '../cart';
import { colors } from '../theme';
import { formatShopLocations } from '../locationDisplay.mjs';
import {
  getMarketShops,
  filterMarketShops,
  getMarketSponsoredSections,
  splitMarketShopsBySponsored,
} from '../marketShops.mjs';
import { chunkSponsoredItems } from '../sponsoredCarousel.mjs';
import ShopBanner from '../components/ShopBanner';
import SponsoredShopsSection from '../components/SponsoredShopsSection';
import { getSponsoredShopCards } from '../sponsoredShops.mjs';
import { useClientTabScroll } from '../clientTabScroll';

const allCategories = ['Tout', ...categories.map((item) => item.name)];

export default function MarketScreen({ navigation }) {
  const { sv, productReviews } = useCart();
  const { width } = useWindowDimensions();
  const onScroll = useClientTabScroll();
  const [query, setQuery] = useState('');
  const [searchText, setSearchText] = useState('');
  const [activeCategory, setActiveCategory] = useState('Tout');
  const shopList = useMemo(() => getMarketShops({
    demoSellers: sellers,
    demoProducts: products,
    sessionShops: sv.shops || [],
    currentShop: sv.shop,
  }), [sv.shops, sv.shop]);
  const visibleShops = useMemo(
    () => filterMarketShops(shopList, { query, category: activeCategory }),
    [shopList, query, activeCategory],
  );
  const sponsoredShopCards = useMemo(() => getSponsoredShopCards({
    campaigns: sv.ads || [],
    demoProducts: products,
    demoSellers: sellers,
    sellerShops: sv.shops || [],
    currentShop: sv.shop,
    sellerProducts: sv.products || [],
    productReviews,
  }), [sv.ads, sv.products, sv.shops, sv.shop, productReviews]);
  const { sponsored: sponsoredShops, regular: regularShops } = useMemo(
    () => splitMarketShopsBySponsored(visibleShops, sponsoredShopCards),
    [visibleShops, sponsoredShopCards],
  );
  const sponsoredShopBatches = useMemo(
    () => chunkSponsoredItems(sponsoredShops),
    [sponsoredShops],
  );
  const marketSections = useMemo(
    () => getMarketSponsoredSections(regularShops, sponsoredShopBatches.slice(1)),
    [regularShops, sponsoredShopBatches],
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
            placeholder="Rechercher une boutique"
            placeholderTextColor="#858D88"
            style={s.searchInput}
            returnKeyType="search"
            onSubmitEditing={submitSearch}
            accessibilityLabel="Rechercher une boutique"
          />
          <Pressable style={s.searchAction} onPress={submitSearch} accessibilityRole="button" accessibilityLabel="Rechercher des boutiques">
            <Text style={s.searchActionText}>Rechercher</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryRow}>
        {allCategories.map((name, index) => {
          const selected = activeCategory === name;
          return (
            <Pressable
              key={`${name}-${index}`}
              onPress={() => setActiveCategory(name)}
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
  const renderShopGrid = (shops) => (
    <View style={s.shopGrid}>
      {shops.map((shop) => {
        const logo = typeof shop.logo === 'string'
          ? shop.logo
          : shop.logo?.uri || shop.logo?.image || shop.avatar;
        const logoIcon = typeof shop.logo === 'object' ? shop.logo?.icon || 'storefront-outline' : 'storefront-outline';
        const logoColor = typeof shop.logo === 'object' ? shop.logo?.color || colors.softGreen : colors.softGreen;
        const city = shop.city || formatShopLocations(shop.locations, '');
        return (
          <Pressable
            key={`${shop.source}-${shop.id}`}
            onPress={() => navigation.navigate('SellerProfile', { id: shop.id })}
            style={[s.shopCard, { width: (width - 44) / 2 }]}
            accessibilityRole="button"
            accessibilityLabel={`Ouvrir la boutique ${shop.name}${shop.cert === true ? ', boutique certifiée' : ''}`}
          >
            <ShopBanner
              shop={shop}
              logoUri={logo}
              logoIcon={logoIcon}
              logoColor={logoColor}
              height={128}
              logoSize={54}
              style={s.shopBanner}
            />
            <View style={s.shopCopy}>
              <View style={s.shopNameRow}>
                <Text style={s.shopName} numberOfLines={1}>{shop.name}</Text>
                {shop.cert === true && <MaterialIcons name="verified" size={16} color="#248BD2" accessibilityLabel="Boutique certifiée" />}
              </View>
              {!!city && <Text style={s.cityText} numberOfLines={1}>{city}</Text>}
              {!!(shop.desc || shop.description) && (
                <Text numberOfLines={2} style={s.shopDescription}>{(shop.desc || shop.description).trim()}</Text>
              )}
            </View>
          </Pressable>
        );
      })}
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
        contentContainerStyle={{ paddingBottom: 122, backgroundColor: '#FFFFFF' }}
      >
        {stickyControls}
        <View style={s.results}>
          <SponsoredShopsSection
            shops={sponsoredShopBatches[0] || []}
            onOpenShop={(id) => navigation.navigate('SellerProfile', { id })}
          />
          {regularShops.length > 0 && sponsoredShops.length > 0 && (
            <Text style={s.otherShopsTitle}>Boutiques populaires</Text>
          )}
          {marketSections.map((section, index) => section.type === 'sponsored' ? (
            <SponsoredShopsSection
              key={`sponsored-shops-${index}`}
              shops={section.items}
              onOpenShop={(id) => navigation.navigate('SellerProfile', { id })}
            />
          ) : (
            <View key={`regular-shops-${index}`}>{renderShopGrid(section.items)}</View>
          ))}
          {regularShops.length === 0 && sponsoredShops.length === 0 ? (
            <View style={s.empty}>
              <View style={s.emptyMark}><Ionicons name="storefront-outline" size={28} color={colors.forest} /></View>
              <Text style={s.emptyTitle}>Aucune boutique trouvée</Text>
              <Text style={s.emptyCopy}>Modifiez votre recherche ou choisissez une autre catégorie.</Text>
              {(query || activeCategory !== 'Tout') && (
                <Pressable
                  onPress={() => { setQuery(''); setSearchText(''); setActiveCategory('Tout'); }}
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
  results: { paddingHorizontal: 16, paddingTop: 14 },
  otherShopsTitle: { marginTop: 19, marginBottom: 10, color: '#25332B', fontSize: 15, fontWeight: '800' },
  shopGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 12 },
  shopCard: { overflow: 'hidden', borderRadius: 13, borderWidth: 1, borderColor: '#EAEBEA', backgroundColor: '#FFFFFF' },
  shopBanner: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  shopCopy: { minHeight: 82, paddingHorizontal: 9, paddingVertical: 9, gap: 3 },
  shopNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shopName: { flexShrink: 1, minWidth: 0, color: '#25332B', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  cityText: { color: '#78817B', fontSize: 10, lineHeight: 13 },
  shopDescription: { color: '#657069', fontSize: 10, lineHeight: 14, marginTop: 2 },
  empty: { minHeight: 250, alignItems: 'center', justifyContent: 'center', padding: 25, borderRadius: 18, borderWidth: 1, borderColor: '#E7E9E7', backgroundColor: '#FAFBFA' },
  emptyMark: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#EFF1EF', marginBottom: 12 },
  emptyTitle: { color: '#26342C', fontSize: 16, fontWeight: '800' },
  emptyCopy: { maxWidth: 270, color: '#737D76', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  resetButton: { marginTop: 13, minHeight: 38, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#26342C' },
  resetText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
