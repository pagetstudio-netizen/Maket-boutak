import React, { useRef, useState } from 'react';
import { Animated, Modal, ScrollView, Text, TextInput, View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

const drawerLinks = [
  ['grid-outline', 'Tableau de bord', 'Vendeur'],
  ['receipt-outline', 'Commandes', 'SellerTransactions'],
  ['wallet-outline', 'Transactions et retraits', 'SellerWallet'],
  ['storefront-outline', 'Ma boutique', 'SellerShop'],
  ['location-outline', 'Localisations', 'SellerLocations'],
  ['options-outline', 'Compléter ma boutique', 'SellerShopDetails'],
  ['cube-outline', 'Mes produits', 'SellerProducts'],
  ['images-outline', 'Stockage et médias', 'SellerStorage'],
  ['document-text-outline', 'Rapports mensuels', 'SellerReports'],
  ['pricetag-outline', 'Codes de réduction', 'SellerCodes'],
  ['person-add-outline', 'Inviter des amis', 'Invite'],
  ['megaphone-outline', 'TEKO Ads', 'SellerAds'],
  ['star-outline', 'Avis clients', 'SellerReviews'],
  ['shield-checkmark-outline', 'Vérification d’identité', 'SellerKyc'],
  ['headset-outline', 'Centre d’aide vendeur', 'Support'],
  ['settings-outline', 'Paramètres', 'Settings'],
  ['person-outline', 'Informations personnelles', 'SellerPersonalInfo'],
  ['apps-outline', 'Tous les outils', 'SellerTools'],
];

export function SellerPage({ children, navigation, active, user, shop, shops = [], onSelectShop, onAddShop, footer, pageBackground = colors.white }) {
  const { width } = useWindowDimensions();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shopPickerOpen, setShopPickerOpen] = useState(false);
  const drawerX = useRef(new Animated.Value(-340)).current;
  const isDashboard = active === 'dashboard';
  const drawerWidth = Math.min(width * 0.82, 320);

  const openDrawer = () => {
    drawerX.setValue(-340);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    Animated.timing(drawerX, {
      toValue: -340,
      duration: 180,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) setDrawerOpen(false);
    });
  };

  const navigateFromDrawer = (route) => {
    closeDrawer();
    if (route === 'Support') navigation?.navigate(route, { topic: 'Vendeurs' });
    else navigation?.navigate(route);
  };

  return (
    <SafeAreaView
      edges={isDashboard ? ['top', 'bottom'] : ['bottom']}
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
            <View style={[s.shopPickerIcon, { backgroundColor: shop?.logo?.color || colors.softGreen }]}>
              <Ionicons name={shop?.logo?.icon || 'storefront'} size={18} color={colors.forest} />
            </View>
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
      <ScrollView
        style={{ flex: 1, backgroundColor: pageBackground }}
        contentContainerStyle={[s.page, { backgroundColor: pageBackground, paddingBottom: footer ? 14 : 26 }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer && <View style={[s.pageFooter, { backgroundColor: pageBackground }]}>{footer}</View>}
      {isDashboard && (
        <Modal
          visible={drawerOpen}
          transparent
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
            <Animated.View style={[s.drawerPanel, { width: drawerWidth, transform: [{ translateX: drawerX }] }]}>
              <View style={s.drawerHeading}>
                <View style={s.drawerMark}><Ionicons name="storefront" size={23} color={colors.black} /></View>
                <View style={s.drawerHeadingCopy}>
                  <Text style={s.drawerEyebrow}>TEKO • VENDEUR</Text>
                  <Text style={s.drawerTitle} numberOfLines={1}>{shop?.name || user?.name || 'Espace vendeur'}</Text>
                </View>
                <Pressable onPress={closeDrawer} accessibilityRole="button" accessibilityLabel="Fermer le menu">
                  <Ionicons name="close" size={25} color={colors.white} />
                </Pressable>
              </View>
              <Text style={s.drawerSectionTitle}>GÉRER MA BOUTIQUE</Text>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.drawerItems}>
                {drawerLinks.map(([icon, label, route], index) => (
                  <Pressable
                    key={route}
                    style={[s.drawerItem, index === 0 && s.drawerItemFeatured]}
                    onPress={() => navigateFromDrawer(route)}
                    accessibilityRole="button"
                  >
                    <Ionicons name={icon} size={20} color={index === 0 ? colors.forest : colors.black} />
                    <Text style={s.drawerItemLabel}>{label}</Text>
                    <Ionicons name="chevron-forward" size={17} color={colors.muted} />
                  </Pressable>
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
                      <View style={[s.shopOptionIcon, { backgroundColor: item.logo?.color || colors.softGreen }]}>
                        <Ionicons name={item.logo?.icon || 'storefront'} size={19} color={colors.forest} />
                      </View>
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
  pageFooter: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderTopColor: colors.line },
  dashboardHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  dashboardMenuButton: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  shopPickerButton: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 43, paddingHorizontal: 9, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  shopPickerIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  dashboardHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  dashboardEyebrow: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.7 },
  dashboardHeaderTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  dashboardHelpButton: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  dashboardNotificationButton: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.48)' },
  drawerPanel: { maxWidth: 320, height: '100%', paddingTop: 48, paddingHorizontal: 18, paddingBottom: 18, backgroundColor: colors.white, borderTopRightRadius: 24, borderBottomRightRadius: 24, elevation: 18, shadowColor: colors.black, shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.2, shadowRadius: 14 },
  drawerHeading: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, marginBottom: 20, backgroundColor: colors.forest, borderRadius: 18 },
  drawerMark: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  drawerHeadingCopy: { flex: 1, gap: 3 },
  drawerEyebrow: { color: '#D8E6DC', fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  drawerTitle: { color: colors.white, fontSize: 15, fontWeight: '800' },
  drawerSectionTitle: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 8, paddingHorizontal: 5 },
  drawerItems: { paddingBottom: 16 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 49, paddingHorizontal: 11, borderBottomWidth: 1, borderBottomColor: '#E2E7DF' },
  drawerItemFeatured: { backgroundColor: colors.softGreen, borderRadius: 13, borderBottomWidth: 0, marginBottom: 6 },
  drawerItemLabel: { flex: 1, color: colors.black, fontSize: 13, fontWeight: '700' },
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
