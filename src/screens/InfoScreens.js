import React, { useState } from 'react';
import { View, Text, TextInput, FlatList, Pressable, ScrollView, Switch, StyleSheet, Platform, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { colors } from '../theme';
import { products, fcfa } from '../demo';
import { useCart } from '../cart';
import { PCard, Row, Btn } from '../ui';

const Empty = ({ icon, t }) => <View style={s.c}><Ionicons name={icon} size={60} color={colors.muted} /><Text style={{ color: colors.muted, marginTop: 10 }}>{t}</Text></View>;
const Top = ({ t, children }) => <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.canvas }}><Text style={s.h1}>{t}</Text>{children}</SafeAreaView>;

async function requestNotificationAccess() {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { granted: false, canAskAgain: false, unavailable: true };
    }
    if (window.Notification.permission === 'granted') return { granted: true, canAskAgain: false };
    if (window.Notification.permission === 'denied') return { granted: false, canAskAgain: false };
    const permission = await window.Notification.requestPermission();
    return { granted: permission === 'granted', canAskAgain: permission === 'default' };
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return existing;
  return Notifications.requestPermissionsAsync();
}

export function FavoritesScreen({ navigation }) {
  const { favs } = useCart();
  const [query, setQuery] = useState('');
  const list = products.filter((p) => favs.includes(p.id));
  const filtered = list.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={s.favHeader}>
        <View><Text style={s.favEyebrow}>VOTRE SÉLECTION</Text><Text style={s.favTitle}>Mes favoris</Text></View>
        <View style={s.favCount}><Ionicons name="heart" size={15} color={colors.green} /><Text style={s.favCountText}>{list.length}</Text></View>
      </View>
      <Text style={s.favSubtitle}>Retrouvez facilement les produits que vous aimez.</Text>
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
          <View style={s.favEmptyIcon}><Ionicons name={list.length ? 'search-outline' : 'heart-outline'} size={34} color={colors.green} /></View>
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

export function NotificationsScreen() {
  const { notifs } = useCart();
  return <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 10 }}>
    {notifs.map((n) => (
      <View key={n.id} style={[s.card, { flexDirection: 'row', gap: 12, alignItems: 'center' }]}><Ionicons name={n.icon} size={26} color={colors.black} />
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{n.t}</Text><Text style={{ color: colors.muted }}>{n.m}</Text></View></View>))}
    <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 8 }}>Notifications dans l'application. Les notifications push réelles demandent un build de développement (indisponible dans Expo Go).</Text>
  </ScrollView>;
}

export function SettingsScreen({ navigation }) {
  const { settings, updateSettings, user } = useCart();
  const [permissionMessage, setPermissionMessage] = useState('');
  const [permissionNeedsSettings, setPermissionNeedsSettings] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);

  const toggleNotificationPreference = async (key, enabled) => {
    setPermissionMessage('');
    setPermissionNeedsSettings(false);
    if (!enabled) {
      updateSettings({ [key]: false });
      return;
    }

    setRequestingPermission(true);
    try {
      const permission = await requestNotificationAccess();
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

      updateSettings(key === 'promotions'
        ? { notifications: true, promotions: true }
        : { notifications: true });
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

  return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
    <Text style={s.section}>Préférences</Text>
    <View style={s.settingsCard}>
      <View style={s.settingRow}>
        <View style={s.settingIcon}><Ionicons name="notifications-outline" size={21} color={colors.forest} /></View>
        <View style={s.settingCopy}><Text style={s.settingTitle}>Notifications</Text><Text style={s.settingHelp}>Suivi et informations importantes</Text></View>
        <Switch value={settings.notifications} disabled={requestingPermission} onValueChange={(value) => toggleNotificationPreference('notifications', value)} trackColor={{ true: colors.forest }} thumbColor={settings.notifications ? colors.green : '#ccc'} accessibilityLabel="Activer les notifications" />
      </View>
      <View style={s.settingDivider} />
      <View style={s.settingRow}>
        <View style={s.settingIcon}><Ionicons name="pricetag-outline" size={21} color={colors.forest} /></View>
        <View style={s.settingCopy}><Text style={s.settingTitle}>Offres promotionnelles</Text><Text style={s.settingHelp}>Recevoir les nouvelles offres TEKO</Text></View>
        <Switch value={settings.promotions} disabled={requestingPermission} onValueChange={(value) => toggleNotificationPreference('promotions', value)} trackColor={{ true: colors.forest }} thumbColor={settings.promotions ? colors.green : '#ccc'} accessibilityLabel="Activer les offres promotionnelles" />
      </View>
      <View style={s.settingDivider} />
      <View style={s.settingRow}>
        <View style={s.settingIcon}><Ionicons name="language-outline" size={21} color={colors.forest} /></View>
        <View style={s.settingCopy}><Text style={s.settingTitle}>Langue</Text><Text style={s.settingHelp}>Langue de l’application</Text></View>
        <Text style={s.settingValue}>Français</Text>
      </View>
    </View>
    <View style={s.localNotice}>
      <Ionicons name="information-circle-outline" size={19} color={colors.forest} />
      <Text style={s.localNoticeText}>L’autorisation est demandée quand vous activez une option. Vous pouvez refuser; cela ne bloque pas l’accès à TEKO.</Text>
    </View>
    {!!permissionMessage && <View style={s.permissionNotice}>
      <Text accessibilityLiveRegion="polite" style={s.permissionMessage}>{permissionMessage}</Text>
      {permissionNeedsSettings && <Pressable onPress={openNotificationSettings} accessibilityRole="button">
        <Text style={s.permissionLink}>{Platform.OS === 'web' ? 'Voir comment autoriser' : 'Ouvrir les réglages'}</Text>
      </Pressable>}
    </View>}

    <Text style={s.section}>Compte et informations</Text>
    <View style={s.settingsCard}>
      {user && <Row icon="person-circle-outline" t="Modifier mes informations" onPress={() => navigation.navigate('ProfileEdit')} />}
      <Row icon="document-text-outline" t="Conditions d’utilisation" onPress={() => navigation.navigate('LegalInfo', { type: 'terms' })} />
      <Row icon="information-circle-outline" t="À propos de TEKO" onPress={() => navigation.navigate('LegalInfo', { type: 'about' })} />
      <Row icon="help-circle-outline" t="Contacter l’assistance" onPress={() => navigation.navigate('Support')} />
    </View>
    <View style={s.localNotice}>
      <Ionicons name="information-circle-outline" size={19} color={colors.forest} />
      <Text style={s.localNoticeText}>Les préférences et modifications sont conservées dans l’application pendant cette session. La synchronisation du compte sera ajoutée avec le service sécurisé.</Text>
    </View>
  </ScrollView>;
}

export function ProfileScreen({ navigation }) {
  const { user, logout, orders, favs } = useCart();
  const go = (n, p) => () => navigation.navigate(n, p);
  return <Top t="Mon profil"><ScrollView contentContainerStyle={{ padding: 16 }}>
    <View style={s.head}><View style={[s.av, { backgroundColor: user?.avatar?.color || colors.green }]}><Ionicons name={user?.avatar?.icon || 'person'} size={32} color={colors.black} /></View>
      <View><Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{user ? user.name : 'Invité'}</Text><Text style={{ color: colors.green }}>{user ? `${user.role} • ${user.phone || user.email}` : 'Non connecté'}</Text></View></View>
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
      {[['Commandes', orders.length, 'receipt-outline'], ['Favoris', favs.length, 'heart-outline']].map(([l, n, ic]) => (
        <View key={l} style={[s.card, { flex: 1, alignItems: 'center', marginBottom: 0 }]}><Ionicons name={ic} size={20} /><Text style={{ fontWeight: '800', fontSize: 18 }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>))}
    </View>
    {!user && <View style={{ gap: 10, marginVertical: 12 }}><Btn t="Se connecter" icon="log-in-outline" onPress={go('Login')} /><Btn light t="Créer un compte" icon="person-add-outline" onPress={go('Register')} /></View>}
    {user && <Row icon="create-outline" t="Modifier mon profil" onPress={go('ProfileEdit')} />}
    <Row icon="navigate-outline" t="Suivre une livraison" onPress={go('Tracking')} />
    {user?.role === 'Vendeur' && <Row icon="storefront-outline" t="Espace vendeur" onPress={go('Vendeur')} />}
    {user?.role === 'Livreur' && <Row icon="bicycle-outline" t="Espace livreur" onPress={go('Livreur')} />}
    <Row icon="logo-whatsapp" t="Contact et WhatsApp" onPress={go('Contact')} />
    <Row icon="help-circle-outline" t="Assistance" onPress={go('Support')} />
    <Row icon="settings-outline" t="Paramètres" onPress={go('Settings')} />
    <Row icon="share-social-outline" t="Inviter des amis" onPress={go('Invite')} />
    <Row icon="document-text-outline" t="Conditions d'utilisation" onPress={go('LegalInfo', { type: 'terms' })} />
    <Row icon="information-circle-outline" t="À propos de TEKO" onPress={go('LegalInfo', { type: 'about' })} />
    {user && <Row icon="log-out-outline" t="Déconnexion" onPress={() => { logout(); navigation.reset({ index: 0, routes: [{ name: 'Client' }] }); }} />}
  </ScrollView></Top>;
}

const avatarChoices = [
  ['person', 'Personne'],
  ['happy-outline', 'Souriant'],
  ['leaf-outline', 'Nature'],
  ['star-outline', 'Étoile'],
];
const avatarColors = [colors.green, '#F2BD53', '#F9E3DC', '#E2EEF0', '#EEE8F3'];

export function ProfileEditScreen({ navigation }) {
  const { user, updateProfile } = useCart();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [avatarIcon, setAvatarIcon] = useState(user?.avatar?.icon || 'person');
  const [avatarColor, setAvatarColor] = useState(user?.avatar?.color || colors.green);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const updateField = (setter, value) => { setter(value); setError(''); setSuccess(''); };

  const save = () => {
    setError('');
    setSuccess('');
    if (!name.trim()) return setError('Saisissez votre nom complet.');
    if (phone.replace(/\D/g, '').length < 8) return setError('Saisissez un numéro de téléphone valide.');
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Vérifiez le format de votre adresse e-mail.');
    if (updateProfile({ name: name.trim(), phone: phone.trim(), email: email.trim(), avatar: { icon: avatarIcon, color: avatarColor } })) {
      setSuccess('Profil mis à jour pour cette session.');
    } else {
      setError('Ce numéro ou cette adresse e-mail est déjà associé à un autre compte.');
    }
  };

  if (!user) return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={s.editPage}>
    <View style={s.localNotice}><Ionicons name="lock-closed-outline" size={19} color={colors.forest} /><Text style={s.localNoticeText}>Connectez-vous pour modifier vos informations personnelles.</Text></View>
    <Btn t="Se connecter" icon="log-in-outline" onPress={() => navigation.navigate('Login')} />
  </ScrollView>;

  return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={s.editPage} keyboardShouldPersistTaps="handled">
    <View style={s.profilePreview}>
      <View style={[s.av, { backgroundColor: avatarColor }]}><Ionicons name={avatarIcon} size={32} color={colors.black} /></View>
      <View style={{ flex: 1 }}><Text style={s.settingTitle}>{name.trim() || 'Votre profil'}</Text><Text style={s.settingHelp}>Personnalisez votre avatar et vos coordonnées.</Text></View>
    </View>
    <Text style={s.section}>Avatar</Text>
    <View style={s.choiceGroup}>
      {avatarChoices.map(([icon, label]) => <Pressable key={icon} onPress={() => updateField(setAvatarIcon, icon)} style={[s.avatarChoice, avatarIcon === icon && s.avatarChoiceSelected]} accessibilityRole="button" accessibilityLabel={`Choisir l’avatar ${label}`}>
        <Ionicons name={icon} size={23} color={avatarIcon === icon ? colors.forest : colors.muted} />
        <Text style={s.avatarLabel}>{label}</Text>
      </Pressable>)}
    </View>
    <Text style={s.settingTitle}>Couleur de l’avatar</Text>
    <View style={s.colorChoices}>
       {avatarColors.map((color) => <Pressable key={color} onPress={() => updateField(setAvatarColor, color)} style={[s.colorChoice, { backgroundColor: color }, avatarColor === color && s.colorChoiceSelected]} accessibilityRole="button" accessibilityLabel={`Choisir la couleur ${color}`} />)}
    </View>
    <Text style={s.section}>Informations personnelles</Text>
    <View style={s.formGroup}>
      <Text style={s.fieldLabel}>Nom complet</Text>
      <TextInput style={s.formInput} value={name} onChangeText={(value) => updateField(setName, value)} placeholder="Votre nom" placeholderTextColor={colors.muted} autoCapitalize="words" />
      <Text style={s.fieldLabel}>Téléphone</Text>
      <TextInput style={s.formInput} value={phone} onChangeText={(value) => updateField(setPhone, value)} placeholder="Numéro de téléphone" placeholderTextColor={colors.muted} keyboardType="phone-pad" />
      <Text style={s.fieldLabel}>Adresse e-mail (facultatif)</Text>
      <TextInput style={s.formInput} value={email} onChangeText={(value) => updateField(setEmail, value)} placeholder="nom@exemple.com" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" />
    </View>
    {!!error && <Text style={s.formError} accessibilityRole="alert">{error}</Text>}
    {!!success && <View style={s.successNotice}><Ionicons name="checkmark-circle" size={20} color="#087443" /><Text style={s.successNoticeText}>{success}</Text></View>}
    <View style={s.localNotice}><Ionicons name="information-circle-outline" size={19} color={colors.forest} /><Text style={s.localNoticeText}>Ces changements sont disponibles dans cette session et ne sont pas encore synchronisés en ligne.</Text></View>
    {success ? <Btn light t="Terminer" icon="arrow-back" onPress={() => navigation.goBack()} /> : <Btn t="Enregistrer les modifications" icon="checkmark" onPress={save} />}
  </ScrollView>;
}

const termsSections = [
  { title: '1. Rôle de TEKO', body: 'TEKO est une marketplace togolaise qui met en relation des clients et des vendeurs. Les informations de chaque produit sont publiées par la boutique qui le propose. Consultez la description, le prix, la disponibilité et les variantes avant de confirmer une commande.' },
  { title: '2. Engagements des clients', body: 'Fournissez des coordonnées et une adresse de livraison exactes, vérifiez votre panier avant confirmation et gardez vos informations de compte confidentielles. Si vous n’avez pas reçu votre colis, contactez l’assistance et demandez de l’aide avant de confirmer sa réception.' },
  { title: '3. Engagements des vendeurs', body: 'Présentez des produits que vous êtes autorisé à vendre. Donnez des descriptions, des photos, des prix, des stocks et des caractéristiques exacts. Informez clairement les clients des variantes disponibles et préparez les commandes conformément aux informations affichées.' },
  { title: '4. Commandes et livraison', body: 'Les étapes et les délais de livraison doivent être indiqués avant la commande et peuvent varier selon la zone. Suivez les mises à jour de la commande et contactez l’assistance en cas de retard, de produit manquant ou de désaccord avec la boutique.' },
  { title: '5. Paiement et versement vendeur', body: 'Le fonctionnement prévu par TEKO est que le montant payé reste en attente sur le solde virtuel de la plateforme jusqu’à la confirmation de réception par le client. Après confirmation, le montant devient disponible au vendeur selon les règles de retrait qui seront publiées. TEKO pourra envoyer des rappels si le client oublie de confirmer; aucun versement automatique ne doit remplacer cette confirmation. Le traitement réel des paiements, des remboursements et des retraits n’est pas encore activé dans cette version.' },
  { title: '6. Colis non reçu, retour ou réclamation', body: 'Ne confirmez pas la réception si vous n’avez pas reçu votre colis. Contactez l’assistance avec votre numéro de commande pour demander un examen de la situation. Les délais, motifs et modalités définitifs de retour et de remboursement doivent être précisés avant l’activation des paiements réels.' },
  { title: '7. Compte, données et sécurité', body: 'Utilisez des informations exactes et protégez l’accès à votre compte. La synchronisation sécurisée des comptes et le contrôle réel des pièces d’identité ne sont pas encore activés. N’envoyez pas de document d’identité tant que la procédure sécurisée de vérification n’est pas disponible.' },
  { title: '8. Éditeur et réclamations', body: 'L’identité juridique de l’éditeur, son adresse, ses coordonnées officielles et les modalités de réclamation doivent être ajoutées et validées avant la mise en service publique de ces conditions.' },
];
const aboutSections = [
  { title: 'La marketplace du Togo', body: 'TEKO est une application de marketplace conçue pour rapprocher les clients et les boutiques au Togo et faciliter la découverte de produits locaux.' },
  { title: 'Pour les clients', body: 'Parcourez les catégories, consultez les informations des boutiques, ajoutez des articles à vos favoris ou à votre panier et retrouvez le suivi de vos commandes dans l’application.' },
  { title: 'Pour les vendeurs', body: 'Préparez votre boutique en ligne, présentez vos produits et leurs variantes, gérez vos informations et créez des offres destinées à vos clients.' },
  { title: 'Confiance et assistance', body: 'TEKO veut rendre les informations sur les produits, les vendeurs et les commandes faciles à comprendre. Pour une question ou un problème, ouvrez l’assistance depuis votre profil.' },
  { title: 'Informations de l’éditeur', body: 'La dénomination légale de l’entreprise, son adresse, ses coordonnées officielles et les informations relatives à la protection des données doivent être complétées avant la diffusion publique.' },
];

export function LegalInfoScreen({ route, navigation }) {
  const isTerms = route.params?.type === 'terms';
  const sections = isTerms ? termsSections : aboutSections;
  return <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }} contentContainerStyle={s.legalPage}>
    <View style={s.legalIntro}>
      <View style={s.legalIcon}><Ionicons name={isTerms ? 'document-text-outline' : 'storefront-outline'} size={25} color={colors.forest} /></View>
      <Text style={s.legalTitle}>{isTerms ? 'Conditions d’utilisation' : 'À propos de TEKO'}</Text>
      <Text style={s.legalLead}>{isTerms ? 'Les règles et les informations importantes pour utiliser TEKO en tant que client ou vendeur.' : 'Une marketplace togolaise pour découvrir les boutiques et préparer les commandes en ligne.'}</Text>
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
  c: { flex: 1, alignItems: 'center', justifyContent: 'center' }, h1: { fontSize: 24, fontWeight: '800', padding: 16 },
  favHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingTop: 12 },
  favEyebrow: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  favTitle: { color: colors.forest, fontSize: 29, fontWeight: '900', marginTop: 4 },
  favCount: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.forest, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 9 },
  favCountText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  favSubtitle: { color: colors.muted, fontSize: 13, paddingHorizontal: 18, marginTop: 5, marginBottom: 14 },
  favSearch: { height: 48, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 14, gap: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16 },
  favSearchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.black, fontSize: 14 },
  favList: { padding: 16, paddingTop: 10, paddingBottom: 24 },
  favColumns: { gap: 12 },
  favEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 24 },
  favEmptyIcon: { width: 78, height: 78, borderRadius: 26, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  favEmptyTitle: { fontSize: 19, fontWeight: '800', color: colors.black },
  favEmptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20, marginTop: 7, marginBottom: 16 },
  card: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 10, gap: 6 }, r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.forest, borderRadius: 22, padding: 18 },
  av: { width: 62, height: 62, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  section: { color: colors.forest, fontSize: 15, fontWeight: '900', marginTop: 8, marginBottom: 10 },
  settingsCard: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 2, marginBottom: 16 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 68 },
  settingIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  settingCopy: { flex: 1, gap: 3 },
  settingTitle: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  settingHelp: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  settingValue: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  settingDivider: { height: 1, backgroundColor: colors.line, marginLeft: 49 },
  localNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.softGreen, borderRadius: 14, padding: 13, marginTop: 4, marginBottom: 14 },
  localNoticeText: { flex: 1, color: colors.forest, fontSize: 12, lineHeight: 18 },
  permissionNotice: { backgroundColor: '#FFF4D6', borderRadius: 14, padding: 13, marginBottom: 14, gap: 8 },
  permissionMessage: { color: '#6E4B00', fontSize: 12, lineHeight: 18 },
  permissionLink: { color: colors.forest, fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' },
  successNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#E8FFF0', borderWidth: 1, borderColor: '#86EFAC', borderRadius: 14, padding: 13 },
  successNoticeText: { flex: 1, color: '#087443', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  editPage: { padding: 16, paddingBottom: 32, gap: 12 },
  profilePreview: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 15, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  choiceGroup: { flexDirection: 'row', gap: 8 },
  avatarChoice: { flex: 1, minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
  avatarChoiceSelected: { borderColor: colors.forest, backgroundColor: colors.softGreen },
  avatarLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  colorChoices: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  colorChoice: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.line },
  colorChoiceSelected: { borderWidth: 3, borderColor: colors.forest },
  formGroup: { backgroundColor: colors.white, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, gap: 8 },
  fieldLabel: { color: colors.forest, fontSize: 12, fontWeight: '800', marginTop: 3 },
  formInput: { height: 48, borderRadius: 12, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, color: colors.black, fontSize: 14 },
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
