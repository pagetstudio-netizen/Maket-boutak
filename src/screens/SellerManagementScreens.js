import React, { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn, confirmAction } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';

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

export function SellerPersonalInfoScreen({ navigation }) {
  const { user, updateProfile } = useCart();
  const [name, setName] = useState(user?.name || '');
  const [gender, setGender] = useState(user?.gender || '');
  const [birthDate, setBirthDate] = useState(displayBirthDate(user?.birthDate || ''));
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const setField = (setter, value) => {
    setter(value);
    setError('');
    setSuccess('');
  };

  const save = () => {
    setError('');
    setSuccess('');
    if (name.trim().length < 2) return setError('Saisissez votre nom complet.');
    if (!gender) return setError('Sélectionnez votre genre.');
    const normalizedBirthDate = parseBirthDate(birthDate);
    if (!normalizedBirthDate) return setError('Saisissez une date de naissance valide au format JJ/MM/AAAA.');
    if (phone.replace(/\D/g, '').length < 8) return setError('Saisissez un numéro de téléphone valide.');
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Vérifiez le format de votre adresse e-mail.');
    }
    const saved = updateProfile({
      name: name.trim(),
      gender,
      birthDate: normalizedBirthDate,
      phone: phone.trim(),
      email: email.trim(),
    });
    if (!saved) return setError('Ce numéro ou cette adresse e-mail est déjà associé à un autre compte.');
    setSuccess('Informations enregistrées dans cette session.');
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
          <Btn t="Se connecter" icon="log-in-outline" onPress={() => navigation.navigate('Login')} />
        </>
      ) : (
        <>
          <SellerField label="Nom complet *" placeholder="Votre nom" value={name} onChangeText={(value) => setField(setName, value)} autoCapitalize="words" maxLength={90} />
          <SellerSectionTitle>Genre *</SellerSectionTitle>
          <View style={s.choiceRow}>
            {['Homme', 'Garçon', 'Femme', 'Fille', 'Autre / préfère ne pas préciser'].map((item) => (
              <Pressable
                key={item}
                onPress={() => setField(setGender, item)}
                style={[s.choice, gender === item && s.choiceSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected: gender === item }}
              >
                <Text style={[s.choiceText, gender === item && s.choiceTextSelected]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <SellerField
            label="Date de naissance *"
            placeholder="JJ/MM/AAAA"
            value={birthDate}
            onChangeText={(value) => setField(setBirthDate, value.replace(/[^\d/]/g, '').slice(0, 10))}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
          <SellerField label="Numéro de téléphone *" placeholder="+228…" value={phone} onChangeText={(value) => setField(setPhone, value)} keyboardType="phone-pad" />
          <SellerField label="Adresse e-mail (facultative)" placeholder="nom@exemple.tg" value={email} onChangeText={(value) => setField(setEmail, value)} keyboardType="email-address" autoCapitalize="none" />
          {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
          {!!success && <View style={s.success}><Ionicons name="checkmark-circle-outline" size={19} color="#167348" /><Text style={s.successText}>{success}</Text></View>}
          <SellerNotice title="Enregistrement local">
            Les modifications sont conservées dans l’application pendant cette session; elles ne sont pas encore synchronisées avec un serveur.
          </SellerNotice>
          <Btn t="Enregistrer les informations" icon="checkmark" onPress={save} />
        </>
      )}
    </SellerPage>
  );
}

export function SellerShopDetailsScreen({ navigation }) {
  const { sv, updateShop } = useCart();
  const shop = sv.shop;
  const [social, setSocial] = useState({ facebook: '', instagram: '', tiktok: '', youtube: '', ...(shop?.social || {}) });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const saveSocial = () => {
    if (!shop) return;
    updateShop({ social: Object.fromEntries(Object.entries(social).map(([key, value]) => [key, value.trim()])) });
    setMessage('Liens enregistrés dans cette session.');
    setError('');
  };

  const shopLink = () => {
    const id = encodeURIComponent(shop?.id || 'ma-boutique');
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/boutique/${id}`;
    }
    return `teko://boutique/${id}`;
  };

  const shareLink = async () => {
    const url = shopLink();
    setMessage('');
    setError('');
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setMessage('Lien copié. Le domaine public pourra être défini plus tard.');
        return;
      }
      await Share.share({ title: shop.name, message: url });
      setMessage('Le lien a été transmis au menu de partage.');
    } catch {
      setError('Le lien n’a pas pu être copié ou partagé. Réessayez.');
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
          <Btn t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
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
          <Pressable style={s.actionCard} onPress={() => navigation.navigate('SellerLocations')} accessibilityRole="button">
            <View style={s.actionIcon}><Ionicons name="location-outline" size={22} color={colors.forest} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.actionTitle}>Gérer les lieux de la boutique</Text>
              <Text style={s.actionSub}>Ajoutez une région et une ville, un village ou un lieu personnalisé.</Text>
            </View>
            <Ionicons name="chevron-forward" size={19} color={colors.muted} />
          </Pressable>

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
          <Btn light t="Enregistrer les liens" icon="save-outline" onPress={saveSocial} />

          <SellerSectionTitle>Lien de la boutique</SellerSectionTitle>
          <View style={s.linkCard}>
            <View style={s.linkIcon}><Ionicons name="link-outline" size={20} color={colors.forest} /></View>
            <Text selectable style={s.linkText}>{shopLink()}</Text>
            <Pressable onPress={shareLink} style={s.copyButton} accessibilityRole="button" accessibilityLabel="Copier ou partager le lien de la boutique">
              <Ionicons name="copy-outline" size={19} color={colors.forest} />
            </Pressable>
          </View>
          <SellerNotice title="Lien provisoire">
            Le lien utilise l’adresse actuelle de l’application. Le domaine public sera défini plus tard; les données de boutique restent locales à cette session.
          </SellerNotice>
          <Btn t="Copier ou partager le lien" icon="share-outline" onPress={shareLink} />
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
      setForm((current) => ({
        ...current,
        coordinates: { latitude: position.coords.latitude, longitude: position.coords.longitude },
      }));
      setGpsMessage('Coordonnées GPS ajoutées. La région et le nom du lieu restent à sélectionner.');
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
    onConfirm: () => persistLocations((shop.locations || []).filter((item) => item.id !== location.id)),
  });

  if (!shop) {
    return (
      <SellerPage navigation={navigation} active="shop">
        <SellerNotice title="Boutique requise">Créez votre boutique avant d’ajouter des lieux de vente.</SellerNotice>
        <Btn t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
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
              <Pressable onPress={() => editLocation(location)} style={s.miniButton} accessibilityRole="button" accessibilityLabel={`Modifier ${location.place}`}>
                <Ionicons name="create-outline" size={18} color={colors.forest} />
              </Pressable>
              <Pressable onPress={() => removeLocation(location)} style={s.miniButton} accessibilityRole="button" accessibilityLabel={`Supprimer ${location.place}`}>
                <Ionicons name="trash-outline" size={18} color="#A33B3B" />
              </Pressable>
            </View>
          ))}
        </>
      )}
      <SellerSectionTitle>{editingId ? 'Modifier un lieu' : 'Ajouter un lieu'}</SellerSectionTitle>
      <Text style={s.fieldLabel}>Région *</Text>
      <View style={s.regionGrid}>
        {regions.map((region) => (
          <Pressable
            key={region}
            onPress={() => setValue('region', region)}
            style={[s.regionChip, form.region === region && s.regionChipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: form.region === region }}
          >
            <Text style={[s.regionText, form.region === region && s.regionTextActive]}>{region}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.fieldLabel}>Type de lieu *</Text>
      <View style={s.choiceRow}>
        {['Ville ou village', 'Lieu personnalisé'].map((item) => (
          <Pressable
            key={item}
            onPress={() => setValue('placeType', item)}
            style={[s.choice, form.placeType === item && s.choiceSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: form.placeType === item }}
          >
            <Text style={[s.choiceText, form.placeType === item && s.choiceTextSelected]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      <SellerField
        label={form.placeType === 'Lieu personnalisé' ? 'Nom du lieu *' : form.placeType === 'Ville ou village' ? 'Ville ou village *' : 'Nom du lieu *'}
        placeholder={form.placeType === 'Lieu personnalisé' ? 'Ex. Boutique du grand marché' : form.placeType === 'Ville ou village' ? 'Ex. Lomé, Kpalimé, village…' : 'Choisissez d’abord le type de lieu'}
        value={form.place}
        onChangeText={(value) => setValue('place', value)}
        maxLength={90}
      />
      <SellerField label="Nom du point de vente (facultatif)" placeholder="Ex. Boutique principale" value={form.label} onChangeText={(value) => setValue('label', value)} maxLength={60} />
      <SellerField label="Quartier, adresse ou repère (facultatif)" placeholder="Ex. Bè-Kpota, près du marché" value={form.address} onChangeText={(value) => setValue('address', value)} maxLength={160} />
      <Btn light t={gpsBusy ? 'Recherche GPS…' : 'Ajouter une position GPS (facultatif)'} icon="navigate-outline" onPress={captureGps} style={gpsBusy && { opacity: 0.65 }} />
      {!!gpsMessage && <Text style={s.helperText} accessibilityLiveRegion="polite">{gpsMessage}</Text>}
      {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <View style={s.buttonRow}>
        {editingId && <Btn light t="Annuler" icon="close-outline" onPress={() => { setEditingId(null); setForm(emptyLocationForm()); setError(''); }} style={{ flex: 1 }} />}
        <Btn t={editingId ? 'Enregistrer le lieu' : 'Ajouter ce lieu'} icon={editingId ? 'checkmark' : 'add'} onPress={saveLocation} style={{ flex: 1 }} />
      </View>
      <SellerNotice title="Sélection obligatoire">
        Pour chaque adresse, choisissez une région puis renseignez une ville, un village ou un lieu personnalisé. Le GPS reste facultatif.
      </SellerNotice>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  header: { gap: 4, paddingTop: 2 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { color: colors.forest, fontSize: 23, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 39, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  choiceSelected: { borderColor: colors.forest, backgroundColor: colors.softGreen },
  choiceText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  choiceTextSelected: { color: colors.forest, fontWeight: '900' },
  fieldLabel: { color: colors.forest, fontSize: 12, fontWeight: '800', marginBottom: -6 },
  error: { color: '#A33B3B', fontSize: 12, lineHeight: 17 },
  success: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 11, borderRadius: 13, backgroundColor: '#E7F4E5' },
  successText: { color: '#167348', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  shopCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  shopMark: { width: 45, height: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  shopName: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  shopMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  actionCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  actionIcon: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  actionTitle: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  actionSub: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  linkCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  linkIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.softGreen },
  linkText: { flex: 1, color: colors.forest, fontSize: 11 },
  copyButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#F0F5E9' },
  regionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  regionChip: { minWidth: '30%', alignItems: 'center', justifyContent: 'center', minHeight: 39, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  regionChipActive: { borderColor: colors.forest, backgroundColor: colors.forest },
  regionText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  regionTextActive: { color: colors.green, fontWeight: '900' },
  locationCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  miniButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.canvas },
  helperText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  buttonRow: { flexDirection: 'row', gap: 8 },
});
