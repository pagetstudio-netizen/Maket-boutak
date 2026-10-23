import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

// Étape 3 : statuts lus depuis la table `orders` (Supabase Realtime).
const steps = ['Commande confirmée', 'Préparation par le vendeur', 'Prise en charge par le livreur', 'En route', 'Livrée'];
const current = 2; // démo

export default function TrackingScreen() {
  return (
    <SafeAreaView edges={[]} style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={s.h1}>Suivi de commande</Text>
        <View style={s.map}>
          <Ionicons name="map-outline" size={40} color={colors.green} />
          <Text style={s.mapT}>La carte et la position réelle du livreur{'\n'}seront affichées après intégration GPS.</Text>
        </View>
        {steps.map((t, i) => (
          <View key={t} style={s.step}>
            <View style={[s.dot, i <= current && { backgroundColor: colors.green }]}>
              <Ionicons name={i <= current ? 'checkmark' : 'ellipse-outline'} size={16} color={colors.black} />
            </View>
            <Text style={{ fontWeight: i === current ? '800' : '400' }}>{t}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800', marginBottom: 16 },
  map: { height: 180, borderRadius: 20, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  mapT: { color: colors.white, textAlign: 'center', marginTop: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  dot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
