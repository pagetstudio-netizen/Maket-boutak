import React, { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useCart } from '../cart';

export default function InviteScreen({ navigation }) {
  const { user, ensureReferralCode, updateReferralCode, showActionFeedback } = useCart();
  const [code, setCode] = useState(user?.inviteCode || '');
  const [codeError, setCodeError] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!user) {
      setCode('');
      return;
    }
    setCode(user.inviteCode || ensureReferralCode() || '');
  }, [user?.id, user?.inviteCode]);

  const appLink = Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.origin
    : 'teko://';
  const message = `Rejoins-moi sur Tekomarket, l’application togolaise qui rapproche clients, vendeurs et livreurs ! Découvre des produits près de chez toi, commande en quelques gestes ou crée ta boutique en ligne pour présenter tes articles à de nouveaux clients. Avec Tekomarket, le commerce local avance ensemble. Inscris-toi avec mon code de parrainage : ${code}. À très vite sur Tekomarket !\n\nAprès ton premier achat payé et la confirmation de réception, je recevrai 75 Teko coins.\n\nTélécharge ou ouvre TEKO : ${appLink}`;

  const saveCode = () => {
    const result = updateReferralCode(code);
    if (!result.ok) {
      setCodeError(result.error);
      return;
    }
    setCode(result.code);
    setCodeError('');
  };

  const shareInvitation = async () => {
    if (!user || !code || sharing) return;
    setSharing(true);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'Invitation TEKO', text: message });
      } else if (Platform.OS === 'web') {
        await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
      } else {
        await Share.share({ message });
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        showActionFeedback('Partage indisponible', 'Réessayez ou utilisez une autre application de partage.', 'alert-circle-outline', 'error');
      }
    } finally {
      setSharing(false);
    }
  };

  const openWallet = () => navigation.navigate('ReferralWallet');
  const dismiss = () => navigation.goBack();

  return (
    <View style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFillObject} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Fermer l’invitation" />
      <View style={s.card}>
        <View style={s.top}>
          <View style={s.iconWrap}><Ionicons name="people-outline" size={25} color={colors.green} /></View>
          <Pressable onPress={dismiss} style={s.close} accessibilityRole="button" accessibilityLabel="Fermer">
            <Ionicons name="close" size={22} color={colors.black} />
          </Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.body}>
          <Text style={s.title}>Inviter un ami</Text>
          <Text style={s.description}>
            Partagez TEKO avec vos proches. Après leur premier achat payé et la confirmation de réception, vous recevez 75 Teko coins.
          </Text>

          {user ? (
            <>
              <Text style={s.label}>Votre code promo personnel</Text>
              <View style={s.codeRow}>
                <TextInput
                  value={code}
                  onChangeText={(value) => { setCode(value.toUpperCase().replace(/\s+/g, '')); setCodeError(''); }}
                  maxLength={12}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={s.codeInput}
                  placeholder="Ex. AMINA2026"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Code promo personnel"
                />
                <Pressable onPress={saveCode} style={s.saveCode} accessibilityRole="button" accessibilityLabel="Enregistrer le code">
                  <Ionicons name="checkmark" size={20} color={colors.black} />
                </Pressable>
              </View>
              {!!codeError && <Text style={s.error}>{codeError}</Text>}
              <Text style={s.hint}>
                {code !== user.inviteCode ? 'Enregistrez votre nouveau code avant de le partager.' : '4 à 12 lettres ou chiffres. Sa disponibilité est vérifiée à l’enregistrement.'}
              </Text>
              <View style={s.rewardNote}>
                <Ionicons name="gift-outline" size={19} color={colors.forest} />
                <Text style={s.rewardText}>75 coins pour chaque ami après son premier achat payé et reçu.</Text>
              </View>
              <Pressable onPress={shareInvitation} disabled={sharing || !code || code !== user.inviteCode} style={[s.primary, (sharing || !code || code !== user.inviteCode) && s.disabled]} accessibilityRole="button">
                <Ionicons name="share-social-outline" size={19} color={colors.black} />
                <Text style={s.primaryText}>{sharing ? 'Ouverture du partage…' : 'Partager mon invitation'}</Text>
              </Pressable>
              <Pressable onPress={openWallet} style={s.secondary} accessibilityRole="button">
                <Ionicons name="wallet-outline" size={19} color={colors.forest} />
                <Text style={s.secondaryText}>Savoir plus sur mon wallet TEKO</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.forest} />
              </Pressable>
            </>
          ) : (
            <>
              <View style={s.rewardNote}>
                <Ionicons name="lock-closed-outline" size={19} color={colors.forest} />
                <Text style={s.rewardText}>Connectez-vous pour créer votre code personnel, inviter vos amis et suivre vos gains.</Text>
              </View>
              <Pressable onPress={() => navigation.navigate('Login')} style={s.primary} accessibilityRole="button">
                <Text style={s.primaryText}>Se connecter</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.black} />
              </Pressable>
              <Pressable onPress={openWallet} style={s.secondary} accessibilityRole="button">
                <Ionicons name="wallet-outline" size={19} color={colors.forest} />
                <Text style={s.secondaryText}>Savoir plus sur mon wallet TEKO</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.forest} />
              </Pressable>
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(8, 15, 12, 0.58)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 440, maxHeight: '88%', borderRadius: 24, backgroundColor: colors.white, overflow: 'hidden', borderWidth: 1, borderColor: '#E8ECE9', elevation: 18, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18 },
  iconWrap: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F9EF' },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F3F2' },
  body: { padding: 20, paddingTop: 10, gap: 12 },
  title: { color: colors.black, fontSize: 24, fontWeight: '900' },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  label: { color: colors.black, fontWeight: '800', marginTop: 3 },
  codeRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#D6DED9', backgroundColor: '#F8FAF8', paddingLeft: 13, paddingRight: 5 },
  codeInput: { flex: 1, color: colors.black, fontSize: 17, fontWeight: '800', letterSpacing: 1.2, paddingVertical: 11 },
  saveCode: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  error: { color: '#B42318', fontSize: 12, fontWeight: '600' },
  hint: { color: colors.muted, fontSize: 12, marginTop: -7 },
  rewardNote: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 14, padding: 12, backgroundColor: '#EFF9F2' },
  rewardText: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  primary: { minHeight: 52, borderRadius: 15, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 14, marginTop: 2 },
  primaryText: { color: colors.black, fontSize: 15, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  secondary: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: '#D9E8DE', backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13 },
  secondaryText: { flex: 1, color: colors.forest, fontWeight: '800', fontSize: 14 },
});
