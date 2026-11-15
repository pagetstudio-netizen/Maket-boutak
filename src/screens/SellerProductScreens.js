import React, { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View, StyleSheet } from 'react-native';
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

export function SellerProducts({ navigation }) {
  const { sv, deleteProduct } = useCart();
  const products = sv.products || [];
  const remove = (product) => confirmAction({
    title: 'Supprimer ce brouillon ?',
    message: `${product.name} sera retiré de votre catalogue local.`,
    confirmLabel: 'Supprimer',
    onConfirm: () => deleteProduct(product.id),
  });

  return (
    <SellerPage navigation={navigation} active="more">
      <SellerNotice title="Catalogue vendeur">
        Les produits créés ici restent des brouillons locaux et ne sont pas visibles par les clients.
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
          <SellerSectionTitle>Mes brouillons · {products.length}</SellerSectionTitle>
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
                <Text style={s.productMeta}>Stock : {product.stock ?? product.qty ?? 0} · Brouillon</Text>
              </View>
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
  const [attributes, setAttributes] = useState(
    existing?.attributes?.length
      ? existing.attributes.map((item) => ({ name: item.name || item[0] || '', value: item.value || item[1] || '' }))
      : [{ name: '', value: '' }],
  );
  const [imageError, setImageError] = useState('');
  const [error, setError] = useState('');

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
    setError('');

    const normalizedAttributes = attributes
      .map((item) => ({ name: item.name.trim(), value: item.value.trim() }))
      .filter((item) => item.name && item.value);
    const normalizedSizes = sizes.split(',').map((item) => item.trim()).filter(Boolean);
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
      <SellerPage navigation={navigation} active="products" showMenu={false}>
        <SellerNotice title="Boutique requise" tone="warning">
          Enregistrez votre boutique avant d’ajouter des produits.
        </SellerNotice>
        <Btn t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      </SellerPage>
    );
  }

  return (
    <SellerPage navigation={navigation} active="products" showMenu={false}>
      <SellerNotice title={existing ? 'Modifier le brouillon' : 'Nouveau brouillon'}>
        Le produit restera privé dans votre espace et ne sera pas ajouté à la marketplace client.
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

      <SellerSectionTitle>Photos du produit · {images.length}/{MAX_IMAGES}</SellerSectionTitle>
      <Text style={s.helper}>Importez une à cinq photos depuis votre appareil. Les images sont conservées localement pendant cette session.</Text>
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

      {!!error && <Text style={s.errorText} accessibilityRole="alert">{error}</Text>}
      <Btn
        t={existing ? 'Enregistrer les modifications' : 'Enregistrer le brouillon'}
        icon="save-outline"
        onPress={save}
        style={!ready && { opacity: 0.72 }}
      />
      <Text style={s.helper}>Les brouillons ne sont pas synchronisés et ne modifient pas le catalogue client.</Text>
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
});
