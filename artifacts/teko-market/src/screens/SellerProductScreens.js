import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, Platform, ScrollView, Text, View, StyleSheet, useWindowDimensions } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { colors, accent } from '../theme';
import { categories, fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration, Img, SelectField } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerPageTitle, SellerSectionTitle } from './SellerShared';
import { calculateProductPrice, hasProductDiscount, productDiscountLabel } from '../productPricing';
import { DIGITAL_PRODUCT_FORMATS, DIGITAL_STORE_CATEGORY, formatFileSize, validateDigitalFile } from '../digitalProducts.mjs';
import { getShopProducts } from '../sellerShops.mjs';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { clearImagePickerRequest, saveImagePickerRequest } from '../imagePickerRecovery.mjs';
import { buildProductVariantOptions } from '../productVariants.mjs';
import TekoAiProductDialog from './TekoAiProductDialog';
import { generatedProductFieldPatch, TEKO_AI_GENERATION_MODES, tekoAiProductErrorMessage } from '../tekoAiProductGeneration.mjs';
import { getShopDeliveryDisplayInfo } from '../sellerShopSetup.mjs';

const colorsList = [
  ['Noir', '#111827'], ['Blanc', '#E5E7EB'], ['Rouge', '#EF4444'], ['Bleu', '#3B82F6'],
  ['Vert', '#22C55E'], ['Jaune', '#FFC400'], ['Orange', '#FF8A3D'], ['Rose', '#FF5C8A'],
];
const MIN_IMAGES = 2;
const MAX_IMAGES = 3;
const deliveryOptions = ['À convenir', '24 à 48 h', '2 à 3 jours', '3 à 5 jours', 'Personnalisé'];

export function SellerProducts({ navigation }) {
  const {
    sv,
    deleteProduct,
    publishProduct,
    unpublishProduct,
    hasVerifiedKyc,
    sellerProductPagination,
    loadMoreSellerProducts,
    getSellerProductDetails,
  } = useCart();
  const [loadingMore, setLoadingMore] = useState(false);
  const [openingProductId, setOpeningProductId] = useState('');
  const products = getShopProducts(sv.products, sv.shop?.id, Math.max(sv.shops?.length || 0, 1));
  const shopIsPublic = sv.shop?.status === 'published' && sv.shop.visibility !== 'private';
  const openProduct = async (product, params = {}) => {
    if (openingProductId) return;
    setOpeningProductId(product.id);
    try {
      const details = await getSellerProductDetails(product.id);
      if (details) navigation.push('SellerProductForm', { ...params, productId: product.id, productData: details });
    } finally {
      setOpeningProductId('');
    }
  };
  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      await loadMoreSellerProducts();
    } finally {
      setLoadingMore(false);
    }
  };
  const remove = (product) => confirmAction({
    title: 'Supprimer ce produit ?',
    message: `${product.name} sera retiré de votre liste de produits.`,
    confirmLabel: 'Supprimer',
    icon: 'cube-outline',
    onConfirm: () => deleteProduct(product.id),
  });

  return (
    <SellerPage navigation={navigation} active="more">
      <SellerNotice title={shopIsPublic ? 'Visibilité des produits' : 'Catalogue vendeur'}>
        {shopIsPublic
          ? 'Utilisez le bouton de visibilité de chaque produit pour le rendre public ou privé.'
          : 'Les produits restent privés tant que la boutique n’est pas approuvée et rendue publique.'}
      </SellerNotice>
      {!sv.shop ? (
        <View style={s.empty}>
          <EmptyStateIllustration variant="default" width={180} height={132} />
          <Text style={s.emptyTitle}>Créez d’abord votre boutique</Text>
          <Text style={s.emptyText}>Les produits seront rattachés à cette boutique.</Text>
          <Btn tone="blue" t="Configurer ma boutique" icon="arrow-forward" onPress={() => navigation.navigate('SellerShop')} />
        </View>
      ) : (
        <>
          <Btn
            t="Ajouter un produit"
            icon="add-circle-outline"
            tone="blue"
            onPress={() => navigation.push('SellerProductForm')}
          />
          <SellerSectionTitle>Mes produits</SellerSectionTitle>
          {products.length === 0 ? (
            <View style={s.empty}>
              <EmptyStateIllustration variant="default" width={180} height={132} />
              <Text style={s.emptyTitle}>Aucun produit pour le moment</Text>
              <Text style={s.emptyText}>Ajoutez des photos, un prix, le stock et les caractéristiques du produit.</Text>
            </View>
          ) : products.map((product) => (
            <View key={product.id} style={s.productCard}>
              <Img
                uri={product.images?.[0] || product.image}
                icon={product.icon || 'cube-outline'}
                size={24}
                style={s.thumbnail}
                resizeMode="contain"
              />
              <View style={s.productCopy}>
                <Text style={s.productName} numberOfLines={1}>{product.name}</Text>
                <Text style={s.productMeta} numberOfLines={1}>{product.category || product.cat} · {fcfa(product.price)}</Text>
                {product.productType === 'digital' && <Text style={s.digitalProductMeta} numberOfLines={1}>Numérique · {product.digitalFile?.name || 'Fichier à vérifier'}</Text>}
                {hasProductDiscount(product) && <Text style={s.productDiscountMeta}>{fcfa(product.oldPrice)} · {productDiscountLabel(product)}</Text>}
                <Text style={[s.productMeta, product.status === 'published' && s.productPublished]}>
                  Stock : {product.stock ?? product.qty ?? 0} · {shopIsPublic && product.status === 'published' ? 'Public' : 'Privé'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  if (product.status === 'published') unpublishProduct(product.id);
                  else if (!hasVerifiedKyc) navigation.navigate('SellerKyc');
                  else publishProduct(product.id);
                }}
                style={s.action}
                accessibilityRole="button"
                accessibilityLabel={product.status === 'published' ? `Rendre ${product.name} privé` : `Rendre ${product.name} public`}
              >
                <Ionicons
                  name={product.status === 'published' ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={product.status === 'published' ? '#477A86' : '#B9622C'}
                />
              </Pressable>
              <Pressable
                onPress={() => void openProduct(product, { openPreview: true })}
                style={s.action}
                accessibilityRole="button"
                accessibilityLabel={`Aperçu de ${product.name}`}
              >
                <Ionicons name="eye-outline" size={21} color="#477A86" />
              </Pressable>
              <Pressable
                onPress={() => void openProduct(product)}
                style={s.action}
                accessibilityRole="button"
                accessibilityLabel={`Modifier ${product.name}`}
              >
                <Ionicons name="create-outline" size={21} color="#B9622C" />
              </Pressable>
              <Pressable
                onPress={() => remove(product)}
                style={s.action}
                accessibilityRole="button"
                accessibilityLabel={`Supprimer ${product.name}`}
              >
                <Ionicons name="trash-outline" size={20} color="#B33D43" />
              </Pressable>
            </View>
          ))}
          {sellerProductPagination.hasMore && (
            <Btn
              t={loadingMore ? 'Chargement…' : 'Charger plus de produits'}
              icon={loadingMore ? 'hourglass-outline' : 'chevron-down-outline'}
              tone="blue"
              onPress={loadMore}
            />
          )}
        </>
      )}
    </SellerPage>
  );
}

function ProductFormSection({ icon, title, subtitle, required, children }) {
  const sectionAccent = {
    'camera-outline': { color: '#477A86', background: '#E2EEF0' },
    'document-text-outline': { color: '#716194', background: '#EEE9F5' },
    'cube-outline': { color: '#477A86', background: '#E2EEF0' },
    'cloud-download-outline': { color: '#477A86', background: '#E2EEF0' },
    'pricetag-outline': { color: '#B9622C', background: '#FBE8D9' },
    'navigate-outline': { color: '#477A86', background: '#E2EEF0' },
    'color-palette-outline': { color: '#716194', background: '#EEE9F5' },
    'list-outline': { color: '#B9622C', background: '#FBE8D9' },
    'eye-outline': { color: colors.forest, background: colors.softGreen },
    'storefront-outline': { color: '#B9622C', background: '#FBE8D9' },
  }[icon] || { color: colors.forest, background: colors.softGreen };
  return (
    <View style={s.formSection}>
      <View style={s.formSectionHeader}>
        <View style={[s.formSectionIcon, { backgroundColor: sectionAccent.background }]}>
          <Ionicons name={icon} size={21} color={sectionAccent.color} />
        </View>
        <View style={s.formSectionHeading}>
          <Text style={s.formSectionTitle}>{title}</Text>
          {!!subtitle && <Text style={s.formSectionSubtitle}>{subtitle}</Text>}
        </View>
        {!!required && (
          <View style={s.requiredBadge}>
            <Text style={s.requiredBadgeText}>{required}</Text>
          </View>
        )}
      </View>
      {children}
    </View>
  );
}

export function SellerProductForm({ navigation, route }) {
  const { sv, hasVerifiedKyc, addProduct, updateProduct, publishProduct, uploadSellerProductImage, generateSellerProductContent } = useCart();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const productId = route?.params?.productId;
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, Math.max(sv.shops?.length || 0, 1));
  const existing = shopProducts.find((item) => item.id === productId) || route?.params?.productData;
  const selectedShopCategories = Array.isArray(sv.shop?.categories) && sv.shop.categories.length
    ? sv.shop.categories
    : sv.shop?.category ? [sv.shop.category] : [];
  const hasExplicitStoreCategories = selectedShopCategories.length > 0;
  const productCategoryOptions = categories.filter((item) => (
    item.name !== DIGITAL_STORE_CATEGORY
    && (!hasExplicitStoreCategories
      || selectedShopCategories.includes(item.name)
      || item.name === existing?.category
      || item.name === existing?.cat)
  ));
  const existingDigitalAsset = existing?.digitalFile?.assetId
    ? (sv.digitalAssets || []).find((asset) => asset.id === existing.digitalFile.assetId)
    : null;
  const shopAllowsDigital = Boolean(
    sv.shop?.digitalSalesEnabled
    || selectedShopCategories.includes(DIGITAL_STORE_CATEGORY)
    || existing?.productType === 'digital',
  );
  const initialProductType = existing?.productType || (shopAllowsDigital && productCategoryOptions.length === 0 ? 'digital' : 'physical');
  const existingDiscount = hasProductDiscount(existing);
  const existingDiscountType = existing?.promoType === 'fixed' ? 'fixed' : 'percent';
  const existingDiscountValue = existingDiscount
    ? String(existingDiscountType === 'fixed'
      ? existing.promoValue ?? (existing.oldPrice - existing.price)
      : existing.promoValue ?? existing.promo)
    : '';
  const [name, setName] = useState(existing?.name || '');
  const [category, setCategory] = useState(existing?.category || existing?.cat || productCategoryOptions[0]?.name || categories[0].name);
  const [productType, setProductType] = useState(initialProductType);
  const [digitalFormat, setDigitalFormat] = useState(existing?.digitalFormat || 'pdf');
  const [digitalFile, setDigitalFile] = useState(existingDigitalAsset || null);
  const [price, setPrice] = useState(existingDiscount ? String(existing.oldPrice) : existing?.price != null ? String(existing.price) : '');
  const [discountEnabled, setDiscountEnabled] = useState(existingDiscount);
  const [discountType, setDiscountType] = useState(existingDiscountType);
  const [discountValue, setDiscountValue] = useState(existingDiscountValue);
  const [stock, setStock] = useState(existing?.stock != null ? String(existing.stock) : String(existing?.qty ?? 0));
  const [description, setDescription] = useState(existing?.description || existing?.desc || '');
  const initialImages = Array.isArray(existing?.images)
    ? existing.images
    : existing?.gallery?.filter(Boolean) || (existing?.image ? [existing.image] : []);
  const [images, setImages] = useState(initialImages);
  const [imageAssetIds, setImageAssetIds] = useState(() => (
    Array.isArray(existing?.mediaAssetIds) ? existing.mediaAssetIds : initialImages.map(() => null)
  ));
  const [imageDimensions, setImageDimensions] = useState(() => (
    initialImages.map((_, index) => (
      Array.isArray(existing?.imageDimensions) ? existing.imageDimensions[index] || null : null
    ))
  ));
  const imagesRef = useRef(initialImages);
  const [imageMimeTypes, setImageMimeTypes] = useState(() => (
    Array.isArray(existing?.imageMimeTypes) ? existing.imageMimeTypes : initialImages.map(() => 'image/jpeg')
  ));
  const [selectedColors, setSelectedColors] = useState(existing?.variants?.colors || []);
  const [sizes, setSizes] = useState((existing?.variants?.sizes || []).join(', '));
  const [variantStocks, setVariantStocks] = useState(() => Object.fromEntries(
    (Array.isArray(existing?.variants?.inventory) ? existing.variants.inventory : [])
      .map((variant) => [variant.key, String(variant.stock ?? '')]),
  ));
  const [deliveryTime, setDeliveryTime] = useState(existing?.deliveryTime === 'À convenir' || deliveryOptions.includes(existing?.deliveryTime) ? existing.deliveryTime : existing?.deliveryTime ? 'Personnalisé' : '');
  const [customDeliveryTime, setCustomDeliveryTime] = useState(existing?.deliveryTime && !deliveryOptions.includes(existing.deliveryTime) ? existing.deliveryTime : '');
  const [deliveryAreas, setDeliveryAreas] = useState(
    () => Array.isArray(existing?.deliveryAreas) ? existing.deliveryAreas : null,
  );
  const [deliveryInstructions, setDeliveryInstructions] = useState(existing?.deliveryInstructions || '');
  const shopDeliveryInfo = getShopDeliveryDisplayInfo(sv.shop);
  const selectedDeliveryAreas = Array.isArray(deliveryAreas)
    ? shopDeliveryInfo.areas.filter((area) => deliveryAreas.some((selected) => selected.toLocaleLowerCase() === area.toLocaleLowerCase()))
    : shopDeliveryInfo.areas;
  const deliveryAreaOptions = shopDeliveryInfo.areas.map((area) => {
    const rate = shopDeliveryInfo.rates.find((candidate) => candidate.area.toLocaleLowerCase() === area.toLocaleLowerCase());
    return {
      value: area,
      label: area,
      description: rate ? `Tarif boutique : ${fcfa(rate.amount)}` : 'Tarif défini par la boutique',
    };
  });
  const [allowNegotiation, setAllowNegotiation] = useState(Boolean(existing?.allowNegotiation));
  const [attributes, setAttributes] = useState(
    existing?.attributes?.length
      ? existing.attributes.map((item) => ({ name: item.name || item[0] || '', value: item.value || item[1] || '' }))
      : [{ name: '', value: '' }],
  );
  const [imageError, setImageError] = useState('');
  const [digitalFileError, setDigitalFileError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveChoiceVisible, setSaveChoiceVisible] = useState(false);
  const saveChoiceTranslateY = useRef(new Animated.Value(-640)).current;
  const [previewOpen, setPreviewOpen] = useState(false);
  const [aiDialogVisible, setAiDialogVisible] = useState(false);
  const [aiDialogStep, setAiDialogStep] = useState('question');
  const [aiMode, setAiMode] = useState(TEKO_AI_GENERATION_MODES.nameAndDescription);
  const [aiDetails, setAiDetails] = useState({});
  const [aiError, setAiError] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const aiAbortControllerRef = useRef(null);
  useEffect(() => () => aiAbortControllerRef.current?.abort(), []);
  const openSaveChoices = () => {
    saveChoiceTranslateY.setValue(-Math.max(screenHeight, 640));
    setSaveChoiceVisible(true);
  };
  const openTekoAi = (mode) => {
    aiAbortControllerRef.current?.abort();
    aiAbortControllerRef.current = null;
    setAiMode(mode);
    setAiDetails({});
    setAiError('');
    setAiGenerating(false);
    setAiDialogStep('question');
    setAiDialogVisible(true);
  };
  const cancelTekoAi = () => {
    aiAbortControllerRef.current?.abort();
    aiAbortControllerRef.current = null;
    setAiGenerating(false);
    setAiDialogVisible(false);
    setAiDialogStep('question');
  };
  const runTekoAi = async (details, returnStep = 'question') => {
    if (aiAbortControllerRef.current) return;
    if (!sv.shop?.id) {
      setAiDialogStep(returnStep);
      setAiError('Enregistrez ou sélectionnez votre boutique avant de lancer la génération.');
      return;
    }
    if (!images.length) {
      setAiDialogStep(returnStep);
      setAiError('Ajoutez une photo du produit dans la fiche avant de lancer la génération.');
      return;
    }

    const controller = new AbortController();
    aiAbortControllerRef.current = controller;
    setAiGenerating(true);
    setAiError('');
    setAiDialogStep('loading');
    try {
      const resolvedImages = [...images];
      const resolvedAssetIds = [...imageAssetIds];
      for (let index = 0; index < resolvedImages.length; index += 1) {
        const uri = resolvedImages[index];
        if (resolvedAssetIds[index] && /^https?:\/\//i.test(uri)) continue;
        if (/^https?:\/\//i.test(uri)) {
          const imageError = new Error('Photo à réimporter');
          imageError.code = 'TEKO_AI_IMAGE_REIMPORT_REQUIRED';
          throw imageError;
        }
        const uploaded = await uploadSellerProductImage(
          uri,
          sv.shop.id,
          imageMimeTypes[index],
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (!uploaded.ok || !uploaded.asset?.id || !uploaded.asset?.url) {
          const uploadError = new Error('La photo ne peut pas être envoyée.');
          uploadError.code = uploaded.code || 'UPLOAD_FAILED';
          throw uploadError;
        }
        resolvedImages[index] = uploaded.asset.url;
        resolvedAssetIds[index] = uploaded.asset.id;
        imagesRef.current = [...resolvedImages];
        setImages([...resolvedImages]);
        setImageAssetIds([...resolvedAssetIds]);
      }

      const response = await generateSellerProductContent({
        shopId: sv.shop.id,
        mode: aiMode,
        mediaAssetIds: resolvedAssetIds,
        details,
      }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const patch = generatedProductFieldPatch(aiMode, response?.content);
      if (Object.prototype.hasOwnProperty.call(patch, 'name')) setName(patch.name);
      setDescription(patch.description);
      setAiDialogVisible(false);
      setAiDialogStep('question');
    } catch (generationError) {
      if (controller.signal.aborted) return;
      setAiDialogStep(returnStep);
      setAiError(tekoAiProductErrorMessage(generationError));
    } finally {
      if (aiAbortControllerRef.current === controller) {
        aiAbortControllerRef.current = null;
        setAiGenerating(false);
      }
    }
  };
  const applyPickedAssets = useCallback((assets) => {
    const currentImages = imagesRef.current;
    const currentUris = new Set(currentImages);
    const selectedAssets = assets
      .filter((asset) => asset.uri && !currentUris.has(asset.uri))
      .map((asset) => ({
        uri: asset.uri,
        mimeType: String(asset.mimeType || 'image/jpeg').toLowerCase(),
        width: Number(asset.width) || null,
        height: Number(asset.height) || null,
      }));
    const supportedAssets = selectedAssets.filter((asset) => ['image/jpeg', 'image/png', 'image/webp'].includes(asset.mimeType));
    if (supportedAssets.length !== selectedAssets.length) {
      setImageError('Une photo a un format non pris en charge. Choisissez une image JPEG, PNG ou WebP.');
    }
    const uniqueSelected = [...new Map(supportedAssets.map((asset) => [asset.uri, asset])).values()]
      .slice(0, Math.max(0, MAX_IMAGES - currentImages.length));
    const nextImages = [...currentImages, ...uniqueSelected.map((asset) => asset.uri)].slice(0, MAX_IMAGES);
    imagesRef.current = nextImages;
    setImages(nextImages);
    setImageAssetIds((current) => [...current, ...uniqueSelected.map(() => null)].slice(0, MAX_IMAGES));
    setImageMimeTypes((current) => [...current, ...uniqueSelected.map((asset) => asset.mimeType)].slice(0, MAX_IMAGES));
    setImageDimensions((current) => [...current, ...uniqueSelected.map((asset) => (
      asset.width && asset.height ? { width: asset.width, height: asset.height } : null
    ))].slice(0, MAX_IMAGES));
  }, []);
  useEffect(() => {
    if (route?.params?.openPreview) setPreviewOpen(true);
  }, [route?.params?.openPreview]);
  useEffect(() => {
    const recovery = route?.params?.imagePickerRecovery;
    if (!recovery) return;
    if (Array.isArray(recovery.assets)) applyPickedAssets(recovery.assets);
    navigation.setParams({ imagePickerRecovery: undefined });
  }, [applyPickedAssets, navigation, route?.params?.imagePickerRecovery]);

  const pickImages = async () => {
    if (images.length >= MAX_IMAGES) {
      setImageError(`Vous pouvez importer jusqu’à ${MAX_IMAGES} photos.`);
      return;
    }
    setImageError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setImageError('Autorisez l’accès aux photos pour importer des images. Vous pourrez réessayer plus tard.');
        return;
      }
      await saveImagePickerRequest({
        screen: route?.name || 'SellerProductForm',
        params: route?.params || {},
      });
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, MAX_IMAGES - images.length),
        quality: 0.76,
      });
      await clearImagePickerRequest();
      if (!result.canceled) {
        applyPickedAssets(result.assets || []);
      }
    } catch {
      await clearImagePickerRequest();
      setImageError('La galerie photo n’a pas pu être ouverte. Réessayez depuis votre téléphone.');
    }
  };

  const pickCroppedImage = async () => {
    if (images.length >= MAX_IMAGES) {
      setImageError(`Vous pouvez importer jusqu’à ${MAX_IMAGES} photos.`);
      return;
    }
    setImageError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setImageError('Autorisez l’accès aux photos pour recadrer une image.');
        return;
      }
      await saveImagePickerRequest({
        screen: route?.name || 'SellerProductForm',
        params: route?.params || {},
      });
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.76,
      });
      await clearImagePickerRequest();
      if (!result.canceled) applyPickedAssets(result.assets || []);
    } catch {
      await clearImagePickerRequest();
      setImageError('Le recadrage de la photo n’a pas pu être ouvert. Réessayez depuis votre téléphone.');
    }
  };

  const pickDigitalFile = async () => {
    setDigitalFileError('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri || !asset.name) {
        setDigitalFileError('Le fichier sélectionné ne peut pas être lu.');
        return;
      }
      const validationError = validateDigitalFile(asset);
      if (validationError) {
        setDigitalFileError(validationError);
        return;
      }
      let uri = asset.uri;
      if (FileSystem.cacheDirectory && !uri.startsWith('blob:')) {
        const directory = `${FileSystem.cacheDirectory}teko-digital/`;
        await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
        const safeName = asset.name.replace(/[^a-z0-9._-]/gi, '_');
        const destination = `${directory}${Date.now()}-${safeName}`;
        await FileSystem.copyAsync({ from: uri, to: destination });
        uri = destination;
      }
      setDigitalFile({
        id: `digital-${Date.now()}`,
        name: asset.name,
        uri,
        mimeType: asset.mimeType || null,
        size: Number(asset.size) || null,
        localOnly: true,
      });
    } catch {
      setDigitalFileError('Impossible d’importer ce fichier. Réessayez depuis votre appareil.');
    }
  };

  const setAttribute = (index, key, value) => {
    setAttributes((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  };
  const parsedPrice = Number(price);
  const parsedDiscount = Number(discountValue);
  const discountCalculation = discountEnabled
    ? calculateProductPrice(parsedPrice, discountType, parsedDiscount)
    : { valid: true, discountAmount: 0, finalPrice: parsedPrice };
  const discountAmount = discountCalculation.discountAmount;
  const finalPrice = discountCalculation.finalPrice;
  const normalizedSizes = sizes.split(',').map((item) => item.trim()).filter(Boolean);
  const variantOptions = productType === 'physical'
    ? buildProductVariantOptions(selectedColors, normalizedSizes)
    : [];
  const variantCountValid = variantOptions.length <= 100;
  const normalizedVariantInventory = variantOptions.map((variant) => ({
    ...variant,
    stock: Number(variantStocks[variant.key]),
  }));
  const variantStockValid = !variantOptions.length || variantOptions.every((variant) => (
    String(variantStocks[variant.key] ?? '').trim() !== ''
    && Number.isInteger(Number(variantStocks[variant.key]))
    && Number(variantStocks[variant.key]) >= 0
  ));
  const totalVariantStock = normalizedVariantInventory.reduce(
    (total, variant) => total + (Number.isInteger(variant.stock) && variant.stock >= 0 ? variant.stock : 0),
    0,
  );
  const availableStock = variantOptions.length ? totalVariantStock : Number(stock);
  const discountPreviewProduct = {
    price: finalPrice,
    oldPrice: discountEnabled ? parsedPrice : 0,
    promoType: discountEnabled ? discountType : null,
    promoValue: discountEnabled ? parsedDiscount : 0,
    promo: discountEnabled && discountType === 'percent' ? parsedDiscount : 0,
  };
  const parsedStock = Number(stock);
  const normalizedDeliveryTime = deliveryTime === 'Personnalisé' ? customDeliveryTime.trim() : deliveryTime;
  const productCategory = productType === 'digital' ? DIGITAL_STORE_CATEGORY : category;
  const discountValid = !discountEnabled || discountCalculation.valid;
  const ready = name.trim().length >= 2
    && Number.isInteger(parsedPrice) && parsedPrice > 0
    && discountValid
    && variantCountValid
    && (variantOptions.length ? variantStockValid : Number.isInteger(parsedStock) && parsedStock >= 0)
    && description.trim().length >= 5
    && images.length >= MIN_IMAGES
    && images.length <= MAX_IMAGES
    && (productType !== 'digital' || Boolean(digitalFile));
  const canPublishOnCreate = Boolean(
    hasVerifiedKyc
    && sv.shop?.status === 'published'
    && sv.shop.visibility !== 'private',
  );
  const publishBlockMessage = !hasVerifiedKyc
    ? 'Votre identité doit être approuvée avant de publier un produit.'
    : 'Rendez d’abord votre boutique publique pour publier un produit.';

  const save = async (publishAfterSave = false) => {
    if (!sv.shop) {
      setError('Enregistrez d’abord votre boutique.');
      return;
    }
    if (publishAfterSave && !canPublishOnCreate) {
      setError(publishBlockMessage);
      return;
    }
    if (name.trim().length < 2) return setError('Saisissez un nom de produit (2 caractères minimum).');
    if (!Number.isInteger(parsedPrice) || parsedPrice <= 0) return setError('Saisissez un prix entier supérieur à 0 FCFA.');
    if (discountEnabled && !discountCalculation.valid) return setError(discountCalculation.error);
    if (variantOptions.length && !variantStockValid) return setError('Indiquez un stock entier positif ou nul pour chaque variante.');
    if (!variantCountValid) return setError('Un produit ne peut pas dépasser 100 combinaisons de variantes.');
    if (!variantOptions.length && (!Number.isInteger(parsedStock) || parsedStock < 0)) return setError('Le stock doit être un nombre entier positif ou nul.');
    if (description.trim().length < 5) return setError('Ajoutez une description d’au moins 5 caractères.');
    if (images.length < MIN_IMAGES) return setError(`Importez au moins ${MIN_IMAGES} photos du produit.`);
    if (images.length > MAX_IMAGES) return setError(`Gardez au maximum ${MAX_IMAGES} photos du produit.`);
    if (productType === 'digital' && !shopAllowsDigital) return setError('Ajoutez « Produits digitaux » aux catégories de votre boutique avant de créer ce produit.');
    if (productType === 'physical' && productCategoryOptions.length === 0) return setError('Ajoutez une catégorie de produits physiques aux catégories de votre boutique.');
    if (productType === 'digital' && !digitalFile) return setError('Importez le fichier numérique à remettre après validation du paiement.');
    if (productType === 'digital') return setError('Le stockage sécurisé des fichiers numériques n’est pas encore connecté. Aucun fichier ne sera enregistré.');
    if (productType === 'physical' && deliveryTime === 'Personnalisé' && !customDeliveryTime.trim()) return setError('Indiquez le délai personnalisé ou retirez cette sélection.');
    if (productType === 'physical' && shopDeliveryInfo.areas.length && !selectedDeliveryAreas.length) {
      return setError('Choisissez au moins une zone de livraison configurée pour votre boutique.');
    }
    setError('');

    const normalizedAttributes = attributes
      .map((item) => ({ name: item.name.trim(), value: item.value.trim() }))
      .filter((item) => item.name && item.value);
    if (saving) return;
    setSaving(true);
    const resolvedImages = [...images];
    const resolvedAssetIds = [...imageAssetIds];
    const uploadErrors = {
      MEDIA_FILE_TOO_LARGE: 'Chaque photo doit faire 5 Mo maximum. Choisissez une image plus légère.',
      INVALID_MEDIA_FILE: 'La photo ne correspond pas à son format. Choisissez une image JPEG, PNG ou WebP.',
      UNSUPPORTED_MEDIA_TYPE: 'Choisissez une photo JPEG, PNG ou WebP.',
      UPLOAD_BUSY: 'Plusieurs photos sont en cours de traitement. Attendez quelques secondes puis réessayez.',
      UPLOAD_FILE_NOT_FOUND: 'Une ancienne photo n’est plus disponible sur cet appareil. Supprimez-la puis sélectionnez-la à nouveau.',
    };
    for (let index = 0; index < images.length; index += 1) {
      const uri = images[index];
      if (resolvedAssetIds[index] && /^https?:\/\//i.test(uri)) continue;
      if (/^https?:\/\//i.test(uri)) {
        setSaving(false);
        setError('Une ancienne photo n’est pas encore liée au stockage TEKO. Supprimez-la puis importez-la à nouveau.');
        return;
      }
      const uploaded = await uploadSellerProductImage(uri, sv.shop.id, imageMimeTypes[index]);
      if (!uploaded.ok) {
        setSaving(false);
        setError(uploadErrors[uploaded.code] || 'Une photo n’a pas pu être envoyée. Vérifiez votre connexion puis réessayez.');
        return;
      }
      resolvedImages[index] = uploaded.asset.url;
      resolvedAssetIds[index] = uploaded.asset.id;
      imagesRef.current = [...resolvedImages];
      setImages([...resolvedImages]);
      setImageAssetIds([...resolvedAssetIds]);
    }
    const digitalAssetId = productType === 'digital'
      ? digitalFile?.id || existing?.digitalFile?.assetId || `digital-${Date.now()}`
      : null;
    const next = {
      ...(existing || {}),
      id: existing?.id || `seller-${Date.now()}`,
      name: name.trim(),
      productType,
      digitalFormat: productType === 'digital' ? digitalFormat : null,
      digitalFile: productType === 'digital' && digitalFile ? {
        assetId: digitalAssetId,
        name: digitalFile.name,
        mimeType: digitalFile.mimeType || null,
        size: Number(digitalFile.size) || null,
        localOnly: true,
      } : null,
      digitalAsset: productType === 'digital' && digitalFile
        ? { ...digitalFile, id: digitalAssetId }
        : null,
      category: productCategory,
      cat: productCategory,
      description: description.trim(),
      desc: description.trim(),
      price: finalPrice,
      basePrice: parsedPrice,
      stock: availableStock,
      qty: availableStock,
      seller: 'me',
      rating: existing?.rating || 0,
      icon: categories.find((item) => item.name === productCategory)?.icon || 'cube-outline',
      image: resolvedImages[0],
      images: resolvedImages,
      gallery: resolvedImages,
      mediaAssetIds: resolvedAssetIds,
      imageMimeTypes,
      imageDimensions,
      variants: {
        colors: productType === 'physical' ? selectedColors : [],
        sizes: productType === 'physical' ? normalizedSizes : [],
        inventory: normalizedVariantInventory,
      },
      deliveryTime: productType === 'physical' ? normalizedDeliveryTime : '',
      deliveryAreas: selectedDeliveryAreas,
      deliveryFee: null,
      deliveryInstructions: productType === 'physical' ? deliveryInstructions.trim() : '',
      attributes: normalizedAttributes,
      specs: normalizedAttributes.map((item) => [item.name, item.value]),
      status: 'draft',
      promo: discountEnabled && discountType === 'percent' ? parsedDiscount : 0,
      promoType: discountEnabled ? discountType : null,
      promoValue: discountEnabled ? parsedDiscount : 0,
      discountAmount: discountEnabled ? discountAmount : 0,
      oldPrice: discountEnabled ? parsedPrice : 0,
      allowNegotiation,
    };
    const saved = existing
      ? await updateProduct(existing.id, next)
      : await addProduct(next, { suppressFeedback: publishAfterSave });
    if (saved && publishAfterSave) {
      const published = await publishProduct(saved.id, saved);
      if (!published) {
        setSaving(false);
        goBackOrNavigate(navigation, 'SellerProducts');
        return;
      }
    }
    setSaving(false);
    if (!saved) return;
    goBackOrNavigate(navigation, 'SellerProducts');
  };

  const productFormHeader = (
    <View style={s.formHeader}>
      <BackButton
        onPress={() => goBackOrNavigate(navigation, 'SellerProducts')}
        style={s.formBackButton}
        color={colors.forest}
        size={23}
      />
      <View style={s.formHeaderCopy}>
        <SellerPageTitle>
          <Text style={s.formHeaderTitle}>{existing ? 'Modifier le produit' : 'Ajouter un produit'}</Text>
        </SellerPageTitle>
        <Text style={s.formHeaderSubtitle} numberOfLines={1}>{sv.shop?.name}</Text>
      </View>
      <Pressable
        onPress={() => (existing ? save() : openSaveChoices())}
        disabled={!ready || saving}
        style={[s.headerSaveButton, (!ready || saving) && s.headerSaveButtonDisabled]}
        accessibilityRole="button"
        accessibilityLabel={existing ? 'Enregistrer les modifications' : 'Enregistrer le produit'}
        testID="product-save-options"
      >
        <Text style={[s.headerSaveText, (!ready || saving) && s.headerSaveTextDisabled]}>{saving ? 'Envoi…' : 'Enregistrer'}</Text>
      </Pressable>
    </View>
  );

  if (!sv.shop) {
    return (
      <SellerPage navigation={navigation} active="products" pageBackground={colors.canvas} safeAreaEdges={['top', 'bottom']} showSellerAccountMenu={Boolean(existing)}>
        <View style={s.formContent}>
          <View style={s.formHeader}>
            <BackButton onPress={() => goBackOrNavigate(navigation, 'SellerProducts')} style={s.formBackButton} color={colors.forest} size={23} />
            <SellerPageTitle><Text style={s.formHeaderTitle}>Ajouter un produit</Text></SellerPageTitle>
            <View style={s.headerButtonSpacer} />
          </View>
          <ProductFormSection icon="storefront-outline" title="Boutique requise" subtitle="Créez votre boutique avant d’ajouter un produit.">
            <Pressable style={[s.primaryFormButton, s.primaryFormButtonBlue]} onPress={() => navigation.navigate('SellerShop')} accessibilityRole="button">
              <Ionicons name="storefront-outline" size={19} color={colors.white} />
              <Text style={s.primaryFormButtonText}>Configurer ma boutique</Text>
            </Pressable>
          </ProductFormSection>
        </View>
      </SellerPage>
    );
  }

  return (
    <SellerPage navigation={navigation} active="products" pageBackground={colors.canvas} safeAreaEdges={['top', 'bottom']} header={productFormHeader} showSellerAccountMenu={Boolean(existing)}>
      <View style={s.formContent}>
        {!!error && <Text style={s.errorText} accessibilityRole="alert">{error}</Text>}

        <ProductFormSection
          icon="camera-outline"
          title="Photos"
          subtitle={`${images.length}/${MAX_IMAGES} photos · ${MIN_IMAGES} minimum`}
          required="Obligatoire"
        >
          <View style={[s.photosContent, screenWidth < 315 && s.photosContentStacked]}>
            <Pressable
              onPress={pickImages}
              style={[s.photoDropZone, images.length >= MAX_IMAGES && s.photoDropZoneFull]}
              accessibilityRole="button"
              accessibilityLabel={images.length >= MAX_IMAGES ? 'Maximum de photos atteint' : 'Ajouter une photo'}
            >
              <View style={s.photoPlus}>
                <Ionicons name={images.length >= MAX_IMAGES ? 'checkmark' : 'add'} size={28} color="#B9622C" />
              </View>
              <Text style={s.photoDropTitle}>{images.length >= MAX_IMAGES ? 'Maximum atteint' : 'Ajouter une photo'}</Text>
              <Text style={s.photoDropHelp}>Commencez par votre meilleure photo</Text>
            </Pressable>
            {images.length > 0 && (
              <ScrollView style={s.photosScroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.imageRow}>
                {images.map((uri, index) => (
                  <View key={`${uri}-${index}`} style={s.photoFrame}>
                    <Image source={{ uri }} style={s.photo} resizeMode="contain" accessibilityLabel={`Photo ${index + 1} du produit`} />
                    <Pressable
                      onPress={() => {
                        const nextImages = imagesRef.current.filter((_, itemIndex) => itemIndex !== index);
                        imagesRef.current = nextImages;
                        setImages(nextImages);
                        setImageAssetIds((current) => current.filter((_, itemIndex) => itemIndex !== index));
                        setImageMimeTypes((current) => current.filter((_, itemIndex) => itemIndex !== index));
                        setImageDimensions((current) => current.filter((_, itemIndex) => itemIndex !== index));
                      }}
                      style={s.removePhoto}
                      accessibilityRole="button"
                      accessibilityLabel={`Retirer la photo ${index + 1}`}
                    >
                      <Ionicons name="close" size={15} color={colors.white} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
          {Platform.OS !== 'web' && (
            <Pressable
              onPress={pickCroppedImage}
              disabled={images.length >= MAX_IMAGES}
              style={[s.cropPhotoButton, images.length >= MAX_IMAGES && s.cropPhotoButtonDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Choisir et recadrer une photo en carré"
              testID="product-add-cropped-photo"
            >
              <Ionicons name="crop-outline" size={18} color={colors.forest} />
              <Text style={s.cropPhotoButtonText}>Ajouter une photo recadrée en carré</Text>
            </Pressable>
          )}
          <Text style={s.helper}>Ajoutez au moins deux photos du produit, trois au maximum.</Text>
          {!!imageError && <Text style={s.errorText} accessibilityRole="alert">{imageError}</Text>}
        </ProductFormSection>

        <ProductFormSection icon="document-text-outline" title="Détails" subtitle="Présentez votre article aux acheteurs">
          <SellerField
            label="Titre *"
            placeholder="Que vendez-vous ?"
            value={name}
            onChangeText={(value) => { setName(value); setError(''); }}
            maxLength={70}
            style={s.listingInput}
          />
          <View style={s.fieldHintRow}>
            <Text style={s.helper}>Soyez précis et descriptif</Text>
            <Text style={s.characterCount}>{name.length}/70</Text>
          </View>
          <SellerField
            label="Description *"
            placeholder={productType === 'digital' ? 'Décrivez le contenu, le format et ce que l’acheteur recevra.' : 'Décrivez l’état, les caractéristiques et les détails utiles…'}
            value={description}
            onChangeText={(value) => { setDescription(value); setError(''); }}
            multiline
            maxLength={1200}
            style={s.listingTextarea}
          />
          <View style={s.fieldHintRow}>
            <Text style={s.helper}>Minimum 5 caractères</Text>
            <Text style={s.characterCount}>{description.length}/1200</Text>
          </View>
          <View style={s.aiActions}>
            <Pressable
              onPress={() => openTekoAi(TEKO_AI_GENERATION_MODES.nameAndDescription)}
              style={({ pressed }) => [s.aiAction, pressed && s.aiActionPressed]}
              accessibilityRole="button"
              accessibilityLabel="Générer le nom et la description avec TEKO AI"
              testID="teko-ai-generate-name"
            >
              <Ionicons name="sparkles" size={18} color={colors.forest} />
              <Text style={s.aiActionText}>Générer le nom et la description avec TEKO AI</Text>
            </Pressable>
            <Pressable
              onPress={() => openTekoAi(TEKO_AI_GENERATION_MODES.description)}
              style={({ pressed }) => [s.aiAction, s.aiActionSecondary, pressed && s.aiActionPressed]}
              accessibilityRole="button"
              accessibilityLabel="Générer la description avec TEKO AI"
              testID="teko-ai-generate-description"
            >
              <Ionicons name="sparkles-outline" size={18} color={colors.forest} />
              <Text style={s.aiActionText}>Générer la description avec TEKO AI</Text>
            </Pressable>
          </View>
        </ProductFormSection>

        <ProductFormSection icon="cube-outline" title="Type et catégorie" subtitle="Classez votre produit dans la boutique">
          <Text style={s.helper}>Choisissez si l’article est physique ou à télécharger.</Text>
          <SelectField
            label="Type de produit"
            value={productType}
            options={[
              { value: 'physical', label: 'Produit physique', description: 'Article remis directement à l’acheteur.', icon: 'cube-outline' },
              ...(shopAllowsDigital ? [{ value: 'digital', label: 'Produit numérique', description: 'Fichier à télécharger après un paiement vérifié.', icon: 'cloud-download-outline' }] : []),
            ]}
            onChange={(value) => {
              setProductType(value);
              if (value === 'digital') setCategory(DIGITAL_STORE_CATEGORY);
              else if (category === DIGITAL_STORE_CATEGORY) setCategory(productCategoryOptions[0]?.name || '');
              setError('');
            }}
          />
          {!shopAllowsDigital && (
            <Pressable onPress={() => navigation.navigate('SellerShop')} accessibilityRole="button">
              <Text style={s.inlineLink}>Modifier ma boutique pour activer les produits digitaux</Text>
            </Pressable>
          )}
          {productType === 'digital' ? (
            <SelectField
              label="Catégorie"
              value={DIGITAL_STORE_CATEGORY}
              options={[{ value: DIGITAL_STORE_CATEGORY, label: DIGITAL_STORE_CATEGORY, icon: 'cloud-download-outline' }]}
              disabled
            />
          ) : (
            <SelectField
              label="Catégorie"
              value={category}
              options={productCategoryOptions.map((item) => ({ value: item.name, label: item.name, icon: item.icon }))}
              onChange={setCategory}
              searchable
            />
          )}
        </ProductFormSection>

        {productType === 'digital' && (
          <ProductFormSection icon="cloud-download-outline" title="Contenu numérique" subtitle="Fichier remis après validation du paiement">
            <SelectField
              label="Format du produit numérique"
              value={digitalFormat}
              options={DIGITAL_PRODUCT_FORMATS}
              onChange={setDigitalFormat}
            />
            <Text style={s.helper}>Formats acceptés : PDF, EPUB, ZIP, MP4, MP3, PPTX ou DOCX · 100 Mo maximum.</Text>
            <Pressable style={s.uploadFileButton} onPress={pickDigitalFile} accessibilityRole="button">
              <Ionicons name="document-attach-outline" size={20} color={colors.forest} />
              <Text style={s.uploadFileText}>{digitalFile ? 'Remplacer le fichier' : 'Importer le fichier'}</Text>
              <Ionicons name="chevron-forward" size={17} color={colors.muted} />
            </Pressable>
            {!!digitalFileError && <Text style={s.errorText}>{digitalFileError}</Text>}
            {digitalFile && (
              <View style={s.digitalFileCard}>
                <View style={s.digitalFileIcon}><Ionicons name="document-text-outline" size={21} color={colors.forest} /></View>
                <View style={s.digitalFileCopy}>
                  <Text style={s.digitalFileName} numberOfLines={1}>{digitalFile.name}</Text>
                  <Text style={s.digitalFileSize}>{formatFileSize(digitalFile.size)} · copie locale temporaire</Text>
                </View>
                <Pressable onPress={() => setDigitalFile(null)} accessibilityRole="button" accessibilityLabel="Retirer le fichier numérique">
                  <Ionicons name="close-circle" size={21} color={colors.muted} />
                </Pressable>
              </View>
            )}
            <View style={s.digitalSecurityNote}>
              <Ionicons name="lock-closed-outline" size={17} color={colors.forest} />
              <Text style={s.digitalSecurityText}>Cette copie temporaire n’est pas encore conservée de façon durable ni diffusée aux acheteurs. La remise après achat demandera un paiement vérifié et un stockage privé.</Text>
            </View>
          </ProductFormSection>
        )}

        <ProductFormSection icon="pricetag-outline" title="Prix et stock" subtitle="Définissez le prix et la quantité disponible">
          <View style={[s.twoCols, screenWidth < 380 && s.twoColsStacked]}>
            <View style={{ flex: 1 }}>
              <SellerField
                label="Prix normal (FCFA) *"
                placeholder="Ex. 12000"
                value={price}
                onChangeText={(value) => { setPrice(value.replace(/[^\d]/g, '')); setError(''); }}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              {variantOptions.length ? (
                <View style={s.variantStockSummary}>
                  <Text style={s.variantStockSummaryLabel}>Stock total</Text>
                  <Text style={s.variantStockSummaryValue}>{totalVariantStock} unité{totalVariantStock > 1 ? 's' : ''}</Text>
                </View>
              ) : (
                <SellerField
                  label={productType === 'digital' ? 'Quantité disponible *' : 'Stock *'}
                  placeholder="0"
                  value={stock}
                  onChangeText={(value) => { setStock(value.replace(/[^\d]/g, '')); setError(''); }}
                  keyboardType="number-pad"
                />
              )}
            </View>
          </View>
          <Pressable
            style={[s.discountToggle, discountEnabled && s.discountToggleActive]}
            onPress={() => { setDiscountEnabled((enabled) => !enabled); setError(''); }}
            accessibilityRole="switch"
            accessibilityState={{ checked: discountEnabled }}
          >
            <View style={[s.discountToggleIcon, discountEnabled && s.discountToggleIconActive]}>
              <Ionicons name={discountEnabled ? 'pricetag' : 'pricetag-outline'} size={19} color={discountEnabled ? colors.white : colors.forest} />
            </View>
            <View style={s.discountToggleCopy}>
              <Text style={s.discountToggleTitle}>Ajouter une réduction</Text>
              <Text style={s.discountToggleHelp}>Le prix réduit sera affiché aux clients.</Text>
            </View>
            <Ionicons name={discountEnabled ? 'checkmark-circle' : 'ellipse-outline'} size={23} color={discountEnabled ? colors.forest : colors.muted} />
          </Pressable>
          <Pressable
            onPress={() => { setAllowNegotiation((value) => !value); setError(''); }}
            style={[s.discountToggle, allowNegotiation && s.discountToggleActive, { marginTop: 10 }]}
            accessibilityRole="switch"
            accessibilityState={{ checked: allowNegotiation }}
          >
            <View style={[s.discountToggleIcon, allowNegotiation && s.discountToggleIconActive]}>
              <Ionicons name={allowNegotiation ? 'chatbubbles' : 'chatbubbles-outline'} size={19} color={allowNegotiation ? colors.white : colors.forest} />
            </View>
            <View style={s.discountToggleCopy}>
              <Text style={s.discountToggleTitle}>Autoriser la négociation du prix</Text>
              <Text style={s.discountToggleHelp}>Les clients pourront cliquer sur « Négocier le prix » pour discuter avec vous.</Text>
            </View>
            <Ionicons name={allowNegotiation ? 'checkmark-circle' : 'ellipse-outline'} size={23} color={allowNegotiation ? colors.forest : colors.muted} />
          </Pressable>
          {discountEnabled && (
            <View style={s.discountEditor}>
              <SelectField
                label="Type de réduction"
                value={discountType}
                options={[
                  { value: 'percent', label: 'Pourcentage (%)' },
                  { value: 'fixed', label: 'Montant (FCFA)' },
                ]}
                onChange={(value) => { setDiscountType(value); setError(''); }}
              />
              <SellerField
                label={discountType === 'percent' ? 'Réduction en pourcentage *' : 'Montant de la réduction (FCFA) *'}
                placeholder={discountType === 'percent' ? 'Ex. 15' : 'Ex. 2000'}
                value={discountValue}
                onChangeText={(value) => { setDiscountValue(value.replace(/[^\d]/g, '')); setError(''); }}
                keyboardType="number-pad"
              />
              {discountEnabled && discountAmount > 0 && finalPrice > 0 && (
                <View style={s.discountPreview}>
                  <View style={s.discountPreviewCopy}>
                    <Text style={s.discountPreviewTitle}>Prix après réduction</Text>
                    <Text style={s.discountPreviewMeta}>Prix normal : {fcfa(parsedPrice)}</Text>
                  </View>
                  <View style={s.discountPreviewPrice}>
                    <Text style={s.discountPreviewSavings}>{productDiscountLabel(discountPreviewProduct)}</Text>
                    <Text style={s.discountPreviewFinal}>{fcfa(finalPrice)}</Text>
                  </View>
                </View>
              )}
            </View>
          )}
        </ProductFormSection>

        {productType === 'physical' && (
          <ProductFormSection icon="navigate-outline" title="Livraison et remise" subtitle="Ces informations sont facultatives">
            <Text style={s.helper}>Elles ne seront affichées aux clients que si vous les renseignez.</Text>
            <SelectField
              label="Délai de remise"
              value={deliveryTime}
              options={[
                { value: '', label: 'Ne pas préciser', description: 'Les modalités restent à convenir.' },
                ...deliveryOptions.map((option) => ({ value: option, label: option })),
              ]}
              onChange={setDeliveryTime}
              placeholder="Choisir un délai"
            />
            {deliveryTime === 'Personnalisé' && (
              <SellerField
                label="Délai personnalisé"
                placeholder="Ex. sous 7 jours ouvrés"
                value={customDeliveryTime}
                onChangeText={setCustomDeliveryTime}
                maxLength={70}
              />
            )}
            {deliveryAreaOptions.length ? (
              <>
                <SelectField
                  label="Zones de livraison de ce produit"
                  value={selectedDeliveryAreas}
                  options={deliveryAreaOptions}
                  onChange={(value) => { setDeliveryAreas(value); setError(''); }}
                  multiple
                  placeholder="Choisir les zones configurées"
                />
                <Text style={s.helper}>Les tarifs configurés dans votre boutique s’appliqueront. Aucun frais supplémentaire par article ne sera ajouté.</Text>
              </>
            ) : (
              <View style={{ gap: 8 }}>
                <Text style={s.helper}>Aucune zone n’est configurée pour votre boutique. Les frais de livraison ne peuvent pas encore être calculés.</Text>
                <Pressable onPress={() => navigation.navigate('SellerShop')} accessibilityRole="button">
                  <Text style={s.inlineLink}>Configurer mes zones de livraison</Text>
                </Pressable>
              </View>
            )}
            <SellerField
              label="Consigne de remise"
              placeholder="Zone couverte, point de retrait ou autre précision"
              value={deliveryInstructions}
              onChangeText={setDeliveryInstructions}
              maxLength={240}
              multiline
            />
          </ProductFormSection>
        )}

        {productType === 'physical' && (
          <ProductFormSection icon="color-palette-outline" title="Variantes" subtitle="Ajoutez les options proposées">
            <SelectField
              label="Couleurs disponibles"
              value={selectedColors}
              options={colorsList.map(([label, color]) => ({ value: label, label, color }))}
              onChange={setSelectedColors}
              multiple
              placeholder="Choisir une ou plusieurs couleurs"
            />
            <SellerField
              label="Tailles ou autres variantes"
              placeholder="Ex. S, M, L, XL"
              value={sizes}
              onChangeText={setSizes}
            />
            {!!variantOptions.length && (
              <View style={s.variantStockList}>
                <Text style={s.variantStockHelp}>
                  Définissez le stock disponible pour chaque combinaison. Maximum : 100 variantes.
                  {!variantCountValid ? ` Vous en avez ${variantOptions.length}.` : ''}
                </Text>
                {variantOptions.map((variant) => (
                  <View key={variant.key} style={s.variantStockRow}>
                    <Text style={s.variantStockName}>{variant.label}</Text>
                    <SellerField
                      label="Stock *"
                      placeholder="0"
                      value={String(variantStocks[variant.key] ?? '')}
                      onChangeText={(value) => {
                        setVariantStocks((current) => ({
                          ...current,
                          [variant.key]: value.replace(/[^\d]/g, ''),
                        }));
                        setError('');
                      }}
                      keyboardType="number-pad"
                    />
                  </View>
                ))}
              </View>
            )}
          </ProductFormSection>
        )}

        <ProductFormSection icon="list-outline" title="Caractéristiques" subtitle="Ajoutez les informations utiles">
          {attributes.map((item, index) => (
            <View key={`attribute-${index}`} style={s.attributeRow}>
              <View style={{ flex: 1 }}>
                <SellerField
                  label={index === 0 ? 'Caractéristique' : undefined}
                  placeholder="Ex. Matière"
                  value={item.name}
                  onChangeText={(value) => setAttribute(index, 'name', value)}
                  maxLength={40}
                />
              </View>
              <View style={{ flex: 1 }}>
                <SellerField
                  label={index === 0 ? 'Valeur' : undefined}
                  placeholder="Ex. Coton"
                  value={item.value}
                  onChangeText={(value) => setAttribute(index, 'value', value)}
                  maxLength={80}
                />
              </View>
              {attributes.length > 1 && (
                <Pressable
                  onPress={() => setAttributes((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  style={s.removeAttribute}
                  accessibilityRole="button"
                  accessibilityLabel="Supprimer cette caractéristique"
                >
                  <Ionicons name="close-circle-outline" size={22} color="#B33D43" />
                </Pressable>
              )}
            </View>
          ))}
          <Pressable
            onPress={() => setAttributes((current) => [...current, { name: '', value: '' }])}
            style={s.addAttribute}
            accessibilityRole="button"
          >
            <Ionicons name="add-circle-outline" size={19} color={colors.forest} />
            <Text style={s.addAttributeText}>Ajouter une caractéristique</Text>
          </Pressable>
        </ProductFormSection>

        <ProductFormSection icon="eye-outline" title="Aperçu du brouillon" subtitle="Vérifiez la fiche avant de l’enregistrer">
          <View style={s.previewCard}>
            <Img uri={images[0]} icon="cube-outline" size={30} style={s.previewImage} resizeMode="contain" />
            <View style={s.previewCopy}>
              <View style={s.previewBadge}><Text style={s.previewBadgeText}>BROUILLON · NON PUBLIÉ</Text></View>
              <Text style={s.previewName} numberOfLines={2}>{name.trim() || 'Nom du produit'}</Text>
              <Text style={s.previewPrice}>{Number.isInteger(finalPrice) && finalPrice > 0 ? fcfa(finalPrice) : 'Prix à renseigner'}</Text>
              {hasProductDiscount(discountPreviewProduct) && (
                <View style={s.previewPriceMeta}>
                  <Text style={s.previewOldPrice}>{fcfa(parsedPrice)}</Text>
                  <Text style={s.previewDiscount}>{productDiscountLabel(discountPreviewProduct)}</Text>
                </View>
              )}
              {productType === 'digital' && <Text style={s.previewMeta}>{DIGITAL_PRODUCT_FORMATS.find((format) => format.value === digitalFormat)?.label} · fichier numérique</Text>}
              {productType === 'digital' && digitalFile && <Text style={s.previewMeta} numberOfLines={1}>Fichier : {digitalFile.name}</Text>}
              {productType === 'digital' && <Text style={s.previewMeta}>Téléchargement après validation du paiement</Text>}
              {productType === 'physical' && !!normalizedDeliveryTime && <Text style={s.previewMeta}>Délai : {normalizedDeliveryTime}</Text>}
              {productType === 'physical' && !!deliveryInstructions.trim() && <Text style={s.previewMeta} numberOfLines={2}>{deliveryInstructions.trim()}</Text>}
            </View>
          </View>
          <Pressable style={s.previewButton} onPress={() => setPreviewOpen(true)} accessibilityRole="button">
            <Ionicons name="eye-outline" size={18} color={colors.forest} />
            <Text style={s.previewButtonText}>Voir l’aperçu complet</Text>
            <Ionicons name="chevron-forward" size={17} color={colors.forest} />
          </Pressable>
        </ProductFormSection>
      </View>
      <Modal
        visible={saveChoiceVisible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => setSaveChoiceVisible(false)}
        onShow={() => Animated.spring(saveChoiceTranslateY, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
          tension: 62,
          friction: 11,
        }).start()}
      >
        <View style={s.saveChoiceOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setSaveChoiceVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer les options d’enregistrement"
          />
          <Animated.View
            style={[s.saveChoiceCard, { transform: [{ translateY: saveChoiceTranslateY }] }]}
            accessibilityViewIsModal
          >
            <View style={s.saveChoiceHeading}>
              <View style={s.saveChoiceIcon}>
                <Ionicons name="cube-outline" size={23} color={colors.forest} />
              </View>
              <View style={s.saveChoiceTitleGroup}>
                <Text style={s.saveChoiceTitle}>Enregistrer le produit</Text>
                <Text style={s.saveChoiceSubtitle}>Choisissez comment le rendre disponible.</Text>
              </View>
              <Pressable
                onPress={() => setSaveChoiceVisible(false)}
                style={s.saveChoiceClose}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
              >
                <Ionicons name="close" size={21} color={colors.forest} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => {
                setSaveChoiceVisible(false);
                void save(false);
              }}
              disabled={!ready || saving}
              style={[s.saveChoiceOption, (!ready || saving) && s.saveChoiceOptionDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Enregistrer le produit en brouillon"
              accessibilityState={{ disabled: !ready || saving }}
              testID="product-save-draft"
            >
              <View style={s.saveChoiceOptionIcon}>
                <Ionicons name="document-text-outline" size={21} color={colors.forest} />
              </View>
              <View style={s.saveChoiceOptionCopy}>
                <Text style={s.saveChoiceOptionTitle}>Enregistrer en brouillon</Text>
                <Text style={s.saveChoiceOptionDescription}>Le produit reste privé. Vous pourrez le publier plus tard.</Text>
              </View>
              <Ionicons name="chevron-forward" size={19} color={colors.muted} />
            </Pressable>
            <Pressable
              onPress={() => {
                setSaveChoiceVisible(false);
                void save(true);
              }}
              disabled={!ready || saving || !canPublishOnCreate}
              style={[s.saveChoiceOption, s.saveChoicePublishOption, (!ready || saving || !canPublishOnCreate) && s.saveChoiceOptionDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Publier le produit"
              accessibilityState={{ disabled: !ready || saving || !canPublishOnCreate }}
              testID="product-save-publish"
            >
              <View style={s.saveChoicePublishIcon}>
                <Ionicons name="eye-outline" size={21} color={colors.white} />
              </View>
              <View style={s.saveChoiceOptionCopy}>
                <Text style={[s.saveChoiceOptionTitle, s.saveChoicePublishTitle]}>Publier le produit</Text>
                <Text style={[s.saveChoiceOptionDescription, s.saveChoicePublishDescription]}>
                  {canPublishOnCreate
                    ? 'Le produit sera visible par les clients.'
                    : publishBlockMessage}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={19} color={colors.white} />
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
      <Modal visible={previewOpen} animationType="slide" onRequestClose={() => setPreviewOpen(false)}>
        <ScrollView style={s.modalRoot} contentContainerStyle={s.modalContent}>
          <View style={s.modalHeader}>
            <View>
              <Text style={s.modalEyebrow}>APERÇU PRIVÉ</Text>
              <Text style={s.modalTitle}>Fiche du produit</Text>
            </View>
            <Pressable onPress={() => setPreviewOpen(false)} style={s.modalClose} accessibilityRole="button" accessibilityLabel="Fermer l’aperçu">
              <Ionicons name="close" size={22} color={colors.forest} />
            </Pressable>
          </View>
          <Img uri={images[0]} icon="cube-outline" size={46} style={s.modalImage} resizeMode="contain" />
          <View style={s.modalProductInfo}>
            <View style={s.previewBadge}><Text style={s.previewBadgeText}>BROUILLON · NON PUBLIÉ</Text></View>
            <Text style={s.modalProductName}>{name.trim() || 'Nom du produit'}</Text>
            <Text style={s.modalProductPrice}>{Number.isInteger(finalPrice) && finalPrice > 0 ? fcfa(finalPrice) : 'Prix à renseigner'}</Text>
            {hasProductDiscount(discountPreviewProduct) && (
              <View style={s.previewPriceMeta}>
                <Text style={s.previewOldPrice}>{fcfa(parsedPrice)}</Text>
                <Text style={s.previewDiscount}>{productDiscountLabel(discountPreviewProduct)}</Text>
              </View>
            )}
            {productType === 'digital' && <Text style={s.previewMeta}>{DIGITAL_PRODUCT_FORMATS.find((format) => format.value === digitalFormat)?.label} · fichier numérique</Text>}
            {productType === 'digital' && digitalFile && <Text style={s.previewMeta}>Fichier : {digitalFile.name}</Text>}
            {productType === 'digital' && <SellerNotice title="Téléchargement sécurisé non connecté">Le fichier ne sera pas rendu accessible aux clients avant la validation du paiement et la connexion d’un stockage privé.</SellerNotice>}
            <Text style={s.modalCategory}>{productCategory}</Text>
            <Text style={s.modalDescription}>{description.trim() || 'La description apparaîtra ici.'}</Text>
          </View>
          {productType === 'physical' && selectedColors.length > 0 && <View style={s.modalInfoCard}><Text style={s.modalInfoTitle}>Couleurs</Text><Text style={s.modalInfoText}>{selectedColors.join(' · ')}</Text></View>}
          {productType === 'physical' && !!sizes.trim() && <View style={s.modalInfoCard}><Text style={s.modalInfoTitle}>Tailles et variantes</Text><Text style={s.modalInfoText}>{sizes}</Text></View>}
          {attributes.filter((item) => item.name.trim() && item.value.trim()).map((item, index) => (
            <View key={`${item.name}-${index}`} style={s.modalInfoCard}><Text style={s.modalInfoTitle}>{item.name}</Text><Text style={s.modalInfoText}>{item.value}</Text></View>
          ))}
          {productType === 'physical' && (normalizedDeliveryTime || deliveryInstructions.trim() || selectedDeliveryAreas.length) && (
            <View style={s.modalInfoCard}>
              <Text style={s.modalInfoTitle}>Livraison</Text>
              {!!normalizedDeliveryTime && <Text style={s.modalInfoText}>Délai : {normalizedDeliveryTime}</Text>}
              {!!selectedDeliveryAreas.length && <Text style={s.modalInfoText}>Zones : {selectedDeliveryAreas.join(' · ')}</Text>}
              {!!deliveryInstructions.trim() && <Text style={s.modalInfoText}>{deliveryInstructions.trim()}</Text>}
            </View>
          )}
          <Text style={s.modalFoot}>Seule la boutique voit cet aperçu tant que le produit n’est pas publié.</Text>
        </ScrollView>
      </Modal>
      <TekoAiProductDialog
        visible={aiDialogVisible}
        step={aiDialogStep}
        mode={aiMode}
        details={aiDetails}
        error={aiError}
        onCancel={cancelTekoAi}
        onChooseDetails={() => {
          setAiError('');
          setAiDialogStep('details');
        }}
        onChangeDetail={(field, value) => setAiDetails((current) => ({ ...current, [field]: value }))}
        onGenerate={(details) => runTekoAi(details, aiDialogStep)}
      />
    </SellerPage>
  );
}

const s = StyleSheet.create({
  formContent: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 13, paddingBottom: 26 },
  formHeader: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  formBackButton: { width: 38, height: 42, alignItems: 'flex-start', justifyContent: 'center' },
  formHeaderCopy: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  formHeaderTitle: { color: '#202327', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  formHeaderSubtitle: { maxWidth: '100%', color: colors.muted, fontSize: 10 },
  headerButtonSpacer: { width: 40 },
  headerSaveButton: { minWidth: 84, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 20, backgroundColor: '#477A86' },
  headerSaveButtonDisabled: { backgroundColor: '#E7E9EC' },
  headerSaveText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  headerSaveTextDisabled: { color: colors.muted },
  saveChoiceOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(25, 53, 43, 0.42)' },
  saveChoiceCard: { width: '100%', maxWidth: 440, gap: 12, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, elevation: 14, shadowColor: colors.forest, shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } },
  saveChoiceHeading: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingBottom: 4 },
  saveChoiceIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.softGreen },
  saveChoiceTitleGroup: { flex: 1, minWidth: 0, gap: 3 },
  saveChoiceTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  saveChoiceSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  saveChoiceClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: colors.canvas },
  saveChoiceOption: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas },
  saveChoiceOptionDisabled: { opacity: 0.55 },
  saveChoiceOptionIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.softGreen },
  saveChoiceOptionCopy: { flex: 1, minWidth: 0, gap: 4 },
  saveChoiceOptionTitle: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  saveChoiceOptionDescription: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  saveChoicePublishOption: { borderColor: colors.offlineAction, backgroundColor: colors.offlineAction },
  saveChoicePublishIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  saveChoicePublishTitle: { color: colors.white },
  saveChoicePublishDescription: { color: 'rgba(255, 255, 255, 0.86)' },
  formSection: { gap: 14, padding: 16, borderRadius: 19, borderWidth: 1, borderColor: '#ECEDEF', backgroundColor: colors.white, elevation: 1, shadowColor: '#18201C', shadowOpacity: 0.045, shadowRadius: 7, shadowOffset: { width: 0, height: 2 } },
  formSectionHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11 },
  formSectionIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#E9F7F2' },
  formSectionHeading: { flex: 1, minWidth: 0, gap: 3 },
  formSectionTitle: { color: '#24272B', fontSize: 16, fontWeight: '800' },
  formSectionSubtitle: { color: '#8B9095', fontSize: 11, lineHeight: 15 },
  requiredBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: '#FCEBED' },
  requiredBadgeText: { color: '#B66D74', fontSize: 10, fontWeight: '700' },
  photosContent: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  photosContentStacked: { flexDirection: 'column' },
  photosScroll: { flex: 1, minWidth: 0 },
  photoDropZone: { width: 148, minHeight: 174, alignItems: 'center', justifyContent: 'center', gap: 7, padding: 11, borderRadius: 19, borderWidth: 2, borderStyle: 'dashed', borderColor: accent.blue, backgroundColor: '#F2F8F9' },
  photoDropZoneFull: { opacity: 0.68 },
  photoPlus: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: colors.white },
  photoDropTitle: { color: '#477A86', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  photoDropHelp: { maxWidth: 120, color: '#87918D', fontSize: 10, lineHeight: 14, textAlign: 'center' },
  listingInput: { minHeight: 54, borderRadius: 15, borderColor: '#E7E5EA', backgroundColor: '#FEFCFF', fontSize: 15 },
  listingTextarea: { minHeight: 126, borderRadius: 16, borderColor: '#E7E5EA', backgroundColor: '#FEFCFF', fontSize: 14 },
  aiActions: { gap: 9, marginTop: 8 },
  aiAction: {
    minHeight: 50,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: accent.aiGreen,
    backgroundColor: accent.aiGreen,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  aiActionSecondary: { backgroundColor: '#F3FBF6', borderColor: '#DCE9E0' },
  aiActionText: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '800', lineHeight: 18 },
  aiActionPressed: { opacity: 0.78 },
  fieldHintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -8 },
  characterCount: { color: '#9B9FA4', fontSize: 10 },
  uploadFileButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: '#C6DDE1', backgroundColor: '#F2F8F9' },
  uploadFileText: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '800' },
  primaryFormButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: colors.forest },
  primaryFormButtonBlue: { backgroundColor: '#477A86' },
  primaryFormButtonText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  empty: { alignItems: 'center', gap: 9, padding: 22, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  productCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  thumbnail: { width: 56, height: 56, borderRadius: 13, overflow: 'hidden' },
  productCopy: { flex: 1, minWidth: 0, gap: 3 },
  productName: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  productMeta: { color: colors.muted, fontSize: 10 },
  productPublished: { color: '#16844A', fontWeight: '800' },
  digitalProductMeta: { color: colors.forest, fontSize: 9, fontWeight: '800' },
  productDiscountMeta: { color: '#B52D55', fontSize: 10, fontWeight: '800' },
  action: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  inlineLink: { color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '800', textDecorationLine: 'underline' },
  twoCols: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  twoColsStacked: { flexDirection: 'column' },
  discountToggle: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  discountToggleActive: { borderColor: '#BDE7CD', backgroundColor: '#F0FAF4' },
  discountToggleIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  discountToggleIconActive: { backgroundColor: colors.forest },
  discountToggleCopy: { flex: 1, gap: 3 },
  discountToggleTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  discountToggleHelp: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  discountEditor: { gap: 9, padding: 13, borderRadius: 16, backgroundColor: colors.surface },
  variantStockSummary: { minHeight: 54, justifyContent: 'center', gap: 3, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  variantStockSummaryLabel: { color: colors.muted, fontSize: 10 },
  variantStockSummaryValue: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  variantStockList: { gap: 9, padding: 12, borderRadius: 15, backgroundColor: colors.surface },
  variantStockHelp: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  variantStockRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: colors.white },
  variantStockName: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  discountPreview: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: '#CBEBD8' },
  discountPreviewCopy: { flex: 1, gap: 4 },
  discountPreviewTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  discountPreviewMeta: { color: colors.muted, fontSize: 10 },
  discountPreviewPrice: { alignItems: 'flex-end', gap: 3 },
  discountPreviewSavings: { color: '#B52D55', fontSize: 10, fontWeight: '900' },
  discountPreviewFinal: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  cropPhotoButton: { minHeight: 42, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas },
  cropPhotoButtonDisabled: { opacity: 0.5 },
  cropPhotoButtonText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  imageRow: { gap: 10, paddingVertical: 2 },
  photoFrame: { position: 'relative', width: 92, height: 92 },
  photo: { width: 92, height: 92, borderRadius: 14, backgroundColor: colors.surface },
  removePhoto: { position: 'absolute', top: 5, right: 5, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(25,53,43,0.88)', alignItems: 'center', justifyContent: 'center' },
  attributeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
  removeAttribute: { width: 26, height: 49, alignItems: 'center', justifyContent: 'center' },
  addAttribute: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 7 },
  addAttributeText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  errorText: { color: '#9B3539', fontSize: 12, lineHeight: 17 },
  digitalFileCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  digitalFileIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E2EEF0' },
  digitalFileCopy: { flex: 1, minWidth: 0, gap: 3 },
  digitalFileName: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  digitalFileSize: { color: colors.muted, fontSize: 9 },
  digitalSecurityNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 12, backgroundColor: '#FBE8D9' },
  digitalSecurityText: { flex: 1, color: colors.forest, fontSize: 10, lineHeight: 15 },
  previewCard: { flexDirection: 'row', gap: 11, padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  previewImage: { width: 72, height: 82, borderRadius: 12, overflow: 'hidden' },
  previewCopy: { flex: 1, minWidth: 0, gap: 4 },
  previewBadge: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: '#FFF4D8' },
  previewBadgeText: { color: '#80510B', fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  previewName: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  previewPrice: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  previewPriceMeta: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  previewOldPrice: { color: colors.muted, fontSize: 10, textDecorationLine: 'line-through' },
  previewDiscount: { color: '#B52D55', fontSize: 10, fontWeight: '800' },
  previewMeta: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  previewButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#E2EEF0' },
  previewButtonText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  modalRoot: { flex: 1, backgroundColor: colors.canvas },
  modalContent: { padding: 16, paddingBottom: 30, gap: 12 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  modalEyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  modalTitle: { color: colors.forest, fontSize: 22, fontWeight: '900', marginTop: 2 },
  modalClose: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white },
  modalImage: { width: '100%', height: 250, overflow: 'hidden', borderRadius: 18, backgroundColor: colors.white },
  modalProductInfo: { gap: 7, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  modalProductName: { color: colors.forest, fontSize: 20, lineHeight: 25, fontWeight: '900' },
  modalProductPrice: { color: colors.forest, fontSize: 18, fontWeight: '900' },
  modalCategory: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  modalDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  modalInfoCard: { gap: 4, padding: 13, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  modalInfoTitle: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  modalInfoText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  modalFoot: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center', paddingTop: 3 },
});
