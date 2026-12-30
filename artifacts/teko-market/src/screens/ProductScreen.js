import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, ScrollView, StyleSheet, useWindowDimensions, Modal, TextInput } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration, Img, Btn, PCard, Rating, confirmAction } from '../ui';
import { couponLabel, eligibleCouponsForProduct } from '../coupons';
import { hasProductDiscount, productDiscountLabel } from '../productPricing';
import { getBuyerIdentity, getEligibleReviewOrder, getReceiptPendingOrder } from '../productReviews.mjs';
import { DIGITAL_PRODUCT_FORMATS } from '../digitalProducts.mjs';
import { formatShopLocations } from '../locationDisplay.mjs';
import { getPublicSellerProducts } from '../sellerShops.mjs';
import { getShopRatingSummary } from '../shopRating.mjs';
import { getProductDeliveryDisplayInfo } from '../sellerShopSetup.mjs';
import { tekoApi } from '../tekoApi';
import { getProductVariantOptions } from '../productVariants.mjs';
import { boundedProductImageAspectRatio, getProductImageAspectRatio, getProductImageFrameHeight, getProductImageGallery } from '../productImageLayout.mjs';

export default function ProductScreen({ route, navigation }) {
  const { sv, catalog, favs, toggleFav, add, user, orders, productReviews, addProductReview, recordProductView } = useCart();
  const sellerShopRecords = [...new Map([
    ...(catalog.shops || []),
    ...(sv.shops?.length ? sv.shops : sv.shop ? [sv.shop] : []),
  ].map((shop) => [String(shop.id), shop])).values()];
  const publicSellerProducts = getPublicSellerProducts(sv.products || [], sellerShopRecords, sv.shop);
  const allProducts = [...(catalog.products || []), ...publicSellerProducts];
  const p = allProducts.find((item) => String(item.id) === String(route.params.id));
  const productVariantOptions = getProductVariantOptions(p);
  const [selectedVariantKey, setSelectedVariantKey] = useState('');
  useEffect(() => {
    setSelectedVariantKey('');
  }, [p?.id]);
  const selectedVariant = productVariantOptions.find((variant) => variant.key === selectedVariantKey) || null;
  const canAddProduct = !productVariantOptions.length || Boolean(selectedVariant && selectedVariant.stock > 0);
  const similarProducts = useMemo(() => {
    if (!p?.id) return [];
    const seen = new Set([String(p.id)]);
    const targetCategory = String(p.cat || p.category || '').trim().toLowerCase();
    return allProducts.filter((item) => {
      const id = String(item?.id || '');
      if (!id || seen.has(id)) return false;
      const itemCategory = String(item?.cat || item?.category || '').trim().toLowerCase();
      if (targetCategory && itemCategory !== targetCategory) return false;
      seen.add(id);
      return true;
    }).slice(0, 8);
  }, [allProducts, p?.id, p?.cat, p?.category]);
  useEffect(() => {
    if (p?.id) recordProductView(p.id);
  }, [p?.id, recordProductView]);
  const [serverReviews, setServerReviews] = useState([]);
  useEffect(() => {
    let current = true;
    if (!p?.id) {
      setServerReviews([]);
      return () => { current = false; };
    }
    tekoApi(`/v1/products/${encodeURIComponent(p.id)}/reviews`)
      .then(({ reviews = [] }) => {
        if (!current) return;
        setServerReviews(reviews.map((review) => ({
          ...review,
          orderId: review.order_id || review.orderId,
          productId: review.product_id || p.id,
          buyerName: review.reviewer_name || 'Acheteur vérifié',
          createdAt: review.created_at || review.createdAt,
          verifiedPurchase: true,
        })));
      })
      .catch(() => { if (current) setServerReviews([]); });
    return () => { current = false; };
  }, [p?.id]);
  const productShop = p
    ? sellerShopRecords.find((item) => String(item.id) === String(p.shopId))
      || (p.shop ? { ...p.shop, desc: p.shop.description || p.shop.desc } : null)
    : null;
  const sel = productShop
    ? {
      ...productShop,
      desc: productShop.description || productShop.desc,
      city: formatShopLocations(productShop.locations, productShop.city),
    }
    : null;
  const ratingProducts = productShop
    ? allProducts.filter((product) => String(product.shopId) === String(productShop.id))
    : [];
  const shopRating = getShopRatingSummary({ products: ratingProducts, productReviews });
  const sellerLogo = typeof sel?.logo === 'string'
    ? sel.logo
    : sel?.logo?.uri || sel?.logo?.image || sel?.avatar || sel?.photo;
  const sellerLogoIcon = typeof sel?.logo === 'object' ? sel.logo?.icon || 'storefront-outline' : 'storefront-outline';
  const { width } = useWindowDimensions();
  const gallery = useMemo(() => {
    const sources = getProductImageGallery(p);
    return sources.length ? sources : [null];
  }, [p?.gallery, p?.images, p?.image]);
  const galleryRef = useRef(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [loadedImageRatios, setLoadedImageRatios] = useState({});
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  useEffect(() => {
    setActiveImageIndex(0);
    setLoadedImageRatios({});
    galleryRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [p?.id]);
  if (!p || !sel) {
    return (
      <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <EmptyStateIllustration variant="lost" width={190} height={140} />
        <Text style={{ color: colors.muted, marginTop: 12, textAlign: 'center' }}>Ce produit n’est pas disponible.</Text>
      </SafeAreaView>
    );
  }
  const buyerId = getBuyerIdentity(user);
  const localReviews = productReviews.filter((review) => String(review.productId) === String(p.id));
  const reviews = [...new Map([...serverReviews, ...localReviews].map((review) => [review.id, review])).values()];
  const eligibleReviewOrder = getEligibleReviewOrder({ orders, productReviews: reviews, buyerId, productId: p.id });
  const receiptPendingOrder = getReceiptPendingOrder({ orders, buyerId, productId: p.id });
  const hasReviewedProduct = reviews.some((review) => review.buyerId === buyerId);
  const averageRating = reviews.length
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : null;
  const f = favs.includes(p.id);
  const productCoupon = eligibleCouponsForProduct(sv.sellerCodes, p)[0];
  const isDigitalProduct = p.productType === 'digital';
  const shopDelivery = isDigitalProduct ? { areas: [], rates: [] } : getProductDeliveryDisplayInfo(p, productShop);
  const hasSellerDeliveryInfo = !isDigitalProduct && Boolean(
    p.deliveryTime
    || p.deliveryInstructions
    || shopDelivery.areas.length
    || shopDelivery.rates.length,
  );
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView>
        <FlatList
          ref={galleryRef}
          horizontal
          removeClippedSubviews={false}
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={gallery}
          keyExtractor={(_, index) => String(index)}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={(event) => {
            const nextIndex = Math.min(gallery.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)));
            setActiveImageIndex(nextIndex);
          }}
          renderItem={({ item, index }) => {
            const aspectRatio = getProductImageAspectRatio(p, index) || loadedImageRatios[index] || 1;
            const imageHeight = getProductImageFrameHeight(width, aspectRatio, { minHeight: 220, maxHeight: 380 }) || 280;
            return (
              <Img
                uri={item || p.image}
                icon={p.icon}
                n={(parseInt(p.id, 10) || 1) + index}
                size={90}
                style={{ width, height: imageHeight, backgroundColor: colors.surface }}
                previewTitle={p.name}
                resizeMode="contain"
                onImageLoad={(event) => {
                  const source = event?.nativeEvent?.source;
                  const ratio = boundedProductImageAspectRatio(source?.width, source?.height);
                  if (ratio) setLoadedImageRatios((current) => current[index] === ratio ? current : { ...current, [index]: ratio });
                }}
              />
            );
          }}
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
                    preview={false}
                    resizeMode="contain"
                  />
                </Pressable>
              )}
            />
          )}
          <View style={s.r}><Text style={s.name}>{p.name}</Text>
            <Pressable
              onPress={() => f
                ? confirmAction({ title: 'Retirer des favoris ?', message: p.name, confirmLabel: 'Retirer', icon: 'heart-dislike-outline', onConfirm: () => toggleFav(p.id) })
                : toggleFav(p.id)}
              style={[s.fav, f && s.favActive]}
              accessibilityRole="button"
              accessibilityLabel={f ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            ><Ionicons name={f ? 'heart' : 'heart-outline'} size={19} color="#E11D48" /></Pressable></View>
          {averageRating != null && <Rating r={averageRating} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Text style={s.price}>{fcfa(p.price)}</Text>
            {p.allowNegotiation && (
              <View style={s.negotiableBadge}>
                <Ionicons name="chatbubbles-outline" size={13} color={colors.forest} />
                <Text style={s.negotiableBadgeText}>Prix négociable</Text>
              </View>
            )}
          </View>
          {p.allowNegotiation && user?.id !== p.sellerId && (
            <Pressable
              onPress={() => {
                if (!user?.id) {
                  navigation.navigate('Login');
                  return;
                }
                navigation.navigate('NegotiationChat', { productId: p.id });
              }}
              style={s.negotiateBtn}
              accessibilityRole="button"
              accessibilityLabel="Négocier le prix avec le vendeur"
            >
              <Ionicons name="chatbubbles-outline" size={18} color={colors.forest} />
              <Text style={s.negotiateBtnText}>Négocier le prix</Text>
              <Ionicons name="chevron-forward" size={17} color={colors.forest} />
            </Pressable>
          )}
          {hasProductDiscount(p) && (
            <View style={s.productDiscountRow}>
              <Text style={s.productOldPrice}>{fcfa(p.oldPrice)}</Text>
              <Text style={s.productDiscountLabel}>Réduction {productDiscountLabel(p)}</Text>
            </View>
          )}
          {productCoupon && (
            <View style={s.promoCodeCard}>
              <View style={s.promoCodeMark}><Ionicons name="pricetag" size={19} color="#FFFFFF" /></View>
              <View style={s.promoCodeCopy}>
                <Text style={s.promoCodeTitle}>Code promo disponible</Text>
                <Text style={s.promoCodeDetail}>{productCoupon.code} · {couponLabel(productCoupon)} de réduction</Text>
              </View>
              <Pressable
                style={s.promoCodeButton}
                onPress={async () => {
                  const added = await add(p, { incrementExisting: false, variant: selectedVariant });
                  if (added) navigation.navigate('Client', {
                    screen: 'Panier',
                    params: { promoCode: productCoupon.code, openPromo: true },
                  });
                }}
                disabled={!canAddProduct}
                accessibilityRole="button"
                accessibilityLabel={`Utiliser le code ${productCoupon.code}`}
                testID="product-coupon-add-to-cart"
              >
                <Text style={s.promoCodeButtonText}>Utiliser</Text>
                <Ionicons name="arrow-forward" size={16} color={colors.white} />
              </Pressable>
            </View>
          )}
          {isDigitalProduct && (
            <View style={s.digitalInfo}>
              <Ionicons name="cloud-download-outline" size={19} color={colors.forest} />
              <View style={s.digitalInfoCopy}>
                <Text style={s.digitalInfoTitle}>
                  {DIGITAL_PRODUCT_FORMATS.find((format) => format.value === p.digitalFormat)?.label || 'Produit numérique'}
                </Text>
                <Text style={s.digitalInfoText}>Le téléchargement sera disponible après validation réelle du paiement et connexion du stockage sécurisé.</Text>
              </View>
            </View>
          )}
          {!!productVariantOptions.length && (
            <View style={s.variantSelector}>
              <Text style={s.variantSelectorTitle}>Choisissez une variante</Text>
              <Text style={s.variantSelectorHelp}>Le stock est suivi séparément pour chaque option.</Text>
              <View style={s.variantOptionList}>
                {productVariantOptions.map((variant) => {
                  const unavailable = variant.stock <= 0;
                  const selected = selectedVariantKey === variant.key;
                  return (
                    <Pressable
                      key={variant.key}
                      onPress={() => setSelectedVariantKey(variant.key)}
                      disabled={unavailable}
                      style={[
                        s.variantOption,
                        selected && s.variantOptionSelected,
                        unavailable && s.variantOptionUnavailable,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: unavailable }}
                      accessibilityLabel={`${variant.label}, ${unavailable ? 'rupture de stock' : `${variant.stock} disponible(s)`}`}
                    >
                      <Text style={[s.variantOptionLabel, selected && s.variantOptionLabelSelected]}>{variant.label}</Text>
                      <Text style={[s.variantOptionStock, unavailable && s.variantOptionStockUnavailable]}>
                        {unavailable ? 'Épuisé' : `${variant.stock} en stock`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {selectedVariant && <Text style={s.variantSelectedNote}>Sélection : {selectedVariant.label} · {selectedVariant.stock} disponible(s)</Text>}
              {!selectedVariant && <Text style={s.variantSelectedNote}>Sélectionnez une option disponible avant d’ajouter au panier.</Text>}
            </View>
          )}
          <Text style={s.h}>Description</Text>
          <Text style={s.description}>{p.description || p.desc || 'La boutique n’a pas encore ajouté de description.'}</Text>
          {hasSellerDeliveryInfo && (
            <View style={s.deliveryCard}>
              <View style={s.deliveryTitleRow}>
                <Ionicons name="information-circle-outline" size={19} color={colors.forest} />
                <Text style={s.deliveryTitle}>Informations indiquées par la boutique</Text>
              </View>
              {!!p.deliveryTime && <Text style={s.deliveryText}>Délai : {p.deliveryTime}</Text>}
              {!!p.deliveryInstructions && <Text style={s.deliveryText}>{p.deliveryInstructions}</Text>}
              {!!shopDelivery.areas.length && <Text style={s.deliveryText}>Zones desservies : {shopDelivery.areas.join(' · ')}</Text>}
              {!!shopDelivery.rates.length && (
                <Text style={s.deliveryText}>
                  Tarifs par zone : {shopDelivery.rates.map(({ area, amount }) => `${area} : ${amount === 0 ? 'livraison offerte' : fcfa(amount)}`).join(' · ')}
                </Text>
              )}
            </View>
          )}
          <Text style={s.h}>Caractéristiques</Text>
          {p.specs.map(([k, v]) => <View key={k} style={s.spec}><Text style={{ color: colors.muted }}>{k}</Text><Text style={{ fontWeight: '600' }}>{v}</Text></View>)}
          <Text style={s.h}>Vendeur</Text>
          <View style={s.sellerCard}>
            <View style={s.sellerInfo}>
              <Img
                uri={sellerLogo}
                icon={sellerLogoIcon}
                size={22}
                style={s.av}
                previewTitle={sel.name}
              />
              <View style={s.sellerCopy}>
                <View style={s.sellerNameRow}>
                  <Text numberOfLines={1} style={s.sellerName}>{sel.name}</Text>
                  {sel.cert === true && <MaterialIcons name="verified" size={18} color="#2585E8" accessibilityLabel="Boutique certifiée" />}
                </View>
                <Text style={s.sellerCity}>{sel.city}</Text>
                {shopRating.reviewCount > 0 && (
                  <View style={s.sellerRating}>
                    <Rating r={shopRating.rating} />
                  </View>
                )}
              </View>
            </View>
            <Pressable
              style={s.sellerButton}
              onPress={() => navigation.navigate('SellerProfile', { id: sel.id })}
              accessibilityRole="button"
              accessibilityLabel={`Voir la boutique ${sel.name}`}>
              <Text style={s.sellerButtonText}>Voir la boutique</Text>
              <Ionicons name="arrow-forward" size={17} color={colors.white} />
            </Pressable>
          </View>
          <View style={s.reviewHeading}>
            <Text style={s.h}>Avis vérifiés · {reviews.length}</Text>
            {eligibleReviewOrder && (
              <Pressable style={s.reviewAction} onPress={() => setReviewOpen(true)} accessibilityRole="button">
                <Ionicons name="star-outline" size={16} color={colors.forest} />
                <Text style={s.reviewActionText}>Donner mon avis</Text>
              </Pressable>
            )}
          </View>
          {reviews.length
            ? reviews.map((review) => (
              <View key={review.id} style={s.rev}>
                <View style={s.r}>
                  <Text style={{ fontWeight: '700', color: colors.forest }}>{review.buyerName}</Text>
                  <Rating r={review.rating} />
                </View>
                <View style={s.verifiedReview}>
                  <Ionicons name="checkmark-circle" size={13} color="#16844A" />
                  <Text style={s.verifiedReviewText}>Achat vérifié · commande {review.orderId}</Text>
                </View>
                {!!review.comment && <Text style={{ color: colors.muted, lineHeight: 18 }}>{review.comment}</Text>}
              </View>
            ))
            : <Text style={s.reviewEmpty}>Aucun avis pour le moment.</Text>}
          {!eligibleReviewOrder && receiptPendingOrder && (
            <Pressable
              style={s.reviewGate}
              onPress={() => navigation.navigate('Client', { screen: 'Commandes' })}
              accessibilityRole="button"
            >
              <Ionicons name="cube-outline" size={19} color={colors.forest} />
              <Text style={s.reviewGateText}>Confirmez d’abord la réception de votre commande dans Mes commandes.</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.forest} />
            </Pressable>
          )}
          {!eligibleReviewOrder && !receiptPendingOrder && (
            <View style={s.reviewGate}>
              <Ionicons name="shield-checkmark-outline" size={19} color={colors.forest} />
              <Text style={s.reviewGateText}>
                {hasReviewedProduct
                  ? 'Votre avis vérifié sur ce produit est déjà publié.'
                  : 'Pour donner votre avis ou publier un commentaire sur ce produit, vous devez l’acheter puis confirmer que vous l’avez bien reçu.'}
              </Text>
            </View>
          )}
          {similarProducts.length > 0 && (
            <View style={{ marginTop: 18 }}>
              <Text style={s.h}>Produits similaires</Text>
              <FlatList
                horizontal
                data={similarProducts}
                keyExtractor={(item) => `similar-${item.id}`}
                showsHorizontalScrollIndicator={false}
                ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
                renderItem={({ item }) => <PCard p={item} w={160} />}
              />
            </View>
          )}
        </View>
      </ScrollView>
      <Modal visible={reviewOpen && Boolean(eligibleReviewOrder)} transparent animationType="slide" onRequestClose={() => setReviewOpen(false)}>
        <View style={s.reviewOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setReviewOpen(false)} accessibilityRole="button" accessibilityLabel="Fermer le formulaire d’avis" />
          <View style={s.reviewSheet}>
            <View style={s.sheetHandle} />
            <View style={s.reviewModalHeader}>
              <View style={s.reviewModalIcon}><Ionicons name="star" size={21} color={colors.green} /></View>
              <View style={s.reviewModalCopy}>
                <Text style={s.reviewModalTitle}>Votre avis vérifié</Text>
                <Text style={s.reviewModalSubtitle}>Commande {eligibleReviewOrder?.id}</Text>
              </View>
              <Pressable onPress={() => setReviewOpen(false)} style={s.reviewClose} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={20} color={colors.forest} />
              </Pressable>
            </View>
            <Text style={s.reviewPrompt}>Quelle note donnez-vous à ce produit ?</Text>
            <View style={s.reviewStars}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Pressable
                  key={value}
                  onPress={() => setReviewRating(value)}
                  accessibilityRole="button"
                  accessibilityLabel={`${value} étoile${value > 1 ? 's' : ''}`}
                  accessibilityState={{ selected: reviewRating === value }}
                >
                  <Ionicons name={value <= reviewRating ? 'star' : 'star-outline'} size={32} color="#F5B301" />
                </Pressable>
              ))}
            </View>
            <TextInput
              value={reviewComment}
              onChangeText={setReviewComment}
              placeholder="Partagez votre expérience (facultatif)"
              placeholderTextColor={colors.muted}
              style={s.reviewInput}
              multiline
              maxLength={500}
              textAlignVertical="top"
              accessibilityLabel="Commentaire sur le produit"
            />
            <Text style={s.reviewLimit}>{reviewComment.length}/500</Text>
            <Btn
              t="Publier mon avis"
              icon="checkmark-circle-outline"
              onPress={async () => {
                const added = await addProductReview({
                  orderId: eligibleReviewOrder?.id,
                  productId: p.id,
                  rating: reviewRating,
                  comment: reviewComment,
                });
                if (added) {
                  setReviewOpen(false);
                  setReviewComment('');
                  setReviewRating(5);
                }
              }}
            />
          </View>
        </View>
      </Modal>
      <View style={s.bar}>
        <Btn
          light
          t={f ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          icon={f ? 'heart' : 'heart-outline'}
          vertical
          numberOfLines={1}
          textStyle={s.favoriteActionText}
          style={s.addButton}
          accessibilityLabel={f ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          testID="product-favorite-action"
          onPress={() => {
            if (f) {
              confirmAction({
                title: 'Retirer des favoris ?',
                message: p.name,
                confirmLabel: 'Retirer',
                icon: 'heart-dislike-outline',
                onConfirm: () => toggleFav(p.id),
              });
              return;
            }
            toggleFav(p.id);
          }}
        />
        <Btn
          tone="red"
          t="Ajouter au panier"
          icon="cart-outline"
          numberOfLines={1}
          textStyle={s.purchaseButtonText}
          style={s.purchaseButton}
          disabled={!canAddProduct}
          accessibilityLabel="Ajouter le produit au panier"
          testID="product-add-to-cart"
          onPress={async () => {
            const added = await add(p, { variant: selectedVariant });
            if (added) navigation.navigate('Client', { screen: 'Panier' });
          }}
        />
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
  negotiableBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.softGreen, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  negotiableBadgeText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  negotiateBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, marginBottom: 6, minHeight: 46, borderRadius: 14, backgroundColor: colors.softGreen, borderWidth: 1.2, borderColor: colors.forest, paddingHorizontal: 14 },
  negotiateBtnText: { flex: 1, color: colors.forest, fontSize: 14, fontWeight: '900' },
  promoCodeCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12, padding: 11, borderRadius: 16, backgroundColor: '#F0FAF4', borderWidth: 1, borderColor: '#CBEBD8' },
  promoCodeMark: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  promoCodeCopy: { flex: 1, minWidth: 0, gap: 3 },
  promoCodeTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  promoCodeDetail: { color: colors.muted, fontSize: 10 },
  promoCodeButton: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#304EDB', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 9 },
  promoCodeButtonText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  variantSelector: { gap: 9, marginTop: 12, marginBottom: 5, padding: 13, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  variantSelectorTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  variantSelectorHelp: { color: colors.muted, fontSize: 11 },
  variantOptionList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantOption: { minWidth: 108, alignItems: 'center', gap: 3, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  variantOptionSelected: { borderColor: colors.forest, backgroundColor: '#EAF6F0' },
  variantOptionUnavailable: { opacity: 0.5 },
  variantOptionLabel: { color: colors.black, fontSize: 12, fontWeight: '800' },
  variantOptionLabelSelected: { color: colors.forest },
  variantOptionStock: { color: colors.muted, fontSize: 10 },
  variantOptionStockUnavailable: { color: '#B42318' },
  variantSelectedNote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  productDiscountRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
  productOldPrice: { color: colors.muted, fontSize: 12, textDecorationLine: 'line-through' },
  productDiscountLabel: { color: '#B52D55', fontSize: 12, fontWeight: '800' },
  fav: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFF1F2', borderWidth: 1, borderColor: '#FBCBD3', alignItems: 'center', justifyContent: 'center' },
  favActive: { backgroundColor: '#FFE4E8', borderColor: '#F5A3B1' },
  price: { fontSize: 26, fontWeight: '900', color: colors.forest, marginVertical: 10 }, h: { fontSize: 18, fontWeight: '800', color: colors.forest, marginTop: 23, marginBottom: 10 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  spec: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.line },
  sellerCard: { gap: 12, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 },
  sellerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sellerCopy: { flex: 1, minWidth: 0, gap: 3 },
  sellerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sellerName: { flexShrink: 1, color: colors.forest, fontSize: 14, fontWeight: '800' },
  sellerCity: { color: colors.muted, fontSize: 12 },
  sellerRating: { alignSelf: 'flex-start' },
  sellerButton: { minHeight: 44, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 9, borderRadius: 14, backgroundColor: colors.forest },
  sellerButtonText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  deliveryCard: { gap: 6, marginTop: 13, padding: 13, borderRadius: 15, backgroundColor: colors.softGreen, borderWidth: 1, borderColor: '#D7E8C3' },
  digitalInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginBottom: 12, padding: 12, borderRadius: 14, backgroundColor: colors.softGreen, borderWidth: 1, borderColor: '#D7E8C3' },
  digitalInfoCopy: { flex: 1, gap: 3 },
  digitalInfoTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  digitalInfoText: { color: colors.forest, fontSize: 10, lineHeight: 15 },
  deliveryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  deliveryTitle: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  deliveryText: { color: colors.forest, fontSize: 11, lineHeight: 16 },
  av: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  rev: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 13, marginBottom: 8, gap: 4 },
  reviewHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reviewAction: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.softGreen },
  reviewActionText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  reviewEmpty: { color: colors.muted, fontSize: 12, paddingVertical: 10 },
  verifiedReview: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  verifiedReviewText: { color: '#387A4C', fontSize: 10, fontWeight: '700' },
  reviewGate: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 6, padding: 12, borderRadius: 14, backgroundColor: colors.softGreen },
  reviewGateText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  reviewOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(13,23,18,0.55)' },
  reviewSheet: { gap: 12, paddingHorizontal: 18, paddingTop: 9, paddingBottom: 24, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white },
  sheetHandle: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D8DED9' },
  reviewModalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 11, borderBottomWidth: 1, borderColor: colors.line },
  reviewModalIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.forest },
  reviewModalCopy: { flex: 1, minWidth: 0, gap: 3 },
  reviewModalTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  reviewModalSubtitle: { color: colors.muted, fontSize: 11 },
  reviewClose: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.softGreen },
  reviewPrompt: { color: colors.forest, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  reviewStars: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingVertical: 3 },
  reviewInput: { minHeight: 92, maxHeight: 150, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, color: colors.forest, fontSize: 13, backgroundColor: colors.white },
  reviewLimit: { alignSelf: 'flex-end', marginTop: -8, color: colors.muted, fontSize: 10 },
  addButton: { flex: 1, height: 50, borderRadius: 22, paddingHorizontal: 4 },
  favoriteActionText: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
  purchaseButton: { flex: 1.5, height: 46, borderRadius: 22, paddingHorizontal: 7 },
  purchaseButtonText: { flexShrink: 1, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.line },
});
