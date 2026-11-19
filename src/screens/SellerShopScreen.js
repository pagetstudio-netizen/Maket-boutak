import React, { useRef, useState } from 'react';
import { Animated, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, accent } from '../theme';
import { useCart } from '../cart';
import { Btn, SelectField } from '../ui';
import { SellerField, SellerPage, SellerSectionTitle } from './SellerShared';
import { categories as productCategories } from '../demo';
import { DIGITAL_STORE_CATEGORY } from '../digitalProducts.mjs';

const logoIcons = [
  ['storefront', 'Boutique'],
  ['shirt', 'Mode'],
  ['phone-portrait', 'Électronique'],
  ['restaurant', 'Alimentation'],
  ['flower', 'Beauté'],
  ['home', 'Maison'],
];
const logoColors = [colors.green, accent.gold, accent.coral, accent.blue, accent.violet, accent.orange];
const defaults = { facebook: '', instagram: '', tiktok: '', youtube: '' };
const storeCategoryOptions = [
  ...productCategories.filter((category) => category.name !== DIGITAL_STORE_CATEGORY).map((category) => category.name),
  DIGITAL_STORE_CATEGORY,
];
const steps = [
  { title: 'Présentation', subtitle: 'Présentez votre boutique aux clients.', icon: 'storefront-outline' },
  { title: 'Identité visuelle', subtitle: 'Choisissez un symbole et une couleur.', icon: 'color-palette-outline' },
  { title: 'Coordonnées', subtitle: 'Ajoutez les moyens de vous contacter.', icon: 'call-outline' },
];

export function SellerShop({ navigation, route }) {
  const { sv, saveShop, user } = useCart();
  const shop = route?.params?.createNew ? null : sv.shop;
  const [name, setName] = useState(shop?.name || '');
  const [description, setDescription] = useState(shop?.description || shop?.desc || '');
  const [phone, setPhone] = useState(shop?.phone || user?.phone || '');
  const [email, setEmail] = useState(shop?.email || user?.email || '');
  const [whatsapp, setWhatsapp] = useState(shop?.whatsapp || '');
  const [selectedCategories, setSelectedCategories] = useState(
    Array.isArray(shop?.categories) && shop.categories.length
      ? shop.categories
      : shop?.category ? [shop.category] : [],
  );
  const [icon, setIcon] = useState(shop?.logo?.icon || 'storefront');
  const [logoColor, setLogoColor] = useState(shop?.logo?.color || colors.green);
  const [error, setError] = useState('');
  const [stepIndex, setStepIndex] = useState(0);
  const transition = useRef(new Animated.Value(1)).current;
  const [transitioning, setTransitioning] = useState(false);

  const moveToStep = (nextStep) => {
    if (transitioning || nextStep < 0 || nextStep >= steps.length) return;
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

  const save = () => {
    if (name.trim().length < 2) return setError('Saisissez le nom de votre boutique.');
    if (!selectedCategories.length) return setError('Choisissez au moins une catégorie pour votre boutique.');
    setError('');
    saveShop({
      id: shop?.id,
      reference: shop?.reference,
      name: name.trim(),
      description: description.trim(),
      desc: description.trim(),
      category: selectedCategories[0],
      categories: selectedCategories,
      digitalSalesEnabled: selectedCategories.includes(DIGITAL_STORE_CATEGORY),
      phone: phone.trim(),
      email: email.trim(),
      whatsapp: whatsapp.trim(),
      city: shop?.city || '',
      address: shop?.address || {},
      locations: shop?.locations || [],
      social: shop?.social || { ...defaults },
      logo: { icon, color: logoColor },
    });
    navigation.goBack();
  };

  const continueStep = () => {
    setError('');
    if (stepIndex === 0 && name.trim().length < 2) {
      setError('Saisissez le nom de votre boutique avant de continuer.');
      return;
    }
    if (stepIndex === 0 && !selectedCategories.length) {
      setError('Choisissez au moins une catégorie pour votre boutique.');
      return;
    }
    if (stepIndex === steps.length - 1) {
      save();
      return;
    }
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
          <Text style={s.categoryHelp}>Sélectionnez une ou plusieurs catégories. Choisissez aussi « Produits digitaux » pour proposer des fichiers numériques.</Text>
          <SelectField
            label="Catégories de la boutique *"
            value={selectedCategories}
            options={storeCategoryOptions}
            onChange={(value) => { setSelectedCategories(value); setError(''); }}
            multiple
            searchable
            placeholder="Choisir une ou plusieurs catégories"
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
        </View>
      );
    }

    if (stepIndex === 1) {
      return (
        <View style={s.stepBody}>
          <SelectField
            label="Icône de la boutique"
            value={icon}
            options={logoIcons.map(([value, label]) => ({ value, label, icon: value }))}
            onChange={setIcon}
            placeholder="Choisir un symbole"
          />
          <SelectField
            label="Couleur principale"
            value={logoColor}
            options={logoColors.map((color, index) => ({ value: color, label: `Couleur ${index + 1}`, color }))}
            onChange={setLogoColor}
          />
        </View>
      );
    }

    if (stepIndex === 2) {
      return (
        <View style={s.stepBody}>
          <SellerField label="Téléphone (facultatif)" placeholder="+228…" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <SellerField label="WhatsApp (facultatif)" placeholder="+228…" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />
          <SellerField label="Adresse e-mail (facultative)" placeholder="boutique@exemple.tg" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <View style={s.finalPreview}>
            <View style={[s.reviewLogo, { backgroundColor: logoColor }]}><Ionicons name={icon} size={25} color={colors.black} /></View>
            <View style={s.finalPreviewCopy}>
              <Text style={s.finalPreviewEyebrow}>APERÇU DE LA BOUTIQUE</Text>
              <Text style={s.finalPreviewName}>{name.trim() || 'Nom de la boutique'}</Text>
              <Text style={s.finalPreviewCategories} numberOfLines={2}>{selectedCategories.join(' · ') || 'Catégories à choisir'}</Text>
              <Text style={s.finalPreviewDescription} numberOfLines={3}>{description.trim() || 'Description à compléter après la création.'}</Text>
            </View>
          </View>
          <View style={s.helperCard}>
            <Ionicons name="lock-closed-outline" size={17} color={colors.forest} />
            <Text style={s.helperText}>Les lieux, réseaux sociaux et autres informations se configurent après la création.</Text>
          </View>
        </View>
      );
    }
  };

  return (
    <SellerPage navigation={navigation} active="shop">
      <View style={s.wizardMeta}>
        <View style={s.metaRow}>
          <Text style={s.eyebrow}>{shop ? 'MODIFIER LA BOUTIQUE' : 'CRÉATION DE LA BOUTIQUE'}</Text>
          <Text style={s.stepCount}>Étape {stepIndex + 1} sur {steps.length}</Text>
        </View>
        <View style={s.progressRow}>
          {steps.map((step, index) => (
            <View key={step.title} style={[s.progressSegment, index <= stepIndex && s.progressActive]} />
          ))}
        </View>
        <View style={s.titleRow}>
          <View style={s.titleIcon}><Ionicons name={steps[stepIndex].icon} size={22} color={colors.forest} /></View>
          <View style={s.titleCopy}>
            <Text style={s.stepTitle}>{steps[stepIndex].title}</Text>
            <Text style={s.stepSubtitle}>{steps[stepIndex].subtitle}</Text>
          </View>
        </View>
      </View>

      <View style={s.preview}>
        <View style={[s.logoPreview, { backgroundColor: logoColor }]}>
          <Ionicons name={icon} size={22} color={colors.black} />
        </View>
        <View style={s.previewCopy}>
          <Text style={s.previewEyebrow}>APERÇU</Text>
          <Text style={s.previewTitle} numberOfLines={1}>{name.trim() || 'Nom de la boutique'}</Text>
          <Text style={s.previewSub} numberOfLines={1}>{shop?.city || 'Localisations après création'}</Text>
        </View>
        <Ionicons name="eye-outline" size={19} color={colors.muted} />
      </View>

      <Animated.View
        style={{
          opacity: transition,
          transform: [{ translateX: transition.interpolate({ inputRange: [0, 1], outputRange: [15, 0] }) }],
        }}
      >
        {renderStep()}
      </Animated.View>

      {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <View style={s.actions}>
        <Btn
          light
          t={stepIndex === 0 ? 'Annuler' : 'Retour'}
          icon={stepIndex === 0 ? 'close-outline' : 'arrow-back-outline'}
          onPress={() => stepIndex === 0 ? navigation.goBack() : moveToStep(stepIndex - 1)}
          style={s.actionButton}
        />
        <Btn
          t={stepIndex === steps.length - 1 ? (shop ? 'Enregistrer' : 'Créer la boutique') : 'Continuer'}
          icon={stepIndex === steps.length - 1 ? 'checkmark' : 'arrow-forward'}
          onPress={continueStep}
          tone="blue"
          style={s.actionButton}
        />
      </View>
      <Text style={s.footer}>La région, les villes et les réseaux sociaux se règlent après la création.</Text>
      {shop && (
        <Btn light tone="blue" t="Configurer les localisations et les réseaux" icon="location-outline" onPress={() => navigation.navigate('SellerShopDetails')} />
      )}
    </SellerPage>
  );
}

const s = StyleSheet.create({
  wizardMeta: { gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  stepCount: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  progressRow: { flexDirection: 'row', gap: 5 },
  progressSegment: { flex: 1, height: 4, borderRadius: 4, backgroundColor: '#E5E8E7' },
  progressActive: { backgroundColor: colors.forest },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 2 },
  titleIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  titleCopy: { flex: 1, gap: 3 },
  stepTitle: { color: colors.forest, fontSize: 19, fontWeight: '900' },
  stepSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  logoPreview: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  previewCopy: { flex: 1, minWidth: 0, gap: 2 },
  previewEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  previewTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  previewSub: { color: colors.muted, fontSize: 10 },
  stepBody: { gap: 12 },
  categoryHelp: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: -7 },
  descriptionInput: { marginTop: 1 },
  counter: { alignSelf: 'flex-end', marginTop: -9, color: colors.muted, fontSize: 10 },
  helperCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 14, backgroundColor: colors.softGreen },
  helperText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  finalPreview: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  finalPreviewCopy: { flex: 1, minWidth: 0, gap: 3 },
  finalPreviewEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  finalPreviewName: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  finalPreviewDescription: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  finalPreviewCategories: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  reviewLogo: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  error: { padding: 10, borderRadius: 10, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 9, marginTop: 3 },
  actionButton: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
  footer: { color: colors.muted, textAlign: 'center', fontSize: 11, lineHeight: 17 },
});
