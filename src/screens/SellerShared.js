import React from 'react';
import { ScrollView, Text, TextInput, View, Pressable, StyleSheet } from 'react-native';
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
  return (
    <SafeAreaView
      edges={active === 'dashboard' ? ['top', 'bottom'] : ['bottom']}
      style={s.pageRoot}
    >
      <ScrollView
        style={{ backgroundColor: colors.canvas }}
        contentContainerStyle={s.page}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {showMenu && <SellerMenu navigation={navigation} active={active} />}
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
