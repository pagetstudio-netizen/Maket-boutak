import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Image, Linking, Modal, Platform, ScrollView, StatusBar, Text, TextInput, View, StyleSheet, useWindowDimensions } from 'react-native';
import { Pressable } from '../TekoPressable';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

const drawerLinks = [
  ['grid-outline', 'Tableau de bord', 'Vendeur'],
  ['receipt-outline', 'Commandes', 'SellerTransactions'],
  ['wallet-outline', 'Historique des transactions', 'SellerWallet'],
  ['storefront-outline', 'Ma boutique', 'SellerShop'],
  ['location-outline', 'Localisations', 'SellerLocations'],
  ['cube-outline', 'Mes produits', 'SellerProducts'],
  ['chatbubbles-outline', 'Messages & négociations', 'NegotiationsInbox'],
  ['stats-chart-outline', 'Statistiques', 'SellerAnalytics'],
  ['pricetag-outline', 'Codes de réduction', 'SellerCodes'],
  ['person-add-outline', 'Inviter des amis', 'ReferralWallet'],
  ['megaphone-outline', 'TEKO Ads', 'SellerAds'],
  ['star-outline', 'Avis clients', 'SellerReviews'],
  ['ribbon-outline', 'Certification', 'Certification'],
  ['shield-checkmark-outline', 'Vérification d’identité', 'SellerKyc'],
  ['headset-outline', 'Centre d’aide vendeur', 'Support'],
  ['settings-outline', 'Paramètres', 'Settings'],
  ['person-outline', 'Informations personnelles', 'SellerPersonalInfo'],
  ['pricetag-outline', 'Tarifs', 'Tarifs'],
];

const drawerSections = [
  { title: 'GESTION', links: drawerLinks.slice(0, 6) },
  { title: 'OUTILS', links: drawerLinks.slice(6, 11) },
  { title: 'AUTRES', links: drawerLinks.slice(11) },
];

const nativeHeaderRoutes = new Set([
  'SellerShop',
  'SellerShopDetails',
  'SellerLocations',
  'SellerStorage',
  'SellerPersonalInfo',
  'SellerProducts',
  'SellerAds',
  'SellerCodes',
  'SellerReviews',
  'SellerTools',
]);
const SellerAccountContext = createContext({ enabled: false, open: () => {} });

function shopLogoUri(shop) {
  const logo = shop?.logo;
  const source = typeof logo === 'string'
    ? logo
    : logo?.uri || logo?.image || shop?.avatar || shop?.photo;
  if (typeof source === 'string') return source;
  return typeof source?.uri === 'string' ? source.uri : '';
}

function ShopLogo({ shop, style, iconSize = 20 }) {
  const uri = shopLogoUri(shop);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [uri]);
  return (
    <View style={[style, { backgroundColor: shop?.logo?.color || colors.softGreen, overflow: 'hidden' }]}>
      {uri && !imageFailed
        ? <Image
          source={{ uri }}
          style={s.shopLogoImage}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
          accessibilityLabel={`Logo de la boutique ${shop?.name || ''}`}
        />
        : <Ionicons name={shop?.logo?.icon || 'storefront-outline'} size={iconSize} color={colors.forest} />}
    </View>
  );
}

export function SellerPage({ children, navigation, active, user, shop, shops = [], onSelectShop, onAddShop, header, footer, pageBackground = colors.white, safeAreaEdges, showSellerAccountMenu = true }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shopPickerOpen, setShopPickerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const drawerX = useRef(new Animated.Value(-380)).current;
  const isDashboard = active === 'dashboard';
  const showAccountMenu = showSellerAccountMenu;
  const drawerWidth = Math.min(width * 0.72, 420);
  const navigationState = navigation?.getState?.();
  const currentRoute = navigationState?.routes?.[navigationState.index]?.name;
  const useNativeHeaderAccount = showAccountMenu && !isDashboard && nativeHeaderRoutes.has(currentRoute);

  useLayoutEffect(() => {
    if (typeof navigation?.setOptions !== 'function') return;
    navigation.setOptions({
      headerRight: useNativeHeaderAccount
        ? () => <SellerAccountTrigger onPress={() => setAccountMenuOpen(true)} />
        : undefined,
    });
  }, [navigation, useNativeHeaderAccount]);

  const openDrawer = () => {
    drawerX.setValue(-drawerWidth);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    Animated.timing(drawerX, {
      toValue: -drawerWidth,
      duration: 180,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) setDrawerOpen(false);
    });
  };

  const navigateFromDrawer = (route) => {
    closeDrawer();
    if (route === 'NegotiationsInbox') {
      navigation?.navigate(route, { audience: 'seller' });
      return;
    }
    if (route === 'Tarifs') {
      Linking.openURL('https://myteko.africa/tarifs.html');
      return;
    }
    if (route === 'SellerLocations') {
      navigation?.navigate('SellerShop', { initialStep: 4 });
      return;
    }
    if (route === 'Support') navigation?.navigate(route, { topic: 'Vendeurs' });
    else navigation?.navigate(route);
  };

  return (
    <SellerAccountContext.Provider value={{
      enabled: showAccountMenu && !isDashboard && !useNativeHeaderAccount,
      open: () => setAccountMenuOpen(true),
    }}>
    <SafeAreaView
      edges={safeAreaEdges || (isDashboard ? ['top', 'bottom'] : ['bottom'])}
      style={[s.pageRoot, { backgroundColor: pageBackground }]}
    >
      {isDashboard && (
        <View style={s.dashboardHeader}>
          <Pressable
            style={s.dashboardMenuButton}
            onPress={openDrawer}
            accessibilityRole="button"
            accessibilityLabel="Ouvrir le menu vendeur"
          >
            <Ionicons name="menu-outline" size={25} color={colors.forest} />
          </Pressable>
          <Pressable
            style={s.shopPickerButton}
            onPress={() => setShopPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Choisir une boutique"
          >
            <ShopLogo shop={shop} style={s.shopPickerIcon} iconSize={18} />
            <View style={s.dashboardHeaderCopy}>
              <Text style={s.dashboardEyebrow}>{shop ? 'BOUTIQUE ACTIVE' : 'ESPACE VENDEUR'}</Text>
              <Text style={s.dashboardHeaderTitle} numberOfLines={1}>{shop?.name || 'Créer une boutique'}</Text>
            </View>
            <Ionicons name="chevron-down" size={17} color={colors.forest} />
          </Pressable>
          <Pressable
            style={s.dashboardHelpButton}
            onPress={() => navigation?.navigate('Support', { topic: 'Vendeurs' })}
            accessibilityRole="button"
            accessibilityLabel="Ouvrir le centre d’aide vendeur"
          >
            <Ionicons name="headset-outline" size={21} color={colors.forest} />
          </Pressable>
          <Pressable
            style={s.dashboardNotificationButton}
            onPress={() => navigation?.navigate('Notifications')}
            accessibilityRole="button"
            accessibilityLabel="Ouvrir les notifications"
          >
            <Ionicons name="notifications-outline" size={21} color={colors.forest} />
          </Pressable>
        </View>
      )}
      {header && <View style={s.customPageHeader}>{header}</View>}
      <ScrollView
        style={{ flex: 1, backgroundColor: pageBackground }}
        contentContainerStyle={[s.page, { backgroundColor: pageBackground, paddingBottom: footer ? 14 : 26 }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer && <View style={[s.pageFooter, { backgroundColor: pageBackground }]}>{footer}</View>}
      {showAccountMenu && accountMenuOpen && (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setAccountMenuOpen(false)}
        >
          <View style={s.accountMenuOverlay}>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => setAccountMenuOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Fermer le menu utilisateur"
            />
            <View style={[s.accountMenuCard, { top: Math.max(72, insets.top + 64) }]}>
              <Pressable
                style={s.accountMenuItem}
                onPress={() => {
                  setAccountMenuOpen(false);
                  navigation?.navigate('ReferralWallet');
                }}
                accessibilityRole="button"
                accessibilityLabel="Inviter des amis"
              >
                <Ionicons name="person-add-outline" size={20} color={colors.forest} />
                <Text style={s.accountMenuLabel}>Inviter des amis</Text>
              </Pressable>
              <Pressable
                style={s.accountMenuItem}
                onPress={() => {
                  setAccountMenuOpen(false);
                  navigation?.navigate('Settings');
                }}
                accessibilityRole="button"
                accessibilityLabel="Paramètres"
              >
                <Ionicons name="settings-outline" size={20} color={colors.forest} />
                <Text style={s.accountMenuLabel}>Paramètres</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
      {isDashboard && (
        <Modal
          visible={drawerOpen}
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={closeDrawer}
          onShow={() => Animated.spring(drawerX, {
            toValue: 0,
            speed: 20,
            bounciness: 3,
            useNativeDriver: false,
          }).start()}
        >
          <View style={s.drawerOverlay}>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={closeDrawer}
              accessibilityRole="button"
              accessibilityLabel="Fermer le menu vendeur"
            />
            <Animated.View
              style={[
                s.drawerPanel,
                {
                  width: drawerWidth,
                  paddingTop: Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 0) + 12,
                  paddingBottom: Math.max(insets.bottom, 12),
                  transform: [{ translateX: drawerX }],
                },
              ]}
            >
              <View style={s.drawerBrandBar}>
                <Image source={require('../../assets/teko-logo.png')} style={s.drawerLogo} resizeMode="contain" accessibilityLabel="TEKO MARKET" />
                <Pressable style={s.drawerCloseButton} onPress={closeDrawer} accessibilityRole="button" accessibilityLabel="Fermer le menu">
                  <Ionicons name="close" size={23} color={colors.forest} />
                </Pressable>
              </View>
              <View style={s.drawerShopCard}>
                <ShopLogo shop={shop} style={s.drawerMark} iconSize={21} />
                <View style={s.drawerHeadingCopy}>
                  <Text style={s.drawerEyebrow}>{shop ? 'BOUTIQUE ACTIVE' : 'ESPACE VENDEUR'}</Text>
                  <Text style={s.drawerTitle} numberOfLines={1}>{shop?.name || user?.name || 'Espace vendeur'}</Text>
                </View>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.drawerContent}>
                {drawerSections.map((section) => (
                  <View key={section.title} style={s.drawerSection}>
                    <Text style={s.drawerSectionTitle}>{section.title}</Text>
                    {section.links.map(([icon, label, route]) => {
                      const selected = route === currentRoute || (!currentRoute && route === 'Vendeur' && isDashboard);
                      return (
                        <Pressable
                          key={route}
                          style={({ pressed }) => [
                            s.drawerItem,
                            selected && s.drawerItemSelected,
                            pressed && (selected ? s.drawerItemSelectedPressed : s.drawerItemPressed),
                          ]}
                          android_ripple={{ color: selected ? '#D5EADC' : '#EEF1EF' }}
                          onPress={() => navigateFromDrawer(route)}
                          accessibilityRole="button"
                          accessibilityLabel={label}
                          accessibilityState={{ selected }}
                        >
                          <Ionicons name={icon} size={21} color={selected ? colors.forest : '#5C6B65'} />
                          <Text style={[s.drawerItemLabel, selected && s.drawerItemLabelSelected]} numberOfLines={1}>{label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </ScrollView>
            </Animated.View>
          </View>
        </Modal>
      )}
      {isDashboard && (
        <Modal
          visible={shopPickerOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setShopPickerOpen(false)}
        >
          <View style={s.shopModalRoot}>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => setShopPickerOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Fermer la liste des boutiques"
            />
            <View style={s.shopSheet}>
              <View style={s.sheetHandle} />
              <View style={s.shopSheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={s.shopSheetTitle}>Mes boutiques</Text>
                  <Text style={s.shopSheetSubtitle}>Choisissez l’espace à gérer.</Text>
                </View>
                <Pressable
                  style={s.shopSheetClose}
                  onPress={() => setShopPickerOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer"
                >
                  <Ionicons name="close" size={20} color={colors.forest} />
                </Pressable>
              </View>
              <ScrollView style={s.shopOptions} keyboardShouldPersistTaps="handled">
                {shops.map((item) => {
                  const selected = item.id === shop?.id;
                  return (
                    <Pressable
                      key={item.id}
                      style={[s.shopOption, selected && s.shopOptionSelected]}
                      onPress={() => {
                        setShopPickerOpen(false);
                        onSelectShop?.(item.id);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                    >
                      <ShopLogo shop={item} style={s.shopOptionIcon} iconSize={19} />
                      <View style={s.shopOptionCopy}>
                        <Text style={s.shopOptionName} numberOfLines={1}>{item.name}</Text>
                        <Text style={s.shopOptionMeta} numberOfLines={1}>{item.city || 'Boutique TEKO'}</Text>
                      </View>
                      {selected
                        ? <Ionicons name="checkmark-circle" size={21} color={colors.forest} />
                        : <Ionicons name="ellipse-outline" size={20} color={colors.muted} />}
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Pressable
                style={s.addShopButton}
                onPress={() => {
                  setShopPickerOpen(false);
                  onAddShop?.();
                }}
                accessibilityRole="button"
              >
                <View style={s.addShopIcon}><Ionicons name="add" size={21} color={colors.forest} /></View>
                <Text style={s.addShopLabel}>{shops.length ? 'Ajouter une autre boutique' : 'Créer ma boutique'}</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.forest} />
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
    </SellerAccountContext.Provider>
  );
}

function SellerAccountTrigger({ onPress, color = colors.forest, style }) {
  return (
    <Pressable
      style={[s.sellerAccountTrigger, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Ouvrir le menu utilisateur"
      accessibilityHint="Afficher les raccourcis vers Inviter des amis et Paramètres"
      hitSlop={8}
    >
      <Ionicons name="person-outline" size={23} color={color} />
      <Ionicons name="chevron-down" size={15} color={color} />
    </Pressable>
  );
}

export function SellerAccountWidget({ color = colors.forest, style }) {
  const account = useContext(SellerAccountContext);
  if (!account?.enabled) return null;
  return <SellerAccountTrigger onPress={account.open} color={color} style={style} />;
}

export function SellerPageTitle({ children, contentStyle, style }) {
  return (
    <View style={[s.sellerPageTitleRow, style]}>
      <View style={[s.sellerPageTitleContent, contentStyle]}>{children}</View>
      <SellerAccountWidget />
    </View>
  );
}

export function SellerField({ label, style, ...props }) {
  const multiline = Boolean(props.multiline);
  return (
    <View style={s.field}>
      {label && <Text style={s.fieldLabel}>{label}</Text>}
      <TextInput
        {...props}
        style={[s.input, multiline && s.multiline, style]}
        placeholderTextColor={colors.muted}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  );
}

export function SellerNotice({ title, children, tone = 'info' }) {
  const warning = tone === 'warning';
  return (
    <View style={[s.notice, warning && s.noticeWarning]}>
      <Ionicons
        name={warning ? 'alert-circle-outline' : 'information-circle-outline'}
        size={20}
        color={warning ? '#9A6410' : colors.forest}
      />
      <View style={{ flex: 1, gap: 3 }}>
        {title && <Text style={[s.noticeTitle, warning && { color: '#80510B' }]}>{title}</Text>}
        <Text style={[s.noticeText, warning && { color: '#80510B' }]}>{children}</Text>
      </View>
    </View>
  );
}

export function SellerSectionTitle({ children }) {
  return <Text style={s.sectionTitle}>{children}</Text>;
}

const s = StyleSheet.create({
  pageRoot: { flex: 1, backgroundColor: colors.white },
  page: { padding: 16, gap: 14, paddingBottom: 26, flexGrow: 1 },
  sellerPageTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sellerPageTitleContent: { flex: 1, minWidth: 0 },
  sellerAccountTrigger: { minWidth: 45, height: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: 'transparent' },
  accountMenuOverlay: { flex: 1, backgroundColor: 'rgba(18,24,21,0.12)' },
  accountMenuCard: { position: 'absolute', right: 12, width: 224, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, elevation: 12, shadowColor: '#101814', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.16, shadowRadius: 12 },
  accountMenuItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 15 },
  accountMenuLabel: { color: colors.black, fontSize: 14, fontWeight: '700' },
  customPageHeader: { paddingHorizontal: 16, backgroundColor: colors.white },
  pageFooter: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderTopColor: colors.line },
  dashboardHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  dashboardMenuButton: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  shopPickerButton: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 43, paddingHorizontal: 9, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  shopPickerIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  shopLogoImage: { width: '100%', height: '100%' },
  dashboardHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  dashboardEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.7 },
  dashboardHeaderTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  dashboardHelpButton: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  dashboardNotificationButton: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(18,24,21,0.38)' },
  drawerPanel: { maxWidth: 420, height: '100%', paddingBottom: 8, borderBottomRightRadius: 21, backgroundColor: colors.white, elevation: 18, shadowColor: '#101814', shadowOffset: { width: 5, height: 0 }, shadowOpacity: 0.2, shadowRadius: 15 },
  drawerBrandBar: { minHeight: 83, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 19, paddingTop: 4, paddingBottom: 4, backgroundColor: colors.white },
  drawerLogo: { width: 170, height: 58 },
  drawerCloseButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.white },
  drawerShopCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 8, marginBottom: 13, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 15, borderWidth: 1, borderColor: '#E8EBE9', backgroundColor: '#FBFCFB' },
  drawerMark: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  drawerHeadingCopy: { flex: 1, minWidth: 0, gap: 3 },
  drawerEyebrow: { color: '#7C8589', fontSize: 9, fontWeight: '900', letterSpacing: 1.05 },
  drawerTitle: { color: '#1D2225', fontSize: 15, fontWeight: '800' },
  drawerContent: { paddingHorizontal: 15, paddingTop: 0, paddingBottom: 22 },
  drawerSection: { gap: 1, marginBottom: 14 },
  drawerSectionTitle: { color: '#858D89', fontSize: 10, fontWeight: '700', letterSpacing: 1.05, marginTop: 8, marginBottom: 7, paddingHorizontal: 12 },
  drawerItem: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'transparent' },
  drawerItemSelected: { backgroundColor: '#EAF4ED' },
  drawerItemPressed: { backgroundColor: '#F3F6F4' },
  drawerItemSelectedPressed: { backgroundColor: '#DFEFE3' },
  drawerItemLabel: { flex: 1, color: '#4E5C55', fontSize: 14, fontWeight: '500' },
  drawerItemLabelSelected: { color: '#27754B', fontWeight: '700' },
  shopModalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,24,18,0.42)' },
  shopSheet: { maxHeight: '78%', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.white },
  sheetHandle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 3, backgroundColor: '#CFD8D1', marginBottom: 14 },
  shopSheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  shopSheetTitle: { color: colors.forest, fontSize: 19, fontWeight: '900' },
  shopSheetSubtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  shopSheetClose: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.softGreen },
  shopOptions: { maxHeight: 340 },
  shopOption: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 67, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.line, borderRadius: 14 },
  shopOptionSelected: { backgroundColor: '#F0F6EA' },
  shopOptionIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  shopOptionCopy: { flex: 1, gap: 4 },
  shopOptionName: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  shopOptionMeta: { color: colors.muted, fontSize: 11 },
  addShopButton: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, marginTop: 13, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.green },
  addShopIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E9FBCB' },
  addShopLabel: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '900' },
  field: { gap: 6 },
  fieldLabel: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DFE6DC',
    backgroundColor: colors.white,
    color: colors.black,
    fontSize: 14,
  },
  multiline: { minHeight: 100, paddingTop: 12 },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D9E7D4',
    backgroundColor: '#EFF6E8',
  },
  noticeWarning: { borderColor: '#F1D99E', backgroundColor: '#FFF8E8' },
  noticeTitle: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  noticeText: { color: colors.forest, fontSize: 12, lineHeight: 17 },
  sectionTitle: { marginTop: 2, color: colors.forest, fontSize: 16, fontWeight: '900' },
});
