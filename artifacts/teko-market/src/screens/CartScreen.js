import React from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration, Img, Btn, confirmAction } from '../ui';
import { useClientTabScroll } from '../clientTabScroll';
import { cartLineKey } from '../productVariants.mjs';

export default function CartScreen({ navigation }) {
  const { items, setQty, remove, total, count } = useCart();
  const onScroll = useClientTabScroll();
  const insets = useSafeAreaInsets();
  const hasSellerTerms = items.some(({ p }) => p.productType !== 'digital' && (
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
    onConfirm: () => remove(product.id, variantKey),
  });
  const Q = ({ ic, onPress, label }) => <Pressable style={s.q} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}><Ionicons name={ic} size={16} color={colors.black} /></Pressable>;
  return (
    <SafeAreaView edges={['top']} style={s.root}>
      <View style={s.header}>
        <View style={s.headerTop}>
          <View><Text style={s.eyebrow}>VOTRE SÉLECTION</Text><Text style={s.h1}>Mon panier</Text></View>
          <View style={s.count}><Ionicons name="bag-handle-outline" size={16} color={colors.green} /><Text style={s.countText}>{count}</Text></View>
        </View>
        {!!items.length && <Text style={s.subtitle}>{count} article{count > 1 ? 's' : ''} prêt{count > 1 ? 's' : ''} pour la commande</Text>}
      </View>
      {items.length === 0 ? (
        <View style={s.emptyWrap}>
          <EmptyStateIllustration variant="default" width={190} height={142} style={{ marginBottom: 8 }} />
          <Text style={s.emptyTitle}>Votre panier est vide</Text>
          <Text style={s.emptyText}>Parcourez le catalogue et ajoutez vos coups de cœur ici.</Text>
          <Btn t="Découvrir les produits" icon="arrow-forward" onPress={() => navigation.navigate('Category', {})} />
        </View>
      ) : (
        <>
          <FlatList data={items} keyExtractor={(item) => cartLineKey(item.p.id, item.variantKey || item.variant?.key)} contentContainerStyle={s.list} onScroll={onScroll} scrollEventThrottle={16}
            renderItem={({ item }) => {
              const { p, q, variantKey = '', variant } = item;
              return (
              <View style={s.item}>
                <Img uri={p.image || p.gallery?.[0] || p.images?.[0]} icon={p.icon} n={parseInt(p.id, 10) || 1} size={24} style={s.ico} />
                <View style={s.details}>
                  <View style={s.itemTop}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.name} numberOfLines={2}>{p.name}</Text>
                      {!!variant?.label && <Text style={s.variantLabel}>{variant.label}</Text>}
                      {p.productType === 'digital' && <Text style={s.digitalTag}>Produit numérique · téléchargement non connecté</Text>}
                      <Text style={s.unitPrice}>{fcfa(p.price)} / unité</Text>
                    </View>
                    <Pressable style={s.remove} onPress={() => confirmRemove(p, variantKey, variant)} accessibilityRole="button" accessibilityLabel={`Retirer ${p.name} du panier`}>
                      <Ionicons name="trash-outline" size={18} color="#D23B4A" />
                    </Pressable>
                  </View>
                  <View style={s.itemBottom}>
                    <View style={s.stepper}>
                      <Q ic="remove" onPress={() => q === 1 ? confirmRemove(p, variantKey, variant) : setQty(p.id, -1, variantKey)} label={`Diminuer la quantité de ${p.name}${variant?.label ? `, ${variant.label}` : ''}`} />
                      <Text style={s.quantity}>{q}</Text>
                      <Q ic="add" onPress={() => setQty(p.id, 1, variantKey)} label={`Augmenter la quantité de ${p.name}${variant?.label ? `, ${variant.label}` : ''}`} />
                    </View>
                    <Text style={s.lineTotal}>{fcfa(p.price * q)}</Text>
                  </View>
                </View>
              </View>
            );}} />
          <View style={[s.footer, { paddingBottom: 6 + insets.bottom }]}>
            <View style={s.totalRow}><View><Text style={s.totalLabel}>Sous-total</Text>{hasSellerTerms && <Text style={s.deliveryNote}>Modalités indiquées par la boutique à l’étape suivante</Text>}</View><Text style={s.total}>{fcfa(total)}</Text></View>
            <Btn t="Continuer vers la commande" icon="arrow-forward" numberOfLines={1} textStyle={s.checkoutText} style={s.checkoutButton} onPress={() => navigation.navigate('Checkout')} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 17 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  h1: { fontSize: 28, fontWeight: '900', color: colors.forest, marginTop: 4 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  count: { minWidth: 48, height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.forest, borderRadius: 14, paddingHorizontal: 10 },
  countText: { color: colors.white, fontWeight: '800', fontSize: 14 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  emptyIcon: { width: 82, height: 82, borderRadius: 28, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.black },
  emptyText: { color: colors.muted, marginVertical: 10, textAlign: 'center', lineHeight: 20 },
  list: { paddingHorizontal: 10, paddingBottom: 10, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.white, borderRadius: 15, borderWidth: 1, borderColor: colors.line, padding: 8, shadowColor: '#294B3D', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  ico: { width: 52, height: 52, borderRadius: 10, overflow: 'hidden' },
  details: { flex: 1, minWidth: 0, gap: 5 },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  name: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.black },
  unitPrice: { color: colors.muted, fontSize: 10 },
  digitalTag: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  variantLabel: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  remove: { width: 26, height: 26, borderRadius: 9, backgroundColor: '#FFF0F1', alignItems: 'center', justifyContent: 'center' },
  itemBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 4, paddingVertical: 3 },
  quantity: { minWidth: 14, textAlign: 'center', fontWeight: '800', fontSize: 11, color: colors.black },
  q: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  lineTotal: { fontSize: 11, fontWeight: '900', color: colors.black },
  footer: { backgroundColor: colors.white, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 6, borderTopWidth: 1, borderColor: colors.line, gap: 8 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  deliveryNote: { color: colors.muted, fontSize: 9, marginTop: 2 },
  total: { fontSize: 16, fontWeight: '900', color: colors.black },
  checkoutButton: { height: 42, borderRadius: 16, paddingHorizontal: 10 },
  checkoutText: { fontSize: 12, lineHeight: 15 },
});
