import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Linking,
  Platform,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView, KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { colors, settingsPalette } from '../theme';
import { BackButton } from '../components/BackButton';
import { formatReverseGeocodeAddress } from '../locationDisplay.mjs';
import { getCurrentLocationPayload } from '../currentLocation';
import {
  createDeliveryAddressId,
  createEmptyDeliveryAddress,
  normalizeDeliveryAddress,
  normalizeSearch,
  TOGO_LOCALITIES,
  TOGO_REGIONS,
  validateDeliveryAddress,
} from '../deliveryAddresses.mjs';
import { confirmAction } from '../ui';

const MAX_ADDRESSES = 20;

function AddressPicker({ visible, title, options, selected, searchable, onClose, onSelect }) {
  const [query, setQuery] = useState('');
  const filteredOptions = useMemo(() => {
    const search = normalizeSearch(query);
    return search ? options.filter((option) => normalizeSearch(option).includes(search)) : options;
  }, [options, query]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.pickerBackdrop}>
        <Pressable
          style={styles.pickerScrim}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer la sélection"
        />
        <SafeAreaView edges={['bottom']} style={styles.pickerSheet}>
          <View style={styles.pickerHandle} />
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer">
              <Ionicons name="close" size={23} color={colors.forest} />
            </Pressable>
          </View>
          {searchable && (
            <View style={styles.searchField}>
              <Ionicons name="search-outline" size={19} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Rechercher une ville ou un village"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel="Rechercher une ville ou un village"
              />
              {!!query && (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Effacer la recherche"
                >
                  <Ionicons name="close-circle" size={19} color={colors.muted} />
                </Pressable>
              )}
            </View>
          )}
          <FlatList
            data={filteredOptions}
            keyExtractor={(option, index) => `${option}-${index}`}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={24}
            maxToRenderPerBatch={32}
            windowSize={9}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  setQuery('');
                  onSelect(item);
                }}
                style={styles.pickerOption}
                accessibilityRole="button"
                accessibilityState={{ selected: item === selected }}
              >
                <Text style={[styles.pickerOptionText, item === selected && styles.pickerOptionSelected]}>
                  {item}
                </Text>
                {item === selected && <Ionicons name="checkmark" size={20} color={settingsPalette.accent} />}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={styles.pickerEmpty}>Aucun lieu trouvé.</Text>}
          />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType, maxLength, autoCapitalize = 'words', testID, required = true, multiline = false }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}{required && <> <Text style={styles.required}>*</Text></>}</Text>
      <TextInput
        testID={testID}
        style={multiline ? styles.textArea : styles.textInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType || 'default'}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        returnKeyType={multiline ? 'default' : 'next'}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        accessibilityLabel={label}
      />
    </View>
  );
}

export default function DeliveryAddressesScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { user, saveDeliveryAddresses, showActionFeedback, updateCurrentLocation } = useCart();
  const addresses = Array.isArray(user?.deliveryAddresses) ? user.deliveryAddresses : [];
  const initialEditAddress = addresses.find((address) => String(address.id) === String(route?.params?.editAddressId)) || null;
  const [mode, setMode] = useState(() => (
    route?.params?.openNewAddress || initialEditAddress || !addresses.length ? 'form' : 'list'
  ));
  const [form, setForm] = useState(() => initialEditAddress
    ? normalizeDeliveryAddress(initialEditAddress)
    : {
      ...createEmptyDeliveryAddress(user?.phone),
      isDefault: route?.params?.returnToCheckout === true || addresses.length === 0,
    });
  const [editingId, setEditingId] = useState(() => String(initialEditAddress?.id || ''));
  const [activePicker, setActivePicker] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [locationNeedsSettings, setLocationNeedsSettings] = useState(false);

  const returnToCheckout = route?.params?.returnToCheckout === true;
  const openNewAddress = () => {
    if (addresses.length >= MAX_ADDRESSES) {
      showActionFeedback('Limite atteinte', `Vous pouvez enregistrer jusqu’à ${MAX_ADDRESSES} adresses.`, 'alert-circle-outline', 'warning');
      return;
    }
    setEditingId('');
    setForm({ ...createEmptyDeliveryAddress(user?.phone), isDefault: returnToCheckout || addresses.length === 0 });
    setError('');
    setMode('form');
  };
  const openEditAddress = (address) => {
    setEditingId(String(address.id));
    setForm(normalizeDeliveryAddress(address));
    setError('');
    setMode('form');
  };
  const updateField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setError('');
  };
  const detectCurrentLocation = async () => {
    if (detectingLocation) return;
    setDetectingLocation(true);
    setLocationMessage('');
    setLocationNeedsSettings(false);
    try {
      let position;
      if (Platform.OS === 'web') {
        position = await getCurrentLocationPayload();
      } else {
        let permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted && permission.canAskAgain) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        if (!permission.granted) {
          setLocationNeedsSettings(permission.canAskAgain === false);
          setLocationMessage(permission.canAskAgain === false
            ? 'Autorisez la localisation de TEKO dans les réglages de votre appareil.'
            : 'Autorisez la localisation ou saisissez votre adresse manuellement.');
          return;
        }
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        position = {
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
          accuracyMeters: Number.isFinite(current.coords.accuracy) ? current.coords.accuracy : null,
        };
      }
      const coordinates = { latitude: Number(position.latitude), longitude: Number(position.longitude) };
      let place = null;
      if (Platform.OS !== 'web') {
        try {
          [place] = await Location.reverseGeocodeAsync(coordinates);
        } catch {}
      }
      const detectedCity = String(place?.city || place?.subregion || place?.district || '').trim();
      const knownCity = TOGO_LOCALITIES.find((city) => normalizeSearch(city) === normalizeSearch(detectedCity)) || '';
      const detectedRegion = normalizeSearch(place?.region);
      const knownRegion = TOGO_REGIONS.find((region) => detectedRegion.includes(normalizeSearch(region))) || '';
      setForm((current) => ({
        ...current,
        coordinates,
        city: current.city || knownCity,
        region: current.region || knownRegion,
      }));
      await updateCurrentLocation({
        ...coordinates,
        accuracyMeters: position.accuracyMeters || null,
        city: place?.city || place?.district || null,
        region: place?.region || null,
        country: place?.country || null,
      });
      const readablePlace = formatReverseGeocodeAddress(place);
      setLocationMessage(readablePlace
        ? `Position détectée : ${readablePlace}. Vérifiez la région et la ville.`
        : 'Position détectée. Sélectionnez la région et la ville, puis précisez la rue ou le repère.');
    } catch {
      setLocationMessage('Position indisponible. Vérifiez que le GPS est activé ou saisissez votre adresse manuellement.');
    } finally {
      setDetectingLocation(false);
    }
  };
  const openLocationSettings = async () => {
    if (Platform.OS === 'web') return;
    try {
      await Linking.openSettings();
    } catch {
      setLocationMessage('Ouvrez les réglages de votre appareil puis autorisez la localisation pour TEKO.');
    }
  };
  const closeForm = () => {
    setError('');
    setMode(addresses.length ? 'list' : 'form');
    if (!addresses.length) navigation.goBack();
  };
  const save = async () => {
    if (saving) return;
    const validationMessage = validateDeliveryAddress(form);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    const address = {
      ...normalizeDeliveryAddress(form),
      id: editingId || createDeliveryAddressId(),
      country: 'Togo',
      countryCode: 'TG',
      isDefault: returnToCheckout || form.isDefault === true || addresses.length === 0,
    };
    let next = [
      ...addresses.filter((item) => String(item.id) !== address.id),
      address,
    ];
    if (address.isDefault) {
      next = next.map((item) => ({ ...item, isDefault: String(item.id) === address.id }));
    } else if (!next.some((item) => item.isDefault)) {
      next = next.map((item, index) => ({ ...item, isDefault: index === 0 }));
    }
    setSaving(true);
    const saved = await saveDeliveryAddresses(next);
    setSaving(false);
    if (!saved) return;
    setError('');
    if (returnToCheckout) {
      navigation.goBack();
      return;
    }
    showActionFeedback('Adresse enregistrée', 'Cette adresse est disponible pour vos prochains achats.', 'location-outline');
    setMode('list');
  };
  const setDefaultAddress = async (address) => {
    const next = addresses.map((item) => ({
      ...item,
      isDefault: String(item.id) === String(address.id),
    }));
    if (!await saveDeliveryAddresses(next)) return;
    if (returnToCheckout) {
      navigation.goBack();
      return;
    }
    showActionFeedback('Adresse sélectionnée', 'Elle sera utilisée pour vos prochains achats.', 'checkmark-circle-outline');
  };
  const deleteAddress = (address) => confirmAction({
    title: 'Supprimer cette adresse ?',
    message: 'Elle ne sera plus proposée pour vos prochains achats.',
    confirmLabel: 'Supprimer',
    icon: 'trash-outline',
    onConfirm: async () => {
      let next = addresses.filter((item) => String(item.id) !== String(address.id));
      if (address.isDefault && next.length) {
        next = next.map((item, index) => ({ ...item, isDefault: index === 0 }));
      }
      await saveDeliveryAddresses(next);
      if (!next.length) {
        setMode('form');
        setEditingId('');
        setForm(createEmptyDeliveryAddress(user?.phone));
      }
    },
  });

  const FormScroll = Platform.OS === 'web' ? ScrollView : KeyboardAwareScrollView;
  return (
    <SafeAreaView edges={['top']} style={styles.page}>
      <View style={styles.header}>
        <BackButton
          onPress={mode === 'form' && addresses.length ? closeForm : () => navigation.goBack()}
          color={colors.forest}
          inset={false}
          accessibilityLabel="Retour"
        />
        <Text style={styles.headerTitle}>Adresse de livraison</Text>
        {mode === 'list' ? (
          <Pressable
            onPress={openNewAddress}
            style={styles.headerAction}
            accessibilityRole="button"
            accessibilityLabel="Ajouter une adresse"
            testID="add-delivery-address"
          >
            <Ionicons name="add" size={25} color={colors.forest} />
          </Pressable>
        ) : <View style={styles.headerActionPlaceholder} />}
      </View>

      {mode === 'list' ? (
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 28 }]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.listIntro}>Choisissez l’adresse à utiliser pour vos prochains achats.</Text>
          {addresses.map((address) => (
            <View key={String(address.id)} style={styles.savedAddressCard}>
              <View style={styles.savedAddressHeading}>
                <View style={styles.savedAddressIcon}><Ionicons name="location-outline" size={20} color={settingsPalette.accent} /></View>
                <View style={styles.savedAddressTitleGroup}>
                  <Text style={styles.savedAddressName}>{`${address.firstName || ''} ${address.lastName || ''}`.trim()}</Text>
                  {address.isDefault && <Text style={styles.defaultBadge}>PAR DÉFAUT</Text>}
                </View>
                <Pressable onPress={() => openEditAddress(address)} accessibilityRole="button" accessibilityLabel="Modifier cette adresse">
                  <Ionicons name="create-outline" size={21} color={colors.forest} />
                </Pressable>
                <Pressable onPress={() => deleteAddress(address)} style={styles.deleteAction} accessibilityRole="button" accessibilityLabel="Supprimer cette adresse">
                  <Ionicons name="trash-outline" size={20} color={settingsPalette.danger} />
                </Pressable>
              </View>
              <Text style={styles.savedAddressText}>
                {[address.addressLine1, address.addressLine2, address.city, address.region, 'Togo']
                  .filter(Boolean)
                  .join(', ')}
              </Text>
              {!!address.phone && <Text style={styles.savedAddressPhone}>+228 {address.phone}</Text>}
              <Pressable
                onPress={() => setDefaultAddress(address)}
                style={[styles.selectAddressButton, address.isDefault && styles.selectedAddressButton]}
                accessibilityRole="button"
                accessibilityLabel={address.isDefault ? 'Adresse utilisée par défaut' : 'Utiliser cette adresse'}
                testID={`select-delivery-address-${address.id}`}
              >
                <Text style={[styles.selectAddressText, address.isDefault && styles.selectedAddressText]}>
                  {address.isDefault ? 'Adresse par défaut' : 'Utiliser cette adresse'}
                </Text>
              </Pressable>
            </View>
          ))}
          <Pressable onPress={openNewAddress} style={styles.addAddressButton} accessibilityRole="button">
            <Ionicons name="add-circle-outline" size={21} color={colors.forest} />
            <Text style={styles.addAddressText}>Ajouter une adresse</Text>
          </Pressable>
          <View style={styles.privacyCard}>
            <Ionicons name="lock-closed-outline" size={18} color={settingsPalette.accent} />
            <View style={styles.privacyCopy}>
              <Text style={styles.privacyTitle}>Sécurité et confidentialité</Text>
              <Text style={styles.privacyText}>La boutique concernée reçoit ces informations pour préparer et livrer votre commande.</Text>
            </View>
          </View>
        </ScrollView>
      ) : (
        <KeyboardAvoidingView
          style={styles.formBody}
          behavior="padding"
          keyboardVerticalOffset={0}
        >
          <FormScroll
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            {...(Platform.OS === 'web' ? {} : { bottomOffset: 90 })}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.formSection}>
              <Text style={styles.fieldLabel}>Lieu <Text style={styles.required}>*</Text></Text>
              <Pressable
                onPress={() => setActivePicker('country')}
                style={styles.selectField}
                accessibilityRole="button"
                accessibilityLabel="Pays : Togo"
              >
                <Text style={styles.selectValue}>Togo</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.formSection}>
              <Pressable
                onPress={() => void detectCurrentLocation()}
                disabled={detectingLocation}
                style={styles.detectLocationButton}
                accessibilityRole="button"
                testID="detect-delivery-location"
              >
                <Ionicons name="locate-outline" size={19} color={colors.forest} />
                <Text style={styles.detectLocationText}>
                  {detectingLocation ? 'Localisation en cours…' : 'Détecter ma position GPS'}
                </Text>
              </Pressable>
              {!!locationMessage && <Text style={styles.locationMessage}>{locationMessage}</Text>}
              {locationNeedsSettings && Platform.OS !== 'web' && (
                <Pressable onPress={() => void openLocationSettings()} accessibilityRole="button">
                  <Text style={styles.settingsLink}>Ouvrir les réglages de localisation</Text>
                </Pressable>
              )}
              <Field label="Prénom" value={form.firstName} onChangeText={(value) => updateField('firstName', value)} maxLength={80} testID="delivery-first-name" />
              <Field label="Nom de famille" value={form.lastName} onChangeText={(value) => updateField('lastName', value)} maxLength={80} testID="delivery-last-name" />
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Numéro de téléphone <Text style={styles.required}>*</Text></Text>
                <View style={styles.phoneField}>
                  <View style={styles.phonePrefix}><Text style={styles.phonePrefixText}>TG&nbsp; +228</Text></View>
                  <TextInput
                    testID="delivery-phone"
                    style={[styles.textInput, styles.phoneInput]}
                    value={form.phone}
                    onChangeText={(value) => updateField('phone', value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="90 00 00 00"
                    placeholderTextColor={colors.muted}
                    keyboardType="phone-pad"
                    maxLength={8}
                    returnKeyType="next"
                    accessibilityLabel="Numéro de téléphone togolais"
                  />
                </View>
              </View>
            </View>

            <View style={styles.formSection}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Région <Text style={styles.required}>*</Text></Text>
                <Pressable
                  onPress={() => setActivePicker('region')}
                  style={styles.selectField}
                  accessibilityRole="button"
                  accessibilityLabel={`Région : ${form.region || 'sélectionner'}`}
                  testID="delivery-region-picker"
                >
                  <Text style={[styles.selectValue, !form.region && styles.selectPlaceholder]}>{form.region || 'Sélectionner une région'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              </View>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Ville ou village <Text style={styles.required}>*</Text></Text>
                <Pressable
                  onPress={() => setActivePicker('city')}
                  style={styles.selectField}
                  accessibilityRole="button"
                  accessibilityLabel={`Ville ou village : ${form.city || 'sélectionner'}`}
                  testID="delivery-city-picker"
                >
                  <Text style={[styles.selectValue, !form.city && styles.selectPlaceholder]}>{form.city || 'Sélectionner une ville ou un village'}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              </View>
              <Field label="Adresse complète" value={form.addressLine1} onChangeText={(value) => updateField('addressLine1', value)} placeholder="Rue, quartier, repère, appartement ou bâtiment" maxLength={480} testID="delivery-address" multiline />
            </View>

            <View style={styles.defaultSection}>
              <Text style={styles.defaultLabel}>Utiliser par défaut pour mes achats</Text>
              <Switch
                testID="delivery-default-switch"
                value={form.isDefault || addresses.length === 0}
                onValueChange={(value) => updateField('isDefault', value)}
                trackColor={{ false: settingsPalette.disabled, true: settingsPalette.accent }}
                thumbColor={colors.white}
                accessibilityLabel="Utiliser cette adresse par défaut"
              />
            </View>

            <View style={styles.privacyFooter}>
              <View style={styles.privacyHeading}>
                <Ionicons name="lock-closed-outline" size={18} color={settingsPalette.accent} />
                <Text style={styles.privacyTitle}>Sécurité et confidentialité</Text>
              </View>
              <Text style={styles.privacyText}>
                La boutique concernée reçoit les informations de cette adresse pour organiser la livraison.
              </Text>
            </View>
            {!!error && <Text style={styles.formError} accessibilityRole="alert">{error}</Text>}
          </FormScroll>
          <View style={[styles.saveFooter, { paddingBottom: Math.max(12, insets.bottom + 8) }]}>
            <Pressable
              onPress={() => void save()}
              disabled={saving}
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              accessibilityRole="button"
              accessibilityState={{ disabled: saving }}
              testID="save-delivery-address"
            >
              <Text style={styles.saveButtonText}>{saving ? 'Enregistrement…' : 'Conserver'}</Text>
            </Pressable>
            <Pressable
              onPress={() => navigation.navigate('LegalInfo', { type: 'privacy' })}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir la politique de confidentialité"
              testID="delivery-privacy-policy"
            >
              <Text style={styles.policyText}>Politique de confidentialité et cookies</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}

      <AddressPicker
        visible={activePicker === 'country'}
        title="Choisir un pays"
        options={['Togo']}
        selected="Togo"
        onClose={() => setActivePicker('')}
        onSelect={() => {
          setActivePicker('');
          updateField('country', 'Togo');
        }}
      />
      <AddressPicker
        visible={activePicker === 'region'}
        title="Choisir une région"
        options={TOGO_REGIONS}
        selected={form.region}
        onClose={() => setActivePicker('')}
        onSelect={(region) => {
          setActivePicker('');
          updateField('region', region);
        }}
      />
      <AddressPicker
        visible={activePicker === 'city'}
        title="Choisir une ville ou un village"
        options={TOGO_LOCALITIES}
        selected={form.city}
        searchable
        onClose={() => setActivePicker('')}
        onSelect={(city) => {
          setActivePicker('');
          updateField('city', city);
        }}
      />
    </SafeAreaView>
  );
}

const styles = {
  page: { flex: 1, backgroundColor: colors.white },
  header: {
    minHeight: 56,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
  },
  headerTitle: { color: colors.black, fontSize: 19, fontWeight: '700', textAlign: 'center', flex: 1 },
  headerAction: { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerActionPlaceholder: { width: 38 },
  listScroll: { flex: 1, backgroundColor: colors.surface },
  listContent: { paddingHorizontal: 15, paddingTop: 18, gap: 14 },
  listIntro: { color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: 2 },
  savedAddressCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, padding: 15, gap: 11 },
  savedAddressHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  savedAddressIcon: { width: 38, height: 38, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  savedAddressTitleGroup: { flex: 1, gap: 4 },
  savedAddressName: { color: colors.forest, fontSize: 15, fontWeight: '700' },
  defaultBadge: { color: settingsPalette.accent, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  deleteAction: { marginLeft: 4 },
  savedAddressText: { color: colors.forest, fontSize: 13, lineHeight: 19 },
  savedAddressPhone: { color: colors.muted, fontSize: 13 },
  selectAddressButton: { minHeight: 43, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, marginTop: 1 },
  selectedAddressButton: { backgroundColor: colors.softGreen, borderColor: settingsPalette.accent },
  selectAddressText: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  selectedAddressText: { color: settingsPalette.accent },
  addAddressButton: { minHeight: 51, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  addAddressText: { color: colors.forest, fontWeight: '700', fontSize: 14 },
  privacyCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: colors.white, padding: 14 },
  privacyCopy: { flex: 1, gap: 5 },
  privacyTitle: { color: settingsPalette.accent, fontSize: 14, fontWeight: '600' },
  privacyText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  formBody: { flex: 1, backgroundColor: colors.surface },
  formScroll: { flex: 1 },
  formContent: { paddingBottom: 22 },
  formSection: { backgroundColor: colors.white, paddingHorizontal: 15, paddingTop: 16, paddingBottom: 5, marginBottom: 9, gap: 17 },
  fieldGroup: { gap: 7, marginBottom: 11 },
  fieldLabel: { color: colors.muted, fontSize: 15, fontWeight: '400' },
  required: { color: settingsPalette.danger, fontWeight: '600' },
  textInput: { width: '100%', minHeight: 54, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 13, color: colors.black, fontSize: 16 },
  selectField: { minHeight: 54, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectValue: { color: colors.black, fontSize: 16, flex: 1 },
  selectPlaceholder: { color: colors.muted },
  phoneField: { minHeight: 55, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white },
  phonePrefix: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRightWidth: 1, borderRightColor: colors.line },
  phonePrefixText: { color: colors.black, fontSize: 15, fontWeight: '500' },
  phoneInput: { borderWidth: 0, flex: 1, minHeight: 52 },
  textArea: { width: '100%', minHeight: 92, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 12, color: colors.black, fontSize: 16 },
  defaultSection: { minHeight: 67, paddingHorizontal: 15, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  defaultLabel: { color: colors.black, fontSize: 15, flex: 1, paddingRight: 10 },
  privacyFooter: { backgroundColor: colors.white, paddingHorizontal: 15, paddingVertical: 17, gap: 10 },
  privacyHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formError: { color: settingsPalette.danger, marginHorizontal: 16, marginTop: 11, fontSize: 13, lineHeight: 18 },
  saveFooter: { backgroundColor: colors.surface, paddingHorizontal: 15, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line, alignItems: 'stretch' },
  saveButton: { minHeight: 55, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest, borderRadius: 12 },
  saveButtonDisabled: { opacity: 0.65 },
  saveButtonText: { color: colors.white, fontSize: 17, fontWeight: '700' },
  policyText: { color: colors.muted, fontSize: 13, textAlign: 'center', textDecorationLine: 'underline', marginTop: 13 },
  pickerBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.32)' },
  pickerScrim: { ...({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }) },
  pickerSheet: { height: '78%', backgroundColor: colors.white, paddingTop: 9 },
  pickerHandle: { alignSelf: 'center', width: 38, height: 4, backgroundColor: colors.line, marginBottom: 10 },
  pickerHeader: { minHeight: 49, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.line },
  pickerTitle: { color: colors.forest, fontSize: 17, fontWeight: '700' },
  searchField: { minHeight: 46, marginHorizontal: 15, marginVertical: 11, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minHeight: 44, color: colors.forest, fontSize: 15 },
  pickerOption: { minHeight: 49, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerOptionText: { color: colors.black, fontSize: 15 },
  pickerOptionSelected: { color: settingsPalette.accent, fontWeight: '700' },
  pickerEmpty: { color: colors.muted, padding: 20, textAlign: 'center', fontSize: 14 },
  detectLocationButton: { minHeight: 46, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.softGreen },
  detectLocationText: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  locationMessage: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: -7 },
  settingsLink: { color: colors.forest, fontSize: 12, fontWeight: '700', paddingVertical: 4 },
};
