import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { PCard } from '../ui';

export default function SponsoredProductsSection({ products = [] }) {
  if (!products.length) return null;

  return (
    <View style={s.section}>
      <View style={s.heading}>
        <View style={s.icon}>
          <Ionicons name="megaphone-outline" size={14} color={colors.white} />
        </View>
        <Text style={s.title}>Produits sponsorisés</Text>
      </View>
      <FlatList
        horizontal
        data={products}
        keyExtractor={(product) => String(product.id)}
        showsHorizontalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
        renderItem={({ item }) => <PCard p={item} w={160} showShopIdentity />}
      />
    </View>
  );
}

const s = StyleSheet.create({
  section: { marginTop: 24 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  icon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: colors.forest },
  title: { color: colors.forest, fontSize: 18, fontWeight: '800' },
});
