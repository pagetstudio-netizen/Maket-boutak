import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { products, sellers, fcfa } from '../demo';
import { useCart } from '../cart';
import { Img, Btn, Rating, CertBadge } from '../ui';

export default function ProductScreen({ route, navigation }) {
  const { sv, favs, toggleFav, add } = useCart();
  const p = products.find((x) => x.id === route.params.id)
    || (sv.products || []).find((item) => item.id === route.params.id && item.status === 'published');
  const sel = p?.seller === 'me' && sv.shop
    ? {
      ...sv.shop,
      id: 'me',
      desc: sv.shop.description || sv.shop.desc,
      city: (sv.shop.locations || []).map((location) => `${location.place}, ${location.region}`).join(' · ') || sv.shop.city || '',
      rating: 0,
    }
    : sellers.find((x) => x.id === p?.seller);
  const { width } = useWindowDimensions();
  const gallery = useMemo(() => {
    const source = Array.isArray(p?.gallery) && p.gallery.length
      ? p.gallery
      : Array.isArray(p?.images) && p.images.length
        ? p.images
        : p?.image ? [p.image] : [];
    const unique = [...new Set(source.filter(Boolean))];
    return unique.length ? unique : [null];
  }, [p?.gallery, p?.images, p?.image]);
  const galleryRef = useRef(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  useEffect(() => {
    setActiveImageIndex(0);
    galleryRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [p?.id]);
  if (!p || !sel) {
    return (
      <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Ionicons name="cube-outline" size={42} color={colors.muted} />
        <Text style={{ color: colors.muted, marginTop: 12, textAlign: 'center' }}>Ce produit n’est pas disponible.</Text>
      </SafeAreaView>
    );
  }
  const f = favs.includes(p.id);
  const hasSellerDeliveryInfo = Boolean(p.deliveryTime || p.deliveryInstructions || p.deliveryFee != null);
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView>
        <FlatList
          ref={galleryRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={gallery}
          keyExtractor={(_, index) => String(index)}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={(event) => {
            const nextIndex = Math.min(gallery.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)));
            setActiveImageIndex(nextIndex);
          }}
          renderItem={({ item, index }) => (
            <Img
              uri={item || p.image}
              icon={p.icon}
              n={(parseInt(p.id, 10) || 1) + index}
              size={90}
              style={{ width, height: 280 }}
            />
          )}
        />
        <View style={{ padding: 16 }}>
          {gallery.length > 1 && (
            <FlatList
              horizontal
              data={gallery}
              keyExtractor={(_, index) => `thumb-${index}`}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.thumbnailList}
              renderItem={({ item, index }) => (
                <Pressable
                  onPress={() => {
                    setActiveImageIndex(index);
                    galleryRef.current?.scrollToIndex({ index, animated: true });
                  }}
                  style={[s.thumbnail, activeImageIndex === index && s.thumbnailSelected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activeImageIndex === index }}
                  accessibilityLabel={`Afficher l’image ${index + 1} sur ${gallery.length}`}
                >
                  <Img
                    uri={item || p.image}
                    icon={p.icon}
                    n={(parseInt(p.id, 10) || 1) + index}
                    size={23}
                    style={s.thumbnailImage}
                  />
                </Pressable>
              )}
            />
          )}
          <View style={s.r}><Text style={s.name}>{p.name}</Text>
            <Pressable onPress={() => toggleFav(p.id)} style={s.fav}><Ionicons name={f ? 'heart' : 'heart-outline'} size={22} color={f ? '#E11D48' : colors.black} /></Pressable></View>
          {p.rating != null && p.rating !== '' && Number.isFinite(Number(p.rating)) && <Rating r={Number(p.rating)} />}
          <Text style={s.price}>{fcfa(p.price)}</Text>
          {p.promo > 0 && <Text style={{ color: '#FF5C8A', fontWeight: '700', marginBottom: 8 }}>{fcfa(p.oldPrice)} barré, soit -{p.promo}%</Text>}
          <Text style={{ color: colors.muted, lineHeight: 21 }}>{p.desc}</Text>
          {hasSellerDeliveryInfo && (
            <View style={s.deliveryCard}>
              <View style={s.deliveryTitleRow}>
                <Ionicons name="information-circle-outline" size={19} color={colors.forest} />
                <Text style={s.deliveryTitle}>Informations indiquées par la boutique</Text>
              </View>
              {!!p.deliveryTime && <Text style={s.deliveryText}>Délai : {p.deliveryTime}</Text>}
              {p.deliveryFee != null && <Text style={s.deliveryText}>Frais : {Number(p.deliveryFee) === 0 ? 'offerts' : fcfa(Number(p.deliveryFee))} par article</Text>}
              {!!p.deliveryInstructions && <Text style={s.deliveryText}>{p.deliveryInstructions}</Text>}
            </View>
          )}
          <Text style={s.h}>Caractéristiques</Text>
          {p.specs.map(([k, v]) => <View key={k} style={s.spec}><Text style={{ color: colors.muted }}>{k}</Text><Text style={{ fontWeight: '600' }}>{v}</Text></View>)}
          <Text style={s.h}>Vendeur</Text>
          <View style={s.sellerCard}>
            <View style={s.sellerInfo}>
              <View style={s.av}><Ionicons name="storefront-outline" size={22} color={colors.green} /></View>
              <View style={s.sellerCopy}>
                <Text numberOfLines={1} style={s.sellerName}>{sel.name}</Text>
                <Text style={s.sellerCity}>{sel.city}</Text>
                <View style={s.sellerRating}><Rating r={sel.rating} /></View>
                {sel.cert && <CertBadge />}
              </View>
            </View>
            <Pressable
              style={s.sellerButton}
              onPress={() => navigation.navigate('SellerProfile', { id: sel.id })}
              accessibilityRole="button"
              accessibilityLabel={`Voir le détail de la boutique ${sel.name}`}>
              <Text style={s.sellerButtonText}>Voir le détail de la boutique</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.green} />
            </Pressable>
          </View>
          <Text style={s.h}>Avis clients</Text>
          {p.reviews.map(([n, r, t]) => <View key={n} style={s.rev}><View style={s.r}><Text style={{ fontWeight: '700' }}>{n}</Text><Rating r={r} /></View><Text style={{ color: colors.muted }}>{t}</Text></View>)}
        </View>
      </ScrollView>
      <View style={s.bar}>
        <Btn light t="Ajouter" icon="cart-outline" style={{ flex: 1 }} onPress={() => { add(p); navigation.navigate('Client', { screen: 'Panier' }); }} />
        <Btn t="Acheter" icon="cash-outline" style={{ flex: 1 }} onPress={() => { add(p); navigation.navigate('Checkout'); }} />
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, name: { fontSize: 23, fontWeight: '800', flex: 1, color: colors.forest },
  thumbnailList: { gap: 9, paddingBottom: 14 },
  thumbnail: { width: 58, height: 58, overflow: 'hidden', borderRadius: 12, borderWidth: 2, borderColor: colors.line },
  thumbnailSelected: { borderColor: colors.forest },
  thumbnailImage: { width: '100%', height: '100%', borderRadius: 9 },
  fav: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  price: { fontSize: 26, fontWeight: '900', color: colors.forest, marginVertical: 10 }, h: { fontSize: 18, fontWeight: '800', color: colors.forest, marginTop: 23, marginBottom: 10 },
  spec: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line },
  sellerCard: { gap: 14, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 },
  sellerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sellerCopy: { flex: 1, minWidth: 0, gap: 5 },
  sellerName: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  sellerCity: { color: colors.muted, fontSize: 12 },
  sellerRating: { alignSelf: 'flex-start' },
  sellerButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.forest },
  sellerButtonText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  deliveryCard: { gap: 6, marginTop: 13, padding: 13, borderRadius: 15, backgroundColor: colors.softGreen, borderWidth: 1, borderColor: '#D7E8C3' },
  deliveryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  deliveryTitle: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  deliveryText: { color: colors.forest, fontSize: 11, lineHeight: 16 },
  av: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  rev: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 13, marginBottom: 8, gap: 4 },
  bar: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.canvas, borderTopWidth: 1, borderColor: colors.line },
});
