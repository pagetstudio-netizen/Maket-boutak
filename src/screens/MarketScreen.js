import React, { useMemo, useState } from 'react';
import {
  Image,
  ImageBackground,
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
import { colors, catTint } from '../theme';
import { formatShopLocations } from '../locationDisplay.mjs';
import { getMarketShops, filterMarketShops } from '../marketShops.mjs';
import { useClientTabScroll } from '../clientTabScroll';

const allCategories = ['Tout', ...categories.map((item) => item.name)];

export default function MarketScreen({ navigation }) {
  const { user, sv } = useCart();
  const { width } = useWindowDimensions();
  const onScroll = useClientTabScroll();
  const [query, setQuery] = useState('');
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

  const openAccount = () => user
    ? navigation.navigate('Profil')
    : navigation.getParent()?.navigate('Login');
  const stickyControls = (
    <View style={s.sticky} key="controls">
      <View style={s.search}>
        <Ionicons name="search-outline" size={19} color="#D4E8D6" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Rechercher une boutique"
          placeholderTextColor="#B5C9BB"
          style={s.searchInput}
          returnKeyType="search"
          accessibilityLabel="Rechercher une boutique"
        />
        {!!query && (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
            <Ionicons name="close-circle" size={19} color="#D4E8D6" />
          </Pressable>
        )}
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
              {name !== 'Tout' && <Ionicons name={categories.find((item) => item.name === name)?.icon || 'grid-outline'} size={15} color={selected ? colors.forest : '#D6E7D9'} />}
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
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 122 }}
      >
        <ImageBackground source={require('../../assets/auth-login-background.png')} resizeMode="cover" style={s.hero}>
          <View style={s.topbar}>
            <View style={s.logoPlate}>
              <Image source={require('../../assets/teko-auth-logo.png')} resizeMode="contain" style={s.logo} accessibilityLabel="TEKO" />
            </View>
            <Pressable
              style={s.profileButton}
              onPress={openAccount}
              accessibilityRole="button"
              accessibilityLabel={user ? 'Ouvrir mon profil' : 'Se connecter'}
            >
              <Ionicons name="person-outline" size={21} color={colors.forest} />
            </Pressable>
          </View>
          <Text style={s.kicker}>LE LOCAL, EN PREMIÈRE LIGNE</Text>
          <Text style={s.heroTitle}>Les boutiques{'\n'}du Togo.</Text>
          <Text style={s.heroDescription}>Découvrez des boutiques locales, explorez leurs univers et commandez directement auprès de leurs équipes.</Text>
          <View style={s.heroFoot}>
            <View style={s.heroRule} />
            <Text style={s.heroFootText}>{shopList.length} boutiques à découvrir</Text>
          </View>
        </ImageBackground>
        {stickyControls}
        <View style={s.results}>
          <View style={s.resultsHeading}>
            <View>
              <Text style={s.sectionEyebrow}>SÉLECTION TEKO</Text>
              <Text style={s.sectionTitle}>{activeCategory === 'Tout' ? 'Toutes les boutiques' : activeCategory}</Text>
            </View>
            <View style={s.resultCount}>
              <Text style={s.resultCountText}>{visibleShops.length}</Text>
            </View>
          </View>
          {visibleShops.length ? (
            <View style={s.shopList}>
              {visibleShops.map((shop, index) => {
                const logo = typeof shop.logo === 'string'
                  ? shop.logo
                  : shop.logo?.uri || shop.logo?.image || shop.avatar || shop.photo;
                const logoIcon = typeof shop.logo === 'object' ? shop.logo?.icon || 'storefront-outline' : 'storefront-outline';
                const city = shop.city || formatShopLocations(shop.locations, '');
                return (
                  <Pressable
                    key={`${shop.source}-${shop.id}`}
                    onPress={() => navigation.navigate('SellerProfile', { id: shop.id })}
                    style={[s.shopCard, { width: Math.min(width - 32, 620) }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ouvrir la boutique ${shop.name}${shop.cert ? ', boutique certifiée' : ''}`}
                  >
                    <View style={[s.shopMark, { backgroundColor: catTint[shop.categories?.[0]] || '#E8F2E8' }]}>
                      {logo ? (
                        <Image source={{ uri: logo }} style={s.shopLogo} resizeMode="cover" />
                      ) : (
                        <Ionicons name={logoIcon} size={28} color={colors.forest} />
                      )}
                    </View>
                    <View style={s.shopCopy}>
                      <View style={s.shopNameLine}>
                        <Text style={s.shopName} numberOfLines={1}>{shop.name}</Text>
                        {shop.cert === true && (
                          <View accessible accessibilityLabel="Boutique certifiée">
                            <MaterialIcons name="verified" size={19} color="#2288C9" />
                          </View>
                        )}
                      </View>
                      {!!city && (
                        <View style={s.cityLine}>
                          <Ionicons name="location-outline" size={13} color={colors.muted} />
                          <Text numberOfLines={1} style={s.cityText}>{city}</Text>
                        </View>
                      )}
                      <Text numberOfLines={2} style={s.shopDescription}>{shop.desc?.trim() || shop.description?.trim() || 'Une boutique locale à découvrir sur TEKO.'}</Text>
                      {!!shop.categories?.length && (
                        <View style={s.tags}>
                          {shop.categories.slice(0, 2).map((tag) => <Text key={tag} style={s.tag}>{tag}</Text>)}
                        </View>
                      )}
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#7B8B81" />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={s.empty}>
              <View style={s.emptyMark}><Ionicons name="storefront-outline" size={28} color={colors.forest} /></View>
              <Text style={s.emptyTitle}>Aucune boutique trouvée</Text>
              <Text style={s.emptyCopy}>Essayez un autre nom ou une autre catégorie pour poursuivre votre découverte.</Text>
              {(query || activeCategory !== 'Tout') && (
                <Pressable
                  onPress={() => { setQuery(''); setActiveCategory('Tout'); }}
                  style={s.resetButton}
                  accessibilityRole="button"
                >
                  <Text style={s.resetText}>Effacer les filtres</Text>
                </Pressable>
              )}
            </View>
          )}
          <Text style={s.footerNote}>Des adresses togolaises, sélectionnées pour vous.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7F1' },
  hero: { position: 'relative', overflow: 'hidden', paddingHorizontal: 20, paddingTop: 9, paddingBottom: 22, minHeight: 270, backgroundColor: '#10210B' },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  logoPlate: { width: 116, height: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.94)' },
  logo: { width: '100%', height: '100%' },
  profileButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#E1F1D8' },
  kicker: { color: '#B9F36A', fontSize: 9, fontWeight: '900', letterSpacing: 1.6, marginBottom: 8 },
  heroTitle: { color: '#F4F5E9', fontSize: 36, lineHeight: 39, fontWeight: '900', letterSpacing: -1.1 },
  heroDescription: { maxWidth: 340, color: '#D7E3D6', fontSize: 13, lineHeight: 19, marginTop: 9 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 17 },
  heroRule: { width: 22, height: 2, borderRadius: 2, backgroundColor: '#B9F36A' },
  heroFootText: { color: '#E5F1E5', fontSize: 10, fontWeight: '700' },
  sticky: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 11, backgroundColor: '#12372A', borderBottomWidth: 1, borderBottomColor: 'rgba(226,242,223,0.11)' },
  search: { height: 45, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: 14, backgroundColor: 'rgba(245,250,241,0.12)', borderWidth: 1, borderColor: 'rgba(228,241,222,0.2)' },
  searchInput: { flex: 1, minWidth: 0, color: '#F4F7F1', paddingVertical: 0, fontSize: 13 },
  categoryRow: { gap: 7, paddingTop: 10, paddingRight: 16 },
  categoryChip: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(224,241,224,0.23)', backgroundColor: 'rgba(255,255,255,0.04)' },
  categoryChipActive: { backgroundColor: '#B9F36A', borderColor: '#B9F36A' },
  categoryText: { color: '#D6E7D9', fontSize: 10, fontWeight: '700' },
  categoryTextActive: { color: '#19352B', fontWeight: '900' },
  results: { paddingHorizontal: 16, paddingTop: 21 },
  resultsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 },
  sectionEyebrow: { color: '#738779', fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  sectionTitle: { color: colors.forest, fontSize: 21, lineHeight: 26, fontWeight: '900', marginTop: 3 },
  resultCount: { minWidth: 34, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#DFEED5' },
  resultCountText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  shopList: { alignItems: 'center', gap: 10 },
  shopCard: { minHeight: 124, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 19, borderWidth: 1, borderColor: '#E4EAE0', backgroundColor: '#FBFCF8', shadowColor: '#274B35', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  shopMark: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 17, overflow: 'hidden' },
  shopLogo: { width: '100%', height: '100%' },
  shopCopy: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 4 },
  shopNameLine: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 5 },
  shopName: { flexShrink: 1, color: '#19352B', fontSize: 15, fontWeight: '900' },
  cityLine: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cityText: { color: '#77867D', fontSize: 10, fontWeight: '600' },
  shopDescription: { color: '#65736A', fontSize: 11, lineHeight: 15 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  tag: { color: '#42684A', fontSize: 9, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: '#ECF4E7', overflow: 'hidden' },
  empty: { minHeight: 240, alignItems: 'center', justifyContent: 'center', padding: 25, borderRadius: 22, borderWidth: 1, borderColor: '#E2E9DE', backgroundColor: '#FBFCF8' },
  emptyMark: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#E5F0DC', marginBottom: 12 },
  emptyTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  emptyCopy: { maxWidth: 270, color: '#748078', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  resetButton: { marginTop: 13, minHeight: 38, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#19352B' },
  resetText: { color: '#DFF4C1', fontSize: 11, fontWeight: '800' },
  footerNote: { color: '#87938B', fontSize: 10, textAlign: 'center', marginTop: 18 },
});
