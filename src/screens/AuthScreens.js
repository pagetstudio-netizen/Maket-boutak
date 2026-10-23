import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';

// Authentification LOCALE de démonstration : aucun SMS n'est envoyé, rien n'est stocké en ligne.
const Field = ({ icon, ...p }) => (
  <View style={s.f}><Ionicons name={icon} size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholderTextColor={colors.muted} {...p} /></View>
);
const Wrap = ({ title, sub, children }) => (
  <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
    <Text style={s.t}>{title}</Text><Text style={{ color: colors.muted, marginBottom: 8 }}>{sub}</Text>{children}
  </ScrollView>
);
const home = (nav, role) => nav.reset({ index: 0, routes: [{ name: role }] });

export function LoginScreen({ navigation }) {
  const { login } = useCart();
  const [phone, setPhone] = useState(''); const [pass, setPass] = useState(''); const [err, setErr] = useState('');
  return (
    <Wrap title="Connexion" sub="Compte démo : 90000000 / demo123">
      <Field icon="call-outline" placeholder="Numéro de téléphone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Field icon="lock-closed-outline" placeholder="Mot de passe" secureTextEntry value={pass} onChangeText={setPass} />
      {!!err && <Text style={s.e}>{err}</Text>}
      <Btn t="Se connecter" onPress={() => { const u = login(phone.trim(), pass); u ? home(navigation, u.role) : setErr('Numéro ou mot de passe incorrect.'); }} />
      <Pressable onPress={() => navigation.navigate('Forgot')}><Text style={s.l}>Mot de passe oublié ?</Text></Pressable>
      <Pressable onPress={() => navigation.navigate('Register')}><Text style={s.l}>Pas de compte ? S'inscrire</Text></Pressable>
    </Wrap>
  );
}

export function RegisterScreen({ navigation }) {
  const { register } = useCart();
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [pass, setPass] = useState(''); const [role, setRole] = useState('Client'); const [err, setErr] = useState('');
  const icons = { Client: 'bag-handle-outline', Vendeur: 'storefront-outline', Livreur: 'bicycle-outline' };
  const submit = () => {
    if (!name.trim() || phone.trim().length < 8 || pass.length < 6) return setErr('Nom, téléphone (8 chiffres) et mot de passe (6 caractères) requis.');
    const u = register({ name: name.trim(), phone: phone.trim(), pass, role });
    u ? home(navigation, role) : setErr('Ce numéro est déjà utilisé.');
  };
  return (
    <Wrap title="Créer un compte" sub="Choisissez votre rôle">
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {Object.keys(icons).map((r) => (
          <Pressable key={r} onPress={() => setRole(r)} style={[s.role, role === r && { backgroundColor: colors.black }]}>
            <Ionicons name={icons[r]} size={22} color={role === r ? colors.green : colors.black} /><Text style={{ fontWeight: '700', color: role === r ? colors.green : colors.black }}>{r}</Text>
          </Pressable>
        ))}
      </View>
      <Field icon="person-outline" placeholder="Nom complet" value={name} onChangeText={setName} />
      <Field icon="call-outline" placeholder="Numéro de téléphone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Field icon="lock-closed-outline" placeholder="Mot de passe" secureTextEntry value={pass} onChangeText={setPass} />
      {!!err && <Text style={s.e}>{err}</Text>}
      <Btn t="Créer mon compte" onPress={submit} />
    </Wrap>
  );
}

export function ForgotScreen({ navigation }) {
  const { resetPass } = useCart();
  const [phone, setPhone] = useState(''); const [pass, setPass] = useState(''); const [msg, setMsg] = useState('');
  return (
    <Wrap title="Mot de passe oublié" sub="Démonstration : aucun SMS n'est envoyé. Le mot de passe est modifié localement.">
      <Field icon="call-outline" placeholder="Numéro de téléphone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Field icon="lock-closed-outline" placeholder="Nouveau mot de passe (6 caractères min.)" secureTextEntry value={pass} onChangeText={setPass} />
      {!!msg && <Text style={s.e}>{msg}</Text>}
      <Btn t="Réinitialiser" onPress={() => pass.length < 6 ? setMsg('Mot de passe trop court.') : resetPass(phone.trim(), pass) ? navigation.goBack() : setMsg('Numéro inconnu.')} />
    </Wrap>
  );
}
const s = StyleSheet.create({
  t: { fontSize: 28, fontWeight: '900' }, f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  e: { color: '#E11D48' }, l: { textAlign: 'center', fontWeight: '700', paddingVertical: 6 },
  role: { flex: 1, height: 70, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
