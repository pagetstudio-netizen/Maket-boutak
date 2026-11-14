import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn } from '../ui';

// Authentification locale : aucun SMS n'est envoyé et rien n'est stocké en ligne.
const Field = ({ icon, secureTextEntry, onFocus, onBlur, ...props }) => {
  const [hide, setHide] = useState(!!secureTextEntry);
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.f, focused && s.fFocused]}>
      <Ionicons name={icon} size={19} color={colors.muted} />
      <TextInput
        {...props}
        style={s.input}
        accessibilityLabel={props.accessibilityLabel || props.placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secureTextEntry ? hide : false}
        autoCapitalize={props.autoCapitalize || 'none'}
        autoCorrect={false}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); onBlur?.(event); }}
      />
      {secureTextEntry && (
        <Pressable
          onPress={() => setHide(!hide)}
          accessibilityRole="button"
          accessibilityLabel={hide ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
          hitSlop={8}
        >
          <Ionicons name={hide ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
};

const Wrap = ({ title, sub, children, eyebrow }) => {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={h.screen}>
      <StatusBar style="light" />
      <View style={[h.hero, { paddingTop: Math.max(24, insets.top + 8) }]}>
        <Pressable
          onPress={() => nav.goBack()}
          style={[h.back, { top: Math.max(27, insets.top + 6) }]}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </Pressable>
        <View style={h.logoPanel}>
          <Image
            source={require('../../assets/teko-logo.png')}
            style={h.logoImage}
            resizeMode="contain"
            accessibilityLabel="Logo TEKO"
          />
        </View>
        <Text style={h.tagline}>La marketplace du Togo</Text>
        <Text style={h.caption}>ACHETER · VENDRE · GRANDIR</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={h.sheet}
          contentContainerStyle={[h.content, { paddingBottom: Math.max(18, insets.bottom + 12) }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          <Text style={h.eyebrow}>{eyebrow}</Text>
          <Text style={s.t}>{title}</Text>
          <Text style={h.subtitle}>{sub}</Text>
          {children}
          <View style={h.footer}>
            <View style={h.footerDot} />
            <Text style={h.footerText}>Connexion locale · aucun SMS n’est envoyé.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const home = (nav, role) => nav.reset({ index: 0, routes: [{ name: role }] });

const Divider = () => (
  <View style={s.divider}>
    <View style={s.rule} />
    <Text style={{ color: colors.muted, fontSize: 12 }}>ou</Text>
    <View style={s.rule} />
  </View>
);

const Strength = ({ pass }) => {
  const n = Number(pass.length >= 6) + Number(pass.length >= 9) + Number(/[0-9]/.test(pass) && /[A-Za-z]/.test(pass));
  const c = ['#E5E7EB', '#C35A54', '#D5A34D', '#87A75D'][n];
  return pass ? (
    <View style={s.strength}>
      {[1, 2, 3].map((i) => <View key={i} style={[s.strengthBar, { backgroundColor: i <= n ? c : '#E1E6DD' }]} />)}
      <Text style={s.strengthText}>{['', 'Faible', 'Moyen', 'Fort'][n]}</Text>
    </View>
  ) : null;
};

// Connexion Google simulée localement : aucun compte Google n'est contacté.
const accounts = [['Kossi Mensah', 'kossi.mensah@gmail.com'], ['Afi Koffi', 'afi.koffi@gmail.com']];
function GoogleButton({ navigation }) {
  const { loginGoogle } = useCart();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const pick = (name, email) => { setOpen(false); home(navigation, loginGoogle({ name, email }).role); };
  return (
    <>
      <Pressable
        style={g.btn}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Continuer avec Google, choix local"
      >
        <Ionicons name="logo-google" size={19} color={colors.black} />
        <Text style={g.btnText}>Continuer avec Google</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={g.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[g.sheet, { paddingBottom: Math.max(24, insets.bottom + 18) }]} onPress={(event) => event.stopPropagation()}>
            <View style={g.grip} />
            <Text style={g.kicker}>CONNEXION LOCALE</Text>
            <Text style={g.title}>Choisir un compte</Text>
            <Text style={g.note}>Sélectionnez un compte local pour continuer.</Text>
            {accounts.map(([name, email]) => (
              <Pressable key={email} style={g.account} onPress={() => pick(name, email)} accessibilityRole="button">
                <View style={g.avatar}><Text style={g.avatarText}>{name[0]}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={g.name}>{name}</Text>
                  <Text style={g.email}>{email}</Text>
                </View>
                <Ionicons name="arrow-forward" size={17} color={colors.muted} />
              </Pressable>
            ))}
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button">
              <Text style={g.cancel}>Annuler</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
const g = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 49, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  btnText: { color: colors.black, fontWeight: '700', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(12,26,20,0.48)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.canvas, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 24, borderTopLeftRadius: 23, borderTopRightRadius: 23 },
  grip: { width: 38, height: 4, borderRadius: 9, backgroundColor: '#D3D9D0', alignSelf: 'center', marginBottom: 18 },
  kicker: { marginBottom: 6, color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.forest, fontSize: 20, fontWeight: '800' },
  note: { marginTop: 5, marginBottom: 10, color: colors.muted, fontSize: 12 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, borderBottomWidth: 1, borderColor: colors.line },
  avatar: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#DDECCB', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.forest, fontWeight: '800' },
  name: { color: colors.black, fontSize: 13, fontWeight: '700' },
  email: { color: colors.muted, fontSize: 11, marginTop: 3 },
  cancel: { minHeight: 42, textAlign: 'center', textAlignVertical: 'center', color: colors.black, fontWeight: '700', fontSize: 12 },
});

export function LoginScreen({ navigation }) {
  const { login } = useCart();
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const submit = () => {
    const user = login(phone.trim(), pass);
    user ? home(navigation, user.role) : setErr('Numéro ou mot de passe incorrect.');
  };
  return (
    <Wrap title="Connexion" sub="Connectez-vous à votre compte TEKO." eyebrow="RAVI DE VOUS REVOIR">
      <Field
        icon="call-outline"
        placeholder="Numéro de téléphone"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="next"
        value={phone}
        onChangeText={(value) => { setPhone(value); setErr(''); }}
      />
      <Field
        icon="lock-closed-outline"
        placeholder="Mot de passe"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        value={pass}
        onChangeText={(value) => { setPass(value); setErr(''); }}
        onSubmitEditing={submit}
      />
      {!!err && <Text style={s.error} accessibilityRole="alert">{err}</Text>}
      <Btn t="Se connecter" onPress={submit} />
      <Divider />
      <GoogleButton navigation={navigation} />
      <Pressable onPress={() => navigation.navigate('Forgot')} accessibilityRole="button">
        <Text style={s.link}>Mot de passe oublié ?</Text>
      </Pressable>
      <View style={s.signupPrompt}>
        <Text style={s.signupText}>Vous découvrez TEKO ?</Text>
        <Pressable onPress={() => navigation.navigate('Register')} accessibilityRole="button">
          <Text style={s.signupLink}>Créer un compte</Text>
        </Pressable>
      </View>
    </Wrap>
  );
}

const stepT = [
  ['Qui êtes-vous ?', 'Choisissez votre rôle sur TEKO.'],
  ['Vos informations', 'Pour créer votre profil.'],
  ['Sécurisez votre compte', 'Choisissez un mot de passe.'],
  ['Bienvenue sur TEKO !', 'Votre compte est prêt.'],
];
const roles = [
  ['Client', 'bag-handle-outline', 'Acheter et suivre mes livraisons'],
  ['Vendeur', 'storefront-outline', 'Vendre mes produits en ligne'],
];

export function RegisterScreen({ navigation }) {
  const { register } = useCart();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState('Client');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [err, setErr] = useState('');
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
    <Wrap
      title={stepT[step][0]}
      sub={stepT[step][1]}
      eyebrow={step === 3 ? 'C’EST PARTI' : `CRÉATION DE COMPTE · 0${step + 1}`}
    >
      <View style={s.progressLabel}>
        <Text style={s.progressText}>Votre inscription</Text>
        <Text style={s.progressCount}>{step + 1} / 4</Text>
      </View>
      <View style={s.progress} accessibilityLabel={`Étape ${step + 1} sur 4`}>
        {[0, 1, 2, 3].map((index) => <View key={index} style={[s.progressBar, index <= step && s.progressActive]} />)}
      </View>
      {step === 0 && (
        <View style={s.roleList}>
          {roles.map(([value, icon, description]) => (
            <Pressable
              key={value}
              onPress={() => setRole(value)}
              style={[s.role, role === value && s.roleSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected: role === value }}
            >
              <View style={[s.roleIcon, role === value && s.roleIconSelected]}>
                <Ionicons name={icon} size={21} color={colors.black} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.roleName, role === value && s.roleTextSelected]}>{value}</Text>
                <Text style={[s.roleDescription, role === value && s.roleDescriptionSelected]}>{description}</Text>
              </View>
              <Ionicons
                name={role === value ? 'radio-button-on' : 'radio-button-off'}
                size={21}
                color={role === value ? colors.green : colors.muted}
              />
            </Pressable>
          ))}
        </View>
      )}
      {step === 1 && (
        <>
          <Field
            icon="person-outline"
            placeholder="Nom complet"
            autoCapitalize="words"
            textContentType="name"
            autoComplete="name"
            value={name}
            onChangeText={(value) => { setName(value); setErr(''); }}
          />
          <Field
            icon="call-outline"
            placeholder="Numéro de téléphone"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phone}
            onChangeText={(value) => { setPhone(value); setErr(''); }}
          />
        </>
      )}
      {step === 2 && (
        <>
          <Field
            icon="lock-closed-outline"
            placeholder="Mot de passe"
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={pass}
            onChangeText={(value) => { setPass(value); setErr(''); }}
          />
          <Strength pass={pass} />
          <Field
            icon="lock-closed-outline"
            placeholder="Confirmer le mot de passe"
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={pass2}
            onChangeText={(value) => { setPass2(value); setErr(''); }}
          />
        </>
      )}
      {step === 3 && (
        <View style={s.welcome}>
          <View style={s.welcomeCheck}><Ionicons name="checkmark" size={25} color={colors.forest} /></View>
          <Text style={s.welcomeText}>
            {role === 'Vendeur'
              ? 'Prochaine étape : soumettre votre vérification KYC puis créer votre boutique.'
              : 'Découvrez les produits des vendeurs togolais.'}
          </Text>
        </View>
      )}
      {!!err && <Text style={s.error} accessibilityRole="alert">{err}</Text>}
      {step < 3 ? (
        <View style={s.buttonRow}>
          {step > 0 && <Btn light t="Retour" onPress={() => { setErr(''); setStep(step - 1); }} style={{ flex: 1 }} />}
          <Btn t={step === 2 ? 'Créer mon compte' : 'Continuer'} onPress={next} style={{ flex: 1 }} />
        </View>
      ) : (
        <Btn
          t={role === 'Vendeur' ? 'Commencer ma vérification' : 'Accéder à TEKO'}
          icon="arrow-forward"
          onPress={() => role === 'Vendeur'
            ? navigation.reset({ index: 0, routes: [{ name: 'SellerKyc' }] })
            : home(navigation, role)}
        />
      )}
      {step === 0 && <><Divider /><GoogleButton navigation={navigation} /></>}
    </Wrap>
  );
}

export function ForgotScreen({ navigation }) {
  const { resetPass } = useCart();
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const submit = () => {
    if (pass.length < 6) return setMsg('Mot de passe trop court.');
    resetPass(phone.trim(), pass) ? navigation.goBack() : setMsg('Numéro inconnu.');
  };
  return (
    <Wrap
      title="Mot de passe oublié"
      sub="Saisissez votre numéro et choisissez un nouveau mot de passe."
      eyebrow="RÉCUPÉRATION DU COMPTE"
    >
      <Field
        icon="call-outline"
        placeholder="Numéro de téléphone"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={phone}
        onChangeText={(value) => { setPhone(value); setMsg(''); }}
      />
      <Field
        icon="lock-closed-outline"
        placeholder="Nouveau mot de passe (6 caractères min.)"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={pass}
        onChangeText={(value) => { setPass(value); setMsg(''); }}
        onSubmitEditing={submit}
      />
      {!!msg && <Text style={s.error} accessibilityRole="alert">{msg}</Text>}
      <Btn t="Réinitialiser" onPress={submit} />
      <Pressable onPress={() => navigation.goBack()} accessibilityRole="button">
        <Text style={s.link}>Retour à la connexion</Text>
      </Pressable>
    </Wrap>
  );
}

const h = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  hero: { minHeight: 205, alignItems: 'center', paddingBottom: 22 },
  back: { position: 'absolute', left: 18, width: 40, height: 40, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)', backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  logoPanel: { width: 230, height: 106, marginTop: 2, padding: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: colors.white },
  logoImage: { width: '100%', height: '100%' },
  tagline: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 7 },
  caption: { color: '#A5B6AB', fontSize: 9, fontWeight: '700', letterSpacing: 1.7, marginTop: 24 },
  sheet: { flex: 1, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 24, paddingBottom: 18, gap: 11 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, lineHeight: 13 },
  subtitle: { marginTop: -3, marginBottom: 5, color: colors.muted, fontSize: 13, lineHeight: 20 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingTop: 8, paddingBottom: 4 },
  footerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#8FAE83' },
  footerText: { color: '#869188', fontSize: 10 },
});

const s = StyleSheet.create({
  t: { margin: 0, color: colors.forest, fontSize: 27, fontWeight: '900', letterSpacing: -0.8, lineHeight: 32 },
  f: { width: '100%', minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, borderWidth: 1, borderColor: '#E1E6DD', borderRadius: 13, backgroundColor: colors.white },
  fFocused: { borderColor: '#688B70', shadowColor: colors.forest, shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  input: { flex: 1, minWidth: 0, height: 48, padding: 0, color: colors.black, fontSize: 14 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { height: 1, flex: 1, backgroundColor: '#E1E6DD' },
  link: { minHeight: 29, paddingVertical: 5, textAlign: 'center', color: '#294B3D', fontSize: 12, fontWeight: '700' },
  signupPrompt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8 },
  signupText: { color: colors.muted, fontSize: 12 },
  signupLink: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  error: { margin: 0, padding: 9, borderRadius: 9, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  strength: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: -4 },
  strengthBar: { height: 4, flex: 1, borderRadius: 8 },
  strengthText: { minWidth: 42, color: colors.muted, fontSize: 10 },
  progressLabel: { flexDirection: 'row', justifyContent: 'space-between' },
  progressText: { color: colors.muted, fontSize: 11 },
  progressCount: { color: '#294B3D', fontSize: 11, fontWeight: '700' },
  progress: { flexDirection: 'row', gap: 5, marginTop: -5, marginBottom: 5 },
  progressBar: { height: 4, flex: 1, borderRadius: 8, backgroundColor: '#E1E6DD' },
  progressActive: { backgroundColor: '#294B3D' },
  roleList: { gap: 9 },
  role: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10, borderWidth: 1, borderColor: '#E1E6DD', borderRadius: 14, backgroundColor: colors.white },
  roleSelected: { borderColor: '#294B3D', backgroundColor: colors.forest },
  roleIcon: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#F0F3EC' },
  roleIconSelected: { backgroundColor: colors.green },
  roleName: { color: colors.black, fontSize: 14, fontWeight: '800' },
  roleTextSelected: { color: colors.white },
  roleDescription: { color: colors.muted, fontSize: 11, marginTop: 3 },
  roleDescriptionSelected: { color: '#CBD7CE' },
  buttonRow: { flexDirection: 'row', gap: 9 },
  welcome: { flexDirection: 'column', alignItems: 'center', gap: 11, padding: 17, textAlign: 'center' },
  welcomeCheck: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D6E5C7', borderRadius: 18, backgroundColor: '#EAF2E1' },
  welcomeText: { maxWidth: 300, color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 20 },
});
