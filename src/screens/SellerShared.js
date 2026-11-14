import React from 'react';
import { ScrollView, Text, TextInput, View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

const links = [
  ['dashboard', 'Accueil', 'Vendeur', 'grid-outline'],
  ['shop', 'Boutique', 'SellerShop', 'storefront-outline'],
  ['products', 'Produits', 'SellerProducts', 'cube-outline'],
  ['codes', 'Réductions', 'SellerCodes', 'pricetag-outline'],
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
            <Ionicons name={icon} size={18} color={selected ? colors.green : colors.forest} />
            <Text numberOfLines={1} style={[s.menuLabel, selected && s.menuLabelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SellerPage({ children, navigation, active }) {
  return (
    <ScrollView
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={s.page}
      keyboardShouldPersistTaps="handled"
    >
      <SellerMenu navigation={navigation} active={active} />
      {children}
    </ScrollView>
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
  page: { padding: 16, gap: 13, paddingBottom: 28 },
  menu: {
    flexDirection: 'row',
    gap: 5,
    padding: 6,
    borderRadius: 17,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  menuItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 3,
    borderRadius: 12,
  },
  menuItemActive: { backgroundColor: colors.forest },
  menuLabel: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  menuLabelActive: { color: colors.white },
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
