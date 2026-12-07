import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Dimensions,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme';
import { useCart } from '../cart';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';

const authBlack = '#000000';
const authGreen = '#13E875';
const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

const authWindowHeight = Dimensions.get('window').height;
const useCompactAuth = () => authWindowHeight < 780;
const useShortLoginLayout = () => authWindowHeight < 950;

// Authentification locale : aucun SMS n'est envoyé et rien n'est stocké en ligne.
const Field = ({ icon, secureTextEntry, onFocus, onBlur, ...props }) => {
  const [hide, setHide] = useState(!!secureTextEntry);
  const [focused, setFocused] = useState(false);
  const compact = useCompactAuth();
  return (
    <View style={[s.f, compact && s.fCompact, focused && s.fFocused]}>
      <Ionicons name={icon} size={19} color={colors.muted} />
      <TextInput
        {...props}
        style={[s.input, compact && s.inputCompact]}
        accessibilityLabel={props.accessibilityLabel || props.placeholder}
        placeholderTextColor={colors.muted}
        selectionColor={authGreen}
        cursorColor={authGreen}
        underlineColorAndroid="transparent"
        textAlignVertical="center"
        showSoftInputOnFocus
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

const AuthButton = ({ t, onPress, light, icon, style }) => (
  <AuthButtonContent t={t} onPress={onPress} light={light} icon={icon} style={style} />
);

const AuthButtonContent = ({ t, onPress, light, icon, style }) => {
  const compact = useCompactAuth();
  return (
    <Pressable
      onPress={onPress}
      style={[s.authButton, compact && s.authButtonCompact, light && s.authButtonLight, style]}
      accessibilityRole="button"
    >
      {icon && <Ionicons name={icon} size={18} color={light ? authBlack : authGreen} />}
      <Text style={[s.authButtonText, light && s.authButtonLightText]}>{t}</Text>
    </Pressable>
  );
};

const Wrap = ({ title, sub, children, eyebrow, subtitleStyle, contentStyle, backFallback = 'Client' }) => {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const compact = useCompactAuth();
  return (
    <View style={h.screen}>
      <StatusBar style="light" />
      <View style={[h.hero, compact && h.heroCompact, { paddingTop: Math.max(compact ? 20 : 24, insets.top + 8) }]}>
        <BackButton
          onPress={() => goBackOrNavigate(nav, backFallback)}
          style={[h.back, { top: Math.max(68, insets.top + 8) }]}
          color={colors.white}
        />
        <Image
          source={require('../../assets/teko-auth-logo.png')}
          style={[h.logoImage, compact && h.logoImageCompact]}
          resizeMode="contain"
          accessibilityLabel="Logo TEKO"
        />
        <Text style={[h.tagline, compact && h.taglineCompact]}>La marketplace du Togo</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={h.sheet}
          contentContainerStyle={[
            h.content,
            compact && h.compactContent,
            { paddingBottom: compact ? Math.max(12, insets.bottom + 8) : Math.max(18, insets.bottom + 12) },
            contentStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
          showsVerticalScrollIndicator={false}
        >
          {!!eyebrow && <Text style={h.eyebrow}>{eyebrow}</Text>}
          <Text style={s.t}>{title}</Text>
          {!!sub && <Text style={[h.subtitle, subtitleStyle]}>{sub}</Text>}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const home = (nav, role) => nav.reset({ index: 0, routes: [{ name: role }] });

const Divider = ({ style }) => {
  const compact = useCompactAuth();
  return (
    <View style={[s.divider, compact && s.dividerCompact, style]}>
      <View style={s.rule} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>ou</Text>
      <View style={s.rule} />
    </View>
  );
};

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
function GoogleButton({ navigation, imageMode = false, style }) {
  const { loginGoogle } = useCart();
  const insets = useSafeAreaInsets();
  const compact = useCompactAuth();
  const [open, setOpen] = useState(false);
  const pick = (name, email) => { setOpen(false); home(navigation, loginGoogle({ name, email }).role); };
  return (
    <>
      <Pressable
        style={[imageMode ? g.imageButton : g.btn, !imageMode && compact && g.btnCompact, style]}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={imageMode ? 'Se connecter avec Google' : 'Continuer avec Google, choix local'}
      >
        {imageMode ? (
          <Image
            source={require('../../assets/google-sign-in-button.png')}
            style={g.imageButtonAsset}
            resizeMode="stretch"
            accessibilityLabel="Se connecter avec Google"
          />
        ) : (
          <>
            <Ionicons name="logo-google" size={19} color={colors.black} />
            <Text style={g.btnText}>Continuer avec Google</Text>
          </>
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={g.backdrop} onPress={() => setOpen(false)} feedback={false}>
          <Pressable style={[g.sheet, { paddingBottom: Math.max(24, insets.bottom + 18) }]} onPress={(event) => event.stopPropagation()} feedback={false}>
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
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 66, borderRadius: 15, borderWidth: 1.5, borderColor: authBlack, backgroundColor: colors.white },
  btnCompact: { minHeight: 54 },
  btnText: { color: authBlack, fontWeight: '800', fontSize: 16 },
  imageButton: { padding: 0, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' },
  imageButtonAsset: { width: '100%', height: '100%' },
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
  const shortLayout = useShortLoginLayout();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const submit = () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setErr('Saisissez une adresse e-mail valide.');
      return;
    }
    const user = login(normalizedEmail, pass);
    user ? home(navigation, user.role) : setErr('Adresse e-mail ou mot de passe incorrect.');
  };
  return (
    <View style={s.loginScreen}>
      <StatusBar hidden />
      <Image
        source={require('../../assets/auth-login-background.png')}
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
        resizeMode="stretch"
        pointerEvents="none"
        accessible={false}
      />

      <Text style={s.loginTitle}>Se connecter</Text>

      <Text style={[s.loginEmailLabel, shortLayout && s.loginEmailLabelShort]}>Address email</Text>
      <TextInput
        style={s.loginEmailInput}
        placeholder="Saisissez votre mail"
        placeholderTextColor="#777777"
        value={email}
        onChangeText={(value) => { setEmail(value); setErr(''); }}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        accessibilityLabel="Address email"
      />

      <Text style={[s.loginPasswordLabel, shortLayout && s.loginPasswordLabelShort]}>Mot de passe</Text>
      <TextInput
        style={s.loginPasswordInput}
        placeholder="Saisissez votre mot de passe"
        placeholderTextColor="#777777"
        value={pass}
        onChangeText={(value) => { setPass(value); setErr(''); }}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        autoCapitalize="none"
        returnKeyType="done"
        onSubmitEditing={submit}
        accessibilityLabel="Mot de passe"
      />

      <Pressable
        style={s.loginForgot}
        onPress={() => navigation.navigate('Forgot')}
        accessibilityRole="button"
      >
        <Text style={s.loginForgotText}>Mot de passe oublié ?</Text>
      </Pressable>

      {!!err && <Text style={s.loginError} accessibilityRole="alert">{err}</Text>}

      <Pressable style={s.loginSubmit} onPress={submit} accessibilityRole="button">
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} viewBox="0 0 400 50" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="tekoLoginButton" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#061B07" />
              <Stop offset="100%" stopColor="#20B87D" />
            </LinearGradient>
          </Defs>
          <Rect width="400" height="50" rx="10" fill="url(#tekoLoginButton)" />
        </Svg>
        <Text style={s.loginSubmitText}>Se connecter</Text>
      </Pressable>

      <Pressable
        style={s.loginSignup}
        onPress={() => navigation.navigate('Register')}
        accessibilityRole="button"
        accessibilityLabel="Vous n'avez pas de compte ? Inscrivez-vous ici"
      >
        <Text style={s.loginSignupText}>
          Vous n&apos;avez pas de compte ? <Text style={s.loginSignupLink}>Inscrivez-vous ici</Text>
        </Text>
      </Pressable>

      <View style={s.loginDivider}>
        <View style={s.loginDividerLine} />
        <Text style={s.loginDividerText}>ou</Text>
        <View style={s.loginDividerLine} />
      </View>

      <GoogleButton navigation={navigation} imageMode style={s.loginGoogleButton} />
    </View>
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
  const { register, checkReferralCode } = useCart();
  const compact = useCompactAuth();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState('Client');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [err, setErr] = useState('');
  const next = () => {
    setErr('');
    if (step === 1 && (!name.trim() || !isValidEmail(email) || phone.trim().length < 8)) {
      return setErr('Nom, adresse e-mail valide et téléphone (8 chiffres minimum) requis.');
    }
    if (step === 2) {
      if (pass.length < 6) return setErr('Mot de passe : 6 caractères minimum.');
      if (pass !== pass2) return setErr('Les mots de passe ne correspondent pas.');
      const referral = checkReferralCode(referralCode);
      if (!referral.ok) return setErr(referral.error);
      if (!register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        pass,
        role,
        referralCode: referralCode.trim(),
      })) return setErr('Cette adresse e-mail ou ce numéro est déjà utilisé.');
      if (role === 'Vendeur') {
        navigation.reset({ index: 0, routes: [{ name: 'SellerKyc', params: { entry: 'signup' } }] });
        return;
      }
    }
    setStep(step + 1);
  };
  return (
    <Wrap
      title={stepT[step][0]}
      sub={stepT[step][1]}
      subtitleStyle={step === 0 ? h.roleSubtitle : h.registerSubtitle}
    >
      <View
        style={[s.progress, compact && s.progressCompact, step === 0 && s.roleProgress]}
        accessibilityLabel={`Étape ${step + 1} sur 4`}
      >
        {[0, 1, 2, 3].map((index) => <View key={index} style={[s.progressBar, index <= step && s.progressActive]} />)}
      </View>
      {step === 0 && (
        <View style={[s.roleList, compact && s.roleListCompact]}>
          {roles.map(([value, icon, description]) => (
            <Pressable
              key={value}
              onPress={() => setRole(value)}
              style={[s.role, compact && s.roleCompact, role === value && s.roleSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected: role === value }}
            >
              <View style={[s.roleIcon, compact && s.roleIconCompact, role === value && s.roleIconSelected]}>
                <Ionicons name={icon} size={21} color={colors.black} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.roleName, role === value && s.roleTextSelected]}>{value}</Text>
                <Text style={[s.roleDescription, role === value && s.roleDescriptionSelected]}>{description}</Text>
              </View>
              <Ionicons
                name={role === value ? 'radio-button-on' : 'radio-button-off'}
                size={21}
                color={role === value ? authGreen : colors.muted}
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
            icon="mail-outline"
            placeholder="Adresse e-mail"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            value={email}
            onChangeText={(value) => { setEmail(value); setErr(''); }}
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
          <Field
            icon="ticket-outline"
            placeholder="Code de parrainage (facultatif)"
            autoCapitalize="characters"
            maxLength={12}
            value={referralCode}
            onChangeText={(value) => { setReferralCode(value); setErr(''); }}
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
          <Text style={s.welcomeText}>Découvrez les produits des vendeurs togolais.</Text>
        </View>
      )}
      {!!err && <Text style={s.error} accessibilityRole="alert">{err}</Text>}
      {step < 3 ? (
        <View style={[s.buttonRow, compact && s.buttonRowCompact]}>
          {step > 0 && <AuthButton light t="Retour" onPress={() => { setErr(''); setStep(step - 1); }} style={{ flex: 1 }} />}
          <AuthButton t={step === 2 ? 'Créer mon compte' : 'Continuer'} onPress={next} style={{ flex: 1 }} />
        </View>
      ) : (
        <AuthButton
          t="Accéder à TEKO"
          icon="arrow-forward"
          onPress={() => home(navigation, role)}
        />
      )}
      {step === 0 && <><Divider /><GoogleButton navigation={navigation} /></>}
    </Wrap>
  );
}

export function ForgotScreen({ navigation }) {
  const { resetPass } = useCart();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const submit = () => {
    if (pass.length < 6) return setMsg('Mot de passe trop court.');
    resetPass(email.trim().toLowerCase(), pass) ? goBackOrNavigate(navigation, 'Login') : setMsg('Adresse e-mail inconnue.');
  };
  return (
    <Wrap
      title="Mot de passe oublié"
      sub="Saisissez votre adresse e-mail et choisissez un mot de passe d’au moins 6 caractères."
      eyebrow="RÉCUPÉRATION DU COMPTE"
      backFallback="Login"
    >
      <Field
        icon="mail-outline"
        placeholder="Adresse e-mail"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        value={email}
        onChangeText={(value) => { setEmail(value); setMsg(''); }}
      />
      <Field
        icon="lock-closed-outline"
        placeholder="Nouveau mot de passe"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={pass}
        onChangeText={(value) => { setPass(value); setMsg(''); }}
        onSubmitEditing={submit}
      />
      {!!msg && <Text style={s.error} accessibilityRole="alert">{msg}</Text>}
      <AuthButton t="Réinitialiser" onPress={submit} />
      <Pressable onPress={() => goBackOrNavigate(navigation, 'Login')} accessibilityRole="button">
        <Text style={s.link}>Retour à la connexion</Text>
      </Pressable>
    </Wrap>
  );
}

const h = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authBlack },
  hero: { minHeight: 200, alignItems: 'center', paddingBottom: 12 },
  heroCompact: { minHeight: 180, paddingBottom: 8 },
  back: { position: 'absolute', left: 18, zIndex: 2 },
  logoImage: { width: 185, height: 104, marginTop: 15 },
  logoImageCompact: { width: 160, height: 90, marginTop: 10 },
  tagline: { color: colors.white, fontSize: 13, fontWeight: '500', marginTop: 8 },
  taglineCompact: { marginTop: 6, fontSize: 12 },
  sheet: { flex: 1, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 26, paddingTop: 28, paddingBottom: 22, gap: 12 },
  compactContent: { paddingHorizontal: 18, paddingTop: 18, gap: 10 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, lineHeight: 13 },
  subtitle: { marginTop: -3, marginBottom: 5, color: '#737780', fontSize: 16, fontWeight: '600', lineHeight: 23 },
  registerSubtitle: { marginTop: 21 },
  roleSubtitle: { marginTop: 0, marginBottom: 0 },
});

const s = StyleSheet.create({
  loginScreen: { flex: 1, overflow: 'hidden', backgroundColor: '#0E250B' },
  loginTitle: { position: 'absolute', top: '18.5%', left: '1.6%', width: '100%', color: colors.white, textAlign: 'center', fontSize: 36, lineHeight: 43, fontWeight: '600' },
  loginEmailLabel: { position: 'absolute', top: '33.7%', left: '13.4%', color: colors.white, fontSize: 17, lineHeight: 22, fontWeight: '700' },
  loginEmailLabelShort: { top: '33.5%' },
  loginEmailInput: { position: 'absolute', top: '36.6%', left: '10.9%', width: '78%', height: '5.0%', minHeight: 40, paddingHorizontal: 13, borderRadius: 12, backgroundColor: colors.white, color: authBlack, fontSize: 18, fontWeight: '700' },
  loginPasswordLabel: { position: 'absolute', top: '45.7%', left: '12.5%', color: colors.white, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  loginPasswordLabelShort: { top: '45.1%' },
  loginPasswordInput: { position: 'absolute', top: '48.0%', left: '10.3%', width: '77.3%', height: '5.0%', minHeight: 40, paddingHorizontal: 13, borderRadius: 12, backgroundColor: colors.white, color: authBlack, fontSize: 18, fontWeight: '700' },
  loginForgot: { position: 'absolute', top: '55.1%', right: '11.5%', minHeight: 26, justifyContent: 'center' },
  loginForgotText: { color: colors.white, fontSize: 18, fontWeight: '500', textAlign: 'right' },
  loginError: { position: 'absolute', top: '56.4%', left: '10.9%', width: '78.2%', color: '#FFE4E4', fontSize: 12, lineHeight: 16, textAlign: 'center' },
  loginSubmit: { position: 'absolute', top: '58.9%', left: '10.9%', width: '78%', height: '4.3%', minHeight: 38, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 10 },
  loginSubmitText: { color: colors.white, fontSize: 25, lineHeight: 31, fontWeight: '600' },
  loginSignup: { position: 'absolute', top: '66.2%', left: '0%', width: '100%', alignItems: 'center', justifyContent: 'center', minHeight: 28 },
  loginSignupText: { color: colors.white, fontSize: 16.7, lineHeight: 20, fontWeight: '500', textAlign: 'center' },
  loginSignupLink: { fontWeight: '700' },
  loginDivider: { position: 'absolute', top: '72.3%', left: '5.3%', width: '91.6%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  loginDividerLine: { height: 2, flex: 1, backgroundColor: colors.white },
  loginDividerText: { color: colors.white, fontSize: 20, lineHeight: 30, fontWeight: '700' },
  loginGoogleButton: { position: 'absolute', top: '74.9%', left: '15.8%', width: '66.7%', height: '9.2%', minHeight: 0, alignItems: 'center', justifyContent: 'center' },
  t: { margin: 0, color: authBlack, fontSize: 32, fontWeight: '900', letterSpacing: -0.8, lineHeight: 38 },
  f: { width: '100%', minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, borderWidth: 1, borderColor: '#F2F3F5', borderRadius: 16, backgroundColor: '#F2F3F5' },
  fCompact: { minHeight: 60, paddingHorizontal: 13, gap: 9 },
  fFocused: { borderColor: authGreen, shadowColor: authBlack, shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  input: { flex: 1, minWidth: 0, height: 58, padding: 0, color: authBlack, fontSize: 16 },
  inputCompact: { height: 52, fontSize: 15 },
  authButton: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 16, backgroundColor: authBlack },
  authButtonCompact: { minHeight: 58 },
  authButtonLight: { backgroundColor: authGreen },
  authButtonText: { flexShrink: 1, color: authGreen, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  authButtonLightText: { color: authBlack },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, marginBottom: 10 },
  dividerCompact: { marginTop: 4, marginBottom: 4 },
  rule: { height: 1, flex: 1, backgroundColor: '#E2E3E6' },
  link: { minHeight: 36, paddingVertical: 7, textAlign: 'center', color: authBlack, fontSize: 15, fontWeight: '800' },
  error: { margin: 0, padding: 9, borderRadius: 9, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  strength: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: -4 },
  strengthBar: { height: 4, flex: 1, borderRadius: 8 },
  strengthText: { minWidth: 42, color: colors.muted, fontSize: 10 },
  progress: { flexDirection: 'row', gap: 5, marginTop: 11, marginBottom: -1 },
  progressCompact: { marginTop: 6, marginBottom: 0 },
  roleProgress: { marginTop: 6, marginBottom: 0 },
  progressBar: { height: 4, flex: 1, borderRadius: 8, backgroundColor: '#E2E3E6' },
  progressActive: { backgroundColor: authBlack },
  roleList: { gap: 11, marginTop: 3 },
  roleListCompact: { gap: 7, marginTop: 0 },
  role: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderWidth: 1, borderColor: '#E5E6E8', borderRadius: 16, backgroundColor: '#F8F8F9' },
  roleCompact: { minHeight: 64, gap: 9, padding: 10 },
  roleSelected: { borderColor: authBlack, backgroundColor: authBlack },
  roleIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#E9EAEC' },
  roleIconCompact: { width: 40, height: 40, borderRadius: 12 },
  roleIconSelected: { backgroundColor: authGreen },
  roleName: { color: authBlack, fontSize: 16, fontWeight: '800' },
  roleTextSelected: { color: colors.white },
  roleDescription: { color: '#737780', fontSize: 12, marginTop: 4 },
  roleDescriptionSelected: { color: '#CBD7CE' },
  buttonRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
  buttonRowCompact: { gap: 8, marginTop: 0 },
  welcome: { flexDirection: 'column', alignItems: 'center', gap: 11, padding: 17, textAlign: 'center' },
  welcomeCheck: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D6E5C7', borderRadius: 18, backgroundColor: '#EAF2E1' },
  welcomeText: { maxWidth: 300, color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 20 },
});
