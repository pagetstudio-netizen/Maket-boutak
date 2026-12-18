import React, { useEffect, useRef, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { colors } from '../theme';
import { useCart } from '../cart';
import { reportClientActionError } from '../tekoApi';
import { Btn, confirmAction, SelectField } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';
import { formatReverseGeocodeAddress, getReadableAddressLabel } from '../locationDisplay.mjs';
import { getShopShareUrl, recordShopShareEvent } from '../shareLinks.mjs';

const regions = ['Maritime', 'Plateaux', 'Centrale', 'Kara', 'Savanes'];
const socialFields = [
  ['facebook', 'Facebook', 'Lien ou nom de page'],
  ['instagram', 'Instagram', '@votrecompte'],
  ['tiktok', 'TikTok', '@votrecompte'],
  ['youtube', 'YouTube', 'Lien de chaîne'],
];

function displayBirthDate(value = '') {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  return value;
}

function parseBirthDate(value) {
  const match = String(value).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  if (date > new Date()) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function birthDateToDate(value) {
  const normalized = parseBirthDate(displayBirthDate(value));
  if (!normalized) return new Date();
  const [year, month, day] = normalized.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function formatBirthDate(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).padStart(4, '0');
  return `${day}/${month}/${year}`;
}

function formatLocalISODate(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function IOSBirthDatePicker({ value, onValueChange }) {
  const DateTimePicker = require('@react-native-community/datetimepicker').default;
  return (
    <DateTimePicker
      testID="birth-date-native-picker"
      value={value}
      mode="date"
      display="spinner"
      minimumDate={new Date(1900, 0, 1)}
      maximumDate={new Date()}
      onValueChange={onValueChange}
    />
  );
}

export function SellerPersonalInfoScreen({ navigation }) {
  const { user, updateProfile } = useCart();
  const [name, setName] = useState(user?.name || '');
  const [gender, setGender] = useState(user?.gender || '');
  const [birthDate, setBirthDate] = useState(displayBirthDate(user?.birthDate || ''));
  const [birthDatePickerVisible, setBirthDatePickerVisible] = useState(false);
  const [birthDatePickerDraft, setBirthDatePickerDraft] = useState(() => birthDateToDate(user?.birthDate || ''));
  const [birthDatePickerChanged, setBirthDatePickerChanged] = useState(false);
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [error, setError] = useState('');
  const setField = (setter, value) => {
    setter(value);
    setError('');
  };
  const openBirthDatePicker = () => {
    setError('');
    const initialDate = birthDateToDate(birthDate);
    if (Platform.OS === 'android') {
      const { DateTimePickerAndroid } = require('@react-native-community/datetimepicker');
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'default',
        minimumDate: new Date(1900, 0, 1),
        maximumDate: new Date(),
        onValueChange: (_event, selectedDate) => {
          if (selectedDate) setField(setBirthDate, formatBirthDate(selectedDate));
        },
      });
      return;
    }
    setBirthDatePickerDraft(initialDate);
    setBirthDatePickerChanged(false);
    setBirthDatePickerVisible(true);
  };
  const closeBirthDatePicker = (saveSelection) => {
    if (saveSelection && birthDatePickerChanged) {
      setField(setBirthDate, formatBirthDate(birthDatePickerDraft));
    }
    setBirthDatePickerVisible(false);
  };

  const save = async () => {
    setError('');
    if (name.trim().length < 2) return setError('Saisissez votre nom complet.');
    if (!gender) return setError('Sélectionnez votre genre.');
    const normalizedBirthDate = parseBirthDate(birthDate);
    if (!normalizedBirthDate) return setError('Saisissez une date de naissance valide au format JJ/MM/AAAA.');
    if (phone.replace(/\D/g, '').length < 8) return setError('Saisissez un numéro de téléphone valide.');
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Vérifiez le format de votre adresse e-mail.');
    }
    const saved = await updateProfile({
      name: name.trim(),
      gender,
      birthDate: normalizedBirthDate,
      phone: phone.trim(),
      email: email.trim(),
    });
    if (!saved) return setError('Ce numéro ou cette adresse e-mail est déjà associé à un autre compte.');
  };

  return (
    <SellerPage navigation={navigation} active="more">
      <View style={s.header}>
        <Text style={s.eyebrow}>COMPTE VENDEUR</Text>
        <Text style={s.title}>Informations personnelles</Text>
        <Text style={s.subtitle}>Ces coordonnées servent à gérer votre compte vendeur.</Text>
      </View>
      {!user ? (
        <>
          <SellerNotice title="Connexion nécessaire">Connectez-vous pour consulter ou modifier vos informations.</SellerNotice>
          <Btn tone="blue" t="Se connecter" icon="log-in-outline" onPress={() => navigation.navigate('Login')} />
        </>
      ) : (
        <>
          <SellerField label="Nom complet *" placeholder="Votre nom" value={name} onChangeText={(value) => setField(setName, value)} autoCapitalize="words" maxLength={90} />
          <SelectField
            label="Genre *"
            value={gender}
            options={['Homme', 'Garçon', 'Femme', 'Fille', 'Autre / préfère ne pas préciser']}
            onChange={(value) => setField(setGender, value)}
            placeholder="Sélectionner le genre"
          />
          <View style={s.birthDateField}>
            <Text style={s.birthDateLabel}>Date de naissance *</Text>
            {Platform.OS === 'web' ? (
              <input
                type="date"
                aria-label="Date de naissance"
                data-testid="birth-date-web-picker"
                value={parseBirthDate(birthDate) || ''}
                min="1900-01-01"
                max={formatLocalISODate(new Date())}
                onChange={(event) => setField(setBirthDate, displayBirthDate(event.currentTarget.value))}
                style={{
                  width: '100%',
                  minHeight: 58,
                  boxSizing: 'border-box',
                  padding: '0 16px',
                  border: `1px solid ${colors.line}`,
                  borderRadius: 15,
                  backgroundColor: colors.white,
                  color: colors.forest,
                  fontSize: 16,
                  fontFamily: 'inherit',
                }}
              />
            ) : (
              <>
                <Pressable
                  testID="birth-date-native-trigger"
                  onPress={openBirthDatePicker}
                  style={s.birthDateInput}
                  accessibilityRole="button"
                  accessibilityLabel={birthDate ? `Date de naissance : ${birthDate}. Modifier` : 'Choisir la date de naissance'}
                >
                  <Text style={[s.birthDateValue, !birthDate && s.birthDatePlaceholder]}>
                    {birthDate || 'JJ/MM/AAAA'}
                  </Text>
                  <Ionicons name="calendar-outline" size={20} color={colors.muted} />
                </Pressable>
                {Platform.OS === 'ios' && birthDatePickerVisible && (
                  <View style={s.birthDatePickerPanel}>
                    <View style={s.birthDatePickerActions}>
                      <Pressable onPress={() => closeBirthDatePicker(false)} accessibilityRole="button">
                        <Text style={s.birthDatePickerCancel}>Annuler</Text>
                      </Pressable>
                      <Pressable onPress={() => closeBirthDatePicker(true)} accessibilityRole="button">
                        <Text style={s.birthDatePickerDone}>Valider</Text>
                      </Pressable>
                    </View>
                    <IOSBirthDatePicker
                      value={birthDatePickerDraft}
                      onValueChange={(_event, selectedDate) => {
                        if (selectedDate) {
                          setBirthDatePickerDraft(selectedDate);
                          setBirthDatePickerChanged(true);
                        }
                      }}
                    />
                  </View>
                )}
              </>
            )}
          </View>
          <SellerField label="Numéro de téléphone *" placeholder="+228…" value={phone} onChangeText={(value) => setField(setPhone, value)} keyboardType="phone-pad" />
          <SellerField label="Adresse e-mail (facultative)" placeholder="nom@exemple.tg" value={email} onChangeText={(value) => setField(setEmail, value)} keyboardType="email-address" autoCapitalize="none" />
          {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
          <Btn t="Enregistrer les informations" icon="checkmark" tone="blue" onPress={save} />
        </>
      )}
    </SellerPage>
  );
}

export function SellerShopDetailsScreen({ navigation }) {
  const { sv, updateShop, showActionFeedback } = useCart();
  const shop = sv.shop;
  const [social, setSocial] = useState({ facebook: '', instagram: '', tiktok: '', youtube: '', ...(shop?.social || {}) });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const shareInProgress = useRef(false);
  const lastShareStartedAt = useRef(0);
  const [sharing, setSharing] = useState(false);
  const [shopShareUrl, setShopShareUrl] = useState('');
  const [shareUrlLoading, setShareUrlLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setShopShareUrl('');
    if (!shop?.id) {
      setShareUrlLoading(false);
      return () => { active = false; };
    }
    setShareUrlLoading(true);
    getShopShareUrl(shop.id)
      .then((url) => { if (active) setShopShareUrl(url); })
      .catch(() => { if (active) setError('Le partage n’est pas encore activé.'); })
      .finally(() => { if (active) setShareUrlLoading(false); });
    return () => { active = false; };
  }, [shop?.id]);

  const saveSocial = async () => {
    if (!shop) return;
    const saved = await updateShop({ social: Object.fromEntries(Object.entries(social).map(([key, value]) => [key, value.trim()])) });
    if (!saved) {
      setError('Impossible d’enregistrer les liens. Réessayez.');
      setMessage('');
      return;
    }
    setMessage('Liens enregistrés.');
    setError('');
  };

  const shopLink = shopShareUrl || (shareUrlLoading ? 'Préparation du lien…' : 'Lien de partage indisponible');

  const shareLink = async () => {
    if (!shop || shareInProgress.current || Date.now() - lastShareStartedAt.current < 1000) return;
    shareInProgress.current = true;
    lastShareStartedAt.current = Date.now();
    setSharing(true);
    try {
      if (shop.status !== 'published' || shop.visibility === 'private') {
        throw new Error('Publiez la boutique et rendez-la publique avant de partager son lien.');
      }
      const url = await getShopShareUrl(shop.id);
      setShopShareUrl(url);
      const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : Platform.OS === 'web' ? 'web' : 'other';
      void recordShopShareEvent(shop.id, 'link_generated', platform).catch(() => {});
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        showActionFeedback('Lien copié', 'Le lien de partage de la boutique est prêt.', 'copy-outline');
        return;
      }
      const result = await Share.share({ title: shop.name, message: url });
      if (result.action === Share.sharedAction) showActionFeedback('Boutique partagée', `Le lien de ${shop.name} a été partagé.`, 'share-social-outline');
    } catch (shareError) {
      reportClientActionError('share', shareError);
      showActionFeedback('Partage indisponible', 'Le lien n’a pas pu être copié ou partagé. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      shareInProgress.current = false;
      setSharing(false);
    }
  };

  return (
    <SellerPage navigation={navigation} active="shop">
      <View style={s.header}>
        <Text style={s.eyebrow}>APRÈS LA CRÉATION</Text>
        <Text style={s.title}>Compléter ma boutique</Text>
        <Text style={s.subtitle}>Ajoutez les lieux où vous accueillez vos clients et vos liens publics.</Text>
      </View>
      {!shop ? (
        <>
          <SellerNotice title="Créez d’abord votre boutique">Vous pourrez ensuite ajouter plusieurs localisations et vos réseaux sociaux.</SellerNotice>
          <Btn tone="blue" t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
        </>
      ) : (
        <>
          <View style={s.shopCard}>
            <View style={[s.shopMark, { backgroundColor: shop.logo?.color || colors.green }]}>
              <Ionicons name={shop.logo?.icon || 'storefront-outline'} size={23} color={colors.black} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.shopName}>{shop.name}</Text>
              <Text style={s.shopMeta}>{(shop.locations || []).length} point{(shop.locations || []).length === 1 ? '' : 's'} de vente</Text>
            </View>
          </View>
          <SellerSectionTitle>Localisations</SellerSectionTitle>
          {(shop.locations || []).length > 0 ? (shop.locations || []).map((location) => (
            <View key={location.id} style={s.locationCard}>
              <View style={s.actionIcon}>
                <Ionicons name={location.coordinates ? 'navigate' : 'location-outline'} size={20} color={colors.forest} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.actionTitle}>{location.label || location.place}</Text>
                <Text style={s.actionSub}>{location.place}{location.label ? ` · ${location.placeType}` : ''}, région {location.region}</Text>
                {!!location.address && <Text style={s.actionSub}>{location.address}</Text>}
              </View>
            </View>
          )) : (
            <SellerNotice title="Aucune localisation enregistrée">
              Ajoutez les lieux de vente de votre boutique pour qu’ils apparaissent ici.
            </SellerNotice>
          )}
          <Pressable style={s.actionCard} onPress={() => navigation.navigate('SellerShop', { initialStep: 4 })} accessibilityRole="button">
            <View style={s.actionIcon}><Ionicons name="location-outline" size={22} color={colors.forest} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.actionTitle}>Gérer les lieux de la boutique</Text>
              <Text style={s.actionSub}>Ajoutez une région et une ville, un village ou un lieu personnalisé.</Text>
            </View>
            <Ionicons name="chevron-forward" size={19} color={colors.muted} />
          </Pressable>
          <Btn light tone="blue" t="Demander la certification" icon="ribbon-outline" onPress={() => navigation.navigate('Certification')} />

          <SellerSectionTitle>Réseaux sociaux</SellerSectionTitle>
          {socialFields.map(([key, label, placeholder]) => (
            <SellerField
              key={key}
              label={label}
              placeholder={placeholder}
              value={social[key] || ''}
              onChangeText={(value) => { setSocial((current) => ({ ...current, [key]: value })); setMessage(''); }}
              autoCapitalize="none"
            />
          ))}
          {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
          {!!message && <Text style={s.successText} accessibilityLiveRegion="polite">{message}</Text>}
          <Btn light tone="blue" t="Enregistrer les liens" icon="save-outline" onPress={saveSocial} />

          <SellerSectionTitle>Lien de la boutique</SellerSectionTitle>
          <View style={s.linkCard}>
            <View style={s.linkIcon}><Ionicons name="link-outline" size={20} color={colors.forest} /></View>
            <Text selectable style={s.linkText}>{shopLink}</Text>
            <Pressable onPress={shareLink} disabled={sharing} style={s.copyButton} accessibilityRole="button" accessibilityLabel="Copier ou partager le lien de la boutique" accessibilityState={{ disabled: sharing }}>
              <Ionicons name="copy-outline" size={19} color={colors.forest} />
            </Pressable>
          </View>
          <SellerNotice title="Lien public TEKO">
            Le lien ouvre directement cette boutique dans TEKO lorsqu’elle est installée. Après une installation manuelle, le client doit ouvrir de nouveau le lien.
          </SellerNotice>
          <Btn t={sharing ? 'Préparation en cours…' : 'Copier ou partager le lien'} icon="share-outline" tone="orange" onPress={shareLink} />
        </>
      )}
    </SellerPage>
  );
}

function emptyLocationForm() {
  return { region: '', placeType: '', place: '', label: '', address: '', coordinates: null };
}

export function SellerLocationsScreen({ navigation }) {
  const { sv, updateShop } = useCart();
  const shop = sv.shop;
  const [form, setForm] = useState(emptyLocationForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [gpsMessage, setGpsMessage] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);

  const setValue = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
  };

  const captureGps = async () => {
    if (gpsBusy) return;
    setGpsBusy(true);
    setGpsMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setGpsMessage('La localisation est facultative. Vous pouvez continuer sans GPS.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      let place = null;
      try {
        [place] = await Location.reverseGeocodeAsync(coordinates);
      } catch {}
      const city = getReadableAddressLabel(place?.city) || getReadableAddressLabel(place?.subregion);
      const district = getReadableAddressLabel(place?.district);
      const detectedRegion = getReadableAddressLabel(place?.region)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('fr');
      const matchingRegion = regions.find((region) => detectedRegion.includes(
        region.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr'),
      )) || '';
      const locationLabel = formatReverseGeocodeAddress(place);
      setForm((current) => ({
        ...current,
        coordinates,
        region: current.region || matchingRegion,
        placeType: current.placeType || (city ? 'Ville ou village' : ''),
        place: current.place || city,
        address: current.address || district,
      }));
      setGpsMessage(locationLabel
        ? `Lieu détecté : ${locationLabel}. Vérifiez les informations avant d’enregistrer.`
        : 'Position enregistrée. Renseignez manuellement la région, la ville et le quartier.');
    } catch {
      setGpsMessage('Position indisponible. Vous pouvez enregistrer le lieu sans GPS.');
    } finally {
      setGpsBusy(false);
    }
  };

  const persistLocations = (locations) => {
    const city = locations.map((item) => `${item.place}, ${item.region}`).join(' · ');
    updateShop({ locations, city, address: locations[0] ? { ...(shop?.address || {}), ...locations[0] } : shop?.address || {} });
  };

  const saveLocation = () => {
    if (!shop) return;
    if (!form.region) return setError('Sélectionnez la région de ce point de vente.');
    if (!form.placeType) return setError('Choisissez « Ville ou village » ou « Lieu personnalisé ».');
    if (!form.place.trim()) return setError('Indiquez la ville, le village ou le lieu personnalisé.');
    const current = shop.locations || [];
    const location = {
      ...form,
      id: editingId || `location-${Date.now()}`,
      place: form.place.trim(),
      label: form.label.trim(),
      address: form.address.trim(),
    };
    const next = editingId
      ? current.map((item) => item.id === editingId ? location : item)
      : [...current, location];
    persistLocations(next);
    setForm(emptyLocationForm());
    setEditingId(null);
    setError('');
    setGpsMessage('');
  };

  const editLocation = (location) => {
    setForm({
      region: location.region || '',
      placeType: location.placeType || '',
      place: location.place || '',
      label: location.label || '',
      address: location.address || '',
      coordinates: location.coordinates || null,
    });
    setEditingId(location.id);
    setGpsMessage('');
    setError('');
  };

  const removeLocation = (location) => confirmAction({
    title: 'Supprimer ce lieu ?',
    message: `${location.place}, ${location.region} sera retiré de la boutique.`,
    confirmLabel: 'Supprimer',
    icon: 'location-outline',
    onConfirm: () => persistLocations((shop.locations || []).filter((item) => item.id !== location.id)),
  });

  if (!shop) {
    return (
      <SellerPage navigation={navigation} active="shop">
        <SellerNotice title="Boutique requise">Créez votre boutique avant d’ajouter des lieux de vente.</SellerNotice>
        <Btn tone="blue" t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      </SellerPage>
    );
  }

  return (
    <SellerPage navigation={navigation} active="shop">
      <View style={s.header}>
        <Text style={s.eyebrow}>POINTS DE VENTE</Text>
        <Text style={s.title}>Localisations</Text>
        <Text style={s.subtitle}>Chaque lieu doit avoir une région et une ville, un village ou un nom personnalisé.</Text>
      </View>
      {!!(shop.locations || []).length && (
        <>
          <SellerSectionTitle>Lieux enregistrés · {shop.locations.length}</SellerSectionTitle>
          {(shop.locations || []).map((location) => (
            <View key={location.id} style={s.locationCard}>
              <View style={s.actionIcon}><Ionicons name={location.coordinates ? 'navigate' : 'location-outline'} size={21} color={colors.forest} /></View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.actionTitle}>{location.label || location.place}</Text>
                <Text style={s.actionSub}>{location.place}{location.label ? ` · ${location.placeType}` : ''}, région {location.region}</Text>
                {!!location.address && <Text style={s.actionSub}>{location.address}</Text>}
              </View>
              <Pressable onPress={() => editLocation(location)} style={[s.miniButton, s.miniButtonBlue]} accessibilityRole="button" accessibilityLabel={`Modifier ${location.place}`}>
                <Ionicons name="create-outline" size={18} color={colors.forest} />
              </Pressable>
              <Pressable onPress={() => removeLocation(location)} style={[s.miniButton, s.miniButtonRed]} accessibilityRole="button" accessibilityLabel={`Supprimer ${location.place}`}>
                <Ionicons name="trash-outline" size={18} color="#A33B3B" />
              </Pressable>
            </View>
          ))}
        </>
      )}
      {!((shop.locations || []).length) && (
        <SellerNotice title="Aucune localisation enregistrée">
          Ajoutez votre premier lieu de vente. Les localisations enregistrées apparaîtront ici.
        </SellerNotice>
      )}
      <Btn light tone="blue" t="Demander la certification" icon="ribbon-outline" onPress={() => navigation.navigate('Certification')} />
      <SellerSectionTitle>{editingId ? 'Modifier un lieu' : 'Ajouter un lieu'}</SellerSectionTitle>
      <SelectField
        label="Région *"
        value={form.region}
        options={regions}
        onChange={(value) => setValue('region', value)}
        placeholder="Choisir une région"
      />
      <SelectField
        label="Type de lieu *"
        value={form.placeType}
        options={['Ville ou village', 'Lieu personnalisé']}
        onChange={(value) => setValue('placeType', value)}
        placeholder="Choisir un type de lieu"
      />
      <SellerField
        label={form.placeType === 'Lieu personnalisé' ? 'Nom du lieu *' : form.placeType === 'Ville ou village' ? 'Ville ou village *' : 'Nom du lieu *'}
        placeholder={form.placeType === 'Lieu personnalisé' ? 'Ex. Boutique du grand marché' : form.placeType === 'Ville ou village' ? 'Ex. Lomé, Kpalimé, village…' : 'Choisissez d’abord le type de lieu'}
        value={form.place}
        onChangeText={(value) => setValue('place', value)}
        maxLength={90}
      />
      <SellerField label="Nom du point de vente (facultatif)" placeholder="Ex. Boutique principale" value={form.label} onChangeText={(value) => setValue('label', value)} maxLength={60} />
      <SellerField label="Quartier, adresse ou repère (facultatif)" placeholder="Ex. Bè-Kpota, près du marché" value={form.address} onChangeText={(value) => setValue('address', value)} maxLength={160} />
      <Btn light tone="blue" t={gpsBusy ? 'Recherche GPS…' : 'Ajouter une position GPS (facultatif)'} icon="navigate-outline" onPress={captureGps} style={gpsBusy && { opacity: 0.65 }} />
      {!!gpsMessage && <Text style={s.helperText} accessibilityLiveRegion="polite">{gpsMessage}</Text>}
      {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <View style={s.buttonRow}>
        {editingId && <Btn light tone="red" t="Annuler" icon="close-outline" onPress={() => { setEditingId(null); setForm(emptyLocationForm()); setError(''); }} style={{ flex: 1 }} />}
        <Btn tone="orange" t={editingId ? 'Enregistrer le lieu' : 'Ajouter ce lieu'} icon={editingId ? 'checkmark' : 'add'} onPress={saveLocation} style={{ flex: 1 }} />
      </View>
      <SellerNotice title="Sélection obligatoire">
        Pour chaque adresse, choisissez une région puis renseignez une ville, un village ou un lieu personnalisé. Le GPS reste facultatif.
      </SellerNotice>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  birthDateField: { gap: 7 },
  birthDateLabel: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  birthDateInput: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  birthDateValue: { flex: 1, color: colors.forest, fontSize: 16 },
  birthDatePlaceholder: { color: colors.muted },
  birthDatePickerPanel: { padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  birthDatePickerActions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, paddingBottom: 6 },
  birthDatePickerCancel: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  birthDatePickerDone: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  header: { gap: 4, paddingTop: 2 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { color: colors.forest, fontSize: 23, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  error: { color: '#A33B3B', fontSize: 12, lineHeight: 17 },
  success: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 11, borderRadius: 13, backgroundColor: '#E7F4E5' },
  successText: { color: '#167348', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  shopCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  shopMark: { width: 45, height: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  shopName: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  shopMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  actionCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  actionIcon: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#E2EEF0' },
  actionTitle: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  actionSub: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  linkCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  linkIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#FBE8D9' },
  linkText: { flex: 1, color: colors.forest, fontSize: 11 },
  copyButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E2EEF0' },
  locationCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  miniButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  miniButtonBlue: { backgroundColor: '#E2EEF0' },
  miniButtonRed: { backgroundColor: '#FCE8E9' },
  helperText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  buttonRow: { flexDirection: 'row', gap: 8 },
});
