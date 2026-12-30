import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, ScrollView, Switch, StyleSheet, Platform, Linking, RefreshControl, Image } from 'react-native';
import Constants from 'expo-constants';
import Application from 'expo-application';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, remoteVisual, settingsPalette } from '../theme';
import { useCart } from '../cart';
import { PCard, Row, Btn, confirmAction } from '../ui';
import { hasProductDiscount } from '../productPricing';
import { useClientTabScroll } from '../clientTabScroll';
import { BackButton } from '../components/BackButton';
import PersonalInfoScreen from '../components/PersonalInfoScreen';
import { goBackOrNavigate } from '../navigation.mjs';
import { requestLocalNotificationPermission } from '../localNotifications';
import { isNotificationVisibleToUser } from '../notificationEvents.mjs';
import { formatNotificationTimestamp } from '../notificationPresentation.mjs';
import { getNotificationDestination } from '../notificationNavigation.mjs';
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
const getCurrentAppVersion = () => Constants.expoConfig?.version || Application.nativeApplicationVersion || null;

export function FavoritesScreen({ navigation }) {
  const { favs, catalog, count } = useCart();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('default');
  const [stateFilter, setStateFilter] = useState('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [discountOnly, setDiscountOnly] = useState(false);
  const [openFilter, setOpenFilter] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const catalogProducts = Array.isArray(catalog?.products) ? catalog.products : [];
  const favoriteIds = useMemo(() => new Set((Array.isArray(favs) ? favs : []).map(String)), [favs]);
  const list = useMemo(
    () => catalogProducts.filter((product) => product?.id != null && favoriteIds.has(String(product.id))),
    [catalogProducts, favoriteIds],
  );
  const categories = useMemo(
    () => [...new Set(catalogProducts
      .map((product) => String(product?.cat || product?.category || '').trim())
      .filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')),
    [catalogProducts],
  );
  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr');
    const matches = list.filter((product) => {
      const matchesName = String(product.name || '').toLocaleLowerCase('fr').includes(normalizedQuery);
      const productCategory = String(product.cat || product.category || '').trim();
      const stock = product.stock == null || product.stock === '' ? NaN : Number(product.stock);
      const matchesState = stateFilter === 'all'
        || (stateFilter === 'available' && Number.isFinite(stock) && stock > 0)
        || (stateFilter === 'unavailable' && Number.isFinite(stock) && stock <= 0);
      const matchesLowStock = !lowStockOnly || (Number.isFinite(stock) && stock > 0 && stock <= 5);
      return matchesName
        && (category === 'all' || productCategory === category)
        && matchesState
        && matchesLowStock
        && (!discountOnly || hasProductDiscount(product));
    });
    if (sort === 'priceAsc') return [...matches].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    if (sort === 'priceDesc') return [...matches].sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    if (sort === 'name') return [...matches].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
    return matches;
  }, [category, discountOnly, list, lowStockOnly, query, sort, stateFilter]);
  const recommendations = useMemo(
    () => catalogProducts
      .filter((product) => product?.id != null && !favoriteIds.has(String(product.id)))
      .slice(0, 8),
    [catalogProducts, favoriteIds],
  );
  const sortOptions = [
    { id: 'default', label: 'Pertinence' },
    { id: 'priceAsc', label: 'Prix croissant' },
    { id: 'priceDesc', label: 'Prix décroissant' },
    { id: 'name', label: 'Nom' },
  ];
  const activeSortLabel = sortOptions.find((option) => option.id === sort)?.label || 'Trier';
  const stateOptions = [
    { id: 'all', label: 'Tous les articles' },
    { id: 'available', label: 'En stock' },
    { id: 'unavailable', label: 'Épuisés' },
  ];
  const activeState = stateOptions.find((option) => option.id === stateFilter);
  const filterMenuOpen = (name) => openFilter === name;
  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Client');
  };

  return (
    <SafeAreaView edges={['top']} style={s.favRoot}>
      <View style={s.favHeader}>
        <Pressable onPress={goBack} style={s.favHeaderAction} accessibilityRole="button" accessibilityLabel="Retour" testID="favorites-back">
          <Ionicons name="chevron-back" size={25} color={colors.forest} />
        </Pressable>
        <View pointerEvents="none" style={s.favHeaderTitleLayer}>
          <Text style={s.favHeaderTitle}>Liste de souhaits</Text>
        </View>
        <View style={s.favHeaderActions}>
          <Pressable
            onPress={() => setDiscountOnly((active) => !active)}
            style={s.favHeaderAction}
            accessibilityRole="button"
            accessibilityState={{ selected: discountOnly }}
            accessibilityLabel={discountOnly ? 'Afficher tous les favoris' : 'Afficher les favoris en promotion'}
            testID="favorites-promo-shortcut"
          >
            <Ionicons name={discountOnly ? 'checkbox' : 'list-outline'} size={23} color={colors.forest} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate('Client', { screen: 'Panier' })} style={s.favHeaderAction} accessibilityRole="button" accessibilityLabel={`Ouvrir le panier${count ? `, ${count} article${count === 1 ? '' : 's'}` : ''}`} testID="favorites-cart">
            <Ionicons name="cart-outline" size={24} color={colors.forest} />
            {Number(count) > 0 && <View style={s.favCartBadge}><Text style={s.favCartBadgeText}>{Number(count) > 99 ? '99+' : count}</Text></View>}
          </Pressable>
        </View>
      </View>

      <View style={s.favTabs}>
        <View style={s.favActiveTab} accessibilityRole="tab" accessibilityState={{ selected: true }} accessibilityLabel={`Articles, ${list.length}`}>
          <Text style={s.favActiveTabText}>Articles ({list.length})</Text>
          <View style={s.favTabUnderline} />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.favScrollContent}>
        <View style={s.favTools}>
          <View style={s.favFilterRow}>
            <Pressable
              style={[s.favFilterButton, filterMenuOpen('sort') && s.favFilterButtonActive]}
              onPress={() => setOpenFilter(filterMenuOpen('sort') ? null : 'sort')}
              accessibilityRole="button"
              accessibilityState={{ expanded: filterMenuOpen('sort') }}
              accessibilityLabel={`Trier${sort !== 'default' ? ` : ${activeSortLabel}` : ''}`}
              testID="favorites-sort"
            >
              <Text numberOfLines={1} style={s.favFilterText}>{activeSortLabel === 'Pertinence' ? 'Trier' : activeSortLabel}</Text>
              <Ionicons name={filterMenuOpen('sort') ? 'chevron-up' : 'chevron-down'} size={12} color={colors.forest} />
            </Pressable>
            <Pressable
              style={[s.favFilterButton, filterMenuOpen('category') && s.favFilterButtonActive]}
              onPress={() => setOpenFilter(filterMenuOpen('category') ? null : 'category')}
              accessibilityRole="button"
              accessibilityState={{ expanded: filterMenuOpen('category') }}
              accessibilityLabel={`Catégorie${category !== 'all' ? ` : ${category}` : ''}`}
              testID="favorites-category-filter"
            >
              <Text numberOfLines={1} style={s.favFilterText}>{category === 'all' ? 'Catégorie' : category}</Text>
              <Ionicons name={filterMenuOpen('category') ? 'chevron-up' : 'chevron-down'} size={12} color={colors.forest} />
            </Pressable>
            <Pressable
              style={[s.favFilterButton, filterMenuOpen('state') && s.favFilterButtonActive]}
              onPress={() => setOpenFilter(filterMenuOpen('state') ? null : 'state')}
              accessibilityRole="button"
              accessibilityState={{ expanded: filterMenuOpen('state') }}
              accessibilityLabel={`État : ${activeState?.label || 'Tous les articles'}`}
              testID="favorites-state-filter"
            >
              <Text numberOfLines={1} style={s.favFilterText}>{stateFilter === 'all' ? 'État' : activeState.label}</Text>
              <Ionicons name={filterMenuOpen('state') ? 'chevron-up' : 'chevron-down'} size={12} color={colors.forest} />
            </Pressable>
            <Pressable
              style={[s.favFilterButton, searchOpen && s.favFilterButtonActive]}
              onPress={() => { setSearchOpen((open) => !open); setOpenFilter(null); }}
              accessibilityRole="button"
              accessibilityState={{ expanded: searchOpen }}
              accessibilityLabel="Filtrer ou rechercher dans les favoris"
              testID="favorites-filter"
            >
              <Text style={s.favFilterText}>Filtre</Text>
              <Ionicons name={searchOpen ? 'close' : 'funnel-outline'} size={13} color={colors.forest} />
            </Pressable>
          </View>
          {filterMenuOpen('sort') && (
            <View style={s.favSortMenu}>
              {sortOptions.map((option) => (
                <Pressable
                  key={option.id}
                  style={s.favSortOption}
                  onPress={() => { setSort(option.id); setOpenFilter(null); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sort === option.id }}
                  testID={`favorites-sort-${option.id}`}
                >
                  <Text style={[s.favSortOptionText, sort === option.id && s.favSortOptionSelected]}>{option.label}</Text>
                  {sort === option.id && <Ionicons name="checkmark" size={16} color={colors.forest} />}
                </Pressable>
              ))}
            </View>
          )}
          {filterMenuOpen('category') && (
            <View style={s.favMenuChips}>
              <Pressable
                style={[s.favCategoryChip, category === 'all' && s.favCategoryChipSelected]}
                onPress={() => { setCategory('all'); setOpenFilter(null); }}
                accessibilityRole="button"
                accessibilityState={{ selected: category === 'all' }}
                testID="favorites-category-all"
              >
                <Text style={[s.favCategoryText, category === 'all' && s.favCategoryTextSelected]}>Toutes</Text>
              </Pressable>
              {categories.map((item) => (
                <Pressable
                  key={item}
                  style={[s.favCategoryChip, category === item && s.favCategoryChipSelected]}
                  onPress={() => { setCategory(item); setOpenFilter(null); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: category === item }}
                  accessibilityLabel={`Filtrer par catégorie ${item}`}
                  testID={`favorites-category-${item}`}
                >
                  <Text numberOfLines={1} style={[s.favCategoryText, category === item && s.favCategoryTextSelected]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {filterMenuOpen('state') && (
            <View style={s.favSortMenu}>
              {stateOptions.map((option) => (
                <Pressable
                  key={option.id}
                  style={s.favSortOption}
                  onPress={() => { setStateFilter(option.id); setOpenFilter(null); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: stateFilter === option.id }}
                  testID={`favorites-state-${option.id}`}
                >
                  <Text style={[s.favSortOptionText, stateFilter === option.id && s.favSortOptionSelected]}>{option.label}</Text>
                  {stateFilter === option.id && <Ionicons name="checkmark" size={16} color={colors.forest} />}
                </Pressable>
              ))}
            </View>
          )}
          {searchOpen && (
            <View style={s.favSearch}>
              <Ionicons name="search" size={16} color={colors.muted} />
              <TextInput
                style={s.favSearchInput}
                value={query}
                onChangeText={setQuery}
                placeholder="Rechercher dans mes favoris"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                accessibilityLabel="Rechercher dans mes favoris"
                testID="favorites-search"
              />
              {!!query && <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche"><Ionicons name="close-circle" size={18} color={colors.muted} /></Pressable>}
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.favCategoryList}>
            <Pressable
              style={[s.favCategoryChip, discountOnly && s.favSelectedChip]}
              onPress={() => setDiscountOnly((active) => !active)}
              accessibilityRole="button"
              accessibilityState={{ selected: discountOnly }}
              accessibilityLabel="Filtrer les favoris avec une réduction"
              testID="favorites-discount-chip"
            >
              <Text style={[s.favCategoryText, discountOnly && s.favSelectedChipText]}>Démarqués</Text>
            </Pressable>
            <Pressable
              style={[s.favCategoryChip, lowStockOnly && s.favSelectedChip]}
              onPress={() => setLowStockOnly((active) => !active)}
              accessibilityRole="button"
              accessibilityState={{ selected: lowStockOnly }}
              accessibilityLabel="Filtrer les produits en stock bas, de 1 à 5 unités"
              testID="favorites-low-stock-chip"
            >
              <Text style={[s.favCategoryText, lowStockOnly && s.favSelectedChipText]}>Stock bas</Text>
            </Pressable>
          </ScrollView>
        </View>

        {list.length === 0 ? (
          <View style={s.favEmpty}>
            <View style={s.favEmptyIcon}><Ionicons name="heart-outline" size={27} color={colors.forest} /></View>
            <Text style={s.favEmptyTitle}>Votre liste commence ici</Text>
            <Text style={s.favEmptyText}>Touchez le cœur d’un article pour le retrouver facilement.</Text>
            <Pressable onPress={() => navigation.navigate('Category', {})} style={s.favExploreButton} accessibilityRole="button" testID="favorites-discover">
              <Text style={s.favExploreText}>Découvrir les produits</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.white} />
            </Pressable>
          </View>
        ) : filtered.length === 0 ? (
          <View style={s.favNoResults}>
            <Ionicons name="search-outline" size={23} color={colors.muted} />
            <Text style={s.favNoResultsText}>Aucun article ne correspond à votre recherche.</Text>
          </View>
        ) : (
          <View style={s.favProductGrid} testID="favorites-product-list">
            {filtered.map((product) => <PCard key={String(product.id)} p={product} w="48%" />)}
          </View>
        )}

        <View style={s.favRecommendations} testID="favorites-recommendations">
          <View style={s.favRecommendationHeading}>
            <View style={s.favHeadingRule} />
            <View style={s.favRecommendationTitleWrap}>
              <Text style={s.favRecommendationEyebrow}>À DÉCOUVRIR</Text>
              <Text style={s.favRecommendationTitle}>Vous aimerez aussi</Text>
            </View>
            <View style={s.favHeadingRule} />
          </View>
          {recommendations.length ? (
            <View style={s.favProductGrid}>
              {recommendations.map((product) => <PCard key={`recommendation-${String(product.id)}`} p={product} w="48%" />)}
            </View>
          ) : (
            <Text style={s.favNoRecommendations}>De nouveaux articles seront bientôt disponibles.</Text>
          )}
        </View>
      </ScrollView>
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
            if (destination.routeName !== 'Notifications') navigation.navigate(destination.routeName, destination.params);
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
  const { settings, updateSettings, registerPushDevice, user, logout, showActionModal } = useCart();
  const [permissionMessage, setPermissionMessage] = useState('');
  const [permissionNeedsSettings, setPermissionNeedsSettings] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);

  const togglePushNotifications = async (enabled) => {
    setPermissionMessage('');
    setPermissionNeedsSettings(false);
    if (!enabled) {
      await updateSettings({ notifications: false });
      return;
    }

    setRequestingPermission(true);
    try {
      const permission = await requestLocalNotificationPermission();
      if (!permission.granted) {
        updateSettings({ notifications: false });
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

      const saved = await updateSettings({ notifications: true });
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
  const openSupport = () => user?.role === 'Vendeur'
    ? navigation.navigate('Support', { topic: 'Vendeurs' })
    : navigation.navigate('Contact');
  const showTwoFactorComingSoon = () => showActionModal(
    'Bientôt disponible',
    'Cette fonctionnalité est en cours de déploiement et sera bientôt disponible chez vous. Merci de votre patience.',
    'shield-checkmark-outline',
    'info',
    'J’ai compris',
    'comingSoon',
  );
  const appVersion = getCurrentAppVersion();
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
          <BackButton onPress={() => goBackOrNavigate(navigation, homeRoute)} style={s.settingsBack} color={colors.black} inset={false} />
          <Text style={s.settingsHeaderTitle}>Paramètres</Text>
          <View style={s.settingsBack} />
        </View>
      </SafeAreaView>
      <ScrollView style={s.settingsScroll} contentContainerStyle={s.settingsContent} showsVerticalScrollIndicator={false}>
        <Text style={s.settingsSection}>COMPTE ET SÉCURITÉ</Text>
        <View style={s.settingsGroup}>
          {user && <>
            <SettingsNavigationRow
              icon="person-circle-outline"
              title="Information personnelle"
              onPress={() => navigation.navigate(personalRoute)}
            />
            <View style={s.settingsDivider} />
            <SettingsNavigationRow
              icon="lock-closed-outline"
              title="Modification de mot de passe"
              onPress={() => navigation.navigate('ChangePassword')}
            />
            <View style={s.settingsDivider} />
            {['Client', 'Vendeur'].includes(user.role) && <>
              <SettingsNavigationRow
                icon="phone-portrait-outline"
                title="Appareils connectés"
                onPress={() => navigation.navigate('ConnectedDevices')}
                testID="settings-connected-devices"
              />
              <View style={s.settingsDivider} />
            </>}
            <SettingsUnavailableRow
              icon="shield-checkmark-outline"
              title="Vérification en deux étapes"
              subtitle="Bientôt disponible"
              accessibilityLabel="Vérification en deux étapes, bientôt disponible"
              onPress={showTwoFactorComingSoon}
            />
          </>}
          {!user && <SettingsNavigationRow
            icon="person-circle-outline"
            title="Information personnelle"
            onPress={() => navigation.navigate('Login')}
          />}
        </View>
        {!!permissionMessage && <View style={s.permissionNotice}>
          <Text accessibilityLiveRegion="polite" style={s.permissionMessage}>{permissionMessage}</Text>
          {permissionNeedsSettings && <Pressable onPress={openNotificationSettings} accessibilityRole="button">
            <Text style={s.permissionLink}>{Platform.OS === 'web' ? 'Voir comment autoriser' : 'Ouvrir les réglages'}</Text>
          </Pressable>}
        </View>}

        <Text style={s.settingsSection}>PRÉFÉRENCES</Text>
        <View style={s.settingsGroup}>
          {user?.role === 'Client' && <>
            <SettingsNavigationRow
              icon="notifications-outline"
              title="Notification"
              onPress={() => navigation.navigate('Notifications')}
              testID="settings-client-notifications"
            />
            <View style={s.settingsDivider} />
          </>}
          <SettingsToggleRow
            icon="notifications-outline"
            title="Notifications push"
            value={Boolean(settings.notifications)}
            disabled={requestingPermission}
            onValueChange={togglePushNotifications}
            accessibilityLabel="Activer ou désactiver les notifications push"
          />
        </View>

        {user?.role === 'Vendeur' && <>
          <Text style={s.settingsSection}>PAIEMENTS ET RETRAITS</Text>
          <View style={s.settingsGroup}>
            <SettingsNavigationRow
              icon="wallet-outline"
              title="Comptes de retrait"
              onPress={() => navigation.navigate('SellerWithdrawalAccount')}
            />
          </View>
        </>}

        <Text style={s.settingsSection}>ASSISTANCE ET MENTIONS LÉGALES</Text>
        <View style={s.settingsGroup}>
          <SettingsNavigationRow
            icon="headset-outline"
            title="Service client"
            onPress={openSupport}
          />
          <View style={s.settingsDivider} />
          <SettingsNavigationRow
            icon="cash-outline"
            title="Politique de remboursement"
            onPress={() => openLegalPage('refund')}
          />
          <View style={s.settingsDivider} />
          <SettingsNavigationRow
            icon="document-text-outline"
            title="Conditions d’utilisation"
            onPress={() => openLegalPage('terms')}
          />
          <View style={s.settingsDivider} />
          <SettingsNavigationRow
            icon="information-circle-outline"
            title="À propos de TEKO"
            onPress={() => openLegalPage('about')}
          />
        </View>
        {user && <Pressable
          onPress={signOut}
          style={s.settingsLogout}
          accessibilityRole="button"
          accessibilityLabel="Se déconnecter"
          testID="button-settings-logout"
        >
          <Ionicons name="log-out-outline" size={20} color={settingsPalette.danger} />
          <Text style={s.settingsLogoutText}>Se déconnecter</Text>
        </Pressable>}
        {!!appVersion && <Text style={s.settingsVersion}>Version {appVersion}</Text>}
      </ScrollView>
    </View>
  );
}

function SettingsNavigationRow({ icon, title, onPress, testID }) {
  return (
    <Pressable onPress={onPress} style={s.settingsRow} accessibilityRole="button" accessibilityLabel={title} testID={testID}>
      <Ionicons name={icon} size={24} color={colors.black} style={s.settingsRowIcon} />
      <View style={s.settingsCopy}>
        <Text style={s.settingsTitle}>{title}</Text>
      </View>
      <Ionicons name="chevron-forward" size={21} color={settingsPalette.section} />
    </Pressable>
  );
}

function SettingsToggleRow({ icon, title, subtitle, value, onValueChange, disabled = false, accessibilityLabel }) {
  return (
    <View style={s.settingsRow}>
      <Ionicons name={icon} size={24} color={colors.black} style={s.settingsRowIcon} />
      <View style={s.settingsCopy}>
        <Text style={s.settingsTitle}>{title}</Text>
        {!!subtitle && <Text style={s.settingsHelp}>{subtitle}</Text>}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: settingsPalette.disabled, true: settingsPalette.accent }}
        thumbColor={colors.white}
        ios_backgroundColor={settingsPalette.disabled}
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled, checked: value }}
        testID={title === 'Notifications push' ? 'switch-push-notifications' : 'switch-two-step-verification'}
      />
    </View>
  );
}

function SettingsUnavailableRow({ icon, title, subtitle, accessibilityLabel, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={s.settingsRow}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint="Afficher les informations sur cette fonctionnalité"
      testID="button-two-step-coming-soon"
    >
      <Ionicons name={icon} size={24} color={colors.black} style={s.settingsRowIcon} />
      <View style={s.settingsCopy}>
        <Text style={s.settingsTitle}>{title}</Text>
        {!!subtitle && <Text style={s.settingsHelp}>{subtitle}</Text>}
      </View>
      <View style={s.settingsUnavailableTrack} accessible={false}>
        <View style={s.settingsUnavailableThumb} />
      </View>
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
  const actions = [
    ...(!user ? [
      { id: 'login', icon: 'log-in-outline', label: 'Se connecter', onPress: go('Login') },
      { id: 'signup', icon: 'person-add-outline', label: 'Créer un compte', onPress: go('Role') },
    ] : []),
    ...(user?.role === 'Vendeur' ? [
      { id: 'seller-space', icon: 'storefront-outline', label: 'Espace vendeur', onPress: go('Vendeur') },
    ] : []),
    ...(user?.role === 'Livreur' ? [
      { id: 'driver-space', icon: 'bicycle-outline', label: 'Espace livreur', onPress: go('Livreur') },
    ] : []),
    ...(user?.role === 'Client' ? [
      { id: 'delivery-addresses', icon: 'location-outline', label: 'Adresses de livraison', onPress: go('DeliveryAddresses') },
      { id: 'loyalty', icon: 'gift-outline', label: 'Fidélité TEKO', onPress: go('LoyaltyWheel') },
      { id: 'transactions', icon: 'card-outline', label: 'Historique des transactions', onPress: go('ClientTransactions') },
    ] : []),
    { id: 'discussions', icon: 'chatbubbles-outline', label: 'Mes discussions et négociation', onPress: go('NegotiationsInbox') },
    { id: 'contact', icon: 'headset-outline', label: 'Contacter nous', onPress: go('Contact') },
    { id: 'support', icon: 'help-circle-outline', label: 'Centre d’aide', onPress: go('Support') },
    { id: 'settings', icon: 'settings-outline', label: 'Paramètres', onPress: go('Settings') },
    { id: 'referrals', icon: 'share-social-outline', label: 'Inviter des amis', onPress: go('ReferralWallet') },
    ...(user ? [
      { id: 'logout', icon: 'log-out-outline', label: 'Déconnexion', onPress: signOut, danger: true },
    ] : []),
  ];
  return <Top t="Mon profil"><ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 132 }} onScroll={onScroll} scrollEventThrottle={16}>
    <View style={s.head}><View style={[s.av, { backgroundColor: user?.avatar?.color || colors.green }]}><Image source={clientAvatarImage} style={s.avImage} resizeMode="cover" accessibilityLabel="Avatar du compte" /></View>
      <View><Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{user ? user.name : 'Invité'}</Text><Text style={{ color: colors.green }}>{user ? `${user.role} • ${user.phone || user.email}` : 'Non connecté'}</Text></View></View>
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
      {[['Commandes', orders.length, 'receipt-outline'], ['Favoris', favs.length, 'heart-outline']].map(([l, n, ic]) => (
        <View key={l} style={[s.card, { flex: 1, alignItems: 'center', marginBottom: 0 }]}><Ionicons name={ic} size={20} /><Text style={{ fontWeight: '800', fontSize: 18 }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{l}</Text></View>))}
    </View>
    <View style={s.profileActionGroup}>
      <View style={s.profileActionGrid}>
        {actions.map((action) => (
          <Pressable
            key={action.id}
            testID={`profile-action-${action.id}`}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={action.onPress}
            style={s.profileActionTile}
          >
            <View style={[s.profileActionIcon, action.danger && s.profileActionIconDanger]}>
              <Ionicons name={action.icon} size={21} color={action.danger ? settingsPalette.danger : colors.forest} />
            </View>
            <Text style={[s.profileActionLabel, action.danger && s.profileActionLabelDanger]} numberOfLines={2}>
              {action.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  </ScrollView></Top>;
}

export function ProfileEditScreen({ navigation }) {
  return <PersonalInfoScreen navigation={navigation} fallbackRoute="Client" />;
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
  { title: 'Informations collectées', body: 'Avec l’autorisation de localisation « pendant l’utilisation », TEKO reçoit votre position actuelle pour faciliter la saisie d’une adresse de livraison et actualiser la dernière position associée à votre compte lors de l’ouverture de l’application ou d’une connexion. TEKO conserve la position la plus récente, son niveau de précision et, si disponible, la ville, la région et le pays; elle est remplacée lors d’une nouvelle actualisation et supprimée avec le compte. TEKO ne suit pas votre position en arrière-plan. Pour protéger les comptes, TEKO peut aussi enregistrer le système et sa version, le fabricant et le modèle du téléphone, la version de l’application et un identifiant aléatoire propre à cette installation. L’adresse IP peut fournir une ville et un pays approximatifs. TEKO ne collecte pas l’IMEI ni le numéro de série.' },
  { title: 'Utilisation et décisions', body: 'Ces informations servent à rattacher les connexions aux appareils, repérer les appareils partagés entre plusieurs comptes, les inscriptions répétées et les connexions ou commandes inhabituelles. Les scores sont des indicateurs destinés à l’examen de l’administration; ils ne bloquent pas automatiquement un compte ou une commande.' },
  { title: 'Accès aux données', body: 'La position actuelle du compte est accessible uniquement aux administrateurs TEKO disposant de l’autorisation de sécurité. Les connexions mobiles et certaines tentatives peuvent inclure une ville ou une région déclarée par l’appareil, sans coordonnées GPS exactes; cette indication n’est pas vérifiée. Les connexions administrateur et les événements sans position déclarée utilisent une estimation à partir de l’adresse IP. Les alertes importantes peuvent être envoyées au groupe Telegram privé de l’administration.' },
  { title: 'Durée de conservation', body: 'Les journaux détaillés de connexion et les adresses IP sont conservés 90 jours. Les scores de risque sont conservés au maximum 180 jours sans nouvelle évaluation. Les liens entre un compte et ses appareils sont supprimés après 365 jours sans activité; les installations orphelines sont ensuite purgées.' },
  { title: 'Attestation des applications', body: 'Google Play Integrity et Apple App Attest ne sont pas encore activés. Ils ne seront présentés comme vérifiés qu’après leur activation dans une version native signée et leur validation réelle par TEKO.' },
];

export function LegalInfoScreen({ route, navigation }) {
  const isTerms = route.params?.type === 'terms';
  const isPrivacy = route.params?.type === 'privacy';
  const isAbout = !isTerms && !isPrivacy;
  const appVersion = getCurrentAppVersion();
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
    {isAbout && !!appVersion && <View style={s.legalCard} testID="about-app-version">
      <Text style={s.legalSectionTitle}>Version de l’application</Text>
      <Text style={s.legalBody}>Version {appVersion}</Text>
    </View>}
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
  favRoot: { flex: 1, backgroundColor: colors.canvas },
  favHeader: { height: 54, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white },
  favHeaderAction: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  favHeaderActions: { flexDirection: 'row', alignItems: 'center' },
  favHeaderTitleLayer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  favHeaderTitle: { color: colors.forest, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  favCartBadge: { position: 'absolute', top: 3, right: 2, minWidth: 17, height: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderRadius: 9, backgroundColor: colors.green },
  favCartBadgeText: { color: colors.forest, fontSize: 9, lineHeight: 12, fontWeight: '900' },
  favTabs: { height: 53, flexDirection: 'row', justifyContent: 'center', backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  favActiveTab: { minWidth: 124, alignItems: 'center', justifyContent: 'flex-end' },
  favActiveTabText: { color: colors.forest, fontSize: 15, fontWeight: '800', paddingBottom: 9 },
  favTabUnderline: { width: 35, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: colors.offlineAction },
  favScrollContent: { paddingBottom: 30 },
  favTools: { paddingTop: 10, paddingBottom: 9, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  favSearch: { height: 39, marginHorizontal: 12, marginBottom: 8, paddingHorizontal: 10, gap: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 8 },
  favSearchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.black, fontSize: 13 },
  favFilterRow: { height: 34, marginHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 3 },
  favFilterButton: { minWidth: 0, flex: 1, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3, paddingHorizontal: 5, borderRadius: 6, backgroundColor: colors.softGreen },
  favFilterButtonActive: { backgroundColor: colors.green },
  favFilterText: { flexShrink: 1, color: colors.forest, fontSize: 10, fontWeight: '700' },
  favSortMenu: { marginHorizontal: 12, marginBottom: 8, paddingVertical: 3, borderRadius: 9, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  favMenuChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: 12, marginBottom: 8 },
  favSortOption: { minHeight: 36, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  favSortOptionText: { color: colors.black, fontSize: 12 },
  favSortOptionSelected: { color: colors.forest, fontWeight: '800' },
  favCategoryList: { gap: 7, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 2 },
  favCategoryChip: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 6, backgroundColor: colors.surface },
  favCategoryChipSelected: { backgroundColor: colors.forest },
  favCategoryText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  favCategoryTextSelected: { color: colors.white },
  favSelectedChip: { backgroundColor: colors.forest },
  favSelectedChipText: { color: colors.white },
  favEmpty: { minHeight: 210, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 24, backgroundColor: colors.canvas },
  favEmptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  favEmptyTitle: { fontSize: 17, fontWeight: '800', color: colors.forest },
  favEmptyText: { maxWidth: 290, color: colors.muted, textAlign: 'center', lineHeight: 19, marginTop: 5, marginBottom: 13, fontSize: 12 },
  favExploreButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.forest },
  favExploreText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  favNoResults: { minHeight: 122, alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 26 },
  favNoResultsText: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  favProductGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, paddingHorizontal: 8, paddingTop: 9 },
  favRecommendations: { marginTop: 16, paddingTop: 14, paddingBottom: 5, backgroundColor: colors.surface },
  favRecommendationHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 14, marginBottom: 4 },
  favHeadingRule: { width: 20, height: 2, borderRadius: 2, backgroundColor: colors.green },
  favRecommendationTitleWrap: { alignItems: 'center', gap: 2 },
  favRecommendationEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1.2 },
  favRecommendationTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  favNoRecommendations: { paddingHorizontal: 18, paddingVertical: 22, color: colors.muted, fontSize: 12, textAlign: 'center' },
  card: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 10, gap: 6 }, r: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.forest, borderRadius: 22, padding: 18 },
  av: { width: 62, height: 62, borderRadius: 31, overflow: 'hidden', backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  avImage: { width: '100%', height: '100%' },
  section: { color: colors.forest, fontSize: 15, fontWeight: '900', marginTop: 8, marginBottom: 10 },
  settingsRoot: { flex: 1, backgroundColor: settingsPalette.canvas },
  settingsHeaderSafe: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: settingsPalette.divider,
    paddingTop: 0,
  },
  settingsHeader: { height: 56, backgroundColor: colors.white, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  settingsBack: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  settingsHeaderTitle: { flex: 1, color: colors.black, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  settingsScroll: { flex: 1, backgroundColor: settingsPalette.canvas },
  settingsContent: { paddingHorizontal: 17, paddingTop: 9, paddingBottom: Platform.OS === 'web' ? 64 : 32 },
  settingsSection: { color: settingsPalette.section, fontSize: 12, fontWeight: '700', letterSpacing: 0.35, marginTop: 20, marginBottom: 9, marginLeft: 12 },
  settingsGroup: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: settingsPalette.cardBorder,
    paddingHorizontal: 15,
    marginBottom: 2,
    shadowColor: colors.black,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64 },
  settingsUnavailableTrack: {
    width: 42,
    height: 24,
    borderRadius: 12,
    backgroundColor: settingsPalette.disabled,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  settingsUnavailableThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  settingsRowIcon: { width: 28, textAlign: 'center' },
  settingsCopy: { flex: 1, gap: 3 },
  settingsTitle: { color: colors.black, fontSize: 15, fontWeight: '500' },
  settingsHelp: { color: settingsPalette.section, fontSize: 11, lineHeight: 15 },
  settingsDivider: { height: 1, backgroundColor: settingsPalette.divider, marginLeft: 39 },
  settingsLogout: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: settingsPalette.cardBorder,
    marginTop: 28,
    shadowColor: colors.black,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  settingsLogoutText: { color: settingsPalette.danger, fontSize: 15, fontWeight: '700' },
  settingsVersion: { color: settingsPalette.section, fontSize: 12, textAlign: 'center', marginTop: 15, marginBottom: 4 },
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
  profileActionGroup: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 10,
    marginTop: 14,
  },
  profileActionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  profileActionTile: {
    width: '48%',
    minHeight: 100,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 9,
    gap: 8,
  },
  profileActionIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileActionIconDanger: { backgroundColor: colors.surface },
  profileActionLabel: { color: colors.black, fontSize: 14, lineHeight: 18, textAlign: 'center' },
  profileActionLabelDanger: { color: settingsPalette.danger, fontWeight: '700' },
});
