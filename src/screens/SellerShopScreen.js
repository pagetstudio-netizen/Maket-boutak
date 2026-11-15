import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { colors, accent } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';

const logoIcons = ['storefront', 'shirt', 'phone-portrait', 'restaurant', 'flower', 'home'];
const logoColors = [colors.green, accent.gold, accent.coral, accent.blue, accent.violet, accent.orange];
const defaults = { facebook: '', instagram: '', tiktok: '', youtube: '' };

export function SellerShop({ navigation }) {
  const { sv, saveShop, user, hasVerifiedKyc } = useCart();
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

  return (
    <SellerPage navigation={navigation} active="shop" showMenu={false}>
      <SellerNotice
        title={hasVerifiedKyc ? 'Boutique en brouillon local' : 'Vérification d’identité en attente'}
        tone={hasVerifiedKyc ? 'info' : 'warning'}
      >
        {hasVerifiedKyc
          ? 'Vos changements restent sur cet appareil pendant la session et ne sont pas encore synchronisés.'
          : 'Vous pouvez préparer la boutique. Elle restera en brouillon et ne sera pas visible par les clients tant que la vérification réelle et la synchronisation ne seront pas disponibles.'}
      </SellerNotice>

      <View style={s.preview}>
        <View style={[s.logoPreview, { backgroundColor: logoColor }]}>
          <Ionicons name={icon} size={34} color={colors.black} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.previewTitle}>{name.trim() || 'Nom de la boutique'}</Text>
          <Text style={s.previewSub}>{city.trim() || 'Ville ou commune'} · Brouillon</Text>
        </View>
        <Ionicons name="create-outline" size={20} color={colors.forest} />
      </View>

      <SellerSectionTitle>Identité de la boutique</SellerSectionTitle>
      <SellerField
        label="Nom de la boutique *"
        placeholder="Ex. Atelier Afi"
        value={name}
        onChangeText={(value) => { setName(value); setError(''); }}
        maxLength={60}
      />
      <SellerField
        label="Description détaillée"
        placeholder="Présentez vos produits, votre savoir-faire et ce qui distingue votre boutique."
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={800}
      />
      <Text style={s.counter}>{description.length}/800 caractères</Text>

      <Text style={s.label}>Icône de la boutique</Text>
      <View style={s.iconRow}>
        {logoIcons.map((item) => (
          <Pressable
            key={item}
            onPress={() => setIcon(item)}
            style={[s.iconOption, icon === item && s.optionSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: icon === item }}
            accessibilityLabel={`Choisir l’icône ${item}`}
          >
            <Ionicons name={item} size={22} color={icon === item ? colors.green : colors.forest} />
          </Pressable>
        ))}
      </View>
      <Text style={s.label}>Couleur de l’icône</Text>
      <View style={s.colorRow}>
        {logoColors.map((color) => (
          <Pressable
            key={color}
            onPress={() => setLogoColor(color)}
            style={[s.colorOption, { backgroundColor: color }, logoColor === color && s.colorSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: logoColor === color }}
            accessibilityLabel="Choisir cette couleur"
          />
        ))}
      </View>

      <SellerSectionTitle>Coordonnées</SellerSectionTitle>
      <SellerField label="Téléphone" placeholder="+228…" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <SellerField label="WhatsApp" placeholder="+228…" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />
      <SellerField label="Adresse e-mail" placeholder="boutique@exemple.tg" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />

      <SellerSectionTitle>Adresse et localisation</SellerSectionTitle>
      <SellerNotice>
        L’adresse peut être saisie à la main. La position du téléphone est facultative et n’est demandée qu’après votre action.
      </SellerNotice>
      <Btn
        light
        icon={locationBusy ? 'time-outline' : 'navigate-outline'}
        t={locationBusy ? 'Recherche de la position…' : 'Utiliser la position du téléphone'}
        onPress={captureLocation}
        style={locationBusy && { opacity: 0.65 }}
      />
      {!!locationMessage && <Text style={s.locationMessage}>{locationMessage}</Text>}
      {!!coordinates && (
        <View style={s.coordinates}>
          <Ionicons name="location-outline" size={17} color={colors.forest} />
          <Text style={s.coordinatesText}>Position capturée; l’adresse reste modifiable.</Text>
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

      <SellerSectionTitle>Réseaux sociaux</SellerSectionTitle>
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

      {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <Btn t="Enregistrer le brouillon" icon="save-outline" onPress={save} />
      <Text style={s.footer}>Enregistré uniquement en mémoire pendant cette session.</Text>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  logoPreview: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  previewTitle: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  previewSub: { marginTop: 3, color: colors.muted, fontSize: 11 },
  label: { marginTop: 2, color: colors.forest, fontSize: 13, fontWeight: '800' },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: { width: 47, height: 45, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  optionSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  colorOption: { width: 34, height: 34, borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  colorSelected: { borderColor: colors.black, transform: [{ scale: 1.08 }] },
  counter: { alignSelf: 'flex-end', marginTop: -10, color: colors.muted, fontSize: 10 },
  locationMessage: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  coordinates: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10, borderRadius: 12, backgroundColor: '#EAF4D9' },
  coordinatesText: { color: colors.forest, fontSize: 11, fontWeight: '600' },
  error: { padding: 10, borderRadius: 10, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12 },
  footer: { color: colors.muted, textAlign: 'center', fontSize: 11, lineHeight: 17 },
});
