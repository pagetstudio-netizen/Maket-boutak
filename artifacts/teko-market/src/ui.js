import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Image, Modal, ScrollView, StyleSheet } from 'react-native';
import { Pressable } from './TekoPressable';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, accent } from './theme';
import { fcfa } from './demo';
import { useCart } from './cart';
import { openActionFeedback } from './actionFeedback';
import { hasProductDiscount, productDiscountLabel } from './productPricing';
import { getProductDeliveryDisplayInfo } from './sellerShopSetup.mjs';
import { boundedProductImageAspectRatio, getProductImageAspectRatio } from './productImageLayout.mjs';

const tints = ['#19352B', '#294B3D', '#385C4C'];
const emptyStateArt = {
  default: require('../assets/empty-states/default.png'),
  lost: require('../assets/empty-states/lost.png'),
};

export function EmptyStateIllustration({ variant = 'default', width = 180, height = 135, style }) {
  return (
    <Image
      source={emptyStateArt[variant] || emptyStateArt.default}
      style={[{ width, height }, style]}
      resizeMode="contain"
      accessibilityLabel="Illustration d’état vide"
    />
  );
}

export function ImagePreviewModal({ visible, uri, title, onClose, fallbackIcon = 'image-outline', fallbackColor = colors.forest }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri, visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={u.previewOverlay} accessibilityViewIsModal>
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer l’aperçu de l’image"
        />
        {uri && !failed ? (
          <Image
            source={typeof uri === 'string' ? { uri } : uri}
            style={u.previewImage}
            resizeMode="contain"
            onError={() => setFailed(true)}
            accessibilityLabel={title || 'Image agrandie'}
          />
        ) : (
          <View style={[u.previewFallback, { backgroundColor: fallbackColor }]}>
            <Ionicons name={fallbackIcon} size={68} color={colors.white} />
          </View>
        )}
        {!!title && <Text numberOfLines={2} style={u.previewCaption}>{title}</Text>}
        <Pressable
          onPress={onClose}
          style={u.previewClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
          hitSlop={10}
        >
          <Ionicons name="close" size={20} color={colors.white} />
        </Pressable>
      </View>
    </Modal>
  );
}

// Images can opt out of the lightbox so their parent press action handles the tap.
export function Img({ uri, icon = 'image-outline', style, size = 44, n = 0, preview = true, previewTitle, resizeMode = 'cover', onImageLoad }) {
  const [bad, setBad] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  useEffect(() => setBad(false), [uri]);
  if (!preview) {
    if (uri && !bad) return <Image source={typeof uri === 'string' ? { uri } : uri} style={style} resizeMode={resizeMode} onLoad={onImageLoad} onError={() => setBad(true)} />;
    return <View style={[style, { backgroundColor: tints[n % 3], alignItems: 'center', justifyContent: 'center' }]}><Ionicons name={icon} size={size} color={colors.green} /></View>;
  }
  const content = uri && !bad
    ? <Image source={typeof uri === 'string' ? { uri } : uri} style={StyleSheet.absoluteFillObject} resizeMode={resizeMode} onLoad={onImageLoad} onError={() => setBad(true)} />
    : <View style={[StyleSheet.absoluteFillObject, { backgroundColor: tints[n % 3], alignItems: 'center', justifyContent: 'center' }]}><Ionicons name={icon} size={size} color={colors.green} /></View>;
  return (
    <>
      <Pressable
        style={[style, { overflow: 'hidden' }]}
        onPress={(event) => {
          event.stopPropagation();
          setPreviewOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Agrandir l’image${previewTitle ? ` de ${previewTitle}` : ''}`}
      >
        {content}
      </Pressable>
      {previewOpen && (
        <ImagePreviewModal
          visible
          uri={bad ? null : uri}
          title={previewTitle}
          fallbackIcon={icon}
          fallbackColor={tints[n % 3]}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </>
  );
}
const buttonTones = {
  blue: { solid: '#477A86', solidText: colors.white, light: '#E2EEF0', lightText: '#315F69' },
  orange: { solid: '#B9622C', solidText: colors.white, light: '#FBE8D9', lightText: '#965020' },
  red: { solid: '#B8434A', solidText: colors.white, light: '#FCE8E9', lightText: '#9F3339' },
  violet: { solid: '#716194', solidText: colors.white, light: '#EEE9F5', lightText: '#5D4D7B' },
};

export const Btn = ({ t, onPress, light, icon, style, tone, vertical = false, numberOfLines, textStyle, disabled = false, accessibilityLabel, testID }) => {
  const palette = buttonTones[tone];
  const foreground = palette ? (light ? palette.lightText : palette.solidText) : light ? colors.black : colors.green;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || t}
      accessibilityState={{ disabled }}
      testID={testID}
      style={[
        u.btn,
        light && u.light,
        palette && { backgroundColor: light ? palette.light : palette.solid },
        vertical && u.btnVertical,
        disabled && { opacity: 0.55 },
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={vertical ? 15 : 18} color={foreground} />}
      <Text numberOfLines={numberOfLines} style={[u.btnT, vertical && u.btnTextVertical, { color: foreground }, textStyle]}>{t}</Text>
    </Pressable>
  );
};
export function confirmAction({
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  onConfirm,
  icon = 'alert-circle-outline',
}) {
  openActionFeedback({
    kind: 'confirm',
    title,
    message,
    confirmLabel,
    cancelLabel,
    onConfirm,
    icon,
    tone: 'warning',
    danger: true,
  });
}
export const Rating = ({ r }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
    <Ionicons name="star" size={13} color="#F5B301" /><Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', minWidth: 30 }}>{r.toFixed(1).replace('.', ',')}</Text>
  </View>
);
export const CertBadge = ({ large = false }) => (
  <View style={[u.cert, large && u.certLarge]}>
    <MaterialIcons name="verified" size={large ? 24 : 19} color="#2563EB" />
    <Text style={[u.certText, large && u.certTextLarge]}>Boutique certifiée</Text>
  </View>
);
export function Row({ icon, t, onPress, right }) {
  return (
    <Pressable onPress={onPress} style={u.row}>
      <Ionicons name={icon} size={22} color={colors.black} /><Text style={{ flex: 1, fontSize: 15 }}>{t}</Text>
      {right || <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}
export function SelectField({
  label,
  value,
  options = [],
  onChange,
  multiple = false,
  searchable = false,
  placeholder = 'Choisir une option',
  disabled = false,
}) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState([]);
  const [query, setQuery] = useState('');
  const normalizedOptions = options.map((option) => (
    typeof option === 'string' ? { value: option, label: option } : option
  ));
  const selectedValues = multiple ? (Array.isArray(value) ? value : []) : [value];
  const selectedOptions = normalizedOptions.filter((option) => selectedValues.includes(option.value));
  const displayValue = multiple && selectedOptions.length > 2
    ? `${selectedOptions.length} éléments sélectionnés`
    : selectedOptions.map((option) => option.label).join(', ');
  const visibleOptions = normalizedOptions.filter((option) => (
    !searchable || `${option.label} ${option.description || ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  ));
  const open = () => {
    setDraft(Array.isArray(value) ? value : value == null ? [] : [value]);
    setQuery('');
    setVisible(true);
  };
  const choose = (option) => {
    if (option.disabled) return;
    if (multiple) {
      setDraft((current) => current.includes(option.value)
        ? current.filter((item) => item !== option.value)
        : [...current, option.value]);
      return;
    }
    onChange?.(option.value);
    setVisible(false);
  };
  const close = () => setVisible(false);
  const apply = () => {
    onChange?.(draft);
    setVisible(false);
  };

  return (
    <>
      {!!label && <Text style={selectStyles.label}>{label}</Text>}
      <Pressable
        style={[selectStyles.trigger, disabled && selectStyles.triggerDisabled]}
        onPress={open}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        accessibilityState={{ disabled, expanded: visible }}
      >
        <Text numberOfLines={2} style={[selectStyles.triggerText, !displayValue && selectStyles.placeholder]}>
          {displayValue || placeholder}
        </Text>
        <Ionicons name={disabled ? 'checkmark-circle' : 'chevron-down'} size={20} color={colors.muted} />
      </Pressable>
      {visible && (
        <Modal
          visible
          transparent
          animationType="slide"
          statusBarTranslucent
          onRequestClose={close}
        >
          <View style={selectStyles.backdrop}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={close} accessibilityLabel="Fermer la sélection" />
            <View style={[selectStyles.sheet, { paddingBottom: Math.max(22, insets.bottom + 16) }]}>
              <View style={selectStyles.handle} />
              <View style={selectStyles.heading}>
                <View style={selectStyles.headingCopy}>
                  <Text style={selectStyles.sheetTitle}>{label || 'Choisir une option'}</Text>
                  {multiple && <Text style={selectStyles.sheetSubtitle}>Sélectionnez une ou plusieurs options.</Text>}
                </View>
                <Pressable onPress={close} style={selectStyles.close} accessibilityRole="button" accessibilityLabel="Fermer">
                  <Ionicons name="close" size={21} color={colors.forest} />
                </Pressable>
              </View>
              {searchable && (
                <View style={selectStyles.search}>
                  <Ionicons name="search-outline" size={18} color={colors.muted} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Rechercher dans la liste"
                    placeholderTextColor={colors.muted}
                    style={selectStyles.searchInput}
                    autoCapitalize="none"
                    accessibilityLabel="Rechercher une option"
                  />
                </View>
              )}
              <ScrollView style={selectStyles.options} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {visibleOptions.map((option) => {
                  const selected = (multiple ? draft : selectedValues).includes(option.value);
                  return (
                    <Pressable
                      key={String(option.value)}
                      style={[selectStyles.option, selected && selectStyles.optionSelected, option.disabled && selectStyles.optionDisabled]}
                      onPress={() => choose(option)}
                      disabled={option.disabled}
                      accessibilityRole={multiple ? 'checkbox' : 'radio'}
                      accessibilityState={{ checked: multiple ? selected : undefined, selected: multiple ? undefined : selected, disabled: Boolean(option.disabled) }}
                    >
                      {!!option.color && <View style={[selectStyles.colorDot, { backgroundColor: option.color }]} />}
                      {!!option.icon && <Ionicons name={option.icon} size={20} color={selected ? colors.forest : colors.muted} />}
                      {!!option.image && <Image source={option.image} style={selectStyles.optionImage} resizeMode="contain" />}
                      <View style={selectStyles.optionCopy}>
                        <Text style={[selectStyles.optionLabel, selected && selectStyles.optionLabelSelected]}>{option.label}</Text>
                        {!!option.description && <Text style={selectStyles.optionDescription}>{option.description}</Text>}
                      </View>
                      <Ionicons
                        name={selected ? (multiple ? 'checkbox' : 'radio-button-on') : (multiple ? 'square-outline' : 'radio-button-off')}
                        size={20}
                        color={selected ? colors.forest : colors.muted}
                      />
                    </Pressable>
                  );
                })}
                {visibleOptions.length === 0 && <Text style={selectStyles.noResults}>Aucune option trouvée.</Text>}
              </ScrollView>
              {multiple && (
                <View style={selectStyles.footer}>
                  <Pressable onPress={close} style={selectStyles.cancelButton} accessibilityRole="button">
                    <Text style={selectStyles.cancelText}>Annuler</Text>
                  </Pressable>
                  <Pressable onPress={apply} style={selectStyles.applyButton} accessibilityRole="button">
                    <Text style={selectStyles.applyText}>Confirmer{draft.length ? ` · ${draft.length}` : ''}</Text>
                    <Ionicons name="checkmark" size={17} color={colors.white} />
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}
export function PCard({ p, w, showShopIdentity = false, showMarketCardSurface = false, shopIdentity }) {
  const nav = useNavigation();
  const { favs, toggleFav, add, sv, catalog } = useCart();
  const f = favs.includes(p.id);
  const image = p.images?.[0] || p.image || p.gallery?.[0];
  const requiresVariant = Array.isArray(p?.variants?.inventory) && p.variants.inventory.length > 0;
  const [loadedImageAspectRatio, setLoadedImageAspectRatio] = useState(() => getProductImageAspectRatio(p));
  useEffect(() => {
    setLoadedImageAspectRatio(getProductImageAspectRatio(p));
  }, [p.id, image]);
  const imageAspectRatio = getProductImageAspectRatio(p) || loadedImageAspectRatio || 1;
  const onProductImageLoad = (event) => {
    const source = event?.nativeEvent?.source;
    const ratio = boundedProductImageAspectRatio(source?.width, source?.height);
    if (ratio) setLoadedImageAspectRatio(ratio);
  };
  const sellerShops = sv?.shops?.length ? sv.shops : sv?.shop ? [sv.shop] : [];
  const productShopId = String(p.shopId || p.shop?.id || (p.seller === 'me' ? '' : p.seller) || '');
  const catalogShop = (catalog.shops || []).find((shop) => String(shop.id) === productShopId);
  const productShop = p.seller === 'me'
    ? sellerShops.find((shop) => String(shop.id) === String(p.shopId || sv.shop?.id))
      || (sellerShops.length === 1 ? sellerShops[0] : null)
    : catalogShop;
  const displayShop = shopIdentity || productShop || p.shop || null;
  const isCertifiedShop = displayShop?.cert === true || p.shop?.cert === true;
  const displayShopName = String(displayShop?.name || p.shopName || p.sellerName || '').trim();
  const productBrand = typeof p.brand === 'string' ? p.brand.trim() : '';
  const marketIdentityName = productBrand;
  const marketIdentityKind = 'Marque';
  const productCategory = (typeof p.cat === 'string' && p.cat.trim())
    || (typeof p.category === 'string' && p.category.trim())
    || '';
  const shopDelivery = p.productType === 'digital' ? { areas: [], rates: [] } : getProductDeliveryDisplayInfo(p, displayShop);
  return (
    <Pressable
      style={[
        u.card,
        showShopIdentity && u.marketCard,
        showMarketCardSurface && u.marketCardSurface,
        w ? { width: w } : { flex: 1 },
      ]}
      onPress={() => nav.navigate('Product', { id: p.id })}
      accessibilityLabel={`Voir ${p.name}`}
    >
      <View style={[u.imageFrame, showShopIdentity && u.marketImageFrame, { aspectRatio: showShopIdentity ? 0.75 : imageAspectRatio }]}>
        <Img
          uri={image}
          icon={p.icon}
          n={parseInt(p.id, 10) || 1}
          style={[u.img, showShopIdentity && u.marketImg]}
          preview={false}
          previewTitle={p.name}
          resizeMode={showShopIdentity ? 'cover' : 'contain'}
          onImageLoad={onProductImageLoad}
        />
        {showShopIdentity && !!marketIdentityName && (
          <View style={u.marketIdentity} accessibilityLabel={`${marketIdentityKind} ${marketIdentityName}`}>
            <Text style={u.marketIdentityKind}>{marketIdentityKind}</Text>
            <Text numberOfLines={1} style={u.marketIdentityText}>{marketIdentityName}</Text>
            {isCertifiedShop && <MaterialIcons name="verified" size={13} color="#2585E8" accessibilityLabel="Boutique certifiée" />}
          </View>
        )}
        {p.sponsored && <View style={u.ad}><Text style={{ fontSize: 10, fontWeight: '800' }}>Sponsorisé</Text></View>}
        {hasProductDiscount(p) && !showShopIdentity && <View style={u.promo}><Text style={u.promoT}>{productDiscountLabel(p)}</Text></View>}
        {!showShopIdentity && (
          <Pressable
            style={u.heart}
            onPress={(event) => {
              event.stopPropagation();
              if (f) confirmAction({ title: 'Retirer des favoris ?', message: p.name, confirmLabel: 'Retirer', icon: 'heart-dislike-outline', onConfirm: () => toggleFav(p.id) });
              else toggleFav(p.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={f ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
            <Ionicons name={f ? 'heart' : 'heart-outline'} size={18} color={f ? '#E11D48' : colors.black} />
          </Pressable>
        )}
      </View>
      <Text numberOfLines={showShopIdentity ? 1 : 2} style={[u.productName, showShopIdentity && u.marketProductName]}>{p.name}</Text>
      {!!displayShopName && (
        <View style={u.productShopRow} accessibilityLabel={`${isCertifiedShop ? 'Boutique certifiée : ' : 'Boutique : '}${displayShopName}`}>
          {isCertifiedShop && <MaterialIcons name="verified" size={13} color={accent.blue} accessibilityLabel="Boutique certifiée" />}
          <Text numberOfLines={1} style={u.productShopName}>{displayShopName}</Text>
        </View>
      )}
      {showShopIdentity && !!productCategory && (
        <View style={u.marketCategoryRow} testID="market-product-category">
          <Ionicons name="pricetag-outline" size={11} color={colors.muted} />
          <Text style={u.marketCategoryLabel}>Catégorie</Text>
          <Text numberOfLines={1} style={u.marketCategoryName}>{productCategory}</Text>
        </View>
      )}
      {!showShopIdentity && p.rating != null && p.rating !== '' && Number.isFinite(Number(p.rating)) && <Rating r={Number(p.rating)} />}
      {showShopIdentity ? (
        null
      ) : !!shopDelivery.areas.length && (
        <View style={u.deliverySummary}>
          <Text numberOfLines={2} style={u.deliverySummaryText}>Zones : {shopDelivery.areas.join(' · ')}</Text>
          {!!shopDelivery.rates.length && (
            <Text numberOfLines={2} style={u.deliverySummaryText}>
              Livraison : {shopDelivery.rates.map(({ area, amount }) => `${area} ${amount === 0 ? 'offerte' : fcfa(amount)}`).join(' · ')}
            </Text>
          )}
        </View>
      )}
      <View style={[u.pr, showShopIdentity && u.marketPriceRow]}>
        <View style={[u.priceCopy, showShopIdentity && u.marketPriceCopy]}>
          <View style={showShopIdentity && u.marketPriceLine}>
            <Text style={[u.priceText, showShopIdentity && u.marketPriceText]}>{fcfa(p.price)}</Text>
            {showShopIdentity && hasProductDiscount(p) && <Text style={u.marketDiscount}>{productDiscountLabel(p)}</Text>}
          </View>
          {hasProductDiscount(p) && !showShopIdentity && <Text style={u.old}>{fcfa(p.oldPrice)}</Text>}
        </View>
        <Pressable
          style={[u.add, showShopIdentity && u.marketAdd]}
          onPress={(event) => {
            event.stopPropagation();
            if (requiresVariant) {
              nav.navigate('Product', { id: p.id });
              return;
            }
            add(p);
          }}
          accessibilityRole="button"
          accessibilityLabel={requiresVariant ? `Choisir une variante pour ${p.name}` : 'Ajouter au panier'}
          testID={`product-card-add-${p.id}`}
          hitSlop={6}
        >
          {showShopIdentity ? (
            <View style={u.marketCartGlyph}>
              <Ionicons name="cart-outline" size={19} color={colors.forest} />
              <View style={u.marketCartPlus}><Ionicons name="add" size={10} color={colors.forest} /></View>
            </View>
          ) : <Ionicons name="add" size={20} color={colors.black} />}
        </Pressable>
      </View>
    </Pressable>
  );
}
const u = StyleSheet.create({
  previewOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, backgroundColor: 'rgba(0,0,0,0.94)' },
  previewImage: { width: '100%', height: '78%' },
  previewFallback: { width: '82%', height: '68%', alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  previewCaption: { maxWidth: '82%', marginTop: 10, color: colors.white, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  previewClose: { position: 'absolute', top: 44, right: 18, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: 'rgba(65,65,65,0.78)' },
  btn: { flexDirection: 'row', gap: 8, height: 52, borderRadius: 16, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, shadowColor: '#19352B', shadowOpacity: 0.15, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  btnVertical: { flexDirection: 'column', gap: 0 },
  btnTextVertical: { fontSize: 11, lineHeight: 13 },
  light: { backgroundColor: colors.green }, btnT: { color: colors.green, fontWeight: '700', fontSize: 15 },
  cert: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  certLarge: { minHeight: 42, gap: 9, paddingHorizontal: 15, paddingVertical: 8, alignSelf: 'center' },
  certText: { color: '#1D4ED8', fontSize: 11, fontWeight: '800' },
  certTextLarge: { fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderBottomWidth: 1, borderColor: colors.line },
  card: { backgroundColor: colors.white, borderRadius: 10, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: colors.line, elevation: 2, shadowColor: '#294B3D', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  marketCard: { padding: 0, borderWidth: 0, borderRadius: 7, marginBottom: 2, overflow: 'hidden', elevation: 0, shadowOpacity: 0 },
  marketCardSurface: { backgroundColor: colors.white, borderWidth: 0.5, borderColor: `${colors.line}80`, borderRadius: 8, elevation: 0, shadowColor: colors.forest, shadowOpacity: 0.03, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  promo: { position: 'absolute', left: 6, top: 6, backgroundColor: accent.coral, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }, promoT: { color: colors.white, fontSize: 11, fontWeight: '800' },
  ad: { position: 'absolute', left: 6, bottom: 6, backgroundColor: accent.gold, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, zIndex: 2 },
  old: { color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' },
  deliverySummary: { gap: 2, marginTop: 5 },
  deliverySummaryText: { color: colors.muted, fontSize: 9, lineHeight: 13 },
  imageFrame: { width: '100%', aspectRatio: 1, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface },
  marketImageFrame: { borderRadius: 6, backgroundColor: colors.surface },
  img: { width: '100%', height: '100%', borderRadius: 8, overflow: 'hidden' },
  marketImg: { borderRadius: 0 },
  heart: { position: 'absolute', right: 7, top: 7, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  marketIdentity: { position: 'absolute', left: 7, top: 7, maxWidth: '72%', minHeight: 34, justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4, backgroundColor: colors.warmWhite },
  marketIdentityKind: { color: colors.muted, fontSize: 8, lineHeight: 10, fontWeight: '600' },
  marketIdentityText: { flexShrink: 1, color: colors.forest, fontSize: 10, lineHeight: 12, fontWeight: '800' },
  productName: { fontWeight: '700', marginTop: 8 },
  marketProductName: { marginTop: 7, paddingHorizontal: 7, color: colors.forest, fontSize: 12, lineHeight: 16, fontWeight: '700' },
  productShopRow: { minHeight: 14, marginTop: 2, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', gap: 3 },
  productShopName: { flexShrink: 1, color: colors.muted, fontSize: 10, lineHeight: 13, fontWeight: '600' },
  marketCategoryRow: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, paddingHorizontal: 7 },
  marketCategoryLabel: { color: colors.muted, fontSize: 9, lineHeight: 13 },
  marketCategoryName: { flex: 1, minWidth: 0, color: colors.forest, fontSize: 9, lineHeight: 13, fontWeight: '700' },
  priceCopy: { minWidth: 0 },
  priceText: { fontWeight: '800', fontSize: 12, color: colors.forest },
  pr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  marketPriceRow: { minHeight: 36, marginTop: 4, paddingHorizontal: 7, paddingBottom: 6 },
  marketPriceCopy: { flex: 1 },
  marketPriceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  marketPriceText: { fontSize: 13, lineHeight: 18, fontWeight: '900', color: accent.coral },
  marketDiscount: { color: accent.coral, fontSize: 10, lineHeight: 13, fontWeight: '700' },
  add: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  marketAdd: { width: 34, height: 32, borderRadius: 5, borderWidth: 1, borderColor: colors.forest, backgroundColor: colors.white },
  marketCartGlyph: { position: 'relative', width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  marketCartPlus: { position: 'absolute', right: -2, top: -2, width: 11, height: 11, alignItems: 'center', justifyContent: 'center', borderRadius: 6, backgroundColor: colors.white },
});
const selectStyles = StyleSheet.create({
  label: { color: colors.forest, fontSize: 12, fontWeight: '800', marginBottom: 6 },
  trigger: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  triggerDisabled: { backgroundColor: colors.surface },
  triggerText: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700' },
  placeholder: { color: colors.muted, fontWeight: '500' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12,20,36,0.52)' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '82%', alignSelf: 'center', paddingHorizontal: 18, paddingTop: 12, paddingBottom: 22, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white },
  handle: { width: 42, height: 4, alignSelf: 'center', marginBottom: 13, borderRadius: 4, backgroundColor: '#D8DCE1' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  headingCopy: { flex: 1, gap: 3 },
  sheetTitle: { color: colors.forest, fontSize: 18, fontWeight: '900' },
  sheetSubtitle: { color: colors.muted, fontSize: 11 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: colors.surface },
  search: { height: 45, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface },
  searchInput: { flex: 1, color: colors.forest, fontSize: 13 },
  options: { flexShrink: 1 },
  option: { minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 11, paddingVertical: 8, marginBottom: 6, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  optionSelected: { borderColor: '#B8DCC3', backgroundColor: '#F0FAF4' },
  optionDisabled: { opacity: 0.5 },
  optionCopy: { flex: 1, gap: 2 },
  optionLabel: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  optionLabelSelected: { fontWeight: '900' },
  optionDescription: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  optionImage: { width: 40, height: 34 },
  colorDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: colors.line },
  noResults: { color: colors.muted, textAlign: 'center', paddingVertical: 28 },
  footer: { flexDirection: 'row', gap: 9, marginTop: 11 },
  cancelButton: { minHeight: 47, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: colors.line },
  cancelText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  applyButton: { minHeight: 47, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 13, backgroundColor: colors.forest },
  applyText: { color: colors.white, fontSize: 13, fontWeight: '900' },
});
