import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Img, PCard, confirmAction } from '../ui';
import { useClientTabScroll } from '../clientTabScroll';
import { cartLineKey } from '../productVariants.mjs';
import { hasProductDiscount } from '../productPricing';

const recommendationFilters = [
  { id: 'all', label: 'Tout' },
  { id: 'offers', label: 'Meilleures offres', icon: 'flame-outline' },
  { id: 'trending', label: 'Articles tendances', icon: 'cart-outline' },
];
const cartItemLineKey = (item) => cartLineKey(
  item.p.id,
  item.variantKey || item.variant?.key || '',
);

export default function CartScreen({ navigation, route, isTabScreen = false }) {
  const { items, setQty, remove, count, catalog } = useCart();
  const onScroll = useClientTabScroll();
  const insets = useSafeAreaInsets();
  const tabBarClearance = Math.max(14, insets.bottom + 10) + 66;
  const contentBottomPadding = isTabScreen && items.length === 0
    ? 132
    : items.length > 0 ? 22 : 14;
  const [recommendationFilter, setRecommendationFilter] = useState('all');
  const [unselectedLineKeys, setUnselectedLineKeys] = useState(() => new Set());
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const selectedItems = useMemo(
    () => items.filter((item) => !unselectedLineKeys.has(cartItemLineKey(item))),
    [items, unselectedLineKeys],
  );
  const selectedLineKeys = useMemo(
    () => selectedItems.map(cartItemLineKey),
    [selectedItems],
  );
  const productPromoCode = route?.params?.promoCode;
  const negotiationOffer = route?.params?.negotiationOffer;
  const effectiveUnitPrice = (product) => {
    const negotiatedPrice = Number(negotiationOffer?.proposedPrice) || 0;
    return negotiationOffer?.id
      && String(product.id) === String(negotiationOffer.productId)
      && negotiatedPrice > 0
      ? negotiatedPrice
      : Number(product.price) || 0;
  };
  const cartLineKeys = useMemo(
    () => new Set(items.map(cartItemLineKey)),
    [items],
  );
  useEffect(() => {
    setUnselectedLineKeys((current) => {
      const next = new Set([...current].filter((lineKey) => cartLineKeys.has(lineKey)));
      return next.size === current.size ? current : next;
    });
  }, [cartLineKeys]);
  const selectedCount = selectedItems.reduce((sum, item) => sum + (Number(item.q) || 0), 0);
  const selectedTotal = selectedItems.reduce(
    (sum, item) => sum + effectiveUnitPrice(item.p) * (Number(item.q) || 0),
    0,
  );
  const allSelected = items.length > 0 && selectedItems.length === items.length;
  const visibleItems = useMemo(
    () => showSelectedOnly ? selectedItems : items,
    [items, selectedItems, showSelectedOnly],
  );
  const toggleCartLine = (lineKey) => setUnselectedLineKeys((current) => {
    const next = new Set(current);
    if (next.has(lineKey)) next.delete(lineKey);
    else next.add(lineKey);
    return next;
  });
  const toggleAllCartLines = () => setUnselectedLineKeys(
    allSelected ? new Set(items.map(cartItemLineKey)) : new Set(),
  );
  const productIdsInCart = useMemo(
    () => new Set(items.map(({ p }) => String(p.id))),
    [items],
  );
  const recommendationPool = useMemo(
    () => (Array.isArray(catalog?.products) ? catalog.products : [])
      .filter((product) => product?.id != null && !productIdsInCart.has(String(product.id))),
    [catalog?.products, productIdsInCart],
  );
  const recommendations = useMemo(() => {
    const eligible = recommendationFilter === 'offers'
      ? recommendationPool.filter(hasProductDiscount)
      : [...recommendationPool];
    if (recommendationFilter === 'trending') {
      eligible.sort((first, second) => (Number(second.rating) || 0) - (Number(first.rating) || 0));
    }
    return eligible.slice(0, 8);
  }, [recommendationFilter, recommendationPool]);
  const recommendationFilterIsEmpty = recommendationFilter === 'offers'
    && recommendationPool.length > 0
    && recommendations.length === 0;
  const cartItemRows = useMemo(() => {
    let previousShopKey = '';
    return visibleItems.map((item) => {
      const product = item.p;
      const shopName = product.shop?.name || product.shopName || product.sellerName || 'Boutique TEKO';
      const shopKey = String(product.shop?.id || product.shopId || product.seller || shopName);
      const showShopHeading = shopKey !== previousShopKey;
      previousShopKey = shopKey;
      return { item, shopName, shopId: product.shop?.id || product.shopId, showShopHeading };
    });
  }, [visibleItems]);
  const hasSellerTerms = selectedItems.some(({ p }) => p.productType !== 'digital' && (
    p.deliveryTime
    || p.deliveryInstructions
    || p.deliveryAreas?.length
    || p.shop?.deliveryAreas?.length
    || p.shop?.deliveryRates?.length
  ));
  const confirmRemove = (product, variantKey = '', variant = null) => confirmAction({
    title: 'Retirer cet article ?',
    message: [product.name, variant?.label].filter(Boolean).join(' · '),
    confirmLabel: 'Retirer',
    icon: 'cart-outline',
    onConfirm: async () => {
      const removed = await remove(product.id, variantKey);
      if (removed) {
        const lineKey = cartLineKey(product.id, variantKey);
        setUnselectedLineKeys((current) => {
          const next = new Set(current);
          next.delete(lineKey);
          return next;
        });
      }
    },
  });
  const QuantityButton = ({ icon, onPress, label, testID }) => (
    <Pressable
      style={s.quantityButton}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={5}
    >
      <Ionicons name={icon} size={16} color={colors.forest} />
    </Pressable>
  );

  return (
    <SafeAreaView edges={['top']} style={s.root}>
      <View style={s.header}>
        <View style={s.headerTop}>
          <View style={s.headerTitleGroup}>
            {!!items.length && (
              <Pressable
                style={s.selectAllControl}
                onPress={toggleAllCartLines}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: allSelected }}
                accessibilityLabel={allSelected ? 'Désélectionner tous les articles' : 'Tout sélectionner'}
                testID="cart-select-all"
              >
                <View style={[s.selectAllIcon, allSelected && s.selectAllIconSelected]}>
                  {allSelected && <Ionicons name="checkmark" size={13} color={colors.white} />}
                </View>
                <Text style={s.selectAllText}>Tout</Text>
              </Pressable>
            )}
            {!!items.length && <Text style={s.headerDivider}>|</Text>}
            <Text style={s.title}>Panier{count > 0 ? ` (${count})` : ''}</Text>
          </View>
          <Pressable
            style={s.addressRow}
            onPress={() => navigation.navigate('DeliveryAddresses')}
            accessibilityRole="button"
            accessibilityLabel="Gérer mes adresses de livraison"
            testID="cart-delivery-addresses"
          >
            <Ionicons name="location-outline" size={15} color={colors.muted} />
            <Text style={s.addressText}>Livrer à Togo</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.muted} />
          </Pressable>
        </View>
        {!!items.length && (
          <View style={s.cartFilterTabs}>
            <Pressable
              style={[s.cartFilterTab, !showSelectedOnly && s.cartFilterTabSelected]}
              onPress={() => setShowSelectedOnly(false)}
              accessibilityRole="button"
              accessibilityState={{ selected: !showSelectedOnly }}
              testID="cart-filter-all"
            >
              <Text style={[s.cartFilterText, !showSelectedOnly && s.cartFilterTextSelected]}>Tout</Text>
            </Pressable>
            <Pressable
              style={[s.cartFilterTab, showSelectedOnly && s.cartFilterTabSelected]}
              onPress={() => setShowSelectedOnly(true)}
              accessibilityRole="button"
              accessibilityState={{ selected: showSelectedOnly }}
              testID="cart-filter-selected"
            >
              <Ionicons name="cart-outline" size={14} color={showSelectedOnly ? colors.white : colors.forest} />
              <Text style={[s.cartFilterText, showSelectedOnly && s.cartFilterTextSelected]}>
                Articles sélectionnés
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      <ScrollView
        style={s.scroller}
        contentContainerStyle={[
          s.content,
          items.length === 0 && !recommendations.length && s.emptyContent,
          { paddingBottom: contentBottomPadding },
        ]}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        {items.length === 0 ? (
          <View style={s.emptyState}>
            <View style={s.emptyArt}>
              <Ionicons name="cart-outline" size={58} color={colors.muted} />
            </View>
            <Text style={s.emptyTitle}>Votre panier est vide</Text>
            <Text style={s.emptyText}>Chaque article pour chaque besoin</Text>
            <Pressable
              style={s.discoverButton}
              onPress={() => navigation.navigate('Category', {})}
              accessibilityRole="button"
              accessibilityLabel="Découvrir les catégories de produits"
              testID="cart-discover-categories"
            >
              <Text style={s.discoverText}>Achetez par catégorie</Text>
              <Ionicons name="arrow-forward" size={17} color={colors.green} />
            </Pressable>
          </View>
        ) : visibleItems.length === 0 ? (
          <View style={s.noSelectedItems}>
            <Ionicons name="checkmark-circle-outline" size={34} color={colors.muted} />
            <Text style={s.noSelectedTitle}>Aucun article sélectionné</Text>
            <Text style={s.noSelectedText}>Cochez un article pour l’ajouter à votre paiement.</Text>
          </View>
        ) : (
          <>
            <View style={s.itemList}>
              {cartItemRows.map(({ item, shopName, shopId, showShopHeading }) => {
                const { p, q, variantKey = '', variant } = item;
                const unitPrice = effectiveUnitPrice(p);
                const lineKey = cartItemLineKey(item);
                const selected = !unselectedLineKeys.has(lineKey);
                const ShopHeading = shopId ? Pressable : View;
                return (
                  <React.Fragment key={lineKey}>
                    {showShopHeading && (
                      <ShopHeading
                        style={s.shopHeading}
                        {...(shopId ? {
                          onPress: () => navigation.navigate('SellerProfile', { id: shopId }),
                          accessibilityRole: 'button',
                          accessibilityLabel: `Ouvrir la boutique ${shopName}`,
                        } : {})}
                      >
                        <Ionicons name="storefront-outline" size={17} color={colors.forest} />
                        <Text style={s.shopName} numberOfLines={1}>{shopName}</Text>
                        {!!shopId && <Ionicons name="chevron-forward" size={16} color={colors.muted} />}
                      </ShopHeading>
                    )}
                    <View style={s.itemCard}>
                      <Pressable
                        style={s.itemSelectButton}
                        onPress={() => toggleCartLine(lineKey)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        accessibilityLabel={selected ? `Désélectionner ${p.name}` : `Sélectionner ${p.name}`}
                        testID={`cart-select-${lineKey}`}
                      >
                        <Ionicons
                          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                          size={23}
                          color={selected ? colors.forest : colors.muted}
                        />
                      </Pressable>
                      <Img
                        uri={p.image || p.gallery?.[0] || p.images?.[0]}
                        icon={p.icon}
                        n={parseInt(p.id, 10) || 1}
                        size={23}
                        style={s.productImage}
                      />
                      <View style={s.itemDetails}>
                        <View style={s.itemHeading}>
                          <View style={s.productCopy}>
                            <Text style={s.productName} numberOfLines={2}>{p.name}</Text>
                            {!!variant?.label && <Text style={s.variant}>{variant.label}</Text>}
                            {p.productType === 'digital' && <Text style={s.digitalTag}>Produit numérique</Text>}
                             <Text style={s.unitPrice}>{fcfa(unitPrice)} <Text style={s.perUnit}>/ unité</Text></Text>
                          </View>
                          <Pressable
                            style={s.removeButton}
                            onPress={() => confirmRemove(p, variantKey, variant)}
                            accessibilityRole="button"
                            accessibilityLabel={`Retirer ${p.name} du panier`}
                            testID={`cart-remove-${cartLineKey(p.id, variantKey)}`}
                            hitSlop={6}
                          >
                            <Ionicons name="trash-outline" size={17} color={colors.muted} />
                          </Pressable>
                        </View>
                        <View style={s.itemBottom}>
                          <View style={s.stepper}>
                            <QuantityButton
                              icon="remove"
                              onPress={() => q === 1 ? confirmRemove(p, variantKey, variant) : setQty(p.id, -1, variantKey)}
                              label={`Diminuer la quantité de ${p.name}${variant?.label ? `, ${variant.label}` : ''}`}
                              testID={`cart-qty-minus-${cartLineKey(p.id, variantKey)}`}
                            />
                            <Text style={s.quantity}>{q}</Text>
                            <QuantityButton
                              icon="add"
                              onPress={() => setQty(p.id, 1, variantKey)}
                              label={`Augmenter la quantité de ${p.name}${variant?.label ? `, ${variant.label}` : ''}`}
                              testID={`cart-qty-plus-${cartLineKey(p.id, variantKey)}`}
                            />
                          </View>
                           <Text style={s.lineTotal}>{fcfa(unitPrice * q)}</Text>
                        </View>
                      </View>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          </>
        )}

        {!!recommendations.length && (
          <View style={[s.recommendationSection, items.length === 0 && s.emptyRecommendations]}>
            <View style={s.recommendationHeading}>
              <View style={s.headingDash} />
              <View style={s.recommendationTitleBlock}>
              <Text style={s.recommendationEyebrow}>À DÉCOUVRIR</Text>
              <Text style={s.recommendationTitle}>Vous pourriez le remplir avec</Text>
              </View>
              <View style={s.headingDash} />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.recommendationFilters}
            >
              {recommendationFilters.map((filter) => {
                const selected = recommendationFilter === filter.id;
                return (
                  <Pressable
                    key={filter.id}
                    style={[s.recommendationFilter, selected && s.recommendationFilterSelected]}
                    onPress={() => setRecommendationFilter(filter.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Recommandations : ${filter.label}`}
                    testID={`cart-recommendations-${filter.id}`}
                  >
                    {!!filter.icon && (
                      <Ionicons name={filter.icon} size={14} color={selected ? colors.white : colors.forest} />
                    )}
                    <Text style={[s.recommendationFilterText, selected && s.recommendationFilterTextSelected]}>
                      {filter.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {recommendations.length > 0 ? (
              <View style={s.recommendationGrid}>
                {recommendations.map((product) => (
                  <PCard key={String(product.id)} p={product} w="48%" />
                ))}
              </View>
            ) : recommendationFilterIsEmpty ? (
              <Text style={s.noRecommendations}>Aucune offre disponible pour le moment.</Text>
            ) : null}
          </View>
        )}
      </ScrollView>

      {items.length > 0 && (
        <View
          style={[
            s.footer,
            isTabScreen && { marginBottom: tabBarClearance },
            { paddingBottom: isTabScreen ? 8 : Math.max(10, insets.bottom + 8) },
          ]}
        >
          <View style={s.totalRow}>
            <View style={s.totalCopy}>
              <Text style={s.total}>{fcfa(selectedTotal)}</Text>
              {hasSellerTerms && <Text style={s.deliveryNote}>Livraison précisée par la boutique à l’étape suivante</Text>}
            </View>
            <Pressable
              style={[s.checkoutButton, selectedCount === 0 && s.checkoutButtonDisabled]}
              onPress={() => navigation.navigate('Checkout', {
                selectedCartLineKeys: selectedLineKeys,
                ...(productPromoCode ? { promoCode: productPromoCode, openPromo: true } : {}),
                ...(negotiationOffer ? { negotiationOffer } : {}),
              })}
              disabled={selectedCount === 0}
              accessibilityRole="button"
              accessibilityState={{ disabled: selectedCount === 0 }}
              accessibilityLabel={selectedCount > 0 ? `Payer ${selectedCount} article${selectedCount === 1 ? '' : 's'} sélectionné${selectedCount === 1 ? '' : 's'}` : 'Sélectionnez au moins un article'}
              testID="cart-checkout"
            >
              <Text style={s.checkoutText} numberOfLines={1}>PAYER ({selectedCount})</Text>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: 16, paddingTop: 9, paddingBottom: 10, backgroundColor: colors.white, borderBottomWidth: 1, borderColor: colors.line },
  headerTop: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  headerTitleGroup: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  selectAllControl: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  selectAllIcon: { width: 23, height: 23, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: colors.muted },
  selectAllIconSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  selectAllText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  headerDivider: { color: colors.line, fontSize: 15 },
  title: { color: colors.forest, fontSize: 21, lineHeight: 27, fontWeight: '900' },
  addressRow: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addressText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  cartFilterTabs: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cartFilterTab: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 5, backgroundColor: colors.surface },
  cartFilterTabSelected: { backgroundColor: colors.forest },
  cartFilterText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  cartFilterTextSelected: { color: colors.white },
  scroller: { flex: 1 },
  content: { paddingBottom: 14 },
  emptyContent: { flexGrow: 1, justifyContent: 'center' },
  emptyState: { alignItems: 'center', paddingHorizontal: 27, paddingTop: 15, paddingBottom: 25 },
  emptyArt: { width: 96, height: 74, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { color: colors.forest, fontSize: 20, lineHeight: 27, fontWeight: '900', textAlign: 'center' },
  emptyText: { maxWidth: 285, color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 5, marginBottom: 18 },
  discoverButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 19, borderRadius: 15, backgroundColor: colors.forest },
  discoverText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  noSelectedItems: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 40, paddingBottom: 32 },
  noSelectedTitle: { color: colors.forest, fontSize: 16, fontWeight: '800', marginTop: 9 },
  noSelectedText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 4 },
  itemList: { gap: 5, paddingHorizontal: 12 },
  shopHeading: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, paddingTop: 7 },
  shopName: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '800' },
  itemCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  itemSelectButton: { width: 25, height: 35, alignItems: 'center', justifyContent: 'center' },
  productImage: { width: 92, height: 96, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface },
  itemDetails: { flex: 1, minWidth: 0, gap: 12 },
  itemHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  productCopy: { flex: 1, minWidth: 0, gap: 3 },
  productName: { color: colors.forest, fontSize: 13, lineHeight: 17, fontWeight: '800' },
  variant: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  digitalTag: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  unitPrice: { color: colors.forest, fontSize: 13, fontWeight: '900', marginTop: 2 },
  perUnit: { color: colors.muted, fontSize: 10, fontWeight: '500' },
  removeButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.surface },
  itemBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 3, borderRadius: 15, backgroundColor: colors.surface },
  quantityButton: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.white },
  quantity: { minWidth: 17, textAlign: 'center', color: colors.forest, fontSize: 12, fontWeight: '900' },
  lineTotal: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  recommendationSection: { marginTop: 20, paddingTop: 16, paddingBottom: 5, backgroundColor: colors.surface },
  emptyRecommendations: { marginTop: 0 },
  recommendationHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16, marginBottom: 12 },
  headingDash: { width: 18, height: 2, borderRadius: 2, backgroundColor: colors.green },
  recommendationTitleBlock: { alignItems: 'center', gap: 2 },
  recommendationEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1.3 },
  recommendationTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  recommendationFilters: { flexDirection: 'row', gap: 7, paddingHorizontal: 10, marginBottom: 10 },
  recommendationFilter: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  recommendationFilterSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  recommendationFilterText: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  recommendationFilterTextSelected: { color: colors.white },
  recommendationGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 8 },
  noRecommendations: { paddingHorizontal: 16, paddingVertical: 18, color: colors.muted, fontSize: 12, textAlign: 'center' },
  footer: { paddingHorizontal: 12, paddingTop: 8, backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.line },
  totalRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  totalCopy: { flex: 1, minWidth: 0 },
  deliveryNote: { maxWidth: 235, color: colors.muted, fontSize: 9, lineHeight: 13, marginTop: 2 },
  total: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  checkoutButton: { flex: 1, minHeight: 49, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.forest },
  checkoutButtonDisabled: { opacity: 0.45 },
  checkoutText: { flexShrink: 1, color: colors.white, fontSize: 13, fontWeight: '900', textAlign: 'center' },
});
