import React, { useRef, useState } from 'react';
import { Animated, View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { colors, accent } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';
import { SellerField, SellerPage, SellerSectionTitle } from './SellerShared';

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
const steps = [
  { title: 'Présentation', subtitle: 'Présentez votre boutique aux clients.', icon: 'storefront-outline' },
  { title: 'Identité visuelle', subtitle: 'Choisissez un symbole et une couleur.', icon: 'color-palette-outline' },
  { title: 'Coordonnées', subtitle: 'Ajoutez les moyens de vous contacter.', icon: 'call-outline' },
  { title: 'Localisation', subtitle: 'Indiquez où se trouve votre boutique.', icon: 'location-outline' },
  { title: 'Réseaux sociaux', subtitle: 'Ajoutez vos pages pour être retrouvé.', icon: 'share-social-outline' },
  { title: 'Récapitulatif', subtitle: 'Relisez les informations avant de continuer.', icon: 'checkmark-circle-outline' },
];

export function SellerShop({ navigation }) {
  const { sv, saveShop, user } = useCart();
  const shop = sv.shop;
  const address = shop?.address || {};
  const [name, setName] = useState(shop?.name || '');
  const [description, setDescription] = useState(shop?.description || shop?.desc || '');
  const [phone, setPhone] = useState(shop?.phone || user?.phone || '');
  const [email, setEmail] = useState(shop?.email || user?.email || '');
  const [whatsapp, setWhatsapp] = useState(shop?.whatsapp || '');
  const [city, setCity] = useState(address.city || shop?.city || '');
  const [neighborhood, setNeighborhood] = useState(address.neighborhood || '');
  const [street, setStreet] = useState(address.street || '');
  const [landmark, setLandmark] = useState(address.landmark || '');
  const [coordinates, setCoordinates] = useState(address.coordinates || null);
  const [social, setSocial] = useState({ ...defaults, ...shop?.social });
  const [icon, setIcon] = useState(shop?.logo?.icon || 'storefront');
  const [logoColor, setLogoColor] = useState(shop?.logo?.color || colors.green);
  const [locationMessage, setLocationMessage] = useState('');
  const [locationBusy, setLocationBusy] = useState(false);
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

  const captureLocation = async () => {
    if (locationBusy) return;
    setLocationBusy(true);
    setLocationMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationMessage('Accès à la position refusé. Vous pouvez continuer en saisissant l’adresse manuellement.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nextCoordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCoordinates(nextCoordinates);

      try {
        const places = await Location.reverseGeocodeAsync(nextCoordinates);
        const place = places?.[0];
        if (place) {
          setCity((current) => current || place.city || place.subregion || place.region || '');
          setNeighborhood((current) => current || place.district || place.subregion || '');
          setStreet((current) => current || [place.street, place.name].filter(Boolean).join(' '));
        }
      } catch {
        // Les coordonnées restent utilisables même si le service d’adresse ne répond pas.
      }
      setLocationMessage('Position enregistrée. Vérifiez et complétez l’adresse avant de sauvegarder.');
    } catch {
      setLocationMessage('Impossible de récupérer la position. Vous pouvez saisir l’adresse manuellement.');
    } finally {
      setLocationBusy(false);
    }
  };

  const save = () => {
    if (name.trim().length < 2) return setError('Saisissez le nom de votre boutique.');
    if (!city.trim()) return setError('Saisissez au moins la ville ou la commune.');
    setError('');
    saveShop({
      id: shop?.id,
      name: name.trim(),
      description: description.trim(),
      desc: description.trim(),
      phone: phone.trim(),
      email: email.trim(),
      whatsapp: whatsapp.trim(),
      city: [city, neighborhood].filter(Boolean).join(', '),
      address: {
        country: 'Togo',
        city: city.trim(),
        neighborhood: neighborhood.trim(),
        street: street.trim(),
        landmark: landmark.trim(),
        coordinates,
      },
      social: Object.fromEntries(Object.entries(social).map(([key, value]) => [key, value.trim()])),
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
    if (stepIndex === 3 && !city.trim()) {
      setError('Indiquez au moins la ville ou la commune.');
      return;
    }
    if (stepIndex === steps.length - 1) {
      save();
      return;
    }
    moveToStep(stepIndex + 1);
  };

  const renderSummaryRow = (label, value, targetStep) => (
    <View style={s.summaryRow} key={label}>
      <View style={s.summaryCopy}>
        <Text style={s.summaryLabel}>{label}</Text>
        <Text style={s.summaryValue}>{value || 'Non renseigné'}</Text>
      </View>
      <Pressable
        onPress={() => moveToStep(targetStep)}
        style={s.editButton}
        accessibilityRole="button"
        accessibilityLabel={`Modifier ${label.toLowerCase()}`}
      >
        <Text style={s.editText}>Modifier</Text>
      </Pressable>
    </View>
  );

  const locationSummary = [street, neighborhood, city].filter(Boolean).join(', ');
  const contactSummary = [phone, whatsapp, email].filter(Boolean).join(' · ');
  const socialSummary = Object.entries(social)
    .filter(([, value]) => String(value || '').trim())
    .map(([key, value]) => `${key}: ${String(value).trim()}`)
    .join(' · ');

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
        </View>
      );
    }

    if (stepIndex === 1) {
      return (
        <View style={s.stepBody}>
          <SellerSectionTitle>Choisissez une icône</SellerSectionTitle>
          <View style={s.iconGrid}>
            {logoIcons.map(([logoIcon, label]) => (
              <Pressable
                key={logoIcon}
                onPress={() => setIcon(logoIcon)}
                style={[s.iconOption, icon === logoIcon && s.iconOptionSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected: icon === logoIcon }}
                accessibilityLabel={`Choisir l’icône ${label}`}
              >
                <View style={[s.iconSample, { backgroundColor: logoColor }]}>
                  <Ionicons name={logoIcon} size={21} color={colors.black} />
                </View>
                <Text style={[s.iconLabel, icon === logoIcon && s.iconLabelSelected]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <SellerSectionTitle>Choisissez une couleur</SellerSectionTitle>
          <View style={s.colorRow}>
            {logoColors.map((color, index) => (
              <Pressable
                key={color}
                onPress={() => setLogoColor(color)}
                style={[s.colorOption, { backgroundColor: color }, logoColor === color && s.colorSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected: logoColor === color }}
                accessibilityLabel={`Choisir la couleur ${index + 1}`}
              >
                {logoColor === color && <Ionicons name="checkmark" size={17} color={colors.black} />}
              </Pressable>
            ))}
          </View>
        </View>
      );
    }

    if (stepIndex === 2) {
      return (
        <View style={s.stepBody}>
          <SellerField label="Téléphone" placeholder="+228…" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <SellerField label="WhatsApp" placeholder="+228…" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />
          <SellerField label="Adresse e-mail" placeholder="boutique@exemple.tg" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <View style={s.helperCard}>
            <Ionicons name="lock-closed-outline" size={17} color={colors.forest} />
            <Text style={s.helperText}>Ces coordonnées seront affichées sur la page de votre boutique.</Text>
          </View>
        </View>
      );
    }

    if (stepIndex === 3) {
      return (
        <View style={s.stepBody}>
          <View style={s.locationInfo}>
            <Ionicons name="navigate-outline" size={19} color={colors.forest} />
            <Text style={s.helperText}>Saisissez la ville ou utilisez la position du téléphone. Le GPS reste facultatif.</Text>
          </View>
          <Btn
            light
            icon={locationBusy ? 'time-outline' : 'navigate-outline'}
            t={locationBusy ? 'Recherche de la position…' : 'Utiliser ma position'}
            onPress={captureLocation}
            style={locationBusy && { opacity: 0.65 }}
          />
          {!!locationMessage && <Text style={s.locationMessage}>{locationMessage}</Text>}
          {!!coordinates && (
            <View style={s.coordinates}>
              <Ionicons name="checkmark-circle-outline" size={17} color={colors.forest} />
              <Text style={s.coordinatesText}>Position enregistrée. Vous pouvez modifier l’adresse.</Text>
            </View>
          )}
          <SellerField
            label="Ville ou commune *"
            placeholder="Ex. Lomé"
            value={city}
            onChangeText={(value) => { setCity(value); setError(''); }}
          />
          <SellerField label="Quartier" placeholder="Ex. Bè-Klikamé" value={neighborhood} onChangeText={setNeighborhood} />
          <SellerField label="Rue et numéro" placeholder="Ex. Rue des Écoles, n° 12" value={street} onChangeText={setStreet} />
          <SellerField label="Repère proche" placeholder="Ex. près du marché" value={landmark} onChangeText={setLandmark} />
        </View>
      );
    }

    if (stepIndex === 4) {
      return (
        <View style={s.stepBody}>
          <Text style={s.optionalIntro}>Ces liens sont facultatifs. Ajoutez ceux que vos clients peuvent consulter.</Text>
          {[
            ['facebook', 'Facebook', 'Lien ou nom de page'],
            ['instagram', 'Instagram', '@votrecompte'],
            ['tiktok', 'TikTok', '@votrecompte'],
            ['youtube', 'YouTube', 'Lien de chaîne'],
          ].map(([key, label, placeholder]) => (
            <SellerField
              key={key}
              label={label}
              placeholder={placeholder}
              value={social[key]}
              onChangeText={(value) => setSocial((current) => ({ ...current, [key]: value }))}
              autoCapitalize="none"
            />
          ))}
        </View>
      );
    }

    return (
      <View style={s.review}>
        <View style={s.reviewHero}>
          <View style={[s.reviewLogo, { backgroundColor: logoColor }]}>
            <Ionicons name={icon} size={27} color={colors.black} />
          </View>
          <View style={s.reviewHeroCopy}>
            <Text style={s.reviewEyebrow}>VOTRE BOUTIQUE</Text>
            <Text style={s.reviewName} numberOfLines={1}>{name.trim() || 'Nom de la boutique'}</Text>
            <Text style={s.reviewCity} numberOfLines={1}>{city.trim() || 'Ville ou commune'}</Text>
          </View>
          <Ionicons name="checkmark-circle" size={22} color="#1B8A55" />
        </View>
        {renderSummaryRow('Description', description, 0)}
        {renderSummaryRow('Coordonnées', contactSummary, 2)}
        {renderSummaryRow('Adresse', locationSummary, 3)}
        {renderSummaryRow('Réseaux sociaux', socialSummary, 4)}
        <View style={s.reviewHint}>
          <Ionicons name="information-circle-outline" size={18} color={colors.forest} />
          <Text style={s.helperText}>Vérifiez ces informations avant d’enregistrer votre boutique.</Text>
        </View>
      </View>
    );
  };

  return (
    <SellerPage navigation={navigation} active="shop">
      <View style={s.wizardMeta}>
        <View style={s.metaRow}>
          <Text style={s.eyebrow}>CRÉATION DE LA BOUTIQUE</Text>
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
          <Text style={s.previewSub} numberOfLines={1}>{city.trim() || 'Ville ou commune'}</Text>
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
          style={s.actionButton}
        />
      </View>
      <Text style={s.footer}>La boutique n’est pas encore reliée à Supabase.</Text>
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
  descriptionInput: { marginTop: 1 },
  counter: { alignSelf: 'flex-end', marginTop: -9, color: colors.muted, fontSize: 10 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: { flexGrow: 1, flexBasis: '30%', minWidth: 92, alignItems: 'center', gap: 6, paddingVertical: 9, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  iconOptionSelected: { borderColor: colors.forest, backgroundColor: '#F0F6E6' },
  iconSample: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  iconLabelSelected: { color: colors.forest, fontWeight: '900' },
  colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  colorOption: { width: 38, height: 38, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  colorSelected: { borderColor: colors.black, transform: [{ scale: 1.08 }] },
  helperCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 14, backgroundColor: colors.softGreen },
  helperText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16 },
  locationInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  locationMessage: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  coordinates: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10, borderRadius: 12, backgroundColor: colors.softGreen },
  coordinatesText: { flex: 1, color: colors.forest, fontSize: 11, fontWeight: '600' },
  optionalIntro: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  review: { gap: 10 },
  reviewHero: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 17, backgroundColor: colors.forest },
  reviewLogo: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  reviewHeroCopy: { flex: 1, minWidth: 0, gap: 3 },
  reviewEyebrow: { color: '#D1DED5', fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  reviewName: { color: colors.white, fontSize: 15, fontWeight: '900' },
  reviewCity: { color: '#D1DED5', fontSize: 11 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  summaryCopy: { flex: 1, minWidth: 0, gap: 4 },
  summaryLabel: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  summaryValue: { color: colors.forest, fontSize: 12, lineHeight: 17, fontWeight: '700' },
  editButton: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: colors.softGreen },
  editText: { color: colors.forest, fontSize: 10, fontWeight: '900' },
  reviewHint: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: 13, backgroundColor: colors.softGreen },
  error: { padding: 10, borderRadius: 10, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 9, marginTop: 3 },
  actionButton: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
  footer: { color: colors.muted, textAlign: 'center', fontSize: 11, lineHeight: 17 },
});
