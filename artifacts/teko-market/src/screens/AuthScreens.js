import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Dimensions,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme';
import { useCart } from '../cart';
import { BackButton } from '../components/BackButton';
import { CountryFlag, WestAfricaCountryPickerModal } from '../components/WestAfricaCountryPicker';
import { goBackOrNavigate } from '../navigation.mjs';
import { DEFAULT_PHONE_COUNTRY, formatRegistrationPhone } from '../phoneCountry.mjs';

const authBlack = '#000000';
const authGreen = '#13E875';
const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

const authWindowHeight = Dimensions.get('window').height;
const useCompactAuth = () => authWindowHeight < 780;

// Authentification locale : aucun SMS n'est envoyé et rien n'est stocké en ligne.
const Field = ({ icon, iconSize = 19, secureTextEntry, containerStyle, inputStyle, onFocus, onBlur, ...props }) => {
  const [hide, setHide] = useState(!!secureTextEntry);
  const [focused, setFocused] = useState(false);
  const compact = useCompactAuth();
  return (
    <View style={[s.f, compact && s.fCompact, focused && s.fFocused, containerStyle]}>
      <Ionicons name={icon} size={iconSize} color={colors.muted} />
      <TextInput
        {...props}
        style={[s.input, compact && s.inputCompact, inputStyle]}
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

const home = (nav, role, returnTo) => {
  const route = { name: role };
  if (role === 'Client' && ['Commandes', 'Profil'].includes(returnTo)) {
    route.params = { screen: returnTo };
  }
  nav.reset({ index: 0, routes: [route] });
};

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

function GoogleButton({ imageMode = false, style }) {
  const { showActionModal } = useCart();
  const compact = useCompactAuth();
  return (
    <Pressable
      style={[imageMode ? g.imageButton : g.btn, !imageMode && compact && g.btnCompact, style]}
      onPress={() => showActionModal(
        'Connexion Google indisponible',
        'La connexion Google ne sera activée qu’après la configuration d’un fournisseur d’identité.',
        'logo-google',
        'warning',
      )}
      accessibilityRole="button"
      accessibilityLabel="Connexion Google indisponible"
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
  testRole: { color: colors.forest, fontSize: 10, fontWeight: '800', marginTop: 3 },
  cancel: { minHeight: 42, textAlign: 'center', textAlignVertical: 'center', color: colors.black, fontWeight: '700', fontSize: 12 },
});

export function LoginScreen({ navigation, route }) {
  const { login, showActionFeedback } = useCart();
  const { width } = useWindowDimensions();
  const height = Math.max(Dimensions.get('screen').height, authWindowHeight);
  const scale = Math.min(width / 512, height / 1024);
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const submit = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      showActionFeedback('Adresse e-mail invalide', 'Saisissez une adresse e-mail valide.', 'alert-circle-outline', 'warning');
      return;
    }
    try {
      const user = await login(normalizedEmail, pass);
      if (user) home(navigation, user.role, route?.params?.returnTo);
    } catch {}
  };
  return (
    <ScrollView
      style={s.loginViewport}
      contentContainerStyle={{ minHeight: height }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
    <View style={[s.loginScreen, { height }]}>
      <StatusBar hidden />
      <View style={s.loginHeader} />
      <View style={[s.loginSheet, { borderTopLeftRadius: 36 * scale, borderTopRightRadius: 36 * scale }]} />

      <BackButton
        onPress={() => goBackOrNavigate(navigation, 'Client')}
        color={colors.white}
        size={23 * scale}
        inset={false}
        style={{
          position: 'absolute',
          zIndex: 5,
          left: width * 0.047,
          top: height * 0.088,
          width: 56 * scale,
          height: 56 * scale,
          borderRadius: 28 * scale,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#18252B',
          borderWidth: 1,
          borderColor: '#303C42',
        }}
      />
      <Image
        source={require('../../assets/teko-auth-logo.png')}
        style={[
          s.loginLogo,
          {
            top: height * 0.062,
            width: width * 0.42,
            height: width * 0.42 * 788 / 1400,
          },
        ]}
        resizeMode="contain"
        accessibilityLabel="Logo TEKO"
      />
      <Text style={[s.loginTagline, { top: height * 0.186, fontSize: 18 * scale, lineHeight: 22 * scale }]}>
        La marketplace du Togo
      </Text>

      <Text style={[s.loginTitle, { top: height * 0.257, left: width * 0.047, fontSize: 46 * scale, lineHeight: 54 * scale }]}>
        Connexion
      </Text>

      <Field
        icon="mail-outline"
        iconSize={22 * scale}
        placeholder="Adresse e-mail"
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
        returnKeyType="next"
        containerStyle={[
          s.loginField,
          { top: height * 0.343, left: width * 0.047, width: width * 0.906, height: height * 0.078, borderRadius: 22 * scale, paddingHorizontal: 20 * scale },
        ]}
        inputStyle={{ height: '100%', fontSize: 22 * scale }}
      />

      <Field
        icon="lock-closed-outline"
        iconSize={22 * scale}
        placeholder="Mot de passe"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        value={pass}
        onChangeText={setPass}
        returnKeyType="done"
        onSubmitEditing={submit}
        containerStyle={[
          s.loginField,
          { top: height * 0.434, left: width * 0.047, width: width * 0.906, height: height * 0.078, borderRadius: 22 * scale, paddingHorizontal: 20 * scale },
        ]}
        inputStyle={{ height: '100%', fontSize: 22 * scale }}
      />

      <Pressable
        style={[
          s.loginSubmit,
          { top: height * 0.529, left: width * 0.047, width: width * 0.906, height: height * 0.074, borderRadius: 20 * scale },
        ]}
        onPress={submit}
        accessibilityRole="button"
      >
        <Text style={s.loginSubmitText}>Se connecter</Text>
      </Pressable>

      <View
        style={[s.loginDivider, { top: height * 0.632, left: width * 0.047, width: width * 0.906 }]}
      >
        <View style={s.loginDividerLine} />
        <Text style={s.loginDividerText}>ou</Text>
        <View style={s.loginDividerLine} />
      </View>

      <GoogleButton
        navigation={navigation}
        style={[
          s.loginGoogleButton,
          { top: height * 0.67, left: width * 0.047, width: width * 0.906, height: height * 0.071, borderRadius: 20 * scale },
        ]}
      />

      <Pressable
        style={[s.loginForgotLink, { top: height * 0.756 }]}
        onPress={() => navigation.navigate('Forgot')}
        accessibilityRole="button"
      >
        <Text style={[s.loginForgotText, { fontSize: 23 * scale, lineHeight: 28 * scale }]}>
          Mot de passe oublié ?
        </Text>
      </Pressable>

      <Pressable
        style={[s.loginSignup, { top: height * 0.819 }]}
        onPress={() => navigation.navigate('Role')}
        accessibilityRole="button"
        accessibilityLabel="Pas de compte ? S’inscrire"
      >
        <Text style={[s.loginSignupText, { fontSize: 23 * scale, lineHeight: 28 * scale }]}>
          Pas de compte ? <Text style={s.loginSignupLink}>S’inscrire</Text>
        </Text>
      </Pressable>
    </View>
    </ScrollView>
  );
}

const stepT = [
  ['Vos informations', 'Pour créer votre profil.'],
  ['Sécurisez votre compte', 'Choisissez un mot de passe.'],
  ['Bienvenue sur TEKO !', 'Votre compte est prêt.'],
];

export function RegisterScreen({ navigation, route }) {
  const { register, checkReferralCode, showActionFeedback } = useCart();
  const compact = useCompactAuth();
  const selectedRole = route?.params?.role;
  const role = selectedRole === 'Client' || selectedRole === 'Vendeur' ? selectedRole : null;
  const hasChosenRole = Boolean(role && route?.params?.roleSelected === true);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCountry, setPhoneCountry] = useState(DEFAULT_PHONE_COUNTRY);
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  useEffect(() => {
    if (hasChosenRole) return;
    const params = route?.params?.returnTo ? { returnTo: route.params.returnTo } : {};
    navigation.replace('Role', params);
  }, [hasChosenRole, navigation, route?.params?.returnTo]);

  if (!hasChosenRole) return null;

  const next = async () => {
    if (step === 0 && !name.trim()) {
      showActionFeedback('Nom requis', 'Saisissez votre nom complet pour continuer.', 'alert-circle-outline', 'warning');
      return;
    }
    if (step === 0 && !isValidEmail(email)) {
      showActionFeedback('Adresse e-mail invalide', 'Saisissez une adresse e-mail valide.', 'alert-circle-outline', 'warning');
      return;
    }
    const internationalPhone = formatRegistrationPhone(phoneCountry, phone);
    if (step === 0 && !internationalPhone) {
      showActionFeedback('Téléphone invalide', 'Saisissez au moins 7 chiffres pour le pays choisi.', 'alert-circle-outline', 'warning');
      return;
    }
    if (step === 1) {
      if (pass.length < 8) {
        showActionFeedback('Mot de passe trop court', 'Choisissez un mot de passe d’au moins 8 caractères.', 'alert-circle-outline', 'warning');
        return;
      }
      if (pass !== pass2) {
        showActionFeedback('Mots de passe différents', 'Les deux mots de passe ne correspondent pas.', 'alert-circle-outline', 'warning');
        return;
      }
      const referral = checkReferralCode(referralCode);
      if (!referral.ok) {
        showActionFeedback('Code de parrainage invalide', referral.error, 'alert-circle-outline', 'warning');
        return;
      }
      try {
        await register({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: internationalPhone,
          pass,
          role,
          referralCode: referralCode.trim(),
        });
      } catch { return; }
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
      subtitleStyle={h.registerSubtitle}
    >
      <View
        style={[s.progress, compact && s.progressCompact]}
        accessibilityLabel={`Étape ${step + 1} sur 3`}
      >
        {[0, 1, 2].map((index) => <View key={index} style={[s.progressBar, index <= step && s.progressActive]} />)}
      </View>
      {step === 0 && (
        <>
          <Field
            icon="person-outline"
            placeholder="Nom complet"
            autoCapitalize="words"
            textContentType="name"
            autoComplete="name"
            value={name}
            onChangeText={setName}
          />
          <Field
            icon="mail-outline"
            placeholder="Adresse e-mail"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <View style={[s.f, compact && s.fCompact, phoneFocused && s.fFocused, s.phoneField]}>
            <Ionicons name="call-outline" size={19} color={colors.muted} />
            <Pressable
              onPress={() => setCountryPickerVisible(true)}
              style={s.phoneCountryButton}
              accessibilityRole="button"
              accessibilityLabel={`Choisir le pays. ${phoneCountry.name}, indicatif ${phoneCountry.dialCode}`}
              testID="phone-country-selector"
            >
              <CountryFlag iso2={phoneCountry.iso2} size={27} />
              <Text style={s.phoneDialCode}>{phoneCountry.dialCode}</Text>
              <Ionicons name="chevron-down" size={15} color={colors.muted} />
            </Pressable>
            <View style={s.phoneFieldDivider} />
            <TextInput
              style={[s.input, compact && s.inputCompact, s.phoneInput]}
              placeholder="Numéro local"
              placeholderTextColor={colors.muted}
              selectionColor={authGreen}
              cursorColor={authGreen}
              underlineColorAndroid="transparent"
              textAlignVertical="center"
              showSoftInputOnFocus
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="phone-pad"
              autoComplete="tel-national"
              textContentType="telephoneNumber"
              maxLength={15 - phoneCountry.dialCode.replace(/\D/g, '').length}
              value={phone}
              onChangeText={(value) => setPhone(value.replace(/\D/g, ''))}
              onFocus={() => setPhoneFocused(true)}
              onBlur={() => setPhoneFocused(false)}
              accessibilityLabel="Numéro local sans indicatif"
              testID="registration-phone"
            />
          </View>
          <WestAfricaCountryPickerModal
            visible={countryPickerVisible}
            selectedCountry={phoneCountry}
            onSelect={(country) => {
              if (country.iso2 !== phoneCountry.iso2) setPhone('');
              setPhoneCountry(country);
              setCountryPickerVisible(false);
            }}
            onClose={() => setCountryPickerVisible(false)}
          />
          <View style={s.securityNotice}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.forest} />
            <Text style={s.securityNoticeText}>
              Pour protéger votre compte, TEKO enregistre des informations techniques sur l’appareil et la connexion. Ce contrôle n’utilise ni IMEI ni GPS. Les journaux détaillés sont conservés 90 jours.
            </Text>
          </View>
          <Pressable onPress={() => navigation.navigate('LegalInfo', { type: 'privacy' })} accessibilityRole="link">
            <Text style={s.securityPolicyLink}>Lire la politique de confidentialité</Text>
          </Pressable>
        </>
      )}
      {step === 1 && (
        <>
          <Field
            icon="lock-closed-outline"
            placeholder="Mot de passe"
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={pass}
            onChangeText={setPass}
          />
          <Strength pass={pass} />
          <Field
            icon="lock-closed-outline"
            placeholder="Confirmer le mot de passe"
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={pass2}
            onChangeText={setPass2}
          />
          <Field
            icon="ticket-outline"
            placeholder="Code de parrainage (facultatif)"
            autoCapitalize="characters"
            maxLength={12}
            value={referralCode}
            onChangeText={setReferralCode}
          />
        </>
      )}
      {step === 2 && (
        <View style={s.welcome}>
          <View style={s.welcomeCheck}><Ionicons name="checkmark" size={25} color={colors.forest} /></View>
          <Text style={s.welcomeText}>Découvrez les produits des vendeurs togolais.</Text>
        </View>
      )}
      {step < 2 ? (
        <View style={[s.buttonRow, compact && s.buttonRowCompact]}>
          {step > 0 && <AuthButton light t="Retour" onPress={() => setStep(step - 1)} style={{ flex: 1 }} />}
          <AuthButton t={step === 1 ? 'Créer mon compte' : 'Continuer'} onPress={next} style={{ flex: 1 }} />
        </View>
      ) : (
        <AuthButton
          t="Accéder à TEKO"
          icon="arrow-forward"
          onPress={() => home(navigation, role, route?.params?.returnTo)}
        />
      )}
      {step === 0 && <><Divider /><GoogleButton navigation={navigation} role={role} /></>}
    </Wrap>
  );
}

export function ForgotScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const submit = () => {
    if (!isValidEmail(email)) return setMsg('Saisissez une adresse e-mail valide.');
    setMsg('La récupération par e-mail n’est pas encore configurée. Aucun mot de passe n’a été modifié.');
  };
  return (
    <Wrap
      title="Mot de passe oublié"
      sub="La récupération par e-mail n’est pas encore activée pour TEKO."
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
      {!!msg && <Text style={s.error} accessibilityRole="alert">{msg}</Text>}
      <AuthButton t="Vérifier la disponibilité" onPress={submit} />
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
});

const s = StyleSheet.create({
  loginViewport: { flex: 1, backgroundColor: authBlack },
  loginScreen: { flex: 1, overflow: 'hidden', backgroundColor: authBlack },
  loginHeader: { position: 'absolute', top: 0, left: 0, right: 0, height: '23.2%', backgroundColor: authBlack },
  loginSheet: { position: 'absolute', top: '23.2%', left: 0, right: 0, bottom: 0, backgroundColor: colors.white },
  loginLogo: { position: 'absolute', left: '30%', resizeMode: 'contain' },
  loginTagline: { position: 'absolute', left: 0, width: '100%', color: colors.white, textAlign: 'center', fontWeight: '600' },
  loginTitle: { position: 'absolute', color: authBlack, fontWeight: '800' },
  loginField: { position: 'absolute', minHeight: 0, borderWidth: 0, borderColor: '#F2F3F5', backgroundColor: '#F2F3F5' },
  loginForgotLink: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', minHeight: 30 },
  loginForgotText: { color: authBlack, fontWeight: '700', textAlign: 'center' },
  loginSubmit: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: authBlack },
  loginSubmitText: { color: authGreen, fontSize: 25, lineHeight: 31, fontWeight: '700' },
  loginSignup: { position: 'absolute', left: 0, width: '100%', alignItems: 'center', justifyContent: 'center', minHeight: 32 },
  loginSignupText: { color: authBlack, fontWeight: '700', textAlign: 'center' },
  loginSignupLink: { fontWeight: '700' },
  loginDivider: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 10 },
  loginDividerLine: { height: 1, flex: 1, backgroundColor: '#D9DEDC' },
  loginDividerText: { color: '#7A817F', fontSize: 20, lineHeight: 30, fontWeight: '700' },
  loginGoogleButton: { position: 'absolute', minHeight: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  t: { margin: 0, color: authBlack, fontSize: 32, fontWeight: '900', letterSpacing: -0.8, lineHeight: 38 },
  f: { width: '100%', minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, borderWidth: 1, borderColor: '#F2F3F5', borderRadius: 16, backgroundColor: '#F2F3F5' },
  fCompact: { minHeight: 60, paddingHorizontal: 13, gap: 9 },
  fFocused: { borderColor: authGreen, shadowColor: authBlack, shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  input: { flex: 1, minWidth: 0, height: 58, padding: 0, color: authBlack, fontSize: 16 },
  inputCompact: { height: 52, fontSize: 15 },
  phoneField: { gap: 9 },
  phoneCountryButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  phoneDialCode: { color: authBlack, fontSize: 14, fontWeight: '800' },
  phoneFieldDivider: { width: 1, height: 26, backgroundColor: '#D7DCDA' },
  phoneInput: { fontVariant: ['tabular-nums'] },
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
  progressBar: { height: 4, flex: 1, borderRadius: 8, backgroundColor: '#E2E3E6' },
  progressActive: { backgroundColor: authBlack },
  securityNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 11, borderRadius: 12, backgroundColor: '#F0F6F0' },
  securityNoticeText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  securityPolicyLink: { alignSelf: 'flex-start', color: colors.forest, fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' },
  buttonRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
  buttonRowCompact: { gap: 8, marginTop: 0 },
  welcome: { flexDirection: 'column', alignItems: 'center', gap: 11, padding: 17, textAlign: 'center' },
  welcomeCheck: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D6E5C7', borderRadius: 18, backgroundColor: '#EAF2E1' },
  welcomeText: { maxWidth: 300, color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 20 },
});
