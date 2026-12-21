import React, { useState } from 'react';
import { Image, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { accent, colors, tints } from '../theme';
import { goBackOrNavigate } from '../navigation.mjs';
import { BackButton } from './BackButton';

const avatarAsset = require('../../assets/client-avatar.png');
const genderOptions = ['Homme', 'Garçon', 'Femme', 'Fille', 'Autre / préfère ne pas préciser'];
const avatarIcons = [
  ['person', 'Personne'],
  ['happy-outline', 'Souriant'],
  ['leaf-outline', 'Nature'],
  ['star-outline', 'Étoile'],
];
const avatarColors = [colors.green, accent.gold, tints[2], tints[3], tints[4]];

function normalizeBirthDate(value) {
  const text = String(value || '').trim();
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, year, month, day] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day)) {
      return `${year}-${month}-${day}`;
    }
  }

  match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return '';
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return '';
  return `${year}-${month}-${day}`;
}

function dateFromStoredValue(value) {
  const normalized = normalizeBirthDate(value);
  if (!normalized) return new Date();
  const [year, month, day] = normalized.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function dateToISO(value) {
  const year = String(value.getFullYear()).padStart(4, '0');
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatBirthDate(value) {
  const normalized = normalizeBirthDate(value);
  if (!normalized) return String(value || '');
  const [year, month, day] = normalized.split('-');
  return `${day}/${month}/${year}`;
}

function PersonalInfoCard({ label, value, onPress, testID }) {
  const content = (
    <View style={styles.infoCardContent}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, !value && styles.infoValueEmpty]} numberOfLines={2}>
        {value || 'À compléter plus tard'}
      </Text>
    </View>
  );

  if (!onPress) return <View style={styles.infoCard}>{content}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={styles.infoCard}
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${value || 'À compléter plus tard'}`}
      accessibilityHint="Touchez pour compléter ou modifier cette information."
    >
      {content}
    </Pressable>
  );
}

function IOSBirthDatePicker({ value, onChange }) {
  const DateTimePicker = require('@react-native-community/datetimepicker').default;
  return (
    <DateTimePicker
      testID="personal-info-birth-date-picker"
      value={value}
      mode="date"
      display="spinner"
      minimumDate={new Date(1900, 0, 1)}
      maximumDate={new Date()}
      onChange={onChange}
    />
  );
}

export default function PersonalInfoScreen({ navigation, fallbackRoute }) {
  const { user, updateProfile } = useCart();
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState('');
  const [draftBirthDate, setDraftBirthDate] = useState(() => dateFromStoredValue(user?.birthDate));
  const [birthDateChanged, setBirthDateChanged] = useState(false);
  const [draftAvatar, setDraftAvatar] = useState({
    icon: user?.avatar?.icon || '',
    color: user?.avatar?.color || colors.green,
  });
  const [saving, setSaving] = useState(false);

  const birthDate = formatBirthDate(user?.birthDate);
  const gender = String(user?.gender || '');
  const commune = String(user?.commune || user?.city || user?.profile?.commune || user?.profile?.city || '');
  const hasBirthDate = Boolean(normalizeBirthDate(user?.birthDate));
  const homeRoute = fallbackRoute || (user?.role === 'Vendeur' ? 'Vendeur' : 'Client');

  const openBirthDateEditor = () => {
    const initialDate = dateFromStoredValue(user?.birthDate);
    setDraftBirthDate(initialDate);
    setBirthDateChanged(false);
    if (Platform.OS === 'android') {
      const { DateTimePickerAndroid } = require('@react-native-community/datetimepicker');
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'default',
        minimumDate: new Date(1900, 0, 1),
        maximumDate: new Date(),
        onChange: (event, selectedDate) => {
          if (event?.type === 'set' && selectedDate) void saveProfile({ birthDate: dateToISO(selectedDate) });
        },
      });
      return;
    }
    setEditing('birthDate');
  };

  const openAvatarEditor = () => {
    setDraftAvatar({
      icon: user?.avatar?.icon || '',
      color: user?.avatar?.color || colors.green,
    });
    setEditing('avatar');
  };

  const saveProfile = async (patch) => {
    setSaving(true);
    try {
      const saved = await updateProfile(patch);
      if (saved) setEditing('');
      return saved;
    } finally {
      setSaving(false);
    }
  };

  const selectGender = (value) => {
    void saveProfile({ gender: value });
  };

  const saveBirthDate = () => {
    void saveProfile({ birthDate: dateToISO(draftBirthDate) });
  };

  const clearBirthDate = () => {
    void saveProfile({ birthDate: null });
  };

  const closeEditor = () => setEditing('');

  return (
    <SafeAreaView
      edges={Platform.OS === 'web' ? [] : ['top']}
      style={[
        styles.screen,
        Platform.OS === 'web' && insets.top > 0 && { paddingTop: insets.top },
      ]}
    >
      <View style={styles.header}>
        <BackButton
          onPress={() => goBackOrNavigate(navigation, homeRoute)}
          color={colors.forest}
          style={styles.backButton}
        />
        <Text
          style={[
            styles.headerTitle,
            Platform.OS === 'web' && { whiteSpace: 'nowrap', overflow: 'hidden' },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.82}
        >
          Mes informations personnelles
        </Text>
        <View style={styles.headerBalance} />
      </View>

      {!user ? (
        <View style={styles.guestContent}>
          <Text style={styles.guestMessage}>Connectez-vous pour consulter vos informations personnelles.</Text>
          <Pressable
            onPress={() => navigation.navigate('Login')}
            style={styles.loginButton}
            accessibilityRole="button"
          >
            <Text style={styles.loginButtonText}>Se connecter</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 24) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.identity}>
            <Pressable
              testID="personal-info-avatar"
              onPress={openAvatarEditor}
              style={[styles.avatar, { backgroundColor: user?.avatar?.color || colors.green }]}
              accessibilityRole="button"
              accessibilityLabel="Modifier l’avatar"
            >
              {user?.avatar?.icon
                ? <Ionicons name={user.avatar.icon} size={33} color={colors.forest} />
                : <Image source={avatarAsset} style={styles.avatarImage} resizeMode="cover" accessibilityLabel="Avatar du compte" />}
              <View style={styles.avatarEditBadge}>
                <Ionicons name="create-outline" size={12} color={colors.white} />
              </View>
            </Pressable>
            <Text style={styles.name} numberOfLines={2}>{user?.name || 'Votre profil'}</Text>
          </View>

          <View style={styles.fields}>
            <PersonalInfoCard label="Téléphone" value={user?.phone || ''} />
            <PersonalInfoCard label="Email" value={user?.email || ''} />
            <PersonalInfoCard
              label="Date de naissance"
              value={birthDate || ''}
              onPress={openBirthDateEditor}
              testID="personal-info-birth-date"
            />
            <PersonalInfoCard
              label="Genre"
              value={gender}
              onPress={() => setEditing('gender')}
              testID="personal-info-gender"
            />
            <PersonalInfoCard label="Commune" value={commune || 'Non renseignée'} />
          </View>
        </ScrollView>
      )}

      <Modal
        transparent
        visible={Boolean(editing)}
        animationType="slide"
        onRequestClose={closeEditor}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={[StyleSheet.absoluteFillObject, styles.modalScrim]}
            onPress={closeEditor}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          />
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editing === 'birthDate'
                  ? 'Date de naissance'
                  : editing === 'gender'
                    ? 'Genre'
                    : 'Personnaliser l’avatar'}
              </Text>
              <Pressable onPress={closeEditor} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={23} color={colors.forest} />
              </Pressable>
            </View>

            {editing === 'birthDate' && (
              <View style={styles.dateEditor}>
                {Platform.OS === 'web' ? (
                  <input
                    type="date"
                    aria-label="Date de naissance"
                    data-testid="personal-info-birth-date-web"
                    value={dateToISO(draftBirthDate)}
                    min="1900-01-01"
                    max={dateToISO(new Date())}
                    onChange={(event) => {
                      if (event.currentTarget.value) {
                        setDraftBirthDate(dateFromStoredValue(event.currentTarget.value));
                        setBirthDateChanged(true);
                      }
                    }}
                    style={{
                      width: '100%',
                      minHeight: 52,
                      boxSizing: 'border-box',
                      padding: '0 14px',
                      border: `1px solid ${colors.line}`,
                      borderRadius: 12,
                      backgroundColor: colors.white,
                      color: colors.forest,
                      fontSize: 16,
                      fontFamily: 'inherit',
                    }}
                  />
                ) : (
                  <IOSBirthDatePicker
                    value={draftBirthDate}
                    onChange={(_event, selectedDate) => {
                      if (selectedDate) {
                        setDraftBirthDate(selectedDate);
                        setBirthDateChanged(true);
                      }
                    }}
                  />
                )}
                <Pressable
                  testID="personal-info-birth-date-save"
                  onPress={saveBirthDate}
                  disabled={saving || (!birthDateChanged && !hasBirthDate)}
                  style={[styles.modalPrimary, (saving || (!birthDateChanged && !hasBirthDate)) && styles.disabled]}
                  accessibilityRole="button"
                >
                  <Text style={styles.modalPrimaryText}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Text>
                </Pressable>
                {hasBirthDate && (
                  <Pressable
                    onPress={clearBirthDate}
                    disabled={saving}
                    style={styles.clearDateButton}
                    accessibilityRole="button"
                  >
                    <Text style={styles.clearDateText}>Effacer la date</Text>
                  </Pressable>
                )}
              </View>
            )}

            {editing === 'gender' && (
              <View style={styles.optionsList}>
                {genderOptions.map((option) => (
                  <Pressable
                    key={option}
                    testID={`personal-info-gender-${genderOptions.indexOf(option)}`}
                    onPress={() => selectGender(option)}
                    disabled={saving}
                    style={styles.genderOption}
                    accessibilityRole="button"
                  >
                    <Text style={styles.genderOptionText}>{option}</Text>
                    {gender === option && <Ionicons name="checkmark" size={20} color={colors.forest} />}
                  </Pressable>
                ))}
                {gender && (
                  <Pressable
                    onPress={() => selectGender('')}
                    disabled={saving}
                    style={styles.clearDateButton}
                    accessibilityRole="button"
                  >
                    <Text style={styles.clearDateText}>Ne pas préciser</Text>
                  </Pressable>
                )}
              </View>
            )}

            {editing === 'avatar' && (
              <View style={styles.avatarEditor}>
                <Text style={styles.editorLabel}>Illustration</Text>
                <View style={styles.avatarChoices}>
                  {avatarIcons.map(([icon, label]) => (
                    <Pressable
                      key={icon}
                      onPress={() => setDraftAvatar((current) => ({ ...current, icon }))}
                      style={[styles.avatarChoice, draftAvatar.icon === icon && styles.avatarChoiceSelected]}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                    >
                      <Ionicons name={icon} size={22} color={colors.forest} />
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.editorLabel}>Couleur</Text>
                <View style={styles.avatarColors}>
                  {avatarColors.map((color) => (
                    <Pressable
                      key={color}
                      onPress={() => setDraftAvatar((current) => ({ ...current, color }))}
                      style={[
                        styles.avatarColor,
                        { backgroundColor: color },
                        draftAvatar.color === color && styles.avatarColorSelected,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Couleur ${color}`}
                    />
                  ))}
                </View>
                <Pressable
                  onPress={() => void saveProfile({ avatar: draftAvatar })}
                  disabled={saving}
                  style={[styles.modalPrimary, saving && styles.disabled]}
                  accessibilityRole="button"
                >
                  <Text style={styles.modalPrimaryText}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
  },
  backButton: { marginLeft: 4 },
  headerTitle: {
    flex: 1,
    minWidth: 0,
    color: colors.forest,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  headerBalance: { width: 38, height: 42 },
  scroll: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: 20, paddingTop: 14 },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  avatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  avatarImage: { width: 62, height: 62, borderRadius: 31 },
  avatarEditBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.forest,
    borderWidth: 2,
    borderColor: colors.white,
  },
  name: { flex: 1, color: colors.forest, fontSize: 18, fontWeight: '800' },
  fields: { gap: 13 },
  infoCard: {
    minHeight: 70,
    justifyContent: 'center',
    borderRadius: 5,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  infoCardContent: { gap: 4 },
  infoLabel: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  infoValue: { color: colors.forest, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  infoValueEmpty: { color: colors.muted, fontWeight: '500' },
  guestContent: { flex: 1, padding: 24, gap: 16, backgroundColor: colors.white },
  guestMessage: { color: colors.forest, fontSize: 15, lineHeight: 22 },
  loginButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.forest },
  loginButtonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalScrim: { backgroundColor: colors.forest, opacity: 0.32 },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    maxHeight: '88%',
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.white,
  },
  modalHandle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: colors.line, marginBottom: 15 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14 },
  modalTitle: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  dateEditor: { alignItems: 'center', paddingBottom: 8 },
  modalPrimary: {
    width: '100%',
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: colors.forest,
    marginTop: 12,
  },
  modalPrimaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  clearDateButton: { alignItems: 'center', paddingVertical: 14 },
  clearDateText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  optionsList: { gap: 8, paddingBottom: 10 },
  genderOption: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  genderOptionText: { color: colors.forest, fontSize: 14, fontWeight: '600' },
  avatarEditor: { paddingBottom: 8 },
  editorLabel: { color: colors.muted, fontSize: 13, fontWeight: '700', marginTop: 5, marginBottom: 10 },
  avatarChoices: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  avatarChoice: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.surface },
  avatarChoiceSelected: { borderColor: colors.forest },
  avatarColors: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  avatarColor: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.white },
  avatarColorSelected: { borderColor: colors.forest },
  disabled: { opacity: 0.6 },
});
