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
  ['megaphone-outline', 'TEKO Ads', 'SellerAds'],
  ['star-outline', 'Avis clients', 'SellerReviews'],
  ['shield-checkmark-outline', 'Vérification d’identité', 'SellerKyc'],
  ['settings-outline', 'Paramètres', 'Settings'],
  ['person-outline', 'Informations personnelles', 'SellerPersonalInfo'],
  ['apps-outline', 'Tous les outils', 'SellerTools'],
];

export function SellerPage({ children, navigation, active, user, shop }) {
  const { width } = useWindowDimensions();
  const [drawerOpen, setDrawerOpen] = useState(false);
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
    navigation?.navigate(route);
  };

  return (
    <SafeAreaView
      edges={isDashboard ? ['top', 'bottom'] : ['bottom']}
      style={s.pageRoot}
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
          <View style={[s.dashboardAvatar, { backgroundColor: shop?.logo?.color || colors.green }]}>
            <Ionicons name={shop?.logo?.icon || (user ? 'person-outline' : 'storefront')} size={20} color={colors.black} />
          </View>
          <View style={s.dashboardHeaderCopy}>
            <Text style={s.dashboardEyebrow}>TEKO · VENDEUR</Text>
            <Text style={s.dashboardHeaderTitle} numberOfLines={1}>
              {user?.name ? `Bonjour, ${user.name.trim().split(/\s+/)[0]}` : 'Espace vendeur'}
            </Text>
          </View>
        </View>
      )}
      <ScrollView
        style={{ flex: 1, backgroundColor: '#F4F6F1' }}
        contentContainerStyle={s.page}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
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
  pageRoot: { flex: 1, backgroundColor: '#F4F6F1' },
  page: { padding: 16, gap: 14, paddingBottom: 26, flexGrow: 1 },
  dashboardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  dashboardMenuButton: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0F5E9', borderWidth: 1, borderColor: '#E1E9D9' },
  dashboardAvatar: { width: 39, height: 39, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dashboardHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  dashboardEyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  dashboardHeaderTitle: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.48)' },
  drawerPanel: { maxWidth: 320, height: '100%', paddingTop: 48, paddingHorizontal: 18, paddingBottom: 18, backgroundColor: '#F4F6F1', borderTopRightRadius: 24, borderBottomRightRadius: 24, elevation: 18, shadowColor: colors.black, shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.2, shadowRadius: 14 },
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
