import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, View, Text, TextInput, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration, SelectField } from '../ui';
import { SellerNotice, SellerPage } from './SellerShared';
import { getShopProducts } from '../sellerShops.mjs';
import { isSponsoredCampaignActive } from '../sponsoredShops.mjs';
import { clearImagePickerRequest, saveImagePickerRequest } from '../imagePickerRecovery.mjs';

export { SellerShop } from './SellerShopScreen';
export { SellerProducts, SellerProductForm } from './SellerProductScreens';
export { SellerCodes } from './SellerCodesScreen';

const In = ({ label, ...p }) => (
  <View style={{ gap: 6 }}>{label && <Text style={s.lab}>{label}</Text>}
    <TextInput style={[s.in, p.multiline && { height: 90, textAlignVertical: 'top', paddingTop: 12 }]} placeholderTextColor={colors.muted} {...p} /></View>
);
const Page = ({ children, navigation }) => <SellerPage navigation={navigation} active="more">{children}</SellerPage>;
const Note = ({ t }) => <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>{t}</Text>;
const Wrap = ({ children }) => <View style={s.c}>{children}</View>;
const Pay = ({ m, setM, n, setN }) => (
  <View style={{ gap: 10 }}>
    <SelectField label="Opérateur de paiement" value={m} options={['T-Money', 'Flooz']} onChange={setM} />
    <In placeholder={`Numéro ${m}`} keyboardType="phone-pad" value={n} onChangeText={setN} /></View>
);

function parseKycBirthDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12);
  if (year < 1900 || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  if (date > new Date()) return null;
  return date;
}

function formatKycBirthDate(date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function displayKycBirthDate(value) {
  const date = parseKycBirthDate(value);
  if (!date) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

function IosKycBirthDatePicker({ value, onValueChange }) {
  const DateTimePicker = require('@react-native-community/datetimepicker').default;
  return (
    <DateTimePicker
      testID="kyc-birth-date-picker"
      value={value}
      mode="date"
      display="spinner"
      minimumDate={new Date(1900, 0, 1)}
      maximumDate={new Date()}
      onValueChange={onValueChange}
    />
  );
}

export function SellerKyc({ navigation, route }) {
  const { hasVerifiedKyc, user, getSellerKyc, submitSellerKyc, uploadSellerKycImage } = useCart();
  const fromRegistration = route?.params?.entry === 'signup';
  const [submission, setSubmission] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [documentType, setDocumentType] = useState('national_id');
  const [fullName, setFullName] = useState(user?.name || user?.fullName || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.birthDate || '');
  const [birthDatePickerVisible, setBirthDatePickerVisible] = useState(false);
  const [birthDatePickerDraft, setBirthDatePickerDraft] = useState(() => parseKycBirthDate(user?.birthDate) || new Date());
  const [birthDatePickerChanged, setBirthDatePickerChanged] = useState(false);
  const [documentNumber, setDocumentNumber] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState('');
  const [photos, setPhotos] = useState({});
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const verified = hasVerifiedKyc || submission?.status === 'approved';
  const pending = submission?.status === 'pending';
  const rejected = submission?.status === 'rejected';
  const exit = () => {
    if (fromRegistration) {
      navigation.reset({ index: 0, routes: [{ name: 'Vendeur' }] });
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Vendeur');
    }
  };
  const refreshSubmission = async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      setSubmission(await getSellerKyc());
    } catch {
      setStatusError('Impossible de vérifier votre dossier pour le moment. Vérifiez votre connexion puis réessayez.');
    } finally {
      setStatusLoading(false);
    }
  };
  useEffect(() => {
    if (!user?.id) {
      setStatusLoading(false);
      return;
    }
    void refreshSubmission();
  }, [user?.id]);
  useEffect(() => {
    if (user?.name) setFullName((current) => current || user.name);
    if (user?.phone) setPhone((current) => current || user.phone);
    if (user?.birthDate) setDateOfBirth((current) => current || user.birthDate);
  }, [user?.id]);
  const applyPhoto = useCallback((key, asset) => {
    const extension = String(asset?.fileName || asset?.uri || '').toLowerCase();
    const mimeType = String(asset?.mimeType || (
      extension.endsWith('.png') ? 'image/png'
        : extension.endsWith('.webp') ? 'image/webp'
          : 'image/jpeg'
    )).toLowerCase();
    if (!asset?.uri || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      setError('Choisissez une photo JPEG, PNG ou WebP lisible.');
      return;
    }
    if (Number(asset.fileSize) > 3 * 1024 * 1024) {
      setError('Chaque photo doit faire 3 Mo maximum. Choisissez une image plus légère.');
      return;
    }
    setPhotos((current) => ({ ...current, [key]: { uri: asset.uri, mimeType } }));
  }, []);
  useEffect(() => {
    const recovery = route?.params?.imagePickerRecovery;
    const asset = recovery?.assets?.[0];
    if (asset?.uri && recovery?.field) applyPhoto(recovery.field, asset);
    if (recovery) navigation.setParams({ imagePickerRecovery: undefined });
  }, [applyPhoto, navigation, route?.params?.imagePickerRecovery]);

  const openBirthDatePicker = () => {
    setError('');
    const initialDate = parseKycBirthDate(dateOfBirth) || new Date();
    if (Platform.OS === 'android') {
      const { DateTimePickerAndroid } = require('@react-native-community/datetimepicker');
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'default',
        minimumDate: new Date(1900, 0, 1),
        maximumDate: new Date(),
        onChange: (_event, selectedDate) => {
          if (selectedDate) setDateOfBirth(formatKycBirthDate(selectedDate));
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
      setDateOfBirth(formatKycBirthDate(birthDatePickerDraft));
    }
    setBirthDatePickerVisible(false);
  };

  const choosePhoto = async (key) => {
    setError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('Autorisez l’accès aux photos pour joindre vos justificatifs.');
        return;
      }
      await saveImagePickerRequest({
        screen: route?.name || 'SellerKyc',
        params: route?.params || {},
        field: key,
      });
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.72,
        base64: false,
        exif: false,
      });
      await clearImagePickerRequest();
      if (result.canceled) return;
      applyPhoto(key, result.assets?.[0]);
    } catch {
      await clearImagePickerRequest();
      setError('La photo n’a pas pu être sélectionnée. Réessayez.');
    }
  };

  const submit = async () => {
    setError('');
    const requiredPhotos = documentType === 'passport'
      ? ['documentFront', 'selfieWithDocument']
      : ['documentFront', 'documentBack', 'selfieWithDocument'];
    if (fullName.trim().length < 3) return setError('Saisissez le nom complet indiqué sur votre pièce.');
    if (!parseKycBirthDate(dateOfBirth)) return setError('Choisissez une date de naissance valide.');
    if (documentNumber.trim().length < 4) return setError('Saisissez le numéro de votre pièce.');
    if (phone.replace(/\D/g, '').length < 8) return setError('Saisissez un numéro de téléphone valide.');
    if (address.trim().length < 5) return setError('Saisissez votre adresse complète.');
    if (requiredPhotos.some((key) => !photos[key])) return setError('Ajoutez toutes les photos demandées.');
    if (!consent) return setError('Confirmez l’utilisation de ces informations pour la vérification.');
    setSubmitting(true);
    const uploadedFiles = {};
    for (const key of requiredPhotos) {
      const upload = await uploadSellerKycImage(photos[key].uri, key, photos[key].mimeType);
      if (!upload.ok) {
        setSubmitting(false);
        const uploadMessages = {
          MEDIA_FILE_TOO_LARGE: 'Chaque photo doit faire 3 Mo maximum. Choisissez une image plus légère.',
          INVALID_MEDIA_FILE: 'La photo ne correspond pas à son format. Choisissez une image JPEG, PNG ou WebP.',
          UNSUPPORTED_MEDIA_TYPE: 'Choisissez une photo JPEG, PNG ou WebP.',
          KYC_STORAGE_NOT_CONFIGURED: 'La vérification est momentanément indisponible. Réessayez plus tard ou contactez l’assistance TEKO.',
          KYC_STORAGE_NOT_PRIVATE: 'La vérification est momentanément indisponible. Réessayez plus tard ou contactez l’assistance TEKO.',
          UPLOAD_BUSY: 'Plusieurs photos sont en cours de traitement. Attendez quelques secondes puis réessayez.',
          UPLOAD_FILE_NOT_FOUND: 'La photo n’est plus disponible. Sélectionnez-la de nouveau.',
          UPLOAD_INTERRUPTED: 'L’envoi de la photo a été interrompu. Vérifiez votre connexion puis réessayez.',
          API_TIMEOUT: 'L’envoi de la photo prend trop de temps. Vérifiez votre connexion puis réessayez.',
          AUTH_REQUIRED: 'Votre session a expiré. Reconnectez-vous puis envoyez de nouveau votre dossier.',
        };
        setError(uploadMessages[upload.code] || 'Une photo n’a pas pu être envoyée. Vérifiez votre connexion ou sélectionnez une photo moins lourde, puis réessayez.');
        return;
      }
      uploadedFiles[key] = upload.asset.id;
    }
    const result = await submitSellerKyc({
      documentType,
      documentNumber: documentNumber.trim(),
      fullName: fullName.trim(),
      dateOfBirth,
      phone: phone.trim(),
      address: address.trim(),
      consent,
      files: uploadedFiles,
    });
    setSubmitting(false);
    if (!result.ok) {
      const messages = {
        DUPLICATE_KYC_DOCUMENT: 'Ce numéro de pièce est déjà lié à une vérification active. Contactez TEKO si vous pensez qu’il s’agit d’une erreur.',
        KYC_ALREADY_SUBMITTED: 'Une vérification est déjà en attente ou approuvée pour votre compte.',
        KYC_FILE_TOO_LARGE: 'Chaque photo doit faire 3 Mo maximum.',
        KYC_FILE_REQUIRED: 'Ajoutez toutes les photos demandées.',
        INVALID_KYC_FILE: 'Une photo n’est pas lisible ou son format n’est pas pris en charge.',
        MEDIA_FILE_TOO_LARGE: 'Chaque photo doit faire 3 Mo maximum.',
        UPLOAD_BUSY: 'Plusieurs photos sont en cours de traitement. Attendez quelques secondes puis réessayez.',
        INVALID_DOCUMENT_NUMBER: 'Vérifiez le numéro inscrit sur votre pièce.',
        INVALID_KYC_NAME: 'Saisissez le nom complet indiqué sur votre pièce.',
        INVALID_KYC_BIRTH_DATE: 'Choisissez une date de naissance valide.',
        INVALID_KYC_PHONE: 'Vérifiez le numéro de téléphone saisi.',
        INVALID_KYC_ADDRESS: 'Saisissez une adresse complète.',
        KYC_CONSENT_REQUIRED: 'Confirmez l’utilisation de ces informations pour la vérification.',
        KYC_STORAGE_NOT_CONFIGURED: 'L’envoi sécurisé des justificatifs est momentanément indisponible. Réessayez plus tard.',
        KYC_STORAGE_NOT_PRIVATE: 'La vérification sécurisée est momentanément indisponible. Réessayez plus tard.',
        KYC_SECURITY_NOT_CONFIGURED: 'La vérification sécurisée est momentanément indisponible. Réessayez plus tard.',
      };
      setError(messages[result.code] || 'Le dossier n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.');
      if (result.code === 'KYC_ALREADY_SUBMITTED') await refreshSubmission();
      return;
    }
    setSubmission(result.submission);
    setDocumentNumber('');
    setAddress('');
    setPhotos({});
    setConsent(false);
  };

  return (
    <SafeAreaView style={k.root} edges={['top', 'bottom']}>
      <View style={k.header}>
        <Text style={k.headerTitle}>Vérifier mon compte</Text>
        <Pressable onPress={exit} style={k.closeButton} accessibilityRole="button" accessibilityLabel="Fermer la vérification">
          <Ionicons name="close" size={24} color={colors.black} />
        </Pressable>
      </View>
      <ScrollView
        style={k.scroll}
        contentContainerStyle={k.content}
        showsVerticalScrollIndicator={false}
      >
        <Image source={require('../../assets/optimized/kyc-verification-mascot.webp')} style={k.illustration} resizeMode="contain" accessibilityLabel="Mascotte TEKO pour la vérification d’identité" />
        <Text style={k.title}>
          {verified ? 'Identité vérifiée' : pending ? 'Dossier en cours d’examen' : rejected ? 'Dossier à corriger' : 'Vérification d’identité'}
        </Text>
        <Text style={k.subtitle}>
          {verified
            ? 'Votre identité a été approuvée par l’équipe TEKO.'
            : pending
              ? 'Votre dossier a été transmis. Vous recevrez une notification après son examen par TEKO.'
              : rejected
                ? 'Consultez le retour de l’équipe TEKO puis envoyez un dossier corrigé.'
                : 'Pour protéger les vendeurs et les acheteurs, TEKO vérifie l’identité du vendeur avant toute publication.'}
        </Text>
        {statusLoading && (
          <View style={k.loadingCard}><ActivityIndicator color={colors.forest} /><Text style={k.statusText}>Vérification du statut…</Text></View>
        )}
        {!!statusError && !statusLoading && (
          <View style={k.errorCard}>
            <Text style={k.errorText}>{statusError}</Text>
            <Pressable onPress={refreshSubmission} style={k.retryButton}><Text style={k.retryText}>Réessayer</Text></Pressable>
          </View>
        )}
        {verified && (
          <View style={k.approvedCard}>
            <Ionicons name="checkmark-circle" size={21} color={colors.green} />
            <Text style={k.approvedText}>Vérification approuvée par l’équipe TEKO</Text>
          </View>
        )}
        {pending && (
          <View style={k.statusCard}>
            <View style={k.statusHeading}><Ionicons name="time-outline" size={20} color="#87620F" /><Text style={k.statusTitle}>En attente d’examen</Text></View>
            <Text style={k.statusText}>Type de pièce : {documentTypeLabel(submission.document_type || submission.documentType)}</Text>
            <Text style={k.statusText}>Envoyé le {formatKycDate(submission.created_at || submission.createdAt)}</Text>
            <Text style={k.noticeText}>Le traitement de votre dossier prend au maximum 24 heures. Votre boutique pourra être publiée après son approbation.</Text>
          </View>
        )}
        {rejected && !statusLoading && !statusError && (
          <View style={k.errorCard}>
            <Text style={k.errorText}>{submission.review_note || 'L’équipe TEKO demande une correction de votre dossier.'}</Text>
          </View>
        )}
        {!verified && !pending && !statusLoading && !statusError && (
          <View style={k.form}>
            {(user?.kycStatus === 'pending' || user?.kycStatus === 'rejected') && (
              <Pressable onPress={refreshSubmission} style={k.statusRefreshButton} accessibilityRole="button">
                <Text style={k.statusRefreshText}>Actualiser le statut de mon dossier</Text>
              </Pressable>
            )}
            <Text style={k.sectionTitle}>Vos informations</Text>
            <In label="Nom de famille et prénom(s) *" placeholder="Nom complet, comme indiqué sur la pièce" value={fullName} onChangeText={setFullName} autoCapitalize="words" maxLength={120} />
            <View style={k.birthDateField}>
              <Text style={s.lab}>Date de naissance *</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  aria-label="Date de naissance"
                  data-testid="kyc-birth-date-web-picker"
                  value={parseKycBirthDate(dateOfBirth) ? dateOfBirth : ''}
                  min="1900-01-01"
                  max={formatKycBirthDate(new Date())}
                  onChange={(event) => setDateOfBirth(event.currentTarget.value)}
                  style={{
                    width: '100%',
                    minHeight: 54,
                    boxSizing: 'border-box',
                    padding: '0 14px',
                    border: `1px solid ${colors.line}`,
                    borderRadius: 14,
                    backgroundColor: colors.white,
                    color: colors.forest,
                    fontSize: 15,
                    fontFamily: 'inherit',
                  }}
                />
              ) : (
                <>
                  <Pressable
                    testID="kyc-birth-date-trigger"
                    onPress={openBirthDatePicker}
                    style={k.birthDateInput}
                    accessibilityRole="button"
                    accessibilityLabel={dateOfBirth ? `Date de naissance : ${displayKycBirthDate(dateOfBirth)}. Modifier` : 'Choisir la date de naissance'}
                  >
                    <Text style={[k.birthDateValue, !dateOfBirth && k.birthDatePlaceholder]}>
                      {displayKycBirthDate(dateOfBirth) || 'JJ/MM/AAAA'}
                    </Text>
                    <Ionicons name="calendar-outline" size={19} color={colors.muted} />
                  </Pressable>
                  {Platform.OS === 'ios' && birthDatePickerVisible && (
                    <View style={k.birthDatePickerPanel}>
                      <View style={k.birthDatePickerActions}>
                        <Pressable onPress={() => closeBirthDatePicker(false)} accessibilityRole="button">
                          <Text style={k.birthDatePickerCancel}>Annuler</Text>
                        </Pressable>
                        <Pressable onPress={() => closeBirthDatePicker(true)} accessibilityRole="button">
                          <Text style={k.birthDatePickerDone}>Valider</Text>
                        </Pressable>
                      </View>
                      <IosKycBirthDatePicker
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
            <View style={k.field}>
              <Text style={s.lab}>Type de pièce *</Text>
              <View style={k.choiceRow}>
                {[
                  ['national_id', 'Carte d’identité'],
                  ['passport', 'Passeport'],
                  ['voter_card', 'Carte d’électeur'],
                ].map(([value, label]) => (
                  <Pressable key={value} onPress={() => { setDocumentType(value); setPhotos({}); }} style={[k.choice, documentType === value && k.choiceActive]} accessibilityRole="button" accessibilityState={{ selected: documentType === value }}>
                    <Text style={[k.choiceText, documentType === value && k.choiceTextActive]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <In label="Numéro de la pièce *" placeholder="Numéro inscrit sur le document" value={documentNumber} onChangeText={setDocumentNumber} autoCapitalize="characters" maxLength={64} />
            <In label="Numéro de téléphone *" placeholder="+228…" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={24} />
            <In label="Adresse complète *" placeholder="Ville, quartier, rue ou repère" value={address} onChangeText={setAddress} multiline maxLength={250} />

            <Text style={k.sectionTitle}>Photos des justificatifs</Text>
            <KycPhoto label={documentType === 'passport' ? 'Page d’identité du passeport *' : 'Recto de la pièce *'} image={photos.documentFront} onPress={() => choosePhoto('documentFront')} />
            {documentType !== 'passport' && <KycPhoto label="Verso de la pièce *" image={photos.documentBack} onPress={() => choosePhoto('documentBack')} />}
            <KycPhoto label="Photo avec la pièce en main *" image={photos.selfieWithDocument} onPress={() => choosePhoto('selfieWithDocument')} />

            <Pressable
              onPress={() => setConsent((current) => !current)}
              style={k.consentRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
            >
              <View style={[k.checkbox, consent && k.checkboxChecked]}>{consent && <Ionicons name="checkmark" size={16} color={colors.white} />}</View>
              <Text style={k.consentText}>J’autorise TEKO à utiliser ces informations et justificatifs pour vérifier mon identité.</Text>
            </Pressable>
            {!!error && <Text style={k.formError}>{error}</Text>}
            <Pressable onPress={submit} disabled={submitting} style={[k.primaryButton, submitting && k.buttonDisabled]} accessibilityRole="button">
              {submitting ? <ActivityIndicator color={colors.white} /> : <><Ionicons name="shield-checkmark-outline" size={19} color={colors.white} /><Text style={k.primaryButtonText}>Envoyer mon dossier</Text></>}
            </Pressable>
          </View>
        )}
      </ScrollView>
      {verified || pending || statusLoading || statusError ? (
        <View style={k.footer}>
          <Pressable style={k.primaryButton} onPress={exit} accessibilityRole="button">
            <Text style={k.primaryButtonText}>{verified ? 'Accéder à mon espace vendeur' : 'Retour à mon espace vendeur'}</Text>
          </Pressable>
          {!verified && !pending && <Pressable onPress={exit} style={k.skipButton} accessibilityRole="button"><Text style={k.skipText}>Préparer mes brouillons</Text></Pressable>}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function documentTypeLabel(value) {
  return ({ national_id: 'Carte d’identité', passport: 'Passeport', voter_card: 'Carte d’électeur' })[value] || 'Pièce d’identité';
}

function formatKycDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'date non disponible' : date.toLocaleDateString('fr-FR');
}

function KycPhoto({ label, image, onPress }) {
  return (
    <View style={k.photoCard}>
      <View style={k.photoCopy}>
        <Text style={k.photoLabel}>{label}</Text>
        <Text style={k.photoHint}>JPEG, PNG ou WebP · 3 Mo maximum</Text>
      </View>
      {image?.uri ? <Image source={{ uri: image.uri }} style={k.photoPreview} resizeMode="cover" /> : null}
      <Pressable onPress={onPress} style={k.photoButton} accessibilityRole="button">
        <Ionicons name={image?.uri ? 'checkmark-circle-outline' : 'cloud-upload-outline'} size={19} color={colors.forest} />
        <Text style={k.photoButtonText}>{image?.uri ? 'Changer la photo' : 'Choisir une photo'}</Text>
      </Pressable>
    </View>
  );
}

export function SellerAds({ navigation }) {
  const {
    sv, promote, stopAd, hasVerifiedKyc, sellerAdsPricing, sellerAdsPricingLoading,
    sellerAdsPricingError, refreshSellerAdsPricing,
  } = useCart();
  const mine = getShopProducts(sv.products || [], sv.shop?.id, Math.max(sv.shops?.length || 0, 1))
    .filter((product) => product.status === 'published');
  const activeAds = (sv.ads || []).filter((ad) => isSponsoredCampaignActive(ad) && (
    ad.shopId
      ? String(ad.shopId) === String(sv.shop?.id)
      : mine.some((product) => String(product.id) === String(ad.productId || ad.id))
  ));
  const pendingAds = (sv.ads || []).filter((ad) => ['pending_payment', 'pending_review'].includes(ad.status) && (
    String(ad.shopId || sv.shop?.id) === String(sv.shop?.id)
  ));
  const [targetType, setTargetType] = useState('product');
  const [pid, setPid] = useState(null); const [planDays, setPlanDays] = useState(null); const [m, setM] = useState('T-Money'); const [n, setN] = useState('');
  useEffect(() => { void refreshSellerAdsPricing(); }, [refreshSellerAdsPricing]);
  const plans = sellerAdsPricing?.plans || [];
  const selectedPlan = plans.find((item) => item.days === planDays) || plans[0] || null;
  const shopPromotionReady = mine.length >= 3;
  const targetReady = targetType === 'shop' ? shopPromotionReady : Boolean(pid);
  if (!sv.shop) return (
    <Page navigation={navigation}>
      <SellerNotice title="Boutique requise" tone="warning">Créez votre boutique avant de préparer une campagne.</SellerNotice>
      <Btn tone="blue" t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
    </Page>
  );
  return (
    <Page navigation={navigation}>
      <View style={[s.hero, s.adsHero]}><Ionicons name="megaphone" size={34} color="#F0B36D" /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>TEKO Ads</Text><Text style={{ color: '#DDE9E1', textAlign: 'center' }}>Mettez une boutique entière ou un produit en avant.</Text></View>
      {pendingAds.length > 0 && <View style={[s.card, { borderColor: '#E9C878', backgroundColor: '#FFF9E9' }]}>
        <Text style={{ color: colors.forest, fontWeight: '800', fontSize: 14 }}>Demandes en vérification</Text>
        <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 17 }}>L’équipe TEKO vérifie manuellement le paiement avant de publier chaque campagne.</Text>
        {pendingAds.map((ad) => <View key={ad.id} style={{ paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E9DDBD', gap: 3 }}>
          <Text style={{ color: colors.forest, fontWeight: '700', fontSize: 12 }}>{ad.name || 'Campagne publicitaire'}</Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>{ad.days} jours · {fcfa(ad.price)} · {ad.paymentOperator || 'Paiement manuel'}</Text>
          <Text style={{ color: '#8A6500', fontSize: 10, fontWeight: '700' }}>En attente de vérification</Text>
        </View>)}
      </View>}
      {!hasVerifiedKyc || sv.shop.status !== 'published'
        ? <SellerNotice title="Vérification requise" tone="warning">Une boutique publique et un KYC approuvé sont nécessaires avant de lancer une publicité.</SellerNotice>
        : mine.length === 0
          ? <View style={{ alignItems: 'center', gap: 8 }}><EmptyStateIllustration variant="default" width={160} height={120} /><Note t="Publiez d'abord un produit pour le promouvoir." /></View>
          : <>
         <SelectField
           label="Que souhaitez-vous promouvoir ?"
           value={targetType}
           options={[
             { value: 'product', label: 'Un produit', description: 'Une fiche produit précise' },
             { value: 'shop', label: 'Toute la boutique', description: 'Une carte boutique avec trois produits publiés' },
           ]}
           onChange={(value) => setTargetType(String(value))}
         />
         {targetType === 'product'
           ? <SelectField label="Produit à promouvoir" value={pid} options={mine.map((product) => ({ value: product.id, label: product.name }))} onChange={setPid} placeholder="Choisir un produit" searchable />
           : <SellerNotice title={shopPromotionReady ? 'Votre boutique sera présentée avec trois produits' : 'Trois produits publiés sont nécessaires'} tone={shopPromotionReady ? 'info' : 'warning'}>
             {shopPromotionReady
               ? 'La carte publicitaire affichera votre boutique et trois produits publiés.'
               : 'Publiez au moins trois produits dans cette boutique pour lancer sa publicité.'}
           </SellerNotice>}
         {sellerAdsPricingLoading
           ? <Note t="Chargement des tarifs de publicité…" />
           : sellerAdsPricingError
             ? <SellerNotice title="Tarifs indisponibles" tone="warning"><Text onPress={() => { void refreshSellerAdsPricing(); }}>Impossible de charger les tarifs. Touchez ici pour réessayer.</Text></SellerNotice>
             : plans.length === 0
               ? <SellerNotice title="Aucune offre disponible" tone="warning">Les campagnes publicitaires ne sont pas configurées pour le moment.</SellerNotice>
               : <>
                 <SelectField label="Durée de la campagne" value={selectedPlan?.days} options={plans.map((item) => ({ value: item.days, label: `${item.days} jours`, description: fcfa(item.priceXof) }))} onChange={(value) => setPlanDays(Number(value))} />
        <Pay m={m} setM={setM} n={n} setN={setN} />
                   <Btn
                     tone="orange"
                     t={`Soumettre après paiement · ${fcfa(selectedPlan?.priceXof || 0)}`}
                     icon="rocket-outline"
                     disabled={!targetReady || n.length < 8 || !selectedPlan}
                     onPress={() => targetReady && n.length >= 8 && selectedPlan && promote({
                       targetType,
                       productId: targetType === 'product' ? pid : null,
                       shopId: sv.shop.id,
                     }, selectedPlan.days, selectedPlan.priceXof, m, n)}
                   />
               </>}
         </>}
      {activeAds.length > 0 && <Text style={s.lab}>Campagnes actives</Text>}
      {activeAds.map((a) => <View key={a.id} style={s.card}><Ionicons name="megaphone-outline" size={22} color={colors.forest} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.forest }}>{a.name}</Text><Text style={{ color: colors.muted }}>{a.days} jours • {fcfa(a.price)}</Text></View><Pressable onPress={() => confirmAction({ title: 'Arrêter cette publicité ?', message: `La campagne « ${a.name} » sera retirée des publicités actives.`, confirmLabel: 'Arrêter', icon: 'megaphone-outline', onConfirm: () => stopAd(a.productId || a.id) })} accessibilityRole="button" accessibilityLabel={`Arrêter la publicité ${a.name}`}><Text style={{ fontWeight: '700', color: '#B33D43' }}>Arrêter</Text></Pressable></View>)}
    </Page>
  );
}

export function SellerCert({ navigation }) {
  const {
    sv,
    hasVerifiedKyc,
    getSellerCertificationSubscriptions,
    prepareSellerCertificationSubscription,
    enableCertificationPushReminders,
    registeredPushToken,
    showActionFeedback,
  } = useCart();
  const [subscriptionState, setSubscriptionState] = useState({ subscriptions: [], active: null, pending: null });
  const [loadingSubscriptions, setLoadingSubscriptions] = useState(Boolean(sv.shop?.id));
  const [preparingSubscription, setPreparingSubscription] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const shopProducts = getShopProducts(
    sv.products,
    sv.shop?.id,
    Math.max(sv.shops?.length || 0, 1),
  );
  useEffect(() => {
    let active = true;
    if (!sv.shop?.id) {
      setSubscriptionState({ subscriptions: [], active: null, pending: null });
      setLoadingSubscriptions(false);
      return () => { active = false; };
    }
    setSubscriptionState({ subscriptions: [], active: null, pending: null });
    setLoadingSubscriptions(true);
    getSellerCertificationSubscriptions(sv.shop.id)
      .then((result) => {
        if (active) setSubscriptionState(result);
      })
      .catch(() => {
        if (active) showActionFeedback('Abonnement indisponible', 'Impossible de charger votre historique de certification. Réessayez.', 'alert-circle-outline', 'error');
      })
      .finally(() => {
        if (active) setLoadingSubscriptions(false);
      });
    return () => { active = false; };
  }, [sv.shop?.id]);
  useEffect(() => {
    if (registeredPushToken) setPushEnabled(true);
  }, [registeredPushToken]);
  const requirements = [
    {
      label: 'Au moins trois produits ajoutés à votre boutique',
      complete: shopProducts.length >= 3,
      action: 'Ajouter des produits',
      route: 'SellerProducts',
      detail: `${shopProducts.length} produit${shopProducts.length === 1 ? '' : 's'} ajouté${shopProducts.length === 1 ? '' : 's'} sur 3 requis`,
    },
    {
      label: 'Identité approuvée par une vérification sécurisée',
      complete: hasVerifiedKyc,
      action: 'Voir la vérification d’identité',
      route: 'SellerKyc',
      detail: hasVerifiedKyc ? 'Approbation confirmée' : 'Approbation TEKO requise',
    },
  ];
  const completedRequirementCount = requirements.filter((item) => item.complete).length;
  const canPrepare = Boolean(sv.shop && shopProducts.length >= 3 && hasVerifiedKyc && !subscriptionState.pending);
  const prepareSubscription = async () => {
    if (!canPrepare || preparingSubscription) return;
    setPreparingSubscription(true);
    const result = await prepareSellerCertificationSubscription(sv.shop.id);
    if (result.ok) {
      setSubscriptionState((current) => ({
        ...current,
        pending: result.subscription,
        subscriptions: [result.subscription, ...(current.subscriptions || []).filter((item) => item.id !== result.subscription.id)],
      }));
      showActionFeedback('Abonnement préparé', 'Le paiement sera disponible après la connexion des opérateurs. Votre certification reste inactive jusque-là.', 'card-outline');
    } else {
      const message = result.code === 'CERTIFICATION_KYC_REQUIRED'
        ? 'Faites approuver votre vérification d’identité avant de préparer l’abonnement.'
        : result.code === 'CERTIFICATION_PRODUCTS_REQUIRED'
          ? 'Ajoutez au moins trois produits à votre boutique.'
          : 'Impossible de préparer votre abonnement. Réessayez.';
      showActionFeedback('Abonnement non préparé', message, 'alert-circle-outline', 'error');
    }
    setPreparingSubscription(false);
  };
  const activatePushReminders = async () => {
    const enabled = await enableCertificationPushReminders();
    if (enabled) setPushEnabled(true);
  };
  const formatDate = (value) => value
    ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Date à confirmer';
  const statusLabel = (status) => ({
    pending_payment: 'En attente de paiement',
    active: 'Actif',
    expired: 'Expiré',
    cancelled: 'Annulé',
  }[status] || status);

  return (
    <Page navigation={navigation}>
      <View style={[s.hero, s.certHero]}>
        <MaterialIcons name="verified" size={40} color="#9CC8D0" />
        <Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>Abonnement de certification</Text>
        <Text style={{ color: '#DDE9E1', textAlign: 'center', lineHeight: 19 }}>
          5 000 F CFA par mois. Le badge s’active uniquement après confirmation du paiement.
        </Text>
      </View>
      {!sv.shop ? (
        <>
          <SellerNotice title="Boutique requise" tone="warning">
            Créez d’abord votre boutique pour préparer une demande de certification.
          </SellerNotice>
          <Btn tone="blue" t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
        </>
      ) : (
        <>
          <View style={s.card}>
            <Ionicons name="storefront-outline" size={23} color={colors.forest} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: colors.forest, fontWeight: '800' }}>Boutique concernée</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{sv.shop.name}</Text>
            </View>
            <Text style={{ color: colors.forest, fontWeight: '900' }}>5 000 / mois</Text>
          </View>
          <View style={s.certStepsHeading}>
            <Text style={s.lab}>Conditions requises</Text>
            <Text style={s.certStepsCount}>{completedRequirementCount}/{requirements.length} étapes terminées</Text>
          </View>
          <View style={s.certProgressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: requirements.length, now: completedRequirementCount }}>
            <View style={[s.certProgressFill, { width: `${(completedRequirementCount / requirements.length) * 100}%` }]} />
          </View>
          {requirements.map((item, index) => (
            <View key={item.route} style={[s.certStepCard, item.complete && s.certStepCardComplete]}>
              <View style={[s.certStepNumber, item.complete && s.certStepNumberComplete]}>
                {item.complete
                  ? <Ionicons name="checkmark" size={16} color={colors.white} />
                  : <Text style={s.certStepNumberText}>{index + 1}</Text>}
              </View>
              <View style={s.certStepContent}>
                <View style={s.certStepTop}>
                  <Text style={s.certStepLabel}>Étape {index + 1}</Text>
                  <View style={[s.certStepStatus, item.complete ? s.certStepStatusComplete : s.certStepStatusPending]}>
                    <Text style={[s.certStepStatusText, item.complete && s.certStepStatusTextComplete]}>
                      {item.complete ? 'Terminée' : 'À compléter'}
                    </Text>
                  </View>
                </View>
                <Text style={s.certStepTitle}>{item.label}</Text>
                <Text style={s.certStepDetail}>{item.detail}</Text>
                {!item.complete && (
                  <Pressable
                    onPress={() => navigation.navigate(item.route)}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.action}, étape ${index + 1}`}
                    style={s.certStepAction}
                  >
                    <Text style={s.certRequirementLink}>{item.action}</Text>
                    <Ionicons name="arrow-forward" size={14} color={colors.forest} />
                  </Pressable>
                )}
              </View>
            </View>
          ))}
          {loadingSubscriptions ? <ActivityIndicator color={colors.forest} /> : null}
          {!loadingSubscriptions && subscriptionState.active && (
            <View style={[s.card, { backgroundColor: colors.softGreen, borderColor: '#D5E8C8' }]}>
              <Ionicons name="checkmark-circle" size={25} color="#188B62" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontWeight: '800', color: colors.forest }}>Certification active</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  Valide jusqu’au {formatDate(subscriptionState.active.expires_at)}.
                </Text>
              </View>
            </View>
          )}
          {!loadingSubscriptions && subscriptionState.pending && (
            <SellerNotice title="En attente de paiement" tone="warning">
              L’abonnement est enregistré sous la référence {subscriptionState.pending.payment_reference}. Le paiement par opérateur sera connecté ultérieurement; aucun badge n’est activé avant confirmation.
            </SellerNotice>
          )}
          {!loadingSubscriptions && !subscriptionState.pending && (
            <>
              <SellerNotice title="Paiement bientôt disponible" tone="warning">
                Vous pouvez préparer l’abonnement. Le mois et la certification commenceront après la confirmation réelle du paiement.
              </SellerNotice>
              <Btn
                tone="blue"
                t={preparingSubscription
                  ? 'Préparation…'
                  : subscriptionState.active
                    ? 'Préparer le renouvellement'
                    : 'Préparer mon abonnement'}
                icon="card-outline"
                disabled={!canPrepare || preparingSubscription}
                style={{ opacity: canPrepare && !preparingSubscription ? 1 : 0.48 }}
                onPress={prepareSubscription}
              />
            </>
          )}
          {subscriptionState.active && (
            Platform.OS === 'web' ? (
              <SellerNotice title="Rappels push sur mobile" tone="warning">
                Activez les rappels depuis l’application TEKO sur iOS ou Android.
              </SellerNotice>
            ) : (
              <Btn
                tone="blue"
                t={pushEnabled ? 'Rappels push activés' : 'Activer les rappels push'}
                icon={pushEnabled ? 'notifications' : 'notifications-outline'}
                disabled={pushEnabled}
                onPress={activatePushReminders}
              />
            )
          )}
          {(subscriptionState.subscriptions || []).length > 0 && (
            <>
              <Text style={s.lab}>Historique des abonnements</Text>
              {subscriptionState.subscriptions.map((subscription) => (
                <View key={subscription.id} style={s.card}>
                  <Ionicons name="receipt-outline" size={22} color={colors.forest} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ color: colors.forest, fontWeight: '800' }}>{statusLabel(subscription.status)}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {subscription.payment_reference} · {fcfa(subscription.amount_xof)} · {formatDate(subscription.created_at)}
                    </Text>
                    {subscription.starts_at && subscription.expires_at && (
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        Du {formatDate(subscription.starts_at)} au {formatDate(subscription.expires_at)}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </>
          )}
        </>
      )}
    </Page>
  );
}

export function SellerReviews({ navigation }) {
  const { sv, getSellerReviews, setSellerReviewVisibility, showActionFeedback } = useCart();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, Math.max(sv.shops?.length || 0, 1));
  const sellerProducts = new Map(shopProducts.map((product) => [String(product.id), product]));
  useEffect(() => {
    let active = true;
    setLoading(true);
    getSellerReviews(sv.shop?.id)
      .then((response) => {
        if (!active) return;
        setReviews((response.reviews || []).map((review) => ({
          ...review,
          orderId: review.order_id || review.orderId,
          productId: review.product_id || review.productId,
          productName: review.product_name || review.productName,
          buyerName: review.reviewer_name || review.buyerName || 'Acheteur vérifié',
          isHidden: Boolean(review.is_hidden ?? review.isHidden),
        })));
      })
      .catch(() => {
        if (!active) return;
        setReviews([]);
        showActionFeedback('Avis non chargés', 'Impossible de récupérer les avis de cette boutique. Réessayez.', 'alert-circle-outline', 'error');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sv.shop?.id]);
  const list = reviews.map((review) => ({
    p: sellerProducts.get(String(review.productId)),
    review,
  }));
  const toggleVisibility = async (review) => {
    setUpdatingId(review.id);
    const result = await setSellerReviewVisibility(review.id, !review.isHidden);
    if (result.ok) {
      const isHidden = Boolean(result.review?.is_hidden ?? !review.isHidden);
      setReviews((current) => current.map((item) => String(item.id) === String(review.id)
        ? { ...item, isHidden, is_hidden: isHidden }
        : item));
    }
    setUpdatingId(null);
  };
  return (
    <Page navigation={navigation}>
      <SellerNotice title="Gérez les avis affichés">
        Vous pouvez masquer ou réafficher chaque avis, quelle que soit sa note. Le masquage ne supprime pas l’avis.
      </SellerNotice>
      {loading && <ActivityIndicator color={colors.forest} style={{ paddingVertical: 20 }} />}
      {!loading && list.length === 0 && <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}><EmptyStateIllustration variant="default" width={170} height={125} /><Note t="Aucun avis client pour le moment. Les avis de vos acheteurs apparaîtront ici." /></View>}
      {list.map(({ p, review }) => (
        <View key={review.id} style={s.card}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={{ fontWeight: '800', color: colors.forest }}>{review.buyerName} · {review.rating}/5</Text>
            <Text style={{ color: colors.muted }}>{review.comment || 'Note laissée sans commentaire.'}</Text>
            <Text style={{ fontSize: 12, color: colors.forest }}>{review.productName || p?.name || 'Produit'} · Achat vérifié · {review.orderId}</Text>
            {review.isHidden && <Text style={{ color: '#8A5741', fontSize: 11, fontWeight: '800' }}>Masqué de la boutique</Text>}
            <Pressable
              onPress={() => { void toggleVisibility(review); }}
              disabled={updatingId === review.id}
              style={{
                alignSelf: 'flex-start',
                minHeight: 38,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                marginTop: 5,
                paddingHorizontal: 12,
                borderRadius: 12,
                backgroundColor: review.isHidden ? '#E8F1E9' : '#F4ECE6',
                opacity: updatingId === review.id ? 0.55 : 1,
              }}
              accessibilityRole="button"
              accessibilityLabel={review.isHidden ? 'Réafficher cet avis sur la boutique' : 'Masquer cet avis de la boutique'}
            >
              {updatingId === review.id
                ? <ActivityIndicator size="small" color={colors.forest} />
                : <Ionicons name={review.isHidden ? 'eye-outline' : 'eye-off-outline'} size={16} color={colors.forest} />}
              <Text style={{ color: colors.forest, fontSize: 11, fontWeight: '800' }}>
                {review.isHidden ? 'Réafficher sur la boutique' : 'Masquer de la boutique'}
              </Text>
            </Pressable>
          </View>
        </View>
      ))}
    </Page>
  );
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: colors.canvas }, t: { fontSize: 23, fontWeight: '800', textAlign: 'center', color: colors.forest },
  lab: { fontWeight: '800', fontSize: 14, color: colors.forest }, in: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 15, height: 52, paddingHorizontal: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 13 },
  hero: { backgroundColor: colors.forest, borderRadius: 22, padding: 22, alignItems: 'center', gap: 7 },
  adsHero: { borderBottomWidth: 4, borderBottomColor: '#B9622C' },
  certHero: { borderBottomWidth: 4, borderBottomColor: '#477A86' },
  certRequirementLink: { color: colors.forest, fontSize: 12, fontWeight: '800', textDecorationLine: 'underline', paddingTop: 3 },
  certStepsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  certStepsCount: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  certProgressTrack: { height: 5, overflow: 'hidden', borderRadius: 99, backgroundColor: colors.surface },
  certProgressFill: { height: '100%', borderRadius: 99, backgroundColor: colors.offlineAction },
  certStepCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  certStepCardComplete: { borderColor: colors.softGreen, backgroundColor: colors.softGreen },
  certStepNumber: { width: 30, height: 30, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.surface },
  certStepNumberComplete: { backgroundColor: colors.offlineAction },
  certStepNumberText: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  certStepContent: { flex: 1, gap: 5 },
  certStepTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  certStepLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  certStepStatus: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99 },
  certStepStatusComplete: { backgroundColor: colors.white },
  certStepStatusPending: { backgroundColor: colors.surface },
  certStepStatusText: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  certStepStatusTextComplete: { color: colors.offlineAction },
  certStepTitle: { color: colors.forest, fontSize: 13, lineHeight: 18, fontWeight: '800' },
  certStepDetail: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  certStepAction: { alignSelf: 'flex-start', minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
});

const k = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F0E8' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 56 },
  headerTitle: { color: colors.black, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  closeButton: { position: 'absolute', right: 17, top: 7, width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  scroll: { flex: 1 },
  content: { alignItems: 'center', paddingHorizontal: 23, paddingTop: 7, paddingBottom: 18 },
  illustration: { width: '100%', height: 165, maxWidth: 240, marginTop: 3 },
  title: { color: colors.black, fontSize: 25, lineHeight: 31, fontWeight: '900', textAlign: 'center', marginTop: 3 },
  subtitle: { color: '#62696A', fontSize: 15, lineHeight: 23, fontWeight: '600', textAlign: 'center', marginTop: 13 },
  noticeText: { color: '#62696A', fontSize: 11, lineHeight: 17 },
  form: { width: '100%', gap: 13, marginTop: 20 },
  statusRefreshButton: { alignSelf: 'flex-start', paddingVertical: 5 },
  statusRefreshText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  sectionTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', marginTop: 3 },
  birthDateField: { gap: 7 },
  birthDateInput: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 15, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  birthDateValue: { flex: 1, color: colors.forest, fontSize: 15, fontWeight: '600' },
  birthDatePlaceholder: { color: colors.muted },
  birthDatePickerPanel: { padding: 10, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  birthDatePickerActions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, paddingBottom: 4 },
  birthDatePickerCancel: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  birthDatePickerDone: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  field: { gap: 7 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choice: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderWidth: 1, borderColor: '#DDD7CD', borderRadius: 14, backgroundColor: colors.white },
  choiceActive: { borderColor: colors.forest, backgroundColor: '#E8F1E9' },
  choiceText: { color: '#56615B', fontSize: 11, fontWeight: '700' },
  choiceTextActive: { color: colors.forest, fontWeight: '900' },
  photoCard: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderColor: '#E4DED5', borderRadius: 16, backgroundColor: colors.white },
  photoCopy: { flex: 1, gap: 4 },
  photoLabel: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  photoHint: { color: colors.muted, fontSize: 10 },
  photoPreview: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#E8F1E9' },
  photoButton: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 9, borderRadius: 12, backgroundColor: '#E8F1E9' },
  photoButtonText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.78)' },
  checkbox: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1.5, borderColor: '#9AA69E', backgroundColor: colors.white },
  checkboxChecked: { borderColor: colors.forest, backgroundColor: colors.forest },
  consentText: { flex: 1, color: '#4F5C56', fontSize: 11, lineHeight: 17, fontWeight: '600' },
  formError: { color: '#A82D35', fontSize: 12, lineHeight: 18, fontWeight: '700' },
  errorCard: { width: '100%', gap: 9, padding: 13, marginTop: 16, borderRadius: 16, backgroundColor: '#FCEBEC' },
  errorText: { color: '#8C2930', fontSize: 12, lineHeight: 18, fontWeight: '700' },
  retryButton: { alignSelf: 'flex-start', paddingVertical: 6 },
  retryText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  loadingCard: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, padding: 15, marginTop: 18, borderRadius: 16, backgroundColor: colors.white },
  statusCard: { width: '100%', gap: 9, padding: 14, marginTop: 18, borderWidth: 1, borderColor: '#E6D5A8', borderRadius: 16, backgroundColor: '#FFF8E5' },
  statusHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusTitle: { color: '#725613', fontSize: 13, fontWeight: '900' },
  statusText: { color: '#62696A', fontSize: 11, lineHeight: 17 },
  buttonDisabled: { opacity: 0.7 },
  approvedCard: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, marginTop: 18, borderRadius: 16, backgroundColor: '#EAF4D9' },
  approvedText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  footer: { gap: 8, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: '#E9E1D7', backgroundColor: '#F7F0E8' },
  primaryButton: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 30, backgroundColor: colors.forest },
  primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: '900' },
  skipButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: '#58615D', fontSize: 12, fontWeight: '700' },
});
