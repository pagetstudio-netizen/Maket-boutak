import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../TekoPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, sellers } from '../demo';
import { useCart } from '../cart';
import { reportClientActionError } from '../tekoApi';
import { EmptyStateIllustration, PCard, Rating, SelectField } from '../ui';
import { getShopProducts, isShopPublic, isSellerProductPublic } from '../sellerShops.mjs';
import { formatShopLocations } from '../locationDisplay.mjs';
import { getShopRatingSummary } from '../shopRating.mjs';
import { getPublicShareShop, getShopShareUrl, recordShopShareEvent } from '../shareLinks.mjs';

export default function SellerProfileScreen({ route, navigation }) {
  const { sv, catalog, followedShops, toggleFollowShop, showActionFeedback, productReviews } = useCart();
  const requestedId = String(route.params?.id || '');
  const ownedShop = (sv.shops || []).find((item) => String(item.id) === requestedId)
    || (sv.shop && (requestedId === String(sv.shop.id) || requestedId === 'me') ? sv.shop : null);
  const catalogShop = (catalog.shops || []).find((item) => String(item.id) === requestedId);
  const demoSeller = sellers.find((seller) => seller.id === requestedId);
  const [sharedShop, setSharedShop] = useState(null);
  const [loadingSharedShop, setLoadingSharedShop] = useState(false);
  useEffect(() => {
    let active = true;
    setSharedShop(null);
    if (!requestedId || ownedShop || catalogShop || demoSeller) {
      setLoadingSharedShop(false);
      return () => { active = false; };
    }
    setLoadingSharedShop(true);
    getPublicShareShop(requestedId)
      .then((response) => {
        if (active) setSharedShop(response.shop || null);
      })
      .catch(() => {
        if (active) setSharedShop(null);
      })
      .finally(() => {
        if (active) setLoadingSharedShop(false);
      });
    return () => { active = false; };
  }, [requestedId, ownedShop?.id, catalogShop?.id, demoSeller?.id]);

  useEffect(() => {
    if (route.params?.source !== 'share' || !requestedId) return;
    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : Platform.OS === 'web' ? 'web' : 'other';
    void recordShopShareEvent(requestedId, 'app_open', platform).catch(() => {});
  }, [requestedId, route.params?.source]);

  const sellerShop = ownedShop || catalogShop || sharedShop;
  const isOwnShop = Boolean(ownedShop);
  const isApiShop = Boolean(sellerShop);
  const x = sellerShop
    ? {
      ...sellerShop,
      id: sellerShop.id,
      desc: sellerShop.description || sellerShop.desc,
      city: isOwnShop ? formatShopLocations(sellerShop.locations, sellerShop.city) : sellerShop.city,
    }
    : demoSeller;
  const isPrivateShop = Boolean(sellerShop && !isShopPublic(sellerShop));
  const [category, setCategory] = useState('Tout');
  const [search, setSearch] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [certificationOpen, setCertificationOpen] = useState(false);
  const shareInProgress = useRef(false);
  const lastShareStartedAt = useRef(0);
  const [sharing, setSharing] = useState(false);
  const list = useMemo(
    () => {
      if (!isApiShop) return products.filter((product) => product.seller === x?.id);
      const records = isOwnShop ? sv.products : catalog.products;
      const shops = isOwnShop ? sv.shops || [] : catalog.shops || [];
      const count = Math.max(shops.length, 1);
      const shopProducts = getShopProducts(records, sellerShop?.id, count);
      return isOwnShop
        ? shopProducts.filter((product) => isSellerProductPublic(product, shops, sellerShop))
        : shopProducts.filter((product) => product.status === 'published');
    },
    [isApiShop, isOwnShop, sv.products, catalog.products, catalog.shops, sellerShop?.id, sellerShop?.status, sellerShop?.visibility, sv.shops, x?.id],
  );
  const ratingProducts = isApiShop
    ? getShopProducts(isOwnShop ? sv.products : catalog.products, sellerShop?.id, Math.max((isOwnShop ? sv.shops : catalog.shops)?.length || 0, 1))
    : products.filter((product) => String(product.seller) === String(x?.id));
  const shopRating = getShopRatingSummary({ products: ratingProducts, productReviews });
  const categories = useMemo(
    () => ['Tout', ...new Set(list.map((product) => product.cat).filter(Boolean))],
    [list],
  );
  const normalizedSearch = normalizeSearch(search);
  const visibleProducts = list.filter((product) => {
    const matchesCategory = category === 'Tout' || product.cat === category;
    const searchableText = normalizeSearch([
      product.name,
      product.description,
      product.desc,
      product.cat,
    ].filter(Boolean).join(' '));
    return matchesCategory && (!normalizedSearch || searchableText.includes(normalizedSearch));
  });
  const logoUri = typeof x?.logo === 'string'
    ? x.logo
    : x?.logo?.uri || x?.logo?.image || x?.avatar || x?.photo;
  const logoIcon = typeof x?.logo === 'object' ? x.logo?.icon || 'storefront-outline' : 'storefront-outline';
  const logoColor = typeof x?.logo === 'object' ? x.logo?.color || colors.softGreen : colors.softGreen;
  const shopTheme = isOwnShop && typeof x?.theme === 'object' ? x.theme : null;
  const themePrimary = shopTheme?.primaryColor || colors.forest;
  const themeAccent = shopTheme?.accentColor || '#E7A4A8';
  const socialValues = { ...(x?.social || {}), ...(x?.whatsapp ? { whatsapp: x.whatsapp } : {}) };
  const socialLinks = [
    ['facebook', 'logo-facebook', 'Facebook'],
    ['instagram', 'logo-instagram', 'Instagram'],
    ['tiktok', 'logo-tiktok', 'TikTok'],
    ['youtube', 'logo-youtube', 'YouTube'],
    ['whatsapp', 'logo-whatsapp', 'WhatsApp'],
  ].filter(([key]) => (
    typeof socialValues[key] === 'string'
    && socialValues[key].trim()
    && (key !== 'whatsapp' || /\d/.test(socialValues[key]))
  ));
  const isCertified = x?.cert === true;
  const isFollowing = Boolean(x && followedShops.includes(x.id));

  const shareShop = async () => {
    if (!x || shareInProgress.current || Date.now() - lastShareStartedAt.current < 1000) return;
    shareInProgress.current = true;
    lastShareStartedAt.current = Date.now();
    setSharing(true);
    try {
      const url = await getShopShareUrl(x.id);
      const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : Platform.OS === 'web' ? 'web' : 'other';
      void recordShopShareEvent(x.id, 'link_generated', platform).catch(() => {});
      const message = [
        `Découvrez la boutique ${x.name} sur TEKO.`,
        x.desc?.trim(),
        x.city ? `Localisation : ${x.city}` : '',
        `Voir la boutique : ${url}`,
      ].filter(Boolean).join('\n\n');

      if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
        if (navigator.share) {
          try {
            await navigator.share({ title: x.name, text: message, url });
            showActionFeedback('Boutique partagée', `Le lien de ${x.name} a été partagé.`, 'share-social-outline');
          } catch (error) {
            if (error?.name !== 'AbortError') {
              reportClientActionError('share', error);
              showActionFeedback('Partage indisponible', 'Réessayez dans quelques instants.', 'alert-circle-outline', 'error');
            }
          }
          return;
        }
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message);
          showActionFeedback('Lien copié', `Le lien et la description de ${x.name} sont copiés.`, 'copy-outline');
          return;
        }
      }

      const result = await Share.share({ title: x.name, message });
      if (result.action === Share.sharedAction) showActionFeedback('Boutique partagée', `Le lien de ${x.name} a été partagé.`, 'share-social-outline');
    } catch (error) {
      if (error?.name !== 'AbortError') {
        reportClientActionError('share', error);
        showActionFeedback('Partage indisponible', 'Réessayez dans quelques instants.', 'alert-circle-outline', 'error');
      }
    } finally {
      shareInProgress.current = false;
      setSharing(false);
    }
  };

  if (loadingSharedShop) {
    return <View style={s.notFound}><Text style={s.notFoundText}>Ouverture de la boutique…</Text></View>;
  }

  if (!x || isPrivateShop) {
    return (
      <View style={s.notFound}>
        <Ionicons name="storefront-outline" size={36} color={colors.muted} />
        <Text style={s.notFoundText}>Cette boutique n’est pas disponible.</Text>
        <Pressable onPress={() => navigation.goBack()} accessibilityRole="button">
          <Text style={s.backLink}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[s.root, shopTheme?.backgroundColor && { backgroundColor: shopTheme.backgroundColor }]}>
      <ScrollView
        style={[s.scroll, shopTheme?.backgroundColor && { backgroundColor: shopTheme.backgroundColor }]}
        contentContainerStyle={s.page}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.identity}>
          <View style={[s.avatarRing, { backgroundColor: themeAccent }]}>
            <View style={[s.avatar, { backgroundColor: logoColor }]}>
              {logoUri && !avatarFailed ? (
                <Image
                  source={{ uri: logoUri }}
                  style={s.avatarImage}
                  resizeMode="cover"
                  onError={() => setAvatarFailed(true)}
                  accessibilityLabel={`Logo de la boutique ${x.name}`}
                />
              ) : (
                <Ionicons name={logoIcon} size={38} color={colors.black} />
              )}
            </View>
          </View>
          <View style={s.identityCopy}>
            <View style={s.nameRow}>
              <Text style={[s.name, { color: themePrimary }]} numberOfLines={2}>{x.name}</Text>
              {isCertified && (
                <Pressable
                  onPress={() => setCertificationOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="En savoir plus sur la certification de cette boutique"
                  hitSlop={8}
                >
                  <MaterialIcons name="verified" size={29} color="#2585E8" />
                </Pressable>
              )}
            </View>
            {isCertified && (
              <Pressable
                style={s.certificationLink}
                onPress={() => setCertificationOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Lire les informations sur la certification de cette boutique"
              >
                <Text style={s.certificationText}>Boutique certifiée, TEKO recommande cette boutique.</Text>
              </Pressable>
            )}
            {shopRating.reviewCount > 0 && (
              <View style={s.ratingRow}>
                <Rating r={shopRating.rating} />
              </View>
            )}
          </View>
        </View>

        <View style={s.descriptionBlock}>
          <Text style={s.blockTitle}>Description de la boutique</Text>
          <Text style={s.description}>
            {x.desc?.trim() || 'Cette boutique n’a pas encore ajouté de description.'}
          </Text>
          {!!x.city && (
            <View style={s.locationRow}>
              <Ionicons name="location-outline" size={17} color={colors.forest} />
              <Text style={s.locationText}>{x.city}</Text>
            </View>
          )}
        </View>

        <View style={s.actionRow}>
          {!isOwnShop && (
            <Pressable
              onPress={() => toggleFollowShop(x.id)}
              style={[s.actionButton, s.followButton, isFollowing && s.followingButton]}
              accessibilityRole="button"
              accessibilityState={{ selected: isFollowing }}
            >
              <Ionicons name={isFollowing ? 'checkmark' : 'add'} size={19} color={colors.white} />
              <Text style={s.followText}>{isFollowing ? 'Suivie' : 'Suivre la boutique'}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={shareShop}
            disabled={sharing}
            style={[
              s.actionButton,
              s.shareButton,
              isOwnShop && s.shareOnly,
              isOwnShop && shopTheme?.accentColor && { backgroundColor: shopTheme.accentColor },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Partager la boutique avec son lien et sa description"
            accessibilityState={{ disabled: sharing }}
          >
            <Ionicons name="share-social-outline" size={18} color="#193B61" />
            <Text style={[s.shareText, isOwnShop && { color: themePrimary }]}>{sharing ? 'Partage en cours…' : 'Partager la boutique'}</Text>
          </Pressable>
        </View>

        {socialLinks.length > 0 && (
          <View style={s.socialRow} accessibilityLabel="Réseaux sociaux de la boutique">
            {socialLinks.map(([key, icon, label]) => (
              <Pressable
                key={key}
                style={s.socialButton}
                onPress={() => Linking.openURL(link(key, socialValues[key])).catch(() => {})}
                accessibilityRole="button"
                accessibilityLabel={`Ouvrir ${label} de ${x.name}`}
              >
                <Ionicons name={icon} size={20} color={colors.forest} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={s.catalog}>
          <View style={s.catalogHeading}>
            <Text style={[s.catalogTitle, { color: themePrimary }]}>Produits de la boutique</Text>
            <Text style={[s.productCount, shopTheme?.accentColor && { backgroundColor: `${shopTheme.accentColor}25`, color: themePrimary }]}>{list.length}</Text>
          </View>

          {list.length > 0 ? (
            <>
              <View style={s.catalogControls}>
                <View style={s.controlsRow}>
                  <View style={s.categorySelect}>
                    <SelectField
                      label="Catégorie"
                      value={category}
                      options={categories.map((item) => ({ value: item, label: item }))}
                      onChange={setCategory}
                      searchable={categories.length > 5}
                    />
                  </View>
                  <View style={s.searchBox}>
                    <Ionicons name="search-outline" size={18} color={colors.muted} />
                    <TextInput
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Rechercher un produit"
                      placeholderTextColor={colors.muted}
                      style={s.searchInput}
                      returnKeyType="search"
                      accessibilityLabel={`Rechercher un produit dans la boutique ${x.name}`}
                    />
                    {!!search && (
                      <Pressable
                        onPress={() => setSearch('')}
                        accessibilityRole="button"
                        accessibilityLabel="Effacer la recherche"
                      >
                        <Ionicons name="close-circle" size={18} color={colors.muted} />
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>

              {visibleProducts.length > 0 ? (
                <View style={s.products}>
                  {visibleProducts.map((product) => (
                    <View key={product.id} style={s.product}>
                      <PCard p={product} />
                    </View>
                  ))}
                </View>
              ) : (
                <View style={s.emptyCatalog}>
                  <EmptyStateIllustration
                    variant={normalizedSearch || category !== 'Tout' ? 'lost' : 'default'}
                    width={160}
                    height={118}
                  />
                  <Text style={s.emptyText}>
                    {normalizedSearch
                      ? 'Aucun produit ne correspond à votre recherche.'
                      : 'Aucun produit dans cette catégorie.'}
                  </Text>
                  {(normalizedSearch || category !== 'Tout') && (
                    <Pressable
                      onPress={() => { setSearch(''); setCategory('Tout'); }}
                      accessibilityRole="button"
                    >
                      <Text style={s.resetFilters}>Effacer les filtres</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </>
          ) : (
            <View style={s.emptyCatalog}>
              <EmptyStateIllustration variant="default" width={160} height={118} />
              <Text style={s.emptyText}>Aucun produit dans cette boutique pour le moment.</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={certificationOpen && isCertified}
        transparent
        animationType="slide"
        onRequestClose={() => setCertificationOpen(false)}
      >
        <View style={s.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setCertificationOpen(false)}
            accessibilityLabel="Fermer les informations de certification"
          />
          <SafeAreaView edges={['bottom']} style={s.sheet}>
            <View style={s.grabber} />
            <View style={s.sheetTitleRow}>
              <MaterialIcons name="verified" size={32} color="#2585E8" />
              <Text style={s.sheetTitle}>Boutique certifiée TEKO</Text>
              <Pressable
                onPress={() => setCertificationOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                style={s.closeButton}
              >
                <Ionicons name="close" size={21} color={colors.forest} />
              </Pressable>
            </View>
            <Text style={s.sheetLead}>TEKO recommande cette boutique aux clients.</Text>
            <Text style={s.sheetBody}>
              Le badge indique que le statut de certification de cette boutique est actif sur TEKO. Il aide à repérer les boutiques certifiées.
            </Text>
            <View style={s.sheetNote}>
              <Ionicons name="information-circle-outline" size={18} color={colors.forest} />
              <Text style={s.sheetNoteText}>
                La certification ne garantit pas chaque produit, prix ou transaction. Consultez les informations de l’article avant de commander.
              </Text>
            </View>
            <Pressable
              onPress={() => setCertificationOpen(false)}
              style={s.sheetButton}
              accessibilityRole="button"
            >
              <Text style={s.sheetButtonText}>J’ai compris</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

function normalizeSearch(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const link = (key, value) => {
  const raw = String(value || '').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^(?:www\.)?(?:facebook|instagram|tiktok|youtube)\.com\//i.test(raw)) return `https://${raw}`;
  if (/^(?:www\.)?wa\.me\//i.test(raw)) return `https://${raw}`;
  const handle = raw.replace(/^@/, '');
  if (key === 'whatsapp') {
    const digits = raw.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  }
  if (key === 'tiktok') return `https://www.tiktok.com/@${handle}`;
  if (key === 'youtube') return `https://www.youtube.com/${handle}`;
  return `https://${key}.com/${handle}`;
};

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  scroll: { flex: 1, backgroundColor: colors.white },
  page: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 32 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatarRing: { width: 94, height: 94, borderRadius: 47, padding: 4 },
  avatar: { flex: 1, borderRadius: 44, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 3, borderColor: colors.white },
  avatarImage: { width: '100%', height: '100%' },
  identityCopy: { flex: 1, minWidth: 0, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flex: 1, flexShrink: 1, fontSize: 21, lineHeight: 26, fontWeight: '900' },
  certificationLink: { alignSelf: 'flex-start', maxWidth: '100%' },
  certificationText: { color: '#498BC9', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  ratingRow: { marginTop: 3, alignSelf: 'flex-start' },
  descriptionBlock: { marginTop: 19, paddingHorizontal: 2 },
  blockTitle: { color: colors.black, fontSize: 14, fontWeight: '800', marginBottom: 7 },
  description: { color: '#4E565C', fontSize: 14, lineHeight: 20 },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 9 },
  locationText: { flex: 1, color: colors.forest, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  actionButton: { minHeight: 46, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 14 },
  followButton: { backgroundColor: '#4D9EE8' },
  followingButton: { backgroundColor: '#2F6FA8' },
  followText: { flexShrink: 1, color: colors.white, fontSize: 12, lineHeight: 15, fontWeight: '800', textAlign: 'center' },
  shareButton: { backgroundColor: '#D5E8FA' },
  shareOnly: { flex: 1 },
  shareText: { flexShrink: 1, color: '#193B61', fontSize: 12, lineHeight: 15, fontWeight: '800', textAlign: 'center' },
  socialRow: { flexDirection: 'row', gap: 8, marginTop: 13 },
  socialButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  catalog: { marginTop: 24 },
  catalogHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
  catalogTitle: { color: colors.forest, fontSize: 19, fontWeight: '900' },
  productCount: { minWidth: 29, height: 29, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden', borderRadius: 15, paddingHorizontal: 8, backgroundColor: colors.softGreen, color: colors.forest, fontSize: 12, fontWeight: '800' },
  catalogControls: { marginBottom: 2 },
  controlsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingBottom: 2 },
  categorySelect: { flex: 1, minWidth: 0 },
  searchBox: { flex: 1, minWidth: 0, minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 8, color: colors.black, fontSize: 13 },
  products: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 10 },
  product: { width: '48.5%' },
  emptyCatalog: { minHeight: 140, marginTop: 10, padding: 20, borderRadius: 18, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyText: { maxWidth: 270, color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  resetFilters: { color: colors.forest, fontSize: 13, fontWeight: '800', marginTop: 3 },
  notFound: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.white },
  notFoundText: { color: colors.muted, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  backLink: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(12, 23, 31, 0.46)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 },
  grabber: { width: 42, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: '#D4D9DE', marginBottom: 18 },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sheetTitle: { flex: 1, color: colors.forest, fontSize: 18, fontWeight: '900' },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
  sheetLead: { color: '#2874B8', fontSize: 15, lineHeight: 21, fontWeight: '800', marginTop: 13 },
  sheetBody: { color: '#4E565C', fontSize: 14, lineHeight: 21, marginTop: 9 },
  sheetNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, marginTop: 14, borderRadius: 14, backgroundColor: '#EEF6FC' },
  sheetNoteText: { flex: 1, color: '#3E5366', fontSize: 12, lineHeight: 18 },
  sheetButton: { minHeight: 47, alignItems: 'center', justifyContent: 'center', borderRadius: 14, marginTop: 16, backgroundColor: colors.forest },
  sheetButtonText: { color: colors.green, fontSize: 14, fontWeight: '800' },
});
