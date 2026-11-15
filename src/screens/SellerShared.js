import React, { useRef, useState } from 'react';
import { Animated, Modal, ScrollView, Text, TextInput, View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

const links = [
  ['dashboard', 'Accueil', 'Vendeur', 'grid-outline'],
  ['transactions', 'Commandes', 'SellerTransactions', 'receipt-outline'],
  ['wallet', 'Solde', 'SellerWallet', 'wallet-outline'],
  ['shop', 'Boutique', 'SellerShop', 'storefront-outline'],
  ['more', 'Menu', 'SellerTools', 'menu-outline'],
];

const drawerLinks = [
  ['grid-outline', 'Tableau de bord', 'Vendeur'],
  ['receipt-outline', 'Commandes & transactions', 'SellerTransactions'],
  ['wallet-outline', 'Solde vendeur', 'SellerWallet'],
  ['storefront-outline', 'Ma boutique', 'SellerShop'],
  ['cube-outline', 'Mes produits', 'SellerProducts'],
  ['document-text-outline', 'Rapports mensuels', 'SellerReports'],
  ['pricetag-outline', 'Codes de réduction', 'SellerCodes'],
  ['megaphone-outline', 'TEKO Ads', 'SellerAds'],
  ['star-outline', 'Avis clients', 'SellerReviews'],
  ['shield-checkmark-outline', 'Vérification d’identité', 'SellerKyc'],
  ['settings-outline', 'Paramètres', 'Settings'],
  ['person-outline', 'Mon profil', 'ProfileEdit'],
  ['apps-outline', 'Tous les outils', 'SellerTools'],
];

export function SellerMenu({ navigation, active }) {
  if (!navigation) return null;
  return (
    <View style={s.menu} accessibilityLabel="Navigation vendeur">
      {links.map(([key, label, route, icon]) => {
        const selected = active === key;
        return (
          <Pressable
            key={key}
            onPress={() => navigation.navigate(route)}
            style={[s.menuItem, selected && s.menuItemActive]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
          >
            <Ionicons name={icon} size={20} color={selected ? colors.green : colors.muted} />
            <Text numberOfLines={1} style={[s.menuLabel, selected && s.menuLabelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SellerPage({ children, navigation, active, showMenu = true }) {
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
            <Ionicons name="menu-outline" size={26} color={colors.white} />
          </Pressable>
          <View style={s.dashboardMark}><Ionicons name="storefront" size={22} color={colors.black} /></View>
          <View style={s.dashboardHeaderCopy}>
            <Text style={s.dashboardEyebrow}>ESPACE VENDEUR</Text>
            <Text style={s.dashboardHeaderTitle} numberOfLines={1}>Gérez votre boutique</Text>
          </View>
          <View style={s.dashboardHeaderDot} />
        </View>
      )}
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.canvas }}
        contentContainerStyle={s.page}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {showMenu && !isDashboard && <SellerMenu navigation={navigation} active={active} />}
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
                  <Text style={s.drawerTitle}>Espace vendeur</Text>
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
  pageRoot: { flex: 1, backgroundColor: colors.canvas },
  page: { padding: 16, gap: 13, paddingBottom: 24, flexGrow: 1 },
  dashboardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, paddingVertical: 11, backgroundColor: colors.forest },
  dashboardMenuButton: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#29483B', borderWidth: 1, borderColor: '#496257' },
  dashboardMark: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  dashboardHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  dashboardEyebrow: { color: '#D8E6DC', fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  dashboardHeaderTitle: { color: colors.white, fontSize: 14, fontWeight: '800' },
  dashboardHeaderDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.green },
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.48)' },
  drawerPanel: { maxWidth: 320, height: '100%', paddingTop: 48, paddingHorizontal: 18, paddingBottom: 18, backgroundColor: colors.canvas, borderTopRightRadius: 24, borderBottomRightRadius: 24, elevation: 18, shadowColor: colors.black, shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.2, shadowRadius: 14 },
  drawerHeading: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, marginBottom: 23, backgroundColor: colors.forest, borderRadius: 18 },
  drawerMark: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  drawerHeadingCopy: { flex: 1, gap: 3 },
  drawerEyebrow: { color: '#D8E6DC', fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  drawerTitle: { color: colors.white, fontSize: 15, fontWeight: '800' },
  drawerSectionTitle: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 8, paddingHorizontal: 5 },
  drawerItems: { paddingBottom: 16 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 49, paddingHorizontal: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  drawerItemFeatured: { backgroundColor: colors.softGreen, borderRadius: 13, borderBottomWidth: 0, marginBottom: 6 },
  drawerItemLabel: { flex: 1, color: colors.black, fontSize: 13, fontWeight: '700' },
  menu: {
    flexDirection: 'row',
    gap: 2,
    paddingHorizontal: 6,
    paddingTop: 7,
    paddingBottom: 4,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  menuItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 53,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 3,
    borderRadius: 13,
  },
  menuItemActive: { backgroundColor: colors.softGreen },
  menuLabel: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  menuLabelActive: { color: colors.forest },
  field: { gap: 6 },
  fieldLabel: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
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
