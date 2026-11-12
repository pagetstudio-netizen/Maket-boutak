import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

const roles = [
  { key: 'Client', icon: 'bag-handle-outline', sub: 'Découvrez et commandez près de chez vous' },
  { key: 'Vendeur', icon: 'storefront-outline', sub: 'Ouvrez votre boutique et vendez en ligne' },
  { key: 'Livreur', icon: 'bicycle-outline', sub: 'Acceptez des missions et gagnez des revenus' },
];

// En étape 2, ce choix suivra la connexion/inscription Supabase.
export default function RoleScreen({ navigation }) {
  return (
    <SafeAreaView style={s.root}>
      <View style={s.pad}>
        <Text style={s.logo}>TEKO</Text>
        <Text style={s.tag}>La marketplace du Togo.{'\n'}Achetez, vendez, livrez.</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => navigation.navigate('Login')}><Text style={{ color: colors.green, fontWeight: '700', marginBottom: 12 }}>J'ai déjà un compte : se connecter</Text></Pressable>
        <Pressable onPress={() => navigation.navigate('Register')}><Text style={{ color: colors.white, marginBottom: 12 }}>Créer un compte avec un rôle</Text></Pressable>
        <Text style={s.label}>Découvrir TEKO en tant que</Text>
        {roles.map((r) => (
          <Pressable key={r.key} style={s.card} onPress={() => navigation.navigate(r.key)}>
            <View style={s.iconBox}><Ionicons name={r.icon} size={24} color={colors.black} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{r.key}</Text>
              <Text style={s.sub}>{r.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={colors.green} />
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.forest },
  pad: { flex: 1, padding: 24, paddingTop: 52 },
  logo: { color: colors.green, fontSize: 58, fontWeight: '900', letterSpacing: 2.4 },
  tag: { color: '#E4E9DB', fontSize: 19, lineHeight: 28, marginTop: 8 },
  label: { color: colors.muted, marginBottom: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginBottom: 12,
    borderRadius: 19, borderWidth: 1, borderColor: '#476154', backgroundColor: '#234437' },
  iconBox: { backgroundColor: colors.green, padding: 12, borderRadius: 15 },
  title: { color: colors.white, fontSize: 18, fontWeight: '700' },
  sub: { color: colors.muted, fontSize: 13 },
});
