import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Modal, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';

// Authentification LOCALE de démonstration : aucun SMS n'est envoyé, rien n'est stocké en ligne.
const Field = ({ icon, secureTextEntry, ...p }) => {
  const [hide, setHide] = useState(!!secureTextEntry);
  return (
    <View style={s.f}><Ionicons name={icon} size={20} color={colors.muted} />
      <TextInput style={{ flex: 1 }} placeholderTextColor={colors.muted} secureTextEntry={hide} {...p} />
      {secureTextEntry && <Pressable onPress={() => setHide(!hide)}><Ionicons name={hide ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.muted} /></Pressable>}
    </View>
  );
};
const Wrap = ({ title, sub, children }) => {
  const nav = useNavigation(); const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <StatusBar style="light" />
      <View style={[h.hero, { paddingTop: ins.top + 12 }]}>
        <Pressable onPress={() => nav.goBack()} style={h.back}><Ionicons name="arrow-back" size={22} color={colors.white} /></Pressable>
        <Text style={h.logo}>TEKO</Text><Text style={{ color: colors.white }}>La marketplace du Togo</Text>
      </View>
      <ScrollView style={h.sheet} contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={s.t}>{title}</Text><Text style={{ color: colors.muted, marginBottom: 8 }}>{sub}</Text>{children}
      </ScrollView>
    </View>
  );
};
const h = StyleSheet.create({
  hero: { alignItems: 'center', paddingBottom: 28 }, logo: { color: colors.green, fontSize: 44, fontWeight: '900', letterSpacing: 2 },
  back: { position: 'absolute', left: 16, top: 52, width: 40, height: 40, borderRadius: 20, backgroundColor: '#1F2937', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
});
const home = (nav, role) => nav.reset({ index: 0, routes: [{ name: role }] });

const Divider = () => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 }}>
    <View style={{ flex: 1, height: 1, backgroundColor: '#E5E7EB' }} /><Text style={{ color: colors.muted }}>ou</Text><View style={{ flex: 1, height: 1, backgroundColor: '#E5E7EB' }} />
  </View>
);
const Strength = ({ pass }) => {
  const n = (pass.length >= 6) + (pass.length >= 9) + (/[0-9]/.test(pass) && /[A-Za-z]/.test(pass));
  const c = ['#E5E7EB', '#E11D48', '#F59E0B', colors.green][n];
  return pass ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {[1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= n ? c : '#E5E7EB' }} />)}
      <Text style={{ fontSize: 12, color: colors.muted, minWidth: 44 }}>{['', 'Faible', 'Moyen', 'Fort'][n]}</Text>
    </View>
  ) : null;
};
// Connexion Google SIMULÉE : aucun appel à Google, comptes fictifs uniquement.
const accounts = [['Kossi Mensah', 'kossi.mensah@gmail.com'], ['Afi Koffi', 'afi.koffi@gmail.com']];
function GoogleButton({ navigation }) {
  const { loginGoogle } = useCart();
  const [open, setOpen] = useState(false);
  const pick = (name, email) => { setOpen(false); home(navigation, loginGoogle({ name, email }).role); };
  return (
    <>
      <Pressable style={g.btn} onPress={() => setOpen(true)}><Ionicons name="logo-google" size={20} color={colors.black} /><Text style={{ fontWeight: '700' }}>Continuer avec Google</Text></Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={g.back} onPress={() => setOpen(false)}>
          <View style={g.sheet}>
            <Text style={{ fontSize: 18, fontWeight: '800' }}>Choisir un compte</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 8 }}>Simulation : aucune connexion Google réelle.</Text>
            {accounts.map(([n, e]) => (
              <Pressable key={e} style={g.acc} onPress={() => pick(n, e)}>
                <View style={g.av}><Text style={{ color: colors.green, fontWeight: '800' }}>{n[0]}</Text></View>
                <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{n}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{e}</Text></View>
              </Pressable>
            ))}
            <Pressable onPress={() => setOpen(false)}><Text style={{ textAlign: 'center', fontWeight: '700', marginTop: 10 }}>Annuler</Text></Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
const g = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: colors.black, backgroundColor: colors.white },
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }, sheet: { backgroundColor: colors.white, padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  acc: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.surface }, av: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});

export function LoginScreen({ navigation }) {
  const { login } = useCart();
  const [phone, setPhone] = useState(''); const [pass, setPass] = useState(''); const [err, setErr] = useState('');
  return (
    <Wrap title="Connexion" sub="Compte démo : 90000000 / demo123">
      <Field icon="call-outline" placeholder="Numéro de téléphone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Field icon="lock-closed-outline" placeholder="Mot de passe" secureTextEntry value={pass} onChangeText={setPass} />
      {!!err && <Text style={s.e}>{err}</Text>}
      <Btn t="Se connecter" onPress={() => { const u = login(phone.trim(), pass); u ? home(navigation, u.role) : setErr('Numéro ou mot de passe incorrect.'); }} />
      <Divider />
      <GoogleButton navigation={navigation} />
      <Pressable onPress={() => navigation.navigate('Forgot')}><Text style={s.l}>Mot de passe oublié ?</Text></Pressable>
      <Pressable onPress={() => navigation.navigate('Register')}><Text style={s.l}>Pas de compte ? S'inscrire</Text></Pressable>
    </Wrap>
  );
}

const stepImg = [require('../../assets/auth/role.png'), require('../../assets/auth/identity.png'), require('../../assets/auth/security.png'), require('../../assets/auth/welcome.png')];
const stepT = [['Qui êtes-vous ?', 'Choisissez votre rôle sur TEKO.'], ['Vos informations', 'Pour créer votre profil.'], ['Sécurisez votre compte', 'Choisissez un mot de passe.'], ['Bienvenue sur TEKO !', 'Votre compte est prêt.']];
const roles = [['Client', 'bag-handle-outline', 'Acheter et suivre mes livraisons'], ['Vendeur', 'storefront-outline', 'Vendre mes produits en ligne'], ['Livreur', 'bicycle-outline', 'Livrer et gagner des revenus']];

export function RegisterScreen({ navigation }) {
  const { register } = useCart();
  const { width } = useWindowDimensions();
  const imageWidth = Math.min(width - 40, 500) * 0.68;
  const [step, setStep] = useState(0); const [role, setRole] = useState('Client'); const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [pass, setPass] = useState(''); const [pass2, setPass2] = useState(''); const [err, setErr] = useState('');
  const next = () => {
    setErr('');
    if (step === 1 && (!name.trim() || phone.trim().length < 8)) return setErr('Nom et téléphone (8 chiffres minimum) requis.');
    if (step === 2) {
      if (pass.length < 6) return setErr('Mot de passe : 6 caractères minimum.');
      if (pass !== pass2) return setErr('Les mots de passe ne correspondent pas.');
      if (!register({ name: name.trim(), phone: phone.trim(), pass, role })) return setErr('Ce numéro est déjà utilisé.');
    }
    setStep(step + 1);
  };
  return (
    <Wrap title={stepT[step][0]} sub={stepT[step][1]}>
      <View style={{ flexDirection: 'row', gap: 6 }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? colors.black : '#E5E7EB' }} />)}</View>
      <Image source={stepImg[step]} resizeMode="contain" style={{ width: imageWidth, height: imageWidth * 500 / 1080, alignSelf: 'center', borderRadius: 18 }} />
      {step === 0 && roles.map(([r, ic, d]) => (
        <Pressable key={r} onPress={() => setRole(r)} style={[s.rc, role === r && { backgroundColor: colors.black }]}>
          <View style={[s.ri, role === r && { backgroundColor: colors.green }]}><Ionicons name={ic} size={22} color={colors.black} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: role === r ? colors.white : colors.black }}>{r}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{d}</Text></View>
          <Ionicons name={role === r ? 'radio-button-on' : 'radio-button-off'} size={22} color={role === r ? colors.green : colors.muted} /></Pressable>))}
      {step === 1 && <><Field icon="person-outline" placeholder="Nom complet" value={name} onChangeText={setName} /><Field icon="call-outline" placeholder="Numéro de téléphone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} /></>}
      {step === 2 && <><Field icon="lock-closed-outline" placeholder="Mot de passe" secureTextEntry value={pass} onChangeText={setPass} /><Strength pass={pass} /><Field icon="lock-closed-outline" placeholder="Confirmer le mot de passe" secureTextEntry value={pass2} onChangeText={setPass2} /></>}
      {step === 3 && <Text style={{ textAlign: 'center', color: colors.muted, lineHeight: 21 }}>{role === 'Vendeur' ? 'Prochaine étape : soumettre votre vérification KYC puis créer votre boutique.' : role === 'Livreur' ? 'Vous pouvez maintenant accéder à votre espace livreur.' : 'Découvrez les produits des vendeurs togolais.'}</Text>}
      {!!err && <Text style={s.e}>{err}</Text>}
      {step < 3 ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {step > 0 && <Btn light t="Retour" onPress={() => setStep(step - 1)} style={{ flex: 1 }} />}
          <Btn t={step === 2 ? 'Créer mon compte' : 'Continuer'} onPress={next} style={{ flex: 1 }} />
        </View>
      ) : <Btn t={role === 'Vendeur' ? 'Commencer ma vérification' : 'Accéder à TEKO'} icon="arrow-forward" onPress={() => home(navigation, role)} />}
      {step === 0 && <><Divider /><GoogleButton navigation={navigation} /></>}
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
  rc: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12 }, ri: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' },
  t: { fontSize: 28, fontWeight: '900' }, f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  e: { color: '#E11D48' }, l: { textAlign: 'center', fontWeight: '700', paddingVertical: 6 },
  role: { flex: 1, height: 70, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
