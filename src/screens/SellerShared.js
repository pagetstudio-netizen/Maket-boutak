import React, { useRef, useState } from 'react';
import { Animated, Image, Modal, ScrollView, Text, TextInput, View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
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
  ['stats-chart-outline', 'Statistiques', 'SellerAnalytics'],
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

const drawerSections = [
  { title: 'GESTION', links: drawerLinks.slice(0, 8) },
  { title: 'OUTILS', links: drawerLinks.slice(8, 13) },
  { title: 'AUTRES', links: drawerLinks.slice(13) },
];

export function SellerPage({ children, navigation, active, user, shop, shops = [], onSelectShop, onAddShop, header, footer, pageBackground = colors.white, safeAreaEdges }) {
  const { width } = useWindowDimensions();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shopPickerOpen, setShopPickerOpen] = useState(false);
  const drawerX = useRef(new Animated.Value(-380)).current;
  const isDashboard = active === 'dashboard';
  const drawerWidth = Math.min(width * 0.82, 380);
  const navigationState = navigation?.getState?.();
  const currentRoute = navigationState?.routes?.[navigationState.index]?.name;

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
    if (route === 'Support') navigation?.navigate(route, { topic: 'Vendeurs' });
    else navigation?.navigate(route);
  };

  return (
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
      {header && <View style={s.customPageHeader}>{header}</View>}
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
              <View style={s.drawerTopAccent} />
              <View style={s.drawerBrandBar}>
                <Image source={require('../../assets/teko-logo.png')} style={s.drawerLogo} resizeMode="contain" accessibilityLabel="TEKO MARKET" />
                <Pressable style={s.drawerCloseButton} onPress={closeDrawer} accessibilityRole="button" accessibilityLabel="Fermer le menu">
                  <Ionicons name="close" size={22} color={colors.white} />
                </Pressable>
              </View>
              <View style={s.drawerShopCard}>
                <View style={[s.drawerMark, { backgroundColor: shop?.logo?.color || colors.softGreen }]}>
                  <Ionicons name={shop?.logo?.icon || 'storefront-outline'} size={21} color={colors.forest} />
                </View>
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
                          android_ripple={{ color: selected ? '#A7E853' : '#E8ECEE' }}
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
  customPageHeader: { paddingHorizontal: 16, backgroundColor: colors.white },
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
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(18,20,22,0.66)' },
  drawerPanel: { maxWidth: 380, height: '100%', paddingBottom: 8, borderTopRightRadius: 22, borderBottomRightRadius: 22, backgroundColor: '#F5F6F7', elevation: 20, shadowColor: '#101214', shadowOffset: { width: 5, height: 0 }, shadowOpacity: 0.28, shadowRadius: 18 },
  drawerTopAccent: { height: 5, borderTopRightRadius: 22, backgroundColor: '#1C1F22' },
  drawerBrandBar: { minHeight: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 17, paddingTop: 5, paddingBottom: 5, backgroundColor: colors.white },
  drawerLogo: { width: 145, height: 70 },
  drawerCloseButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#1C1F22' },
  drawerShopCard: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 13, marginBottom: 8, padding: 11, borderRadius: 17, borderWidth: 1, borderColor: '#E5E8EA', backgroundColor: colors.white, elevation: 1, shadowColor: '#131719', shadowOpacity: 0.06, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  drawerMark: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  drawerHeadingCopy: { flex: 1, minWidth: 0, gap: 3 },
  drawerEyebrow: { color: '#7C8589', fontSize: 9, fontWeight: '900', letterSpacing: 1.05 },
  drawerTitle: { color: '#1D2225', fontSize: 15, fontWeight: '800' },
  drawerContent: { paddingHorizontal: 13, paddingTop: 2, paddingBottom: 22 },
  drawerSection: { gap: 5, marginBottom: 10 },
  drawerSectionTitle: { color: '#767F83', fontSize: 10, fontWeight: '800', letterSpacing: 1.15, marginTop: 9, marginBottom: 4, paddingHorizontal: 11 },
  drawerItem: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 1, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: '#EAECED', backgroundColor: colors.white },
  drawerItemSelected: { borderColor: colors.green, backgroundColor: colors.green },
  drawerItemPressed: { backgroundColor: '#E8ECEE' },
  drawerItemSelectedPressed: { backgroundColor: '#A7E853' },
  drawerItemLabel: { flex: 1, color: '#465156', fontSize: 14, fontWeight: '600' },
  drawerItemLabelSelected: { color: '#17211A', fontWeight: '800' },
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
