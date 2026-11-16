import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { colors } from '../theme';
import { categories, fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, Img } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';

const colorsList = [
  ['Noir', '#111827'], ['Blanc', '#E5E7EB'], ['Rouge', '#EF4444'], ['Bleu', '#3B82F6'],
  ['Vert', '#22C55E'], ['Jaune', '#FFC400'], ['Orange', '#FF8A3D'], ['Rose', '#FF5C8A'],
];
const MAX_IMAGES = 5;
const deliveryOptions = ['À convenir', '24 à 48 h', '2 à 3 jours', '3 à 5 jours', 'Personnalisé'];

export function SellerProducts({ navigation }) {
  const { sv, deleteProduct } = useCart();
  const products = sv.products || [];
  const remove = (product) => confirmAction({
    title: 'Supprimer ce produit ?',
    message: `${product.name} sera retiré de votre liste de produits.`,
    confirmLabel: 'Supprimer',
    onConfirm: () => deleteProduct(product.id),
  });

  return (
    <SellerPage navigation={navigation} active="more">
      <SellerNotice title="Catalogue vendeur">
        Les produits enregistrés ici ne sont pas encore visibles par les clients.
      </SellerNotice>
      {!sv.shop ? (
        <View style={s.empty}>
          <Ionicons name="storefront-outline" size={42} color={colors.forest} />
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
              <Ionicons name="cube-outline" size={42} color={colors.muted} />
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
  const existing = (sv.products || []).find((item) => item.id === productId);
  const [name, setName] = useState(existing?.name || '');
  const [category, setCategory] = useState(existing?.category || existing?.cat || categories[0].name);
  const [price, setPrice] = useState(existing?.price != null ? String(existing.price) : '');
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

  const setAttribute = (index, key, value) => {
    setAttributes((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  };
  const parsedPrice = Number(price);
  const parsedStock = Number(stock);
  const parsedDeliveryFee = Number(deliveryFee);
  const normalizedDeliveryTime = deliveryTime === 'Personnalisé' ? customDeliveryTime.trim() : deliveryTime;
  const ready = name.trim().length >= 2
    && Number.isInteger(parsedPrice) && parsedPrice > 0
    && Number.isInteger(parsedStock) && parsedStock >= 0
    && description.trim().length >= 5
    && images.length > 0;

  const save = () => {
    if (!sv.shop) {
      setError('Enregistrez d’abord votre boutique.');
      return;
    }
    if (name.trim().length < 2) return setError('Saisissez un nom de produit (2 caractères minimum).');
    if (!Number.isInteger(parsedPrice) || parsedPrice <= 0) return setError('Saisissez un prix entier supérieur à 0 FCFA.');
    if (!Number.isInteger(parsedStock) || parsedStock < 0) return setError('Le stock doit être un nombre entier positif ou nul.');
    if (description.trim().length < 5) return setError('Ajoutez une description d’au moins 5 caractères.');
    if (!images.length) return setError('Importez au moins une photo du produit.');
    if (deliveryTime === 'Personnalisé' && !customDeliveryTime.trim()) return setError('Indiquez le délai personnalisé ou retirez cette sélection.');
    setError('');

    const normalizedAttributes = attributes
      .map((item) => ({ name: item.name.trim(), value: item.value.trim() }))
      .filter((item) => item.name && item.value);
    const normalizedSizes = sizes.split(',').map((item) => item.trim()).filter(Boolean);
    if (deliveryFee.trim() && (!Number.isInteger(parsedDeliveryFee) || parsedDeliveryFee < 0)) {
      return setError('Les frais de livraison doivent être un montant entier positif ou nul.');
    }
    const next = {
      ...(existing || {}),
      id: existing?.id || `seller-${Date.now()}`,
      name: name.trim(),
      category,
      cat: category,
      description: description.trim(),
      desc: description.trim(),
      price: parsedPrice,
      stock: parsedStock,
      qty: parsedStock,
      seller: 'me',
      rating: existing?.rating || 0,
      icon: categories.find((item) => item.name === category)?.icon || 'cube-outline',
      image: images[0],
      images,
      gallery: images,
      variants: { colors: selectedColors, sizes: normalizedSizes },
      deliveryTime: normalizedDeliveryTime,
      deliveryFee: deliveryFee.trim() ? parsedDeliveryFee : null,
      deliveryInstructions: deliveryInstructions.trim(),
      attributes: normalizedAttributes,
      specs: normalizedAttributes.map((item) => [item.name, item.value]),
      status: 'draft',
      promo: 0,
      oldPrice: 0,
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
      <SellerSectionTitle>Catégorie</SellerSectionTitle>
      <View style={s.chips}>
        {categories.map((item) => (
          <Pressable
            key={item.name}
            onPress={() => setCategory(item.name)}
            style={[s.chip, category === item.name && s.chipSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: category === item.name }}
          >
            <Text style={[s.chipText, category === item.name && s.chipTextSelected]}>{item.name}</Text>
          </Pressable>
        ))}
      </View>
      <SellerField
        label="Description *"
        placeholder="Décrivez la matière, l’usage, la taille et les détails utiles."
        value={description}
        onChangeText={(value) => { setDescription(value); setError(''); }}
        multiline
        maxLength={1200}
      />
      <View style={s.twoCols}>
        <View style={{ flex: 1 }}>
          <SellerField
            label="Prix (FCFA) *"
            placeholder="Ex. 12000"
            value={price}
            onChangeText={(value) => { setPrice(value.replace(/[^\d]/g, '')); setError(''); }}
            keyboardType="number-pad"
          />
        </View>
        <View style={{ flex: 1 }}>
          <SellerField
            label="Stock *"
            placeholder="0"
            value={stock}
            onChangeText={(value) => { setStock(value.replace(/[^\d]/g, '')); setError(''); }}
            keyboardType="number-pad"
          />
        </View>
      </View>

      <SellerSectionTitle>Livraison et remise (facultatif)</SellerSectionTitle>
      <Text style={s.helper}>Ces informations ne seront affichées aux clients que si vous les renseignez.</Text>
      <View style={s.chips}>
        {deliveryOptions.map((option) => (
          <Pressable
            key={option}
            onPress={() => setDeliveryTime(deliveryTime === option ? '' : option)}
            style={[s.chip, deliveryTime === option && s.chipSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: deliveryTime === option }}
          >
            <Text style={[s.chipText, deliveryTime === option && s.chipTextSelected]}>{option}</Text>
          </Pressable>
        ))}
      </View>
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

      <SellerSectionTitle>Photos du produit · {images.length}/{MAX_IMAGES}</SellerSectionTitle>
      <Text style={s.helper}>Choisissez une à cinq photos depuis votre appareil.</Text>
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

      <SellerSectionTitle>Variantes</SellerSectionTitle>
      <Text style={s.label}>Couleurs disponibles</Text>
      <View style={s.chips}>
        {colorsList.map(([label, color]) => {
          const selected = selectedColors.includes(label);
          return (
            <Pressable
              key={label}
              onPress={() => setSelectedColors((current) => selected ? current.filter((item) => item !== label) : [...current, label])}
              style={[s.colorChip, selected && s.chipSelected]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <View style={[s.colorDot, { backgroundColor: color }]} />
              <Text style={[s.chipText, selected && s.chipTextSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <SellerField
        label="Tailles ou autres variantes"
        placeholder="Ex. S, M, L, XL"
        value={sizes}
        onChangeText={setSizes}
      />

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
          <Text style={s.previewPrice}>{Number.isInteger(parsedPrice) && parsedPrice > 0 ? fcfa(parsedPrice) : 'Prix à renseigner'}</Text>
          {!!normalizedDeliveryTime && <Text style={s.previewMeta}>Délai : {normalizedDeliveryTime}</Text>}
          {!!deliveryInstructions.trim() && <Text style={s.previewMeta} numberOfLines={2}>{deliveryInstructions.trim()}</Text>}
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
            <Text style={s.modalProductPrice}>{Number.isInteger(parsedPrice) && parsedPrice > 0 ? fcfa(parsedPrice) : 'Prix à renseigner'}</Text>
            <Text style={s.modalCategory}>{category}</Text>
            <Text style={s.modalDescription}>{description.trim() || 'La description apparaîtra ici.'}</Text>
          </View>
          {selectedColors.length > 0 && <View style={s.modalInfoCard}><Text style={s.modalInfoTitle}>Couleurs</Text><Text style={s.modalInfoText}>{selectedColors.join(' · ')}</Text></View>}
          {!!sizes.trim() && <View style={s.modalInfoCard}><Text style={s.modalInfoTitle}>Tailles et variantes</Text><Text style={s.modalInfoText}>{sizes}</Text></View>}
          {attributes.filter((item) => item.name.trim() && item.value.trim()).map((item, index) => (
            <View key={`${item.name}-${index}`} style={s.modalInfoCard}><Text style={s.modalInfoTitle}>{item.name}</Text><Text style={s.modalInfoText}>{item.value}</Text></View>
          ))}
          {(normalizedDeliveryTime || deliveryInstructions.trim() || deliveryFee.trim()) && (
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
  action: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 37, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  chipSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  chipText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: colors.white },
  twoCols: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  imageRow: { gap: 10, paddingVertical: 2 },
  photoFrame: { position: 'relative', width: 92, height: 92 },
  photo: { width: 92, height: 92, borderRadius: 14, backgroundColor: colors.surface },
  removePhoto: { position: 'absolute', top: 5, right: 5, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(25,53,43,0.88)', alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  colorChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, minHeight: 36, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  colorDot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1, borderColor: '#D1D5DB' },
  attributeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
  removeAttribute: { width: 26, height: 49, alignItems: 'center', justifyContent: 'center' },
  addAttribute: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 7 },
  addAttributeText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  errorText: { color: '#9B3539', fontSize: 12, lineHeight: 17 },
  previewCard: { flexDirection: 'row', gap: 11, padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  previewImage: { width: 72, height: 82, borderRadius: 12, overflow: 'hidden' },
  previewCopy: { flex: 1, minWidth: 0, gap: 4 },
  previewBadge: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: '#FFF4D8' },
  previewBadgeText: { color: '#80510B', fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  previewName: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  previewPrice: { color: colors.forest, fontSize: 12, fontWeight: '800' },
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
