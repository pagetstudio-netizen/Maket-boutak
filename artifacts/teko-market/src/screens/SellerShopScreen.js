import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  TextInput,
  View,
  Text,
  StyleSheet,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Pressable } from '../TekoPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, accent } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';
import { SellerField, SellerPage } from './SellerShared';
import { getShopBannerUri } from '../components/ShopBanner';
import { categories as productCategories } from '../demo';
import { DIGITAL_STORE_CATEGORY } from '../digitalProducts.mjs';
import { clearImagePickerRequest, saveImagePickerRequest } from '../imagePickerRecovery.mjs';
import {
  areShopDeliveryRatesValid,
  normalizeShopDeliveryRates,
  normalizeShopDeliveryAreas,
  normalizeShopDeliveryRateRows,
  prepareShopDeliveryRates,
  SHOP_DELIVERY_CITIES,
  SHOP_SETUP_STEPS,
  SHOP_THEMES,
  toggleShopDeliveryAreaSelection,
} from '../sellerShopSetup.mjs';

const logoIcons = [
  ['storefront', 'Boutique'],
  ['shirt', 'Mode'],
  ['phone-portrait', 'Électronique'],
  ['restaurant', 'Alimentation'],
  ['flower', 'Beauté'],
  ['home', 'Maison'],
];
const logoColors = [colors.green, accent.gold, accent.coral, accent.blue, accent.violet, accent.orange];
function getShopLogoMimeType(value, fallbackPath = '') {
  const mimeType = String(value || '').toLowerCase();
  if (['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) return mimeType;
  const path = String(fallbackPath || '').toLowerCase();
  if (/\.png(?:$|[?#])/.test(path)) return 'image/png';
  if (/\.webp(?:$|[?#])/.test(path)) return 'image/webp';
  return 'image/jpeg';
}
const storeCategoryOptions = [
  ...productCategories.filter((category) => category.name !== DIGITAL_STORE_CATEGORY).map((category) => category.name),
  DIGITAL_STORE_CATEGORY,
];

export function SellerShop({ navigation, route }) {
  const { sv, saveShop, updateShop, deleteShop, user, hasVerifiedKyc, refreshSellerShops, showActionModal, markSellerShopSetupStarted } = useCart();
  const insets = useSafeAreaInsets();
  const shop = route?.params?.createNew ? null : sv.shop;
  const shopIsPublished = shop?.status === 'published';
  const shopIsPublic = shopIsPublished && shop.visibility !== 'private';
  const shopIsRestricted = ['paused', 'rejected'].includes(shop?.status);
  useFocusEffect(useCallback(() => {
    if (!route?.params?.createNew && user?.id && shop?.id) {
      void refreshSellerShops().catch(() => {});
    }
  }, [refreshSellerShops, route?.params?.createNew, shop?.id, user?.id]));
  const [name, setName] = useState(shop?.name || '');
  const [description, setDescription] = useState(shop?.description || shop?.desc || '');
  const [selectedCategories, setSelectedCategories] = useState(
    Array.isArray(shop?.categories) && shop.categories.length
      ? shop.categories
      : shop?.category ? [shop.category] : [],
  );
  const [icon, setIcon] = useState(shop?.logo?.icon || 'storefront');
  const [logoColor, setLogoColor] = useState(shop?.logo?.color || SHOP_THEMES[0].primaryColor);
  const [logoUri, setLogoUri] = useState(shop?.logo?.uri || shop?.logo?.image || '');
  const [logoMimeType, setLogoMimeType] = useState(shop?.logo?.mimeType || 'image/jpeg');
  const [bannerUri, setBannerUri] = useState(getShopBannerUri(shop));
  const [bannerMimeType, setBannerMimeType] = useState(shop?.banner?.mimeType || 'image/jpeg');
  const [themeId, setThemeId] = useState(shop?.theme?.id || 'teko');
  const [deliveryAreas, setDeliveryAreas] = useState(
    () => normalizeShopDeliveryAreas(shop?.deliveryAreas, shop?.deliveryRates),
  );
  const [deliveryRates, setDeliveryRates] = useState(
    () => normalizeShopDeliveryRateRows(shop?.deliveryRates),
  );
  const [cityQuery, setCityQuery] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [error, setError] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState('main');
  const [deleteConfirmationName, setDeleteConfirmationName] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);
  const requestedInitialStep = Number.isInteger(route?.params?.initialStep)
    ? Math.max(0, Math.min(6, route.params.initialStep))
    : 0;
  const [stepIndex, setStepIndex] = useState(requestedInitialStep);
  useEffect(() => {
    if (Number.isInteger(route?.params?.initialStep)) {
      setStepIndex(Math.max(0, Math.min(6, route.params.initialStep)));
    }
  }, [route?.params?.initialStep]);
  useEffect(() => {
    if (!shop && !(sv.shops?.length) && user?.role === 'Vendeur') {
      void markSellerShopSetupStarted();
    }
  }, [markSellerShopSetupStarted, shop, sv.shops?.length, user?.role]);
  const transition = useRef(new Animated.Value(1)).current;
  const [transitioning, setTransitioning] = useState(false);
  const saveInProgress = useRef(false);
  const privacyNoticeScheduled = useRef(false);
  const selectedTheme = SHOP_THEMES.find((theme) => theme.id === themeId) || SHOP_THEMES[0];

  const toggleCategory = (category) => {
    setError('');
    if (selectedCategories.includes(category)) {
      setSelectedCategories(selectedCategories.filter((item) => item !== category));
      return;
    }
    if (selectedCategories.length >= 3) {
      setError('Choisissez au maximum trois catégories.');
      return;
    }
    setSelectedCategories([...selectedCategories, category]);
  };

  const toggleDeliveryArea = (area) => {
    setError('');
    const nextSelection = toggleShopDeliveryAreaSelection(deliveryAreas, deliveryRates, area);
    setDeliveryAreas(nextSelection.areas);
    setDeliveryRates(nextSelection.rates);
  };

  const addCustomCity = () => {
    const value = customCity.trim();
    if (!value) return;
    if (deliveryAreas.some((area) => area.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setError('Cette localité est déjà sélectionnée.');
      return;
    }
    setDeliveryAreas((current) => [...current, value]);
    setCustomCity('');
    setError('');
  };

  const addRateZone = () => {
    const value = customCity.trim();
    if (!value) return;
    if (deliveryRates.some((rate) => rate.area.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setError('Cette zone existe déjà dans la liste.');
      return;
    }
    setDeliveryRates((current) => [...current, { area: value, amount: '' }]);
    setDeliveryAreas((current) => current.includes(value) ? current : [...current, value]);
    setCustomCity('');
    setError('');
  };

  const prepareDeliveryRates = () => {
    setDeliveryRates((current) => prepareShopDeliveryRates(deliveryAreas, current));
  };

  const pickShopImage = async ({ field, aspect, maxBytes, imageLabel }) => {
    setError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(`Autorisez l’accès à vos photos pour ajouter ${imageLabel}.`);
        return '';
      }
      await saveImagePickerRequest({
        screen: route?.name || 'SellerShop',
        params: { ...(route?.params || {}), initialStep: stepIndex },
        field,
      });
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect,
        quality: 0.75,
      });
      await clearImagePickerRequest();
      if (result.canceled) return '';
      const asset = result.assets?.[0];
      if (!asset?.uri) {
        setError('Le fichier sélectionné ne peut pas être lu.');
        return '';
      }
      const mimeType = String(asset.mimeType || '').toLowerCase();
      const imagePath = String(asset.fileName || asset.uri).toLowerCase();
      if (
        (mimeType && !['image/png', 'image/jpeg', 'image/webp'].includes(mimeType))
        || (!mimeType && !/\.(png|jpe?g|webp)(?:$|[?#])/i.test(imagePath))
      ) {
        setError('Choisissez une image PNG, JPG ou WEBP.');
        return '';
      }
      let fileSize = asset.fileSize;
      if (!Number.isFinite(fileSize)) {
        try {
          const fileInfo = await FileSystem.getInfoAsync(asset.uri);
          fileSize = fileInfo?.size;
        } catch {}
      }
      if (Number.isFinite(fileSize) && fileSize > maxBytes) {
        setError(`Choisissez ${imageLabel} de ${Math.round(maxBytes / (1024 * 1024))} Mo maximum.`);
        return '';
      }
      if (field === 'banner') setBannerMimeType(getShopLogoMimeType(mimeType, imagePath));
      else setLogoMimeType(getShopLogoMimeType(mimeType, imagePath));
      return asset.uri;
    } catch {
      await clearImagePickerRequest();
      setError('La galerie photo n’a pas pu être ouverte. Réessayez depuis votre téléphone.');
      return '';
    }
  };
  useEffect(() => {
    const recovery = route?.params?.imagePickerRecovery;
    const asset = recovery?.assets?.[0];
    if (!asset?.uri) return;
    const field = recovery.field === 'banner' ? 'banner' : 'logo';
    const imageLabel = field === 'banner' ? 'une bannière de 5 Mo maximum' : 'un logo de 1 Mo maximum';
    const maxBytes = field === 'banner' ? 5 * 1024 * 1024 : 1024 * 1024;
    let active = true;
    void (async () => {
      const mimeType = String(asset.mimeType || '').toLowerCase();
      const imagePath = String(asset.fileName || asset.uri).toLowerCase();
      let fileSize = asset.fileSize;
      if (!Number.isFinite(fileSize)) {
        try {
          const fileInfo = await FileSystem.getInfoAsync(asset.uri);
          fileSize = fileInfo?.size;
        } catch {}
      }
      if (!active) return;
      if (
        (mimeType && !['image/png', 'image/jpeg', 'image/webp'].includes(mimeType))
        || (!mimeType && !/\.(png|jpe?g|webp)(?:$|[?#])/i.test(imagePath))
      ) {
        setError(`Choisissez ${field === 'banner' ? 'une bannière' : 'une image'} PNG, JPG ou WEBP.`);
      } else if (Number.isFinite(fileSize) && fileSize > maxBytes) {
        setError(`Choisissez ${imageLabel}.`);
      } else {
        if (field === 'banner') {
          setBannerUri(asset.uri);
          setBannerMimeType(getShopLogoMimeType(mimeType, asset.fileName || asset.uri));
        } else {
          setLogoUri(asset.uri);
          setLogoMimeType(getShopLogoMimeType(mimeType, asset.fileName || asset.uri));
        }
        setError('');
      }
      navigation.setParams({ imagePickerRecovery: undefined });
    })();
    return () => { active = false; };
  }, [navigation, route?.params?.imagePickerRecovery]);
  const pickLogo = async () => {
    const uri = await pickShopImage({ field: 'logo', aspect: [1, 1], maxBytes: 1024 * 1024, imageLabel: 'le logo' });
    if (uri) setLogoUri(uri);
  };
  const pickBanner = async () => {
    const uri = await pickShopImage({ field: 'banner', aspect: [16, 7], maxBytes: 5 * 1024 * 1024, imageLabel: 'la bannière' });
    if (uri) setBannerUri(uri);
  };

  const moveToStep = (nextStep) => {
    if (transitioning || nextStep < 0 || nextStep >= SHOP_SETUP_STEPS.length) return;
    setTransitioning(true);
    Animated.timing(transition, { toValue: 0, duration: 120, useNativeDriver: false }).start(({ finished }) => {
      if (!finished) {
        transition.setValue(1);
        setTransitioning(false);
        return;
      }
      setStepIndex(nextStep);
      transition.setValue(0);
      Animated.timing(transition, { toValue: 1, duration: 200, useNativeDriver: false }).start(() => setTransitioning(false));
    });
  };

  const save = async () => {
    if (saveInProgress.current) return;
    if (name.trim().length < 2) return setError('Saisissez le nom de votre boutique.');
    if (!selectedCategories.length) return setError('Choisissez au moins une catégorie pour votre boutique.');
    saveInProgress.current = true;
    setError('');
    const creatingShop = !shop;
    const savedShop = await saveShop({
      id: shop?.id,
      reference: shop?.reference,
      name: name.trim(),
      description: description.trim(),
      desc: description.trim(),
      category: selectedCategories[0],
      categories: selectedCategories,
      digitalSalesEnabled: selectedCategories.includes(DIGITAL_STORE_CATEGORY),
      city: shop?.city || '',
      address: shop?.address || {},
      locations: shop?.locations || [],
      logo: { icon, color: logoColor, ...(logoUri ? { uri: logoUri, mimeType: logoMimeType } : {}) },
      banner: bannerUri ? { uri: bannerUri, mimeType: bannerMimeType } : null,
      theme: {
        id: selectedTheme.id,
        primaryColor: selectedTheme.primaryColor,
        accentColor: selectedTheme.accentColor,
        backgroundColor: selectedTheme.backgroundColor,
      },
      deliveryAreas,
      deliveryRates: normalizeShopDeliveryRates(deliveryRates),
    }, { silent: creatingShop && !hasVerifiedKyc });
    if (!savedShop) {
      saveInProgress.current = false;
      return;
    }
    navigation.goBack();
    if (creatingShop && !hasVerifiedKyc && !privacyNoticeScheduled.current) {
      privacyNoticeScheduled.current = true;
      setTimeout(() => {
        showActionModal(
          'Votre boutique est en mode privé',
          'Votre vérification KYC doit être approuvée avant de pouvoir rendre votre boutique publique depuis ses paramètres.',
          'lock-closed-outline',
          'warning',
          'Compris',
        );
      }, 300);
    }
  };
  const openShopSettings = () => {
    setSettingsView('main');
    setDeleteConfirmationName('');
    setSettingsError('');
    setSettingsOpen(true);
  };
  const changeShopVisibility = async () => {
    if (settingsBusy || shopIsRestricted || (!shopIsPublic && !hasVerifiedKyc)) return;
    setSettingsBusy(true);
    setSettingsError('');
    let failureMessage = '';
    const updated = await updateShop(
      { visibility: shopIsPublic ? 'private' : 'public' },
      {
        suppressFeedback: true,
        onError: (message) => { failureMessage = message; },
      },
    );
    setSettingsBusy(false);
    if (!updated) {
      setSettingsError(failureMessage || 'La visibilité de la boutique n’a pas pu être modifiée. Actualisez la page puis réessayez.');
    }
  };
  const confirmShopDeletion = async () => {
    if (!shop || settingsBusy) return;
    const expectedName = String(shop.name || '').trim().normalize('NFC').toLocaleLowerCase('fr');
    const enteredName = String(deleteConfirmationName || '').trim().normalize('NFC').toLocaleLowerCase('fr');
    if (!enteredName || enteredName !== expectedName) {
      setSettingsError('Le nom saisi ne correspond pas au nom de la boutique.');
      return;
    }
    setSettingsBusy(true);
    setSettingsError('');
    const result = await deleteShop(shop.id, deleteConfirmationName.trim());
    setSettingsBusy(false);
    if (!result.ok) {
      const message = result.code === 'SHOP_HAS_OPEN_ORDERS'
        ? 'Terminez ou annulez les commandes en cours, réglez les paiements et les remboursements en attente, puis réessayez.'
        : result.code === 'SHOP_NAME_CONFIRMATION_MISMATCH'
          ? 'Le nom saisi ne correspond pas au nom de la boutique.'
          : result.code === 'SHOP_DELETED'
            ? 'Cette boutique a déjà été supprimée.'
            : 'La boutique n’a pas pu être supprimée. Réessayez plus tard.';
      setSettingsError(message);
      return;
    }
    setSettingsOpen(false);
    setDeleteConfirmationName('');
    navigation.goBack();
  };

  const continueStep = () => {
    setError('');
    if (stepIndex === 0 && name.trim().length < 2) {
      setError('Saisissez le nom de votre boutique avant de continuer.');
      return;
    }
    if (stepIndex === 1 && !selectedCategories.length) {
      setError('Choisissez au moins une catégorie pour votre boutique.');
      return;
    }
    if (stepIndex === 1 && selectedCategories.length > 3) {
      setError('Retirez des catégories pour en garder trois au maximum.');
      return;
    }
    if (stepIndex === 5 && !areShopDeliveryRatesValid(deliveryRates)) {
      setError('Complétez chaque zone avec un tarif entier, ou supprimez la ligne.');
      return;
    }
    if (stepIndex === SHOP_SETUP_STEPS.length - 1) {
      save();
      return;
    }
    if (stepIndex === 4) prepareDeliveryRates();
    moveToStep(stepIndex + 1);
  };

  const renderStep = () => {
    if (stepIndex === 0) {
      return (
        <View style={s.stepBody}>
          <SellerField
            label="Nom de la boutique *"
            placeholder="Ex. Atelier Afi"
            value={name}
            onChangeText={(value) => { setName(value); setError(''); }}
            maxLength={60}
          />
          <SellerField
            label="Description de la boutique"
            placeholder="Présentez vos produits, votre savoir-faire et ce qui vous distingue."
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={800}
            style={s.descriptionInput}
          />
          <Text style={s.counter}>{description.length}/800</Text>
          <View style={s.tipCard}>
            <Ionicons name="sparkles-outline" size={19} color={selectedTheme.accentColor} />
            <Text style={s.tipText}>Un nom facile à retenir et une description précise aident les clients à découvrir votre boutique.</Text>
          </View>
        </View>
      );
    }

    if (stepIndex === 1) {
      return (
        <View style={s.stepBody}>
          <Text style={s.sectionLead}>Sélectionnez jusqu’à trois catégories pour présenter vos produits.</Text>
          <Text style={s.helperNote}>Sélectionnez « Produits digitaux » si vous proposez des fichiers ou formations en ligne.</Text>
          <View style={s.categoryGrid}>
            {storeCategoryOptions.map((category, index) => {
              const selected = selectedCategories.includes(category);
              const categoryIcon = productCategories.find((item) => item.name === category)?.icon || 'grid-outline';
              const tileColor = logoColors[index % logoColors.length];
              return (
                <Pressable
                  key={category}
                  style={[s.categoryTile, selected && s.categoryTileSelected]}
                  onPress={() => toggleCategory(category)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                >
                  <View style={[s.categoryIcon, { backgroundColor: selected ? selectedTheme.accentColor : `${tileColor}30` }]}>
                    <Ionicons name={categoryIcon} size={19} color={selected ? colors.white : colors.forest} />
                  </View>
                  <Text style={[s.categoryLabel, selected && s.categoryLabelSelected]}>{category}</Text>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={18}
                    color={selected ? selectedTheme.accentColor : colors.muted}
                  />
                </Pressable>
              );
            })}
          </View>
          <Text style={s.selectionCount}>{selectedCategories.length}/3 catégories sélectionnées</Text>
        </View>
      );
    }

    if (stepIndex === 2) {
      return (
        <View style={s.stepBody}>
          <Text style={s.sectionLead}>Choisissez l’ambiance de votre boutique. Vous pourrez la modifier plus tard.</Text>
          <View style={s.themeGrid}>
            {SHOP_THEMES.map((theme) => {
              const selected = theme.id === themeId;
              return (
                <Pressable
                  key={theme.id}
                  style={[s.themeCard, { backgroundColor: theme.backgroundColor }, selected && s.themeCardSelected]}
                  onPress={() => { setThemeId(theme.id); setLogoColor(theme.primaryColor); }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={[s.themePreview, { backgroundColor: theme.primaryColor }]}>
                    <Text style={s.themePreviewName} numberOfLines={1}>{name.trim() || 'Ma boutique'}</Text>
                    <View style={s.themeSwatches}>
                      {[theme.primaryColor, theme.accentColor, theme.backgroundColor].map((color) => (
                        <View key={color} style={[s.themeSwatch, { backgroundColor: color }]} />
                      ))}
                    </View>
                  </View>
                  <View style={s.themeNameRow}>
                    <Text style={s.themeName}>{theme.name}</Text>
                    {selected && <Ionicons name="checkmark-circle" size={19} color={theme.accentColor} />}
                  </View>
                  <Text style={s.themeDescription}>{theme.description}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      );
    }

    if (stepIndex === 3) {
      return (
        <View style={[s.stepBody, s.identityStep]}>
          <View style={s.identityIntro}>
            <View style={[s.identityIntroIcon, { backgroundColor: `${selectedTheme.accentColor}20` }]}>
              <Ionicons name="sparkles-outline" size={23} color={selectedTheme.primaryColor} />
            </View>
            <View style={s.identityIntroCopy}>
              <Text style={s.identityEyebrow}>IDENTITÉ DE LA BOUTIQUE</Text>
              <Text style={s.identityTitle}>Un logo qui vous ressemble</Text>
              <Text style={s.identityDescription}>Ajoutez votre logo ou choisissez un symbole. Cette étape est facultative.</Text>
            </View>
          </View>

          <View style={[s.identityPreviewCard, { backgroundColor: selectedTheme.backgroundColor }]}>
            <Text style={s.identityPreviewEyebrow}>APERÇU</Text>
            <View style={[s.identityPreviewTile, { backgroundColor: logoColor }]}>
              {logoUri
                ? <Image source={{ uri: logoUri }} style={s.identityPreviewImage} resizeMode="contain" />
                : <Ionicons name={icon} size={39} color={colors.white} />}
            </View>
            <Text style={s.identityPreviewName} numberOfLines={1}>{name.trim() || 'Nom de votre boutique'}</Text>
            <Text style={s.identityPreviewCaption}>Logo de la boutique</Text>
          </View>

          <View style={s.bannerUploadSection}>
            <Text style={s.iconPickerTitle}>Bannière de présentation</Text>
            <Text style={s.sectionLead}>Ajoutez une photo de couverture pour votre page de partage. Cette image est facultative.</Text>
            <View style={[s.bannerPreview, { backgroundColor: selectedTheme.backgroundColor }]}>
              {bannerUri
                ? <Image source={{ uri: bannerUri }} style={s.bannerPreviewImage} resizeMode="cover" />
                : <View style={s.bannerPreviewFallback}>
                  <Ionicons name="image-outline" size={24} color={selectedTheme.primaryColor} />
                  <Text style={[s.bannerPreviewText, { color: selectedTheme.primaryColor }]}>Aucune bannière sélectionnée</Text>
                </View>}
            </View>
            <View style={s.logoUploadCard}>
              <View style={s.logoUploadCopy}>
                <Text style={s.logoUploadTitle}>{bannerUri ? 'Votre bannière est prête' : 'Ajouter une bannière'}</Text>
                <Text style={s.logoUploadSub}>Format large conseillé · PNG, JPG ou WEBP · 5 Mo maximum</Text>
              </View>
              <Pressable
                style={[s.logoUploadButton, { backgroundColor: selectedTheme.primaryColor }]}
                onPress={pickBanner}
                accessibilityRole="button"
                accessibilityLabel={bannerUri ? 'Remplacer la bannière de la boutique' : 'Ajouter une bannière à la boutique'}
                testID="button-shop-banner-upload"
              >
                <Ionicons name={bannerUri ? 'refresh-outline' : 'cloud-upload-outline'} size={18} color={colors.white} />
                <Text style={s.uploadButtonText}>{bannerUri ? 'Remplacer' : 'Ajouter'}</Text>
              </Pressable>
            </View>
            {!!bannerUri && (
              <Pressable style={s.removeLogoButton} onPress={() => setBannerUri('')} accessibilityRole="button" testID="button-shop-banner-remove">
                <Ionicons name="trash-outline" size={16} color="#A33B3B" />
                <Text style={s.removeLogoText}>Retirer la bannière</Text>
              </Pressable>
            )}
          </View>

          <View style={s.logoUploadCard}>
            <View style={s.logoUploadCopy}>
              <Text style={s.logoUploadTitle}>{logoUri ? 'Votre logo est prêt' : 'Ajouter une image'}</Text>
              <Text style={s.logoUploadSub}>
                {logoUri ? 'Vous pourrez le remplacer à tout moment.' : 'Choisissez une image carrée qui reste lisible en petit format.'}
              </Text>
            </View>
            <Pressable
              style={s.logoUploadButton}
              onPress={pickLogo}
              accessibilityRole="button"
              accessibilityLabel={logoUri ? 'Remplacer le logo de la boutique' : 'Ajouter le logo de la boutique'}
            >
              <Ionicons name={logoUri ? 'refresh-outline' : 'cloud-upload-outline'} size={18} color={colors.white} />
              <Text style={s.uploadButtonText}>{logoUri ? 'Remplacer' : 'Ajouter'}</Text>
            </Pressable>
          </View>
          <Text style={s.helperNote}>PNG, JPG ou WEBP · carré conseillé · 1 Mo maximum · fond transparent recommandé</Text>
          {!!logoUri && (
            <Pressable style={s.removeLogoButton} onPress={() => setLogoUri('')} accessibilityRole="button">
              <Ionicons name="trash-outline" size={16} color="#A33B3B" />
              <Text style={s.removeLogoText}>Retirer l’image et choisir un symbole</Text>
            </Pressable>
          )}
          <View style={s.iconPicker}>
            <View style={s.iconPickerHeading}>
              <View>
                <Text style={s.iconPickerTitle}>Ou choisissez un symbole</Text>
                <Text style={s.iconPickerSub}>Touchez un symbole pour l’utiliser comme logo.</Text>
              </View>
              {!logoUri && <Ionicons name="checkmark-circle" size={19} color={selectedTheme.primaryColor} />}
            </View>
            <View style={s.iconRow}>
              {logoIcons.map(([value, label]) => (
                <Pressable
                  key={value}
                  style={[s.iconOption, !logoUri && icon === value && s.iconOptionSelected]}
                  onPress={() => { setIcon(value); setLogoUri(''); }}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: !logoUri && icon === value }}
                >
                  <Ionicons name={value} size={20} color={!logoUri && icon === value ? selectedTheme.primaryColor : colors.muted} />
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      );
    }

    if (stepIndex === 4) {
      const visibleCities = SHOP_DELIVERY_CITIES.filter((city) => city.toLocaleLowerCase().includes(cityQuery.trim().toLocaleLowerCase()));
      return (
        <View style={s.stepBody}>
          <Text style={s.sectionLead}>Choisissez les villes et localités du Togo où vous livrez.</Text>
          <View style={s.searchBox}>
            <Ionicons name="search-outline" size={19} color={colors.muted} />
            <TextInput
              style={s.searchInput}
              value={cityQuery}
              onChangeText={setCityQuery}
              placeholder="Chercher une ville ou localité…"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Chercher une ville ou localité"
            />
          </View>
          <Text style={s.selectionCount}>{deliveryAreas.length} zone{deliveryAreas.length === 1 ? '' : 's'} sélectionnée{deliveryAreas.length === 1 ? '' : 's'}</Text>
          <View style={s.cityGrid}>
            {visibleCities.map((city) => {
              const selected = deliveryAreas.includes(city);
              return (
                <Pressable
                  key={city}
                  style={[s.cityTile, selected && s.cityTileSelected]}
                  onPress={() => toggleDeliveryArea(city)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                >
                  <Text style={[s.cityLabel, selected && s.cityLabelSelected]}>{city}</Text>
                  <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={selected ? selectedTheme.accentColor : colors.muted} />
                </Pressable>
              );
            })}
          </View>
          <View style={s.customCityRow}>
            <View style={s.customCityInput}>
              <SellerField label="Autre localité" placeholder="Nom de la ville ou du quartier" value={customCity} onChangeText={setCustomCity} returnKeyType="done" onSubmitEditing={addCustomCity} />
            </View>
            <Pressable style={s.addCityButton} onPress={addCustomCity} accessibilityRole="button" accessibilityLabel="Ajouter cette localité">
              <Ionicons name="add" size={23} color={colors.white} />
            </Pressable>
          </View>
        </View>
      );
    }

    if (stepIndex === 5) {
      const updateRate = (index, key, value) => setDeliveryRates((current) => current.map((rate, itemIndex) => (
        itemIndex === index ? { ...rate, [key]: value } : rate
      )));
      const removeRate = (index) => setDeliveryRates((current) => current.filter((_, itemIndex) => itemIndex !== index));
      return (
        <View style={s.stepBody}>
          <Text style={s.sectionLead}>Définissez les frais par ville ou quartier. Vous pourrez en ajouter ou en modifier après.</Text>
          {deliveryRates.map((rate, index) => (
            <View key={`${rate.area}-${index}`} style={s.rateRow}>
              <View style={s.rateArea}><Text style={s.rateAreaText} numberOfLines={1}>{rate.area}</Text></View>
              <View style={s.rateAmount}>
                <TextInput
                  style={s.rateInput}
                  value={String(rate.amount ?? '')}
                  onChangeText={(value) => updateRate(index, 'amount', value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  keyboardType="number-pad"
                  accessibilityLabel={`Frais de livraison pour ${rate.area}`}
                />
                <Text style={s.currency}>FCFA</Text>
              </View>
              <Pressable onPress={() => removeRate(index)} style={s.removeRateButton} accessibilityRole="button" accessibilityLabel={`Supprimer la zone ${rate.area}`}>
                <Ionicons name="close" size={19} color={colors.muted} />
              </Pressable>
            </View>
          ))}
          <View style={s.addRateForm}>
            <SellerField
              label="Ajouter une zone"
              placeholder="Ville, quartier ou commune"
              value={customCity}
              onChangeText={setCustomCity}
              onSubmitEditing={() => {
                addRateZone();
              }}
              returnKeyType="done"
            />
            <Pressable
              style={s.addRateButton}
              onPress={addRateZone}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={18} color={selectedTheme.primaryColor} />
              <Text style={s.addRateText}>Ajouter une zone</Text>
            </Pressable>
          </View>
          <Text style={s.helperNote}>0 FCFA = livraison offerte. Les tarifs sont facultatifs.</Text>
          <View style={s.deliverySummary}>
            <Ionicons name="location-outline" size={18} color={selectedTheme.primaryColor} />
            <Text style={s.deliverySummaryText}>{deliveryAreas.length} zone{deliveryAreas.length === 1 ? '' : 's'} sélectionnée{deliveryAreas.length === 1 ? '' : 's'} à l’étape précédente</Text>
          </View>
        </View>
      );
    }

    if (stepIndex === 6) {
      return (
        <View style={s.stepBody}>
          <Text style={s.sectionLead}>Vérifiez les informations de votre boutique avant de l’enregistrer.</Text>
          <View style={s.reviewLine}>
            <Ionicons name="color-palette-outline" size={18} color={selectedTheme.primaryColor} />
            <Text style={s.reviewLineText}>Thème · {selectedTheme.name}</Text>
          </View>
          <View style={s.reviewLine}>
            <Ionicons name="location-outline" size={18} color={selectedTheme.primaryColor} />
            <Text style={s.reviewLineText}>{deliveryAreas.length ? deliveryAreas.join(' · ') : 'Zones de livraison à configurer plus tard'}</Text>
          </View>
          {!!deliveryRates.length && <Text style={s.reviewRates}>{deliveryRates.filter((rate) => String(rate.amount).trim()).length} tarif(s) de livraison renseigné(s)</Text>}
          <View style={s.helperCard}>
            <Ionicons name="shield-checkmark-outline" size={17} color={selectedTheme.primaryColor} />
            <Text style={s.helperText}>Les coordonnées de contact sont réservées à l’administration et ne sont pas affichées sur la boutique.</Text>
          </View>
        </View>
      );
    }
  };

  return (
    <SellerPage
      navigation={navigation}
      active="shop"
      footer={(
        <View style={s.footerWrap}>
          {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
          <View style={s.actions}>
            <Btn
              light
              t={stepIndex === 0 ? 'Annuler' : 'Retour'}
              icon={stepIndex === 0 ? 'close-outline' : 'chevron-back'}
              onPress={() => stepIndex === 0 ? navigation.goBack() : moveToStep(stepIndex - 1)}
              style={s.actionButton}
            />
            <Btn
              t={stepIndex === SHOP_SETUP_STEPS.length - 1 ? (shop ? 'Enregistrer' : 'Créer ma boutique') : 'Continuer'}
              icon={stepIndex === SHOP_SETUP_STEPS.length - 1 ? 'checkmark' : 'arrow-forward'}
              onPress={continueStep}
              tone="blue"
              style={s.actionButton}
            />
          </View>
          <Text style={s.footer}>ÉTAPE {stepIndex + 1} SUR {SHOP_SETUP_STEPS.length} · Vous pourrez modifier ces informations plus tard.</Text>
        </View>
      )}
    >
      {shop && !shopIsPublic && (
        <View style={s.visibilityCard}>
          <View style={s.visibilityHeading}>
            <Ionicons name={shopIsRestricted ? 'alert-circle-outline' : 'eye-off-outline'} size={21} color={colors.muted} />
            <View style={s.visibilityCopy}>
              <Text style={s.visibilityTitle}>
                {shopIsRestricted
                  ? 'Boutique indisponible'
                  : hasVerifiedKyc ? 'Votre boutique est prête' : 'Vérification KYC requise'}
              </Text>
              <Text style={s.visibilityText}>
                {shopIsRestricted
                  ? shop.status === 'paused'
                    ? 'La boutique est suspendue et ne peut pas être rendue publique actuellement.'
                    : 'La boutique ne peut pas être rendue publique actuellement.'
                  : hasVerifiedKyc
                    ? 'Votre boutique est actuellement en mode privé. Cliquez sur Paramètres pour la rendre publique.'
                    : 'Votre boutique restera privée jusqu’à l’approbation de votre KYC.'}
              </Text>
            </View>
          </View>
        </View>
      )}
      <View style={s.wizardMeta}>
        <View style={s.metaRow}>
          <Text style={s.eyebrow}>{shop ? 'MODIFIER LA BOUTIQUE' : 'CRÉATION DE LA BOUTIQUE'}</Text>
          <Text style={s.stepCount}>{stepIndex + 1} / {SHOP_SETUP_STEPS.length}</Text>
        </View>
        <View style={s.progressRow}>
          {SHOP_SETUP_STEPS.map((step, index) => (
            <View key={step.title} style={[s.progressSegment, index <= stepIndex && s.progressActive]} />
          ))}
        </View>
      </View>

      <Animated.View
        style={{
          opacity: transition,
          transform: [{ translateX: transition.interpolate({ inputRange: [0, 1], outputRange: [15, 0] }) }],
        }}
      >
        {renderStep()}
      </Animated.View>
      {shop && (
        <Btn
          light
          tone="blue"
          t="Paramètres de la boutique"
          icon="settings-outline"
          onPress={openShopSettings}
        />
      )}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (settingsBusy) return;
          setSettingsOpen(false);
          setSettingsView('main');
        }}
      >
        <KeyboardAvoidingView
          style={s.settingsOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => {
              if (settingsBusy) return;
              setSettingsOpen(false);
              setSettingsView('main');
            }}
            accessibilityRole="button"
            accessibilityLabel="Fermer les paramètres de la boutique"
          />
          <View
            style={[
              s.settingsModal,
              { paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 48 : 20) + 18 },
            ]}
          >
            <View style={s.settingsHeader}>
              <Text style={s.settingsTitle}>
                {settingsView === 'main' ? 'Paramètres de la boutique' : 'Confirmer la suppression'}
              </Text>
              <Pressable
                onPress={() => {
                  if (settingsBusy) return;
                  if (settingsView === 'delete') {
                    setSettingsView('main');
                    setSettingsError('');
                    return;
                  }
                  setSettingsOpen(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={settingsView === 'main' ? 'Fermer' : 'Retour aux paramètres'}
                hitSlop={10}
              >
                <Ionicons name={settingsView === 'main' ? 'close' : 'arrow-back'} size={22} color={colors.forest} />
              </Pressable>
            </View>
            {settingsView === 'main' ? (
              <ScrollView
                style={s.settingsScroll}
                contentContainerStyle={s.settingsBody}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={s.settingsShopName}>{shop?.name}</Text>
                <Text style={s.settingsDescription}>
                  {shopIsPublic
                    ? 'Votre boutique est publique auprès des clients.'
                    : shopIsRestricted
                      ? shop.status === 'paused'
                        ? 'Votre boutique est suspendue et ne peut pas être publiée actuellement.'
                        : 'Votre boutique ne peut pas être publiée actuellement.'
                      : hasVerifiedKyc
                        ? 'Votre boutique est actuellement en mode privé. Vous pouvez la rendre publique dès maintenant.'
                        : 'Votre KYC doit être approuvé avant de pouvoir rendre la boutique publique.'}
                </Text>
                <Btn
                  light
                  tone="blue"
                  t={shopIsPublic ? 'Passer la boutique en privé' : 'Rendre la boutique publique'}
                  icon={shopIsPublic ? 'eye-off-outline' : 'eye-outline'}
                  disabled={settingsBusy || shopIsRestricted || (!shopIsPublic && !hasVerifiedKyc)}
                  onPress={changeShopVisibility}
                />
                {shopIsRestricted && (
                  <Text style={s.settingsHint}>
                    {shop.status === 'paused'
                      ? 'La boutique est suspendue par TEKO.'
                      : 'La publication de cette boutique est bloquée.'}
                  </Text>
                )}
                {!shopIsRestricted && !hasVerifiedKyc && !shopIsPublic && (
                  <Text style={s.settingsHint}>
                    Votre vérification KYC doit être approuvée avant de rendre la boutique publique.
                  </Text>
                )}
                <Btn
                  light
                  tone="blue"
                  t="Localisations et réseaux"
                  icon="location-outline"
                  disabled={settingsBusy}
                  onPress={() => {
                    setSettingsOpen(false);
                    setSettingsView('main');
                    setStepIndex(4);
                  }}
                />
                <View style={s.settingsDivider} />
                <Text style={s.deleteHeading}>Supprimer la boutique</Text>
                <Text style={s.settingsDescription}>
                  La boutique sera retirée de votre espace. Les commandes et l’historique financier seront conservés.
                </Text>
                <Btn
                  tone="red"
                  t="Supprimer la boutique"
                  icon="trash-outline"
                  disabled={settingsBusy}
                  onPress={() => {
                    setSettingsView('delete');
                    setDeleteConfirmationName('');
                    setSettingsError('');
                  }}
                />
                {settingsError ? <Text style={s.settingsError}>{settingsError}</Text> : null}
              </ScrollView>
            ) : (
              <ScrollView
                style={s.settingsScroll}
                contentContainerStyle={s.settingsBody}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={s.settingsDescription}>
                  Saisissez le nom exact de « {shop?.name} » pour confirmer. La suppression sera refusée s’il reste une commande en cours, un paiement impayé ou un remboursement en attente.
                </Text>
                <TextInput
                  value={deleteConfirmationName}
                  onChangeText={(value) => {
                    setDeleteConfirmationName(value);
                    setSettingsError('');
                  }}
                  placeholder={shop?.name || 'Nom de la boutique'}
                  placeholderTextColor={colors.muted}
                  autoCapitalize="words"
                  autoCorrect={false}
                  editable={!settingsBusy}
                  style={s.deleteNameInput}
                  accessibilityLabel="Saisir le nom de la boutique pour confirmer"
                />
                {settingsError ? <Text style={s.settingsError}>{settingsError}</Text> : null}
                <Btn
                  light
                  tone="blue"
                  t="Annuler"
                  icon="close-outline"
                  disabled={settingsBusy}
                  onPress={() => {
                    setSettingsView('main');
                    setSettingsError('');
                  }}
                />
                <Btn
                  tone="red"
                  t={settingsBusy ? 'Suppression…' : 'Confirmer la suppression'}
                  icon={settingsBusy ? 'hourglass-outline' : 'trash-outline'}
                  disabled={settingsBusy || deleteConfirmationName.trim().normalize('NFC').toLocaleLowerCase('fr') !== String(shop?.name || '').trim().normalize('NFC').toLocaleLowerCase('fr')}
                  onPress={confirmShopDeletion}
                />
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  visibilityCard: { gap: 12, padding: 14, borderRadius: 17, backgroundColor: '#F5F8F5', borderWidth: 1, borderColor: '#DCE9DF' },
  visibilityHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  visibilityCopy: { flex: 1, gap: 4 },
  visibilityTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  visibilityText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  settingsOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12, 24, 18, 0.48)' },
  settingsModal: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 28, gap: 16, maxHeight: '85%' },
  settingsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  settingsTitle: { color: colors.forest, fontSize: 18, fontWeight: '900', flex: 1 },
  settingsBody: { gap: 12, paddingBottom: 12 },
  settingsScroll: { flexShrink: 1 },
  settingsShopName: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  settingsDescription: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  settingsHint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  settingsDivider: { height: 1, backgroundColor: '#E7ECE8', marginVertical: 2 },
  deleteHeading: { color: '#A52F37', fontSize: 14, fontWeight: '900' },
  deleteNameInput: { borderWidth: 1, borderColor: '#D8E0DA', borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13, color: colors.forest, fontSize: 15 },
  settingsError: { color: '#A52F37', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  wizardMeta: { gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  stepCount: { color: '#276EF1', fontSize: 11, fontWeight: '900' },
  progressRow: { flexDirection: 'row', gap: 4 },
  progressSegment: { flex: 1, height: 5, borderRadius: 4, backgroundColor: '#E9EAF0' },
  progressActive: { backgroundColor: '#276EF1' },
  stepBody: { gap: 13 },
  sectionLead: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  descriptionInput: { marginTop: 1 },
  counter: { alignSelf: 'flex-end', marginTop: -9, color: colors.muted, fontSize: 10 },
  tipCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 13, borderRadius: 15, backgroundColor: '#FFF5EC', borderWidth: 1, borderColor: '#F8E4D3' },
  tipText: { flex: 1, color: '#5F4A3A', fontSize: 11, lineHeight: 17 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 9 },
  categoryTile: { width: '48.5%', minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 7, padding: 9, borderRadius: 16, backgroundColor: '#F8F8FA', borderWidth: 1, borderColor: '#ECECF0' },
  categoryTileSelected: { backgroundColor: '#FFF8F2', borderColor: '#E95F00' },
  categoryIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  categoryLabel: { flex: 1, color: colors.black, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  categoryLabelSelected: { color: '#19352B', fontWeight: '900' },
  selectionCount: { color: '#276EF1', fontSize: 11, fontWeight: '800' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  themeCard: { width: '48.5%', padding: 9, borderRadius: 17, borderWidth: 1, borderColor: '#E6E7EB' },
  themeCardSelected: { borderWidth: 2, borderColor: '#276EF1' },
  themePreview: { height: 86, justifyContent: 'space-between', padding: 10, borderRadius: 11 },
  themePreviewName: { color: colors.white, fontSize: 12, fontWeight: '900' },
  themeSwatches: { flexDirection: 'row', gap: 6 },
  themeSwatch: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.65)' },
  themeNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginTop: 8 },
  themeName: { flex: 1, color: colors.black, fontSize: 12, fontWeight: '900' },
  themeDescription: { color: colors.muted, fontSize: 10, lineHeight: 14, marginTop: 3 },
  identityStep: { gap: 15 },
  identityIntro: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 2 },
  identityIntroIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  identityIntroCopy: { flex: 1, gap: 4 },
  identityEyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  identityTitle: { color: colors.forest, fontSize: 18, lineHeight: 23, fontWeight: '900' },
  identityDescription: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  identityPreviewCard: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 17, borderRadius: 22, borderWidth: 1, borderColor: '#E5EAE6' },
  identityPreviewEyebrow: { alignSelf: 'flex-start', color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  identityPreviewTile: { width: 82, height: 82, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 25, borderWidth: 3, borderColor: colors.white },
  identityPreviewImage: { width: '100%', height: '100%', padding: 8 },
  identityPreviewName: { maxWidth: '92%', marginTop: 2, color: colors.forest, fontSize: 15, fontWeight: '900' },
  identityPreviewCaption: { color: colors.muted, fontSize: 10 },
  bannerUploadSection: { gap: 10, padding: 13, borderRadius: 18, backgroundColor: '#F8F9F8', borderWidth: 1, borderColor: '#E5EAE6' },
  bannerPreview: { width: '100%', aspectRatio: 16 / 7, overflow: 'hidden', justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  bannerPreviewImage: { width: '100%', height: '100%' },
  bannerPreviewFallback: { alignItems: 'center', gap: 6 },
  bannerPreviewText: { fontSize: 11, fontWeight: '700' },
  logoUploadCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 19, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E6ECE7' },
  logoUploadCopy: { flex: 1, gap: 5 },
  logoUploadTitle: { color: colors.black, fontSize: 14, fontWeight: '900' },
  logoUploadSub: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  logoUploadButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.forest },
  uploadButtonText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  helperNote: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  removeLogoButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 5 },
  removeLogoText: { color: '#A33B3B', fontSize: 11, fontWeight: '700' },
  iconPicker: { gap: 11, padding: 14, borderRadius: 18, backgroundColor: '#F7F9F7', borderWidth: 1, borderColor: '#E8EDE9' },
  iconPickerHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  iconPickerTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  iconPickerSub: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  iconOption: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#E0E6E1', backgroundColor: colors.white },
  iconOptionSelected: { borderColor: colors.forest, backgroundColor: '#E8F2EA' },
  searchBox: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: '#E3E4E8', backgroundColor: colors.white },
  searchInput: { flex: 1, paddingVertical: 9, color: colors.black, fontSize: 12 },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  cityTile: { width: '48.5%', minHeight: 49, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1, borderColor: '#ECECF0', backgroundColor: '#F8F8FA' },
  cityTileSelected: { backgroundColor: '#19352B', borderColor: '#19352B' },
  cityLabel: { flex: 1, color: colors.black, fontSize: 12, fontWeight: '700' },
  cityLabelSelected: { color: colors.white },
  customCityRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  customCityInput: { flex: 1 },
  addCityButton: { width: 46, height: 46, marginBottom: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#276EF1' },
  rateRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  rateArea: { flex: 1.05, minWidth: 0, minHeight: 48, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 13, backgroundColor: '#F4F5F7', borderWidth: 1, borderColor: '#E7E8EB' },
  rateAreaText: { color: colors.black, fontSize: 12, fontWeight: '700' },
  rateAmount: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, borderRadius: 13, backgroundColor: '#F4F5F7', borderWidth: 1, borderColor: '#E7E8EB' },
  rateInput: { flex: 1, flexShrink: 1, minWidth: 0, width: 0, paddingVertical: 10, color: colors.black, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  currency: { flexShrink: 0, color: colors.muted, fontSize: 10, fontWeight: '800' },
  removeRateButton: { width: 30, flexShrink: 0, height: 44, alignItems: 'center', justifyContent: 'center' },
  addRateForm: { gap: 4, marginTop: 3 },
  addRateButton: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 6 },
  addRateText: { color: '#276EF1', fontSize: 12, fontWeight: '900' },
  deliverySummary: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 11, borderRadius: 13, backgroundColor: '#EEF4FF' },
  deliverySummaryText: { flex: 1, color: '#354867', fontSize: 11, lineHeight: 16 },
  finalPreview: { gap: 11, padding: 13, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1 },
  finalBanner: { borderRadius: 12 },
  helperText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  finalPreviewCopy: { flex: 1, minWidth: 0, gap: 3 },
  finalPreviewEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  finalPreviewName: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  finalPreviewDescription: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  finalPreviewCategories: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  reviewLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 5 },
  reviewLineText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  reviewRates: { color: colors.muted, fontSize: 10 },
  helperCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 14, backgroundColor: '#EEF4FF' },
  error: { padding: 10, borderRadius: 10, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  footerWrap: { gap: 8, paddingTop: 8 },
  actions: { flexDirection: 'row', gap: 9 },
  actionButton: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
  footer: { color: colors.muted, textAlign: 'center', fontSize: 9, lineHeight: 14 },
});
