import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Switch, StyleSheet, Platform, Linking, RefreshControl, Image } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { products, fcfa } from '../demo';
import { useCart } from '../cart';
import { EmptyStateIllustration, PCard, Row, Btn, SelectField, confirmAction } from '../ui';
import { useClientTabScroll } from '../clientTabScroll';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { requestLocalNotificationPermission } from '../localNotifications';
import { isNotificationVisibleToUser } from '../notificationEvents.mjs';
import { formatNotificationTimestamp } from '../notificationPresentation.mjs';
import { getNotificationDestination } from '../notificationNavigation.mjs';
import { remoteVisual } from '../theme';
import { subscribeVisualUpdates } from '../appVisualIdentity.mjs';

const clientAvatarImage = require('../../assets/client-avatar.png');

const Empty = ({ icon, t }) => <View style={s.c}><Ionicons name={icon} size={60} color={colors.muted} /><Text style={{ color: colors.muted, marginTop: 10 }}>{t}</Text></View>;
const Top = ({ t, children }) => <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.canvas }}><Text style={s.h1}>{t}</Text>{children}</SafeAreaView>;

const LEGAL_PAGE_URLS = {
  refund: 'https://myteko.africa/politique-remboursement.html',
  about: 'https://myteko.africa/a-propos.html',
  terms: 'https://myteko.africa/conditions-utilisation.html',
};

const openLegalPage = (page) => Linking.openURL(LEGAL_PAGE_URLS[page]);

export function FavoritesScreen({ navigation }) {
  const { favs } = useCart();
  const [query, setQuery] = useState('');
  const list = products.filter((p) => favs.includes(p.id));
  const filtered = list.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={s.favSearch}>
        <Ionicons name="search" size={19} color={colors.muted} />
        <TextInput
          style={s.favSearchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Rechercher dans mes favoris"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          accessibilityLabel="Rechercher dans mes favoris"
        />
        {!!query && <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche"><Ionicons name="close-circle" size={20} color={colors.muted} /></Pressable>}
      </View>
      {list.length === 0 || filtered.length === 0 ? (
        <View style={s.favEmpty}>
          <EmptyStateIllustration variant={list.length ? 'lost' : 'default'} width={180} height={132} style={{ marginBottom: 8 }} />
          <Text style={s.favEmptyTitle}>{list.length ? 'Aucun résultat' : 'Pas encore de favoris'}</Text>
          <Text style={s.favEmptyText}>{list.length ? 'Essayez un autre nom de produit.' : 'Touchez le cœur sur un produit pour le retrouver ici.'}</Text>
          {!list.length && <Btn t="Découvrir les produits" icon="arrow-forward" onPress={() => navigation.navigate('Category', {})} />}
        </View>
      ) : (
        <FlatList
          data={filtered}
          numColumns={2}
          keyExtractor={(p) => p.id}
          contentContainerStyle={s.favList}
          columnWrapperStyle={s.favColumns}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => <PCard p={item} />}
        />
      )}
    </SafeAreaView>
  );
}

export { OrdersScreen } from './OrdersScreen';

export function NotificationsScreen({ navigation }) {
  const { notifs, user, sv, refreshNotifications, markNotificationRead } = useCart();
  const [refreshing, setRefreshing] = useState(false);
  const [visualRevision, setVisualRevision] = useState(0);
  const [failedNotificationVisual, setFailedNotificationVisual] = useState(false);
  useEffect(() => subscribeVisualUpdates(() => {
    setFailedNotificationVisual(false);
    setVisualRevision((value) => value + 1);
  }), []);
  void visualRevision;
  const visibleShopIds = user?.role === 'Vendeur'
    ? [...new Set([...(Array.isArray(sv.shops) ? sv.shops : []).map((shop) => shop?.id), sv.shop?.id].filter(Boolean).map(String))]
    : [sv.shop?.id];
  const visibleNotifications = notifs.filter((notification) => (
    isNotificationVisibleToUser(notification, user, visibleShopIds)
  ));
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshNotifications();
    } finally {
      setRefreshing(false);
    }
  }, [refreshNotifications]);
  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));
  return (
    <ScrollView
      style={s.notificationsRoot}
      contentContainerStyle={s.notificationsContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest} colors={[colors.forest]} />}
    >
      {remoteVisual.notificationImageUrl && !failedNotificationVisual && <Image
        source={{ uri: remoteVisual.notificationImageUrl }}
        style={{ width: '100%', height: 140, marginBottom: 14, borderRadius: 18 }}
        resizeMode="cover"
        onError={() => setFailedNotificationVisual(true)}
        accessibilityLabel="Visuel du centre de notifications TEKO"
      />}
      {visibleNotifications.map((notification) => (
        <Pressable
          key={notification.id}
          style={[s.notificationCard, !notification.read && s.notificationCardUnread]}
          onPress={() => {
            void markNotificationRead(notification.id);
            const destination = getNotificationDestination(notification.data, user);
            if (destination.routeName !== 'Notifications') navigation.navigate(destination.routeName);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${notification.title || notification.t}. ${notification.body || notification.m}`}
        >
          <View style={[s.notificationIcon, !notification.read && s.notificationIconUnread]}>
            <Ionicons name={notification.icon || 'notifications-outline'} size={23} color={colors.forest} />
          </View>
          <View style={s.notificationCopy}>
            <View style={s.notificationHeading}>
              <Text style={s.notificationTitle}>{notification.title || notification.t}</Text>
              {!notification.read && <View style={s.notificationUnreadDot} accessibilityLabel="Non lue" />}
            </View>
            <Text style={s.notificationBody}>{notification.body || notification.m}</Text>
            <Text style={s.notificationTime}>{formatNotificationTimestamp(notification.createdAt || notification.created_at)}</Text>
          </View>
        </Pressable>
      ))}
      {visibleNotifications.length === 0 && (
        <View style={s.notificationsEmpty}>
          <View style={s.notificationsEmptyIcon}>
            <Ionicons name="notifications-outline" size={27} color={colors.forest} />
          </View>
          <Text style={s.notificationsEmptyTitle}>Aucune notification</Text>
          <Text style={s.notificationsEmptyText}>
            {user?.role === 'Vendeur'
              ? 'Les annonces de TEKO et les alertes de vos boutiques apparaîtront ici.'
              : 'Les alertes de votre compte apparaîtront ici.'}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

export function SettingsScreen({ navigation }) {
  const { settings, updateSettings, registerPushDevice, user, logout, referralProgramConfig } = useCart();
  const [permissionMessage, setPermissionMessage] = useState('');
  const [permissionNeedsSettings, setPermissionNeedsSettings] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);

  const toggleNotificationPreference = async (key, enabled) => {
    setPermissionMessage('');
    setPermissionNeedsSettings(false);
    if (!enabled) {
      await updateSettings({ [key]: false });
      return;
    }

    setRequestingPermission(true);
    try {
      const permission = await requestLocalNotificationPermission();
      if (!permission.granted) {
        if (key === 'notifications') updateSettings({ notifications: false });
        else updateSettings({ promotions: false });
        setPermissionNeedsSettings(!permission.canAskAgain && !permission.unavailable);
        setPermissionMessage(
          permission.unavailable
            ? 'Les notifications système ne sont pas disponibles dans ce navigateur.'
            : permission.canAskAgain
              ? 'Autorisez les notifications pour activer cette option. Vous pouvez refuser et continuer à utiliser TEKO.'
              : 'Les notifications sont bloquées dans les réglages de votre appareil.',
        );
        return;
      }

      const saved = await updateSettings(key === 'promotions'
        ? { notifications: true, promotions: true }
        : { notifications: true });
      if (saved === false) return;
      if (Platform.OS === 'web') return;
      if (!(await registerPushDevice())) {
        setPermissionMessage('L’autorisation est active, mais cet appareil n’a pas pu être enregistré pour recevoir les notifications push.');
      }
    } catch {
      setPermissionMessage('Impossible de demander l’autorisation maintenant. Réessayez dans les réglages.');
      setPermissionNeedsSettings(Platform.OS !== 'web');
    } finally {
      setRequestingPermission(false);
    }
  };

  const openNotificationSettings = async () => {
    if (Platform.OS === 'web') {
      setPermissionMessage('Ouvrez les réglages de ce navigateur pour autoriser les notifications de TEKO.');
      return;
    }
    try {
      await Linking.openSettings();
    } catch {
      setPermissionMessage('Ouvrez les réglages de votre appareil puis autorisez les notifications pour TEKO.');
    }
  };

  const personalRoute = user?.role === 'Vendeur' ? 'SellerPersonalInfo' : 'ProfileEdit';
  const homeRoute = user?.role === 'Vendeur' ? 'Vendeur' : 'Client';
  const supportParams = user?.role === 'Vendeur' ? { topic: 'Vendeurs' } : undefined;
  const signOut = () => confirmAction({
    title: 'Se déconnecter ?',
    message: 'Vous pourrez vous reconnecter à votre compte quand vous le souhaitez.',
    confirmLabel: 'Déconnexion',
    icon: 'log-out-outline',
    onConfirm: () => {
      logout();
      navigation.reset({ index: 0, routes: [{ name: 'Client' }] });
    },
  });

  return (
    <View style={s.settingsRoot}>
      <SafeAreaView edges={['top']} style={s.settingsHeaderSafe}>
        <View style={s.settingsHeader}>
          <BackButton onPress={() => goBackOrNavigate(navigation, homeRoute)} style={s.settingsBack} color={colors.white} />
          <Text style={s.settingsHeaderTitle}>Paramètres</Text>
          <View style={s.settingsBack} />
        </View>
      </SafeAreaView>
      <ScrollView style={s.settingsScroll} contentContainerStyle={s.settingsContent} showsVerticalScrollIndicator={false}>
        <Text style={s.settingsSection}>Préférences</Text>
        <View style={s.settingsGroup}>
          <View style={s.settingsRow}>
            <View style={s.settingsIcon}><Ionicons name="notifications-outline" size={20} color={colors.forest} /></View>
            <View style={s.settingsCopy}><Text style={s.settingsTitle}>Notifications</Text><Text style={s.settingsHelp}>Suivi et informations importantes</Text></View>
            <Switch value={settings.notifications} disabled={requestingPermission} onValueChange={(value) => toggleNotificationPreference('notifications', value)} trackColor={{ true: colors.forest }} thumbColor={settings.notifications ? colors.green : '#ccc'} accessibilityLabel="Activer les notifications" />
          </View>
          <View style={s.settingsDivider} />
          <View style={s.settingsRow}>
            <View style={s.settingsIcon}><Ionicons name="pricetag-outline" size={20} color={colors.forest} /></View>
            <View style={s.settingsCopy}><Text style={s.settingsTitle}>Offres promotionnelles</Text><Text style={s.settingsHelp}>Recevoir les nouvelles offres TEKO</Text></View>
            <Switch value={settings.promotions} disabled={requestingPermission} onValueChange={(value) => toggleNotificationPreference('promotions', value)} trackColor={{ true: colors.forest }} thumbColor={settings.promotions ? colors.green : '#ccc'} accessibilityLabel="Activer les offres promotionnelles" />
          </View>
          <View style={s.settingsDivider} />
          <View style={s.settingsRow}>
            <View style={s.settingsIcon}><Ionicons name="language-outline" size={20} color={colors.forest} /></View>
            <View style={s.settingsCopy}><Text style={s.settingsTitle}>Langue</Text><Text style={s.settingsHelp}>Langue de l’application</Text></View>
            <Text style={s.settingsValue}>Français</Text>
          </View>
        </View>
        {!!permissionMessage && <View style={s.permissionNotice}>
          <Text accessibilityLiveRegion="polite" style={s.permissionMessage}>{permissionMessage}</Text>
          {permissionNeedsSettings && <Pressable onPress={openNotificationSettings} accessibilityRole="button">
            <Text style={s.permissionLink}>{Platform.OS === 'web' ? 'Voir comment autoriser' : 'Ouvrir les réglages'}</Text>
          </Pressable>}
        </View>}

        <Text style={s.settingsSection}>Compte et assistance</Text>
        <View style={s.settingsActions}>
          {user && <SettingsActionRow
            icon="person-circle-outline"
            title={user.role === 'Vendeur' ? 'Informations personnelles' : 'Modifier mes informations'}
            subtitle="Nom, téléphone et profil"
            onPress={() => navigation.navigate(personalRoute)}
          />}
          {user?.role === 'Vendeur' && <SettingsActionRow
            icon="storefront-outline"
            title="Gérer ma boutique"
            subtitle="Profil, produits et paramètres de la boutique"
            onPress={() => navigation.navigate('SellerShop')}
          />}
          {user?.role === 'Vendeur' && <SettingsActionRow
            icon="wallet-outline"
            title="Comptes de retrait"
            subtitle="Voir, modifier ou ajouter jusqu’à 2 comptes"
            onPress={() => navigation.navigate('SellerWithdrawalAccount')}
          />}
          <Pressable onPress={() => navigation.navigate('ReferralWallet')} style={s.settingsInvite} accessibilityRole="button">
            <View style={s.inviteHeader}>
              <View style={s.inviteIcon}><Ionicons name="share-social" size={20} color={colors.white} /></View>
              <Text style={s.inviteTitle}>Inviter un ami</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.forest} />
            </View>
            <Text style={s.inviteDescription}>Recevez {referralProgramConfig.rewardCoins} Teko coins après le premier achat payé et reçu de votre ami.</Text>
          </Pressable>
          <SettingsActionRow
            icon="headset-outline"
            title={user?.role === 'Vendeur' ? 'Centre d’aide vendeur' : 'Phone'}
            onPress={() => user?.role === 'Vendeur'
              ? navigation.navigate('Support', supportParams)
              : navigation.navigate('Contact')}
          />
          {user && <SettingsActionRow
            icon="lock-closed-outline"
            title="Modifier mon mot de passe"
            onPress={() => navigation.navigate('ChangePassword')}
          />}
          <SettingsActionRow
            icon="document-text-outline"
            title="Conditions d’utilisation"
            onPress={() => openLegalPage('terms')}
          />
          <SettingsActionRow
            icon="cash-outline"
            title="Politique de remboursement"
            onPress={() => openLegalPage('refund')}
          />
          <SettingsActionRow
            icon="information-circle-outline"
            title="À propos de TEKO"
            onPress={() => openLegalPage('about')}
          />
          {user && <SettingsActionRow
            icon="log-out-outline"
            title={`Déconnexion (${user.phone || user.email || user.name || 'mon compte'})`}
            danger
            onPress={signOut}
          />}
        </View>
      </ScrollView>
    </View>
  );
}

function SettingsActionRow({ icon, title, subtitle, onPress, danger = false }) {
  return (
    <Pressable onPress={onPress} style={s.settingsAction} accessibilityRole="button">
      <View style={[s.settingsActionIcon, danger && s.settingsDangerIcon]}>
        <Ionicons name={icon} size={20} color={danger ? '#B42318' : colors.forest} />
      </View>
      <View style={s.settingsCopy}>
        <Text style={[s.settingsTitle, danger && s.settingsDangerText]}>{title}</Text>
        {!!subtitle && <Text style={s.settingsHelp}>{subtitle}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={20} color={danger ? '#B42318' : colors.forest} />
    </Pressable>
  );
}

export function ChangePasswordScreen({ navigation }) {
  const { user, changePassword } = useCart();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!user) return setError('Connectez-vous avant de modifier votre mot de passe.');
    if (!currentPassword) return setError('Saisissez votre mot de passe actuel.');
    if (password.length < 8) return setError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
    if (password !== confirmation) return setError('Les deux mots de passe ne correspondent pas.');
    if (await changePassword(currentPassword, password)) goBackOrNavigate(navigation, 'Settings');
  };

  const passwordField = (label, value, setter, shown, toggle, isCurrent = false) => (
    <View style={s.passwordField}>
      <Ionicons name="lock-closed-outline" size={21} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={(text) => { setter(text); setError(''); }}
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoCorrect={false}
        textContentType={isCurrent ? 'password' : 'newPassword'}
        autoComplete={isCurrent ? 'current-password' : 'new-password'}
        placeholder={label}
        placeholderTextColor={colors.muted}
        style={s.passwordInput}
        accessibilityLabel={label}
        onSubmitEditing={submit}
      />
      <Pressable onPress={toggle} hitSlop={8} accessibilityRole="button" accessibilityLabel={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
        <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} />
      </Pressable>
    </View>
  );

  return (
    <View style={s.passwordRoot}>
      <SafeAreaView edges={['top']} style={s.passwordHeaderSafe}>
        <View style={s.passwordHeader}>
          <BackButton onPress={() => goBackOrNavigate(navigation, 'Settings')} style={s.passwordBack} color={colors.white} />
          <Text style={s.passwordHeaderTitle}>Modifier mon mot de passe</Text>
          <View style={s.passwordBack} />
        </View>
      </SafeAreaView>
      <ScrollView style={s.passwordScroll} contentContainerStyle={s.passwordContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={s.passwordInfo}>
          <Ionicons name="information-circle-outline" size={21} color={colors.forest} />
          <Text style={s.passwordInfoText}>Veuillez renseigner les informations demandées.</Text>
        </View>
        {passwordField('Mot de passe actuel', currentPassword, setCurrentPassword, showCurrentPassword, () => setShowCurrentPassword((value) => !value), true)}
        {passwordField('Nouveau mot de passe', password, setPassword, showPassword, () => setShowPassword((value) => !value))}
        {passwordField('Confirmer le nouveau mot de passe', confirmation, setConfirmation, showConfirmation, () => setShowConfirmation((value) => !value))}
        {!!error && <Text style={s.passwordError} accessibilityRole="alert">{error}</Text>}
        <Pressable onPress={submit} style={s.passwordSubmit} accessibilityRole="button">
          <Text style={s.passwordSubmitText}>Valider</Text>
        </Pressable>
        <Text style={s.passwordLocalNote}>Votre nouveau mot de passe sera enregistré de façon sécurisée.</Text>
      </ScrollView>
    </View>
  );
}

export function ProfileScreen({ navigation }) {
  const { user, logout, orders, favs } = useCart();
  const onScroll = useClientTabScroll();
  const go = (n, p) => () => navigation.navigate(n, p);
  const signOut = () => confirmAction({
    title: 'Se déconnecter ?',
    message: 'Vous pourrez vous reconnecter à votre compte quand vous le souhaitez.',
    confirmLabel: 'Déconnexion',
    cancelLabel: 'Annuler',
    icon: 'log-out-outline',
    onConfirm: () => {
      void logout();
      navigation.reset({ index: 0, routes: [{ name: 'Client' }] });
    },
  });
  return <Top t="Mon profil"><ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 132 }} onScroll={onScroll} scrollEventThrottle={16}>
    <View style={s.head}><View style={[s.av, { backgroundColor: user?.avatar?.color || colors.green }]}><Image source={clientAvatarImage} style={s.avImage} resizeMode="cover" accessibilityLabel="Avatar du compte" /></View>
      <View><Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{user ? user.name : 'Invité'}</Text><Text style={{ color: colors.green }}>{user ? `${user.role} • ${user.phone || user.email}` : 'Non connecté'}</Text></View></View>
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
      {[['Commandes', orders.length, 'receipt-outline'], ['Favoris', favs.length, 'heart-outline']].map(([l, n, ic]) => (
        <View key={l} style={[s.card, { flex: 1, alignItems: 'center', marginBottom: 0 }]}><Ionicons name={ic} size={20} /><Text style={{ fontWeight: '800', fontSize: 18 }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>))}
    </View>
    {!user && <View style={{ gap: 10, marginVertical: 12 }}><Btn t="Se connecter" icon="log-in-outline" onPress={go('Login')} /><Btn light t="Créer un compte" icon="person-add-outline" onPress={go('Role')} /></View>}
    {user && <Row icon="create-outline" t="Modifier mon profil" onPress={go('ProfileEdit')} />}
    {user?.role === 'Vendeur' && <Row icon="storefront-outline" t="Espace vendeur" onPress={go('Vendeur')} />}
    {user?.role === 'Livreur' && <Row icon="bicycle-outline" t="Espace livreur" onPress={go('Livreur')} />}
    {user?.role === 'Client' && <Row icon="card-outline" t="Historique des transactions" onPress={go('ClientTransactions')} />}
    <Row icon="logo-whatsapp" t="Contacter nous" onPress={go('Contact')} />
    <Row icon="help-circle-outline" t="Assistance" onPress={go('Support')} />
    <Row icon="settings-outline" t="Paramètres" onPress={go('Settings')} />
    <Row icon="gift-outline" t="Fidélité TEKO · Roue" onPress={go('LoyaltyWheel')} />
    <Row icon="chatbubbles-outline" t="Mes discussions & négociation" onPress={go('NegotiationsInbox')} />
    <Row icon="share-social-outline" t="Inviter des amis" onPress={go('ReferralWallet')} />
    <Row icon="document-text-outline" t="Conditions d'utilisation" onPress={() => openLegalPage('terms')} />
    <Row icon="cash-outline" t="Politique de remboursement" onPress={() => openLegalPage('refund')} />
    <Row icon="information-circle-outline" t="À propos de TEKO" onPress={() => openLegalPage('about')} />
    {user && <Row icon="log-out-outline" t="Déconnexion" onPress={signOut} />}
  </ScrollView></Top>;
}

const avatarChoices = [
  ['person', 'Personne'],
  ['happy-outline', 'Souriant'],
  ['leaf-outline', 'Nature'],
  ['star-outline', 'Étoile'],
];
const avatarColors = [
  { value: colors.green, label: 'Vert TEKO' },
  { value: '#F2BD53', label: 'Ocre' },
  { value: '#F9E3DC', label: 'Rose clair' },
  { value: '#E2EEF0', label: 'Bleu clair' },
  { value: '#EEE8F3', label: 'Lavande' },
];

export function ProfileEditScreen({ navigation }) {
  const { user, updateProfile } = useCart();
  const [avatarIcon, setAvatarIcon] = useState(user?.avatar?.icon || 'person');
  const [avatarColor, setAvatarColor] = useState(user?.avatar?.color || avatarColors[0].value);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const updateField = (setter, value) => { setter(value); setError(''); setSuccess(''); };

  const save = async () => {
    setError('');
    setSuccess('');
    if (await updateProfile({ avatar: { icon: avatarIcon, color: avatarColor } })) {
      setSuccess('Profil enregistré sur votre compte.');
    } else {
      setError('Impossible d’enregistrer votre profil. Réessayez.');
    }
  };

  if (!user) return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={s.editPage}>
    <View style={s.localNotice}><Ionicons name="lock-closed-outline" size={19} color={colors.forest} /><Text style={s.localNoticeText}>Connectez-vous pour modifier vos informations personnelles.</Text></View>
    <Btn t="Se connecter" icon="log-in-outline" onPress={() => navigation.navigate('Login')} />
  </ScrollView>;

  return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={s.editPage} keyboardShouldPersistTaps="handled">
    <View style={s.profilePreview}>
      <View style={[s.av, { backgroundColor: avatarColor }]}><Ionicons name={avatarIcon} size={32} color={colors.black} /></View>
      <View style={{ flex: 1 }}><Text style={s.settingTitle}>{user?.name || 'Votre profil'}</Text><Text style={s.settingHelp}>Personnalisez votre avatar.</Text></View>
    </View>
    <SelectField
      label="Avatar"
      value={avatarIcon}
      options={avatarChoices.map(([value, label]) => ({ value, label, icon: value }))}
      onChange={(value) => updateField(setAvatarIcon, value)}
      placeholder="Choisir un avatar"
    />
    <SelectField
      label="Couleur de l’avatar"
      value={avatarColor}
      options={avatarColors.map(({ value, label }) => ({ value, label, color: value }))}
      onChange={(value) => updateField(setAvatarColor, value)}
    />
    <Text style={s.section}>Informations personnelles</Text>
    <View style={s.formGroup}>
      <Text style={s.fieldLabel}>Nom complet</Text>
      <TextInput style={[s.formInput, s.formInputReadOnly]} value={user?.name || ''} editable={false} selectTextOnFocus={false} />
      <Text style={s.fieldLabel}>Téléphone</Text>
      <TextInput style={[s.formInput, s.formInputReadOnly]} value={user?.phone || ''} editable={false} selectTextOnFocus={false} />
      <Text style={s.fieldLabel}>Adresse e-mail</Text>
      <TextInput style={[s.formInput, s.formInputReadOnly]} value={user?.email || ''} editable={false} selectTextOnFocus={false} />
      <Text style={s.settingHelp}>Votre nom, numéro de téléphone et adresse e-mail ne sont pas modifiables.</Text>
    </View>
    {!!error && <Text style={s.formError} accessibilityRole="alert">{error}</Text>}
    {success ? <Btn light t="Terminer" icon="chevron-back" onPress={() => goBackOrNavigate(navigation, 'Client')} /> : <Btn t="Enregistrer les modifications" icon="checkmark" onPress={save} />}
  </ScrollView>;
}

const termsSections = [
  { title: '1. Rôle de TEKO', body: 'TEKO est une marketplace togolaise qui met en relation des clients et des vendeurs. Les informations de chaque produit sont publiées par la boutique qui le propose. Consultez la description, le prix, la disponibilité et les variantes avant de confirmer une commande.' },
  { title: '2. Engagements des clients', body: 'Fournissez des coordonnées et une adresse de livraison exactes, vérifiez votre panier avant confirmation et gardez vos informations de compte confidentielles. Si vous n’avez pas reçu votre colis, contactez l’assistance et demandez de l’aide avant de confirmer sa réception.' },
  { title: '3. Engagements des vendeurs', body: 'Présentez des produits que vous êtes autorisé à vendre. Donnez des descriptions, des photos, des prix, des stocks et des caractéristiques exacts. Informez clairement les clients des variantes disponibles et préparez les commandes conformément aux informations affichées.' },
  { title: '4. Commandes et livraison', body: 'Les étapes et les délais de livraison doivent être indiqués avant la commande et peuvent varier selon la zone. Suivez les mises à jour de la commande et contactez l’assistance en cas de retard, de produit manquant ou de désaccord avec la boutique.' },
  { title: '5. Paiement et versement vendeur', body: 'Le fonctionnement prévu par TEKO est que le montant payé reste en attente sur le solde virtuel de la plateforme jusqu’à la confirmation de réception par le client. Après confirmation, le montant devient disponible au vendeur selon les règles de retrait qui seront publiées. TEKO pourra envoyer des rappels si le client oublie de confirmer; aucun versement automatique ne doit remplacer cette confirmation. Le traitement réel des paiements, des remboursements et des retraits n’est pas encore activé dans cette version.' },
  { title: '6. Colis non reçu, retour ou réclamation', body: 'Ne confirmez pas la réception si vous n’avez pas reçu votre colis. Contactez l’assistance avec votre numéro de commande pour demander un examen de la situation. Les délais, motifs et modalités définitifs de retour et de remboursement doivent être précisés avant l’activation des paiements réels.' },
  { title: '7. Compte, données et sécurité', body: 'Utilisez des informations exactes et protégez l’accès à votre compte. Transmettez vos justificatifs uniquement depuis le formulaire officiel de vérification de l’espace vendeur. En cas de problème avec ce formulaire, contactez l’assistance TEKO.' },
  { title: '8. Éditeur et réclamations', body: 'L’identité juridique de l’éditeur, son adresse, ses coordonnées officielles et les modalités de réclamation doivent être ajoutées et validées avant la mise en service publique de ces conditions.' },
];
const aboutSections = [
  { title: 'La marketplace du Togo', body: 'TEKO est une application de marketplace conçue pour rapprocher les clients et les boutiques au Togo et faciliter la découverte de produits locaux.' },
  { title: 'Pour les clients', body: 'Parcourez les catégories, consultez les informations des boutiques, ajoutez des articles à vos favoris ou à votre panier et retrouvez le suivi de vos commandes dans l’application.' },
  { title: 'Pour les vendeurs', body: 'Préparez votre boutique en ligne, présentez vos produits et leurs variantes, gérez vos informations et créez des offres destinées à vos clients.' },
  { title: 'Confiance et assistance', body: 'TEKO veut rendre les informations sur les produits, les vendeurs et les commandes faciles à comprendre. Pour une question ou un problème, ouvrez l’assistance depuis votre profil.' },
  { title: 'Informations de l’éditeur', body: 'La dénomination légale de l’entreprise, son adresse, ses coordonnées officielles et les informations relatives à la protection des données doivent être complétées avant la diffusion publique.' },
];
const privacySections = [
  { title: 'Informations collectées', body: 'Pour protéger les comptes, TEKO peut enregistrer le système et sa version, le fabricant et le modèle du téléphone, la version de l’application, ainsi qu’un identifiant aléatoire propre à cette installation. TEKO peut aussi traiter l’adresse IP de connexion et, lorsqu’elles sont disponibles, une ville et un pays approximatifs. Le système peut recevoir l’indication de l’OS qu’un appareil est virtuel; ce signal faible n’est pas une preuve de fraude. TEKO ne collecte pas l’IMEI, le numéro de série ni la position GPS pour cette protection.' },
  { title: 'Utilisation et décisions', body: 'Ces informations servent à rattacher les connexions aux appareils, repérer les appareils partagés entre plusieurs comptes, les inscriptions répétées et les connexions ou commandes inhabituelles. Les scores sont des indicateurs destinés à l’examen de l’administration; ils ne bloquent pas automatiquement un compte ou une commande.' },
  { title: 'Accès aux données', body: 'Les appareils et alertes sont accessibles aux administrateurs TEKO disposant de l’autorisation de sécurité. Les alertes importantes peuvent être envoyées au groupe Telegram privé de l’administration. La localisation est approximative et dépend uniquement des informations de connexion disponibles.' },
  { title: 'Durée de conservation', body: 'Les journaux détaillés de connexion et les adresses IP sont conservés 90 jours. Les scores de risque sont conservés au maximum 180 jours sans nouvelle évaluation. Les liens entre un compte et ses appareils sont supprimés après 365 jours sans activité; les installations orphelines sont ensuite purgées.' },
  { title: 'Attestation des applications', body: 'Google Play Integrity et Apple App Attest ne sont pas encore activés. Ils ne seront présentés comme vérifiés qu’après leur activation dans une version native signée et leur validation réelle par TEKO.' },
];

export function LegalInfoScreen({ route, navigation }) {
  const isTerms = route.params?.type === 'terms';
  const isPrivacy = route.params?.type === 'privacy';
  const sections = isTerms ? termsSections : isPrivacy ? privacySections : aboutSections;
  return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={s.legalPage}>
    <View style={s.legalIntro}>
      <View style={s.legalIcon}><Ionicons name={isTerms ? 'document-text-outline' : isPrivacy ? 'shield-checkmark-outline' : 'storefront-outline'} size={25} color={colors.forest} /></View>
      <Text style={s.legalTitle}>{isTerms ? 'Conditions d’utilisation' : isPrivacy ? 'Politique de confidentialité' : 'À propos de TEKO'}</Text>
      <Text style={s.legalLead}>{isTerms ? 'Les règles et les informations importantes pour utiliser TEKO en tant que client ou vendeur.' : isPrivacy ? 'Les données techniques utilisées pour protéger votre compte et la façon dont elles sont conservées.' : 'Une marketplace togolaise pour découvrir les boutiques et préparer les commandes en ligne.'}</Text>
    </View>
    {isTerms && <View style={s.legalNotice}><Ionicons name="alert-circle-outline" size={20} color="#8A5B00" /><Text style={s.legalNoticeText}>Ces conditions sont un projet d’information. Les coordonnées de l’éditeur et les règles définitives de paiement, retour et remboursement restent à valider avant l’activation du service.</Text></View>}
    {sections.map((section) => <View key={section.title} style={s.legalCard}>
      <Text style={s.legalSectionTitle}>{section.title}</Text>
      <Text style={s.legalBody}>{section.body}</Text>
    </View>)}
    <Btn light t="Contacter l’assistance" icon="help-circle-outline" onPress={() => navigation.navigate('Support')} />
  </ScrollView>;
}
const s = StyleSheet.create({
  notificationsRoot: { flex: 1, backgroundColor: colors.white },
  notificationsContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28, gap: 12 },
  notificationCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 15, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE9' },
  notificationCardUnread: { backgroundColor: '#F4F8F4', borderColor: '#B9D8B9' },
  notificationIcon: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#EEF2EF' },
  notificationIconUnread: { backgroundColor: '#E0F0D9' },
  notificationCopy: { flex: 1, minWidth: 0, gap: 5, paddingTop: 1 },
  notificationHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  notificationTitle: { flex: 1, color: '#1F2823', fontSize: 14, lineHeight: 19, fontWeight: '800' },
  notificationUnreadDot: { width: 9, height: 9, marginTop: 5, borderRadius: 5, backgroundColor: colors.green },
  notificationBody: { color: '#58635C', fontSize: 13, lineHeight: 19 },
  notificationTime: { color: '#89918B', fontSize: 11, lineHeight: 15, fontWeight: '600' },
  notificationsEmpty: { alignItems: 'center', gap: 7, paddingHorizontal: 24, paddingVertical: 44 },
  notificationsEmptyIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', marginBottom: 5, borderRadius: 20, backgroundColor: '#EEF5F0' },
  notificationsEmptyTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  notificationsEmptyText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  c: { flex: 1, alignItems: 'center', justifyContent: 'center' }, h1: { fontSize: 24, fontWeight: '800', padding: 16 },
  favSearch: { height: 48, marginHorizontal: 16, marginTop: 12, marginBottom: 8, paddingHorizontal: 14, gap: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16 },
  favSearchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.black, fontSize: 14 },
  favList: { padding: 16, paddingTop: 10, paddingBottom: 24 },
  favColumns: { gap: 12 },
  favEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 24 },
  favEmptyIcon: { width: 78, height: 78, borderRadius: 26, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  favEmptyTitle: { fontSize: 19, fontWeight: '800', color: colors.black },
  favEmptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20, marginTop: 7, marginBottom: 16 },
  card: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 10, gap: 6 }, r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.forest, borderRadius: 22, padding: 18 },
  av: { width: 62, height: 62, borderRadius: 31, overflow: 'hidden', backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  avImage: { width: '100%', height: '100%' },
  section: { color: colors.forest, fontSize: 15, fontWeight: '900', marginTop: 8, marginBottom: 10 },
  settingsRoot: { flex: 1, backgroundColor: colors.canvas },
  settingsHeaderSafe: { backgroundColor: colors.forest, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' },
  settingsHeader: { minHeight: 62, backgroundColor: colors.forest, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  settingsBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  settingsHeaderTitle: { flex: 1, color: colors.white, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  settingsScroll: { flex: 1, backgroundColor: colors.canvas },
  settingsContent: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 30 },
  settingsSection: { color: colors.forest, fontSize: 14, fontWeight: '900', marginTop: 10, marginBottom: 8, marginLeft: 2 },
  settingsGroup: { backgroundColor: colors.white, borderRadius: 17, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, marginBottom: 8 },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 66 },
  settingsIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  settingsCopy: { flex: 1, gap: 3 },
  settingsTitle: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  settingsHelp: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  settingsValue: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  settingsDivider: { height: 1, backgroundColor: colors.line, marginLeft: 48 },
  settingsActions: { gap: 8 },
  settingsAction: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: colors.white, borderRadius: 15, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 9 },
  settingsActionIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  settingsDangerIcon: { backgroundColor: '#FBEAE7' },
  settingsDangerText: { color: '#B42318' },
  settingsInvite: { backgroundColor: colors.white, borderRadius: 15, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, paddingVertical: 12 },
  inviteHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inviteIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  inviteTitle: { flex: 1, color: colors.forest, fontSize: 14, fontWeight: '900' },
  inviteDescription: { color: colors.forest, fontSize: 12, lineHeight: 18, marginTop: 8 },
  passwordRoot: { flex: 1, backgroundColor: colors.white },
  passwordHeaderSafe: { backgroundColor: colors.forest, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' },
  passwordScroll: { flex: 1, backgroundColor: colors.white },
  passwordHeader: { minHeight: 62, backgroundColor: colors.forest, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  passwordBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  passwordHeaderTitle: { flex: 1, color: colors.white, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  passwordContent: { paddingHorizontal: 16, paddingTop: 15, paddingBottom: 32 },
  passwordInfo: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 14, marginBottom: 20 },
  passwordInfoText: { flex: 1, color: colors.forest, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  passwordField: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 13, marginBottom: 13 },
  passwordInput: { flex: 1, minWidth: 0, color: colors.black, fontSize: 14, paddingVertical: 12 },
  passwordError: { color: '#B42318', fontSize: 12, lineHeight: 18, marginBottom: 10 },
  passwordSubmit: { minHeight: 51, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest, borderRadius: 14, marginTop: 3 },
  passwordSubmitText: { color: colors.green, fontSize: 15, fontWeight: '900' },
  passwordLocalNote: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 12 },
  settingsCard: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 2, marginBottom: 16 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 68 },
  settingIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  settingCopy: { flex: 1, gap: 3 },
  settingTitle: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  settingHelp: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  settingValue: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  settingDivider: { height: 1, backgroundColor: colors.line, marginLeft: 49 },
  permissionNotice: { backgroundColor: '#FFF4D6', borderRadius: 14, padding: 13, marginBottom: 14, gap: 8 },
  permissionMessage: { color: '#6E4B00', fontSize: 12, lineHeight: 18 },
  permissionLink: { color: colors.forest, fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' },
  successNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#E8FFF0', borderWidth: 1, borderColor: '#86EFAC', borderRadius: 14, padding: 13 },
  successNoticeText: { flex: 1, color: '#087443', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  editPage: { padding: 16, paddingBottom: 32, gap: 12 },
  profilePreview: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 15, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  formGroup: { backgroundColor: colors.white, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, gap: 8 },
  fieldLabel: { color: colors.forest, fontSize: 12, fontWeight: '800', marginTop: 3 },
  formInput: { height: 48, borderRadius: 12, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, color: colors.black, fontSize: 14 },
  formInputReadOnly: { backgroundColor: '#F3F5F4', color: colors.muted },
  formError: { color: '#B42318', fontSize: 13, fontWeight: '700' },
  legalPage: { padding: 16, paddingBottom: 32, gap: 12 },
  legalIntro: { backgroundColor: colors.forest, borderRadius: 20, padding: 18, gap: 9 },
  legalIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  legalTitle: { color: colors.white, fontSize: 21, fontWeight: '900' },
  legalLead: { color: '#E2E9E4', fontSize: 13, lineHeight: 20 },
  legalNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: '#FFF4D6', borderColor: '#F2BD53', borderWidth: 1, borderRadius: 14, padding: 12 },
  legalNoticeText: { flex: 1, color: '#6E4B00', fontSize: 12, lineHeight: 18 },
  legalCard: { backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 15, gap: 7 },
  legalSectionTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  legalBody: { color: colors.black, fontSize: 13, lineHeight: 20 },
});
