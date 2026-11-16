import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, Linking, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { products, sellers } from '../demo';
import { useCart } from '../cart';
import { PCard, CertBadge, Rating } from '../ui';

export default function SellerProfileScreen({ route, navigation }) {
  const { sv } = useCart();
  const requestedId = route.params?.id;
  const isOwnShop = Boolean(sv.shop && (requestedId === sv.shop.id || requestedId === 'me'));
  const x = isOwnShop
    ? {
      ...sv.shop,
      id: sv.shop.id,
      desc: sv.shop.description || sv.shop.desc,
      city: (sv.shop.locations || []).map((location) => `${location.place}, ${location.region}`).join(' · ') || sv.shop.city || '',
    }
    : sellers.find((v) => v.id === requestedId);
  const [category, setCategory] = useState('Tout');
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const list = useMemo(
    () => isOwnShop
      ? (sv.products || []).filter((product) => product.status === 'published')
      : products.filter((product) => product.seller === x?.id),
    [isOwnShop, sv.products, x?.id],
  );
  const categories = useMemo(() => ['Tout', ...new Set(list.map((p) => p.cat).filter(Boolean))], [list]);
  const visibleProducts = category === 'Tout' ? list : list.filter((p) => p.cat === category);
  const logoUri = typeof x?.logo === 'string' ? x.logo : x?.logo?.uri || x?.logo?.image || x?.avatar || x?.photo;
  const logoIcon = typeof x?.logo === 'object' ? x.logo?.icon || 'storefront-outline' : 'storefront-outline';
  const logoColor = typeof x?.logo === 'object' ? x.logo?.color || colors.softGreen : colors.softGreen;
  const coverUri = typeof x?.banner === 'string'
    ? x.banner
    : x?.banner?.uri || x?.cover?.uri || (typeof x?.cover === 'string' ? x.cover : list[0]?.image);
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

  if (!x) {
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
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={s.page}>
      <View style={s.cover}>
        {coverUri && !coverFailed ? (
          <Image source={{ uri: coverUri }} style={s.coverImage} resizeMode="cover" onError={() => setCoverFailed(true)} />
        ) : (
          <View style={s.coverFallback}>
            <Ionicons name="storefront-outline" size={32} color={colors.green} />
            <Text style={s.coverFallbackText}>Vitrine de la boutique</Text>
          </View>
        )}
        <View pointerEvents="none" style={s.coverShade} />
      </View>

      <View style={s.profileCard}>
        <View style={[s.avatar, { backgroundColor: logoColor }]}>
          {logoUri && !avatarFailed ? (
            <Image source={{ uri: logoUri }} style={s.avatarImage} resizeMode="cover" onError={() => setAvatarFailed(true)} />
          ) : (
            <Ionicons name={logoIcon} size={38} color={colors.black} />
          )}
        </View>
        <Text style={s.name}>{x.name}</Text>
        {x.cert ? <CertBadge large /> : (
          <View style={s.uncertified}>
            <Ionicons name="shield-outline" size={15} color={colors.muted} />
            <Text style={s.uncertifiedText}>Boutique non certifiée</Text>
          </View>
        )}
        <View style={s.metaRow}>
          {!!x.rating && <Rating r={x.rating} />}
          {!!x.city && <View style={s.location}><Ionicons name="location-outline" size={15} color={colors.forest} /><Text style={s.city}>{x.city}</Text></View>}
        </View>
        {!!x.desc && <Text style={s.description}>{x.desc}</Text>}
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
      </View>

      <View style={s.catalog}>
        <View style={s.productsHeader}>
          <View>
            <Text style={s.eyebrow}>CATALOGUE</Text>
            <Text style={s.h}>Produits de la boutique</Text>
          </View>
          <Text style={s.productCount}>{list.length}</Text>
        </View>

        {list.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
            {categories.map((item) => {
              const selected = category === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setCategory(item)}
                  style={[s.filter, selected && s.filterSelected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[s.filterText, selected && s.filterTextSelected]}>{item}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {visibleProducts.length > 0 ? (
          <View style={s.products}>
            {visibleProducts.map((p) => <View key={p.id} style={s.product}><PCard p={p} /></View>)}
          </View>
        ) : (
          <View style={s.emptyCatalog}>
            <Ionicons name="search-outline" size={25} color={colors.muted} />
            <Text style={s.emptyText}>{list.length ? 'Aucun produit dans cette catégorie.' : 'Aucun produit dans cette boutique pour le moment.'}</Text>
          </View>
        )}
        {socialLinks.length === 0 && (
          <View style={s.socialNote}>
            <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
            <Text style={s.socialNoteText}>Les coordonnées de la boutique s’afficheront lorsqu’elles seront renseignées.</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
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
  page: { paddingBottom: 28 },
  cover: { height: 154, overflow: 'hidden', backgroundColor: colors.forest },
  coverImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  coverShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(17, 32, 26, 0.24)' },
  coverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  coverFallbackText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  profileCard: { alignItems: 'center', marginHorizontal: 16, marginTop: -34, paddingHorizontal: 16, paddingBottom: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  avatar: { width: 82, height: 82, marginTop: -34, marginBottom: 8, borderRadius: 41, borderWidth: 4, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  name: { maxWidth: '100%', color: colors.forest, fontSize: 22, lineHeight: 28, fontWeight: '800', textAlign: 'center' },
  uncertified: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 7 },
  uncertifiedText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 11, alignItems: 'center', justifyContent: 'center' },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.softGreen },
  city: { color: colors.forest, fontSize: 12, fontWeight: '600' },
  description: { marginTop: 13, color: colors.muted, lineHeight: 21, textAlign: 'center' },
  socialRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 13 },
  socialButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  catalog: { paddingHorizontal: 16, paddingTop: 22 },
  productsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  eyebrow: { color: colors.muted, fontSize: 10, letterSpacing: 1.2, fontWeight: '800', marginBottom: 4 },
  h: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  productCount: { minWidth: 30, height: 30, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden', borderRadius: 15, paddingHorizontal: 9, backgroundColor: colors.softGreen, color: colors.forest, fontSize: 12, fontWeight: '800' },
  filterRow: { gap: 8, paddingBottom: 14 },
  filter: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  filterSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  filterText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  filterTextSelected: { color: colors.green },
  products: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  product: { width: '48.5%' },
  emptyCatalog: { minHeight: 135, padding: 20, borderRadius: 18, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyText: { maxWidth: 260, color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  socialNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 18, paddingHorizontal: 2 },
  socialNoteText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  notFound: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.white },
  notFoundText: { color: colors.muted, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  backLink: { color: colors.forest, fontSize: 14, fontWeight: '800' },
});
