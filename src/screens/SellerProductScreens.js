import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { colors } from '../theme';
import { categories, fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration, Img, SelectField } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';
import { calculateProductPrice, hasProductDiscount, productDiscountLabel } from '../productPricing';
import { DIGITAL_PRODUCT_FORMATS, DIGITAL_STORE_CATEGORY, formatFileSize, validateDigitalFile } from '../digitalProducts.mjs';
import { getShopProducts } from '../sellerShops.mjs';

const colorsList = [
  ['Noir', '#111827'], ['Blanc', '#E5E7EB'], ['Rouge', '#EF4444'], ['Bleu', '#3B82F6'],
  ['Vert', '#22C55E'], ['Jaune', '#FFC400'], ['Orange', '#FF8A3D'], ['Rose', '#FF5C8A'],
];
const MAX_IMAGES = 5;
const deliveryOptions = ['À convenir', '24 à 48 h', '2 à 3 jours', '3 à 5 jours', 'Personnalisé'];

export function SellerProducts({ navigation }) {
  const { sv, deleteProduct } = useCart();
  const products = getShopProducts(sv.products, sv.shop?.id, Math.max(sv.shops?.length || 0, 1));
  const remove = (product) => confirmAction({
    title: 'Supprimer ce produit ?',
    message: `${product.name} sera retiré de votre liste de produits.`,
    confirmLabel: 'Supprimer',
    icon: 'cube-outline',
    onConfirm: () => deleteProduct(product.id),
  });

  return (
    <SellerPage navigation={navigation} active="more">
      <SellerNotice title="Catalogue vendeur">
        Les produits enregistrés ici ne sont pas encore visibles par les clients.
      </SellerNotice>
      {!sv.shop ? (
        <View style={s.empty}>
          <EmptyStateIllustration variant="default" width={180} height={132} />
          <Text style={s.emptyTitle}>Créez d’abord votre boutique</Text>
          <Text style={s.emptyText}>Les produits seront rattachés à cette boutique.</Text>
          <Btn t="Configurer ma boutique" icon="arrow-forward" onPress={() => navigation.navigate('SellerShop')} />
        </View>
      ) : (
        <>
          <Btn
            t="Ajouter un produit"
            icon="add-circle-outline"
            onPress={() => navigation.push('SellerProductForm')}
          />
          <SellerSectionTitle>Mes produits · {products.length}</SellerSectionTitle>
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
              />
              <View style={s.productCopy}>
                <Text style={s.productName} numberOfLines={1}>{product.name}</Text>
                <Text style={s.productMeta} numberOfLines={1}>{product.category || product.cat} · {fcfa(product.price)}</Text>
                {product.productType === 'digital' && <Text style={s.digitalProductMeta} numberOfLines={1}>Numérique · {product.digitalFile?.name || 'Fichier à vérifier'}</Text>}
                {hasProductDiscount(product) && <Text style={s.productDiscountMeta}>{fcfa(product.oldPrice)} · {productDiscountLabel(product)}</Text>}
                <Text style={s.productMeta}>Stock : {product.stock ?? product.qty ?? 0} · Non publié</Text>
              </View>
              <Pressable
                onPress={() => navigation.push('SellerProductForm', { productId: product.id, openPreview: true })}
                style={s.action}
                accessibilityRole="button"
                accessibilityLabel={`Aperçu de ${product.name}`}
              >
                <Ionicons name="eye-outline" size={21} color={colors.forest} />
              </Pressable>
              <Pressable
                onPress={() => navigation.push('SellerProductForm', { productId: product.id })}
                style={s.action}
                accessibilityRole="button"
                accessibilityLabel={`Modifier ${product.name}`}
              >
                <Ionicons name="create-outline" size={21} color={colors.forest} />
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
        </>
      )}
    </SellerPage>
  );
}

export function SellerProductForm({ navigation, route }) {
  const { sv, addProduct, updateProduct } = useCart();
  const productId = route?.params?.productId;
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, Math.max(sv.shops?.length || 0, 1));
  const existing = shopProducts.find((item) => item.id === productId);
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
  const [images, setImages] = useState(existing?.images || existing?.gallery?.filter(Boolean) || (existing?.image ? [existing.image] : []));
  const [selectedColors, setSelectedColors] = useState(existing?.variants?.colors || []);
  const [sizes, setSizes] = useState((existing?.variants?.sizes || []).join(', '));
  const [deliveryTime, setDeliveryTime] = useState(existing?.deliveryTime === 'À convenir' || deliveryOptions.includes(existing?.deliveryTime) ? existing.deliveryTime : existing?.deliveryTime ? 'Personnalisé' : '');
  const [customDeliveryTime, setCustomDeliveryTime] = useState(existing?.deliveryTime && !deliveryOptions.includes(existing.deliveryTime) ? existing.deliveryTime : '');
  const [deliveryFee, setDeliveryFee] = useState(existing?.deliveryFee ? String(existing.deliveryFee) : '');
  const [deliveryInstructions, setDeliveryInstructions] = useState(existing?.deliveryInstructions || '');
  const [attributes, setAttributes] = useState(
    existing?.attributes?.length
      ? existing.attributes.map((item) => ({ name: item.name || item[0] || '', value: item.value || item[1] || '' }))
      : [{ name: '', value: '' }],
  );
  const [imageError, setImageError] = useState('');
  const [digitalFileError, setDigitalFileError] = useState('');
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  useEffect(() => {
    if (route?.params?.openPreview) setPreviewOpen(true);
  }, [route?.params?.openPreview]);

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
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, MAX_IMAGES - images.length),
        quality: 0.85,
      });
      if (!result.canceled) {
        const selected = (result.assets || []).map((asset) => asset.uri).filter(Boolean);
        setImages((current) => [...new Set([...current, ...selected])].slice(0, MAX_IMAGES));
      }
    } catch {
      setImageError('La galerie photo n’a pas pu être ouverte. Réessayez depuis votre téléphone.');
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
  const discountPreviewProduct = {
    price: finalPrice,
    oldPrice: discountEnabled ? parsedPrice : 0,
    promoType: discountEnabled ? discountType : null,
    promoValue: discountEnabled ? parsedDiscount : 0,
    promo: discountEnabled && discountType === 'percent' ? parsedDiscount : 0,
  };
  const parsedStock = Number(stock);
  const parsedDeliveryFee = Number(deliveryFee);
  const normalizedDeliveryTime = deliveryTime === 'Personnalisé' ? customDeliveryTime.trim() : deliveryTime;
  const productCategory = productType === 'digital' ? DIGITAL_STORE_CATEGORY : category;
  const discountValid = !discountEnabled || discountCalculation.valid;
  const ready = name.trim().length >= 2
    && Number.isInteger(parsedPrice) && parsedPrice > 0
    && discountValid
    && Number.isInteger(parsedStock) && parsedStock >= 0
    && description.trim().length >= 5
    && images.length > 0
    && (productType !== 'digital' || Boolean(digitalFile));

  const save = () => {
    if (!sv.shop) {
      setError('Enregistrez d’abord votre boutique.');
      return;
    }
    if (name.trim().length < 2) return setError('Saisissez un nom de produit (2 caractères minimum).');
    if (!Number.isInteger(parsedPrice) || parsedPrice <= 0) return setError('Saisissez un prix entier supérieur à 0 FCFA.');
    if (discountEnabled && !discountCalculation.valid) return setError(discountCalculation.error);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) return setError('Le stock doit être un nombre entier positif ou nul.');
    if (description.trim().length < 5) return setError('Ajoutez une description d’au moins 5 caractères.');
    if (!images.length) return setError('Importez au moins une photo du produit.');
    if (productType === 'digital' && !shopAllowsDigital) return setError('Ajoutez « Produits digitaux » aux catégories de votre boutique avant de créer ce produit.');
    if (productType === 'physical' && productCategoryOptions.length === 0) return setError('Ajoutez une catégorie de produits physiques aux catégories de votre boutique.');
    if (productType === 'digital' && !digitalFile) return setError('Importez le fichier numérique à remettre après validation du paiement.');
    if (productType === 'physical' && deliveryTime === 'Personnalisé' && !customDeliveryTime.trim()) return setError('Indiquez le délai personnalisé ou retirez cette sélection.');
    setError('');

    const normalizedAttributes = attributes
      .map((item) => ({ name: item.name.trim(), value: item.value.trim() }))
      .filter((item) => item.name && item.value);
    const normalizedSizes = sizes.split(',').map((item) => item.trim()).filter(Boolean);
    if (productType === 'physical' && deliveryFee.trim() && (!Number.isInteger(parsedDeliveryFee) || parsedDeliveryFee < 0)) {
      return setError('Les frais de livraison doivent être un montant entier positif ou nul.');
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
      stock: parsedStock,
      qty: parsedStock,
      seller: 'me',
      rating: existing?.rating || 0,
      icon: categories.find((item) => item.name === productCategory)?.icon || 'cube-outline',
      image: images[0],
      images,
      gallery: images,
      variants: { colors: selectedColors, sizes: normalizedSizes },
      deliveryTime: productType === 'physical' ? normalizedDeliveryTime : '',
      deliveryFee: productType === 'physical' && deliveryFee.trim() ? parsedDeliveryFee : null,
      deliveryInstructions: productType === 'physical' ? deliveryInstructions.trim() : '',
      attributes: normalizedAttributes,
      specs: normalizedAttributes.map((item) => [item.name, item.value]),
      status: 'draft',
      promo: discountEnabled && discountType === 'percent' ? parsedDiscount : 0,
      promoType: discountEnabled ? discountType : null,
      promoValue: discountEnabled ? parsedDiscount : 0,
      discountAmount: discountEnabled ? discountAmount : 0,
      oldPrice: discountEnabled ? parsedPrice : 0,
    };
    if (existing) updateProduct(existing.id, next);
    else addProduct(next);
    navigation.goBack();
  };

  if (!sv.shop) {
    return (
      <SellerPage navigation={navigation} active="products">
        <SellerNotice title="Boutique requise" tone="warning">
          Enregistrez votre boutique avant d’ajouter des produits.
        </SellerNotice>
        <Btn t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      </SellerPage>
    );
  }

  return (
    <SellerPage navigation={navigation} active="products">
      <SellerNotice title={existing ? 'Modifier le produit' : 'Nouveau produit'}>
        Ce produit est enregistré dans votre espace vendeur et n’apparaît pas encore dans la marketplace client.
      </SellerNotice>
      <SellerField
        label="Nom du produit *"
        placeholder="Ex. Sac à main en wax"
        value={name}
        onChangeText={(value) => { setName(value); setError(''); }}
        maxLength={90}
      />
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
      {productType === 'digital' && (
        <>
          <SelectField
            label="Format du produit numérique"
            value={digitalFormat}
            options={DIGITAL_PRODUCT_FORMATS}
            onChange={setDigitalFormat}
          />
          <SellerSectionTitle>Fichier à remettre</SellerSectionTitle>
          <Text style={s.helper}>PDF, EPUB, ZIP, MP4, MP3, PPTX ou DOCX · 100 Mo maximum.</Text>
          <Btn light t={digitalFile ? 'Remplacer le fichier' : 'Importer le fichier'} icon="document-attach-outline" onPress={pickDigitalFile} />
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
        </>
      )}
      <SellerField
        label={productType === 'digital' ? 'Description du produit *' : 'Description *'}
        placeholder={productType === 'digital' ? 'Décrivez le contenu, le format et ce que l’acheteur recevra.' : 'Décrivez la matière, l’usage, la taille et les détails utiles.'}
        value={description}
        onChangeText={(value) => { setDescription(value); setError(''); }}
        multiline
        maxLength={1200}
      />
      <View style={s.twoCols}>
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
          <SellerField
            label={productType === 'digital' ? 'Quantité disponible *' : 'Stock *'}
            placeholder="0"
            value={stock}
            onChangeText={(value) => { setStock(value.replace(/[^\d]/g, '')); setError(''); }}
            keyboardType="number-pad"
          />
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

      {productType === 'physical' && <>
      <SellerSectionTitle>Livraison et remise (facultatif)</SellerSectionTitle>
      <Text style={s.helper}>Ces informations ne seront affichées aux clients que si vous les renseignez.</Text>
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
      <SellerField
        label="Frais de livraison par article (FCFA)"
        placeholder="Laisser vide si à convenir"
        value={deliveryFee}
        onChangeText={(value) => { setDeliveryFee(value.replace(/[^\d]/g, '')); setError(''); }}
        keyboardType="number-pad"
      />
      <SellerField
        label="Consigne de remise"
        placeholder="Zone couverte, point de retrait ou autre précision"
        value={deliveryInstructions}
        onChangeText={setDeliveryInstructions}
        maxLength={240}
        multiline
      />
      </>}

      <SellerSectionTitle>{productType === 'digital' ? 'Image de couverture' : 'Photos du produit'} · {images.length}/{MAX_IMAGES}</SellerSectionTitle>
      <Text style={s.helper}>{productType === 'digital' ? 'Ajoutez une image de présentation pour votre fichier numérique.' : 'Choisissez une à cinq photos depuis votre appareil.'}</Text>
      <Btn
        light
        t={images.length >= MAX_IMAGES ? 'Maximum de photos atteint' : 'Choisir des photos'}
        icon="images-outline"
        onPress={pickImages}
        style={images.length >= MAX_IMAGES && { opacity: 0.7 }}
      />
      {!!imageError && <Text style={s.errorText} accessibilityRole="alert">{imageError}</Text>}
      {images.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.imageRow}>
          {images.map((uri, index) => (
            <View key={`${uri}-${index}`} style={s.photoFrame}>
              <Image source={{ uri }} style={s.photo} resizeMode="cover" accessibilityLabel={`Photo ${index + 1} du produit`} />
              <Pressable
                onPress={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}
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

      {productType === 'physical' && <>
      <SellerSectionTitle>Variantes</SellerSectionTitle>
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
      </>}

      <SellerSectionTitle>Caractéristiques</SellerSectionTitle>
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

      <SellerSectionTitle>Aperçu du brouillon</SellerSectionTitle>
      <View style={s.previewCard}>
        <Img uri={images[0]} icon="cube-outline" size={30} style={s.previewImage} />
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

      {!!error && <Text style={s.errorText} accessibilityRole="alert">{error}</Text>}
      <Btn
        t={existing ? 'Enregistrer les modifications' : 'Enregistrer le produit'}
        icon="save-outline"
        onPress={save}
        style={!ready && { opacity: 0.72 }}
      />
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
          <Img uri={images[0]} icon="cube-outline" size={46} style={s.modalImage} />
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
          {productType === 'physical' && (normalizedDeliveryTime || deliveryInstructions.trim() || deliveryFee.trim()) && (
            <View style={s.modalInfoCard}>
              <Text style={s.modalInfoTitle}>Remise indiquée par la boutique</Text>
              {!!normalizedDeliveryTime && <Text style={s.modalInfoText}>Délai : {normalizedDeliveryTime}</Text>}
              {!!deliveryFee.trim() && <Text style={s.modalInfoText}>Frais par article : {fcfa(parsedDeliveryFee)}</Text>}
              {!!deliveryInstructions.trim() && <Text style={s.modalInfoText}>{deliveryInstructions.trim()}</Text>}
            </View>
          )}
          <Text style={s.modalFoot}>Seule la boutique voit cet aperçu tant que le produit n’est pas publié.</Text>
        </ScrollView>
      </Modal>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  empty: { alignItems: 'center', gap: 9, padding: 22, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  productCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  thumbnail: { width: 56, height: 56, borderRadius: 13, overflow: 'hidden' },
  productCopy: { flex: 1, minWidth: 0, gap: 3 },
  productName: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  productMeta: { color: colors.muted, fontSize: 10 },
  digitalProductMeta: { color: colors.forest, fontSize: 9, fontWeight: '800' },
  productDiscountMeta: { color: '#B52D55', fontSize: 10, fontWeight: '800' },
  action: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  inlineLink: { color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '800', textDecorationLine: 'underline' },
  twoCols: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  discountToggle: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  discountToggleActive: { borderColor: '#BDE7CD', backgroundColor: '#F0FAF4' },
  discountToggleIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  discountToggleIconActive: { backgroundColor: colors.forest },
  discountToggleCopy: { flex: 1, gap: 3 },
  discountToggleTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  discountToggleHelp: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  discountEditor: { gap: 9, padding: 13, borderRadius: 16, backgroundColor: colors.surface },
  discountPreview: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: '#CBEBD8' },
  discountPreviewCopy: { flex: 1, gap: 4 },
  discountPreviewTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  discountPreviewMeta: { color: colors.muted, fontSize: 10 },
  discountPreviewPrice: { alignItems: 'flex-end', gap: 3 },
  discountPreviewSavings: { color: '#B52D55', fontSize: 10, fontWeight: '900' },
  discountPreviewFinal: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16 },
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
  digitalFileIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.softGreen },
  digitalFileCopy: { flex: 1, minWidth: 0, gap: 3 },
  digitalFileName: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  digitalFileSize: { color: colors.muted, fontSize: 9 },
  digitalSecurityNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 12, backgroundColor: colors.softGreen },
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
  previewButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#EAF4D9' },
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
