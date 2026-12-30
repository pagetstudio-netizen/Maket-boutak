import React, { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Modal, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../cart';
import { colors } from '../theme';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { fcfa } from '../demo';
import { getReferralWalletSummary } from '../referrals.mjs';
import { buildReferralShareMessage } from '../referralShare.mjs';
import { estimateTekoCoinsXof, MAX_REFERRAL_CONVERSION_COINS } from '../loyaltyWheel.mjs';

function getPhoneInputValue(value) {
  if (typeof value === 'string') return value;
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

export default function ReferralWalletScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const {
    user,
    referralTransactions = [],
    convertReferralCoins,
    requestReferralWithdrawal,
    ensureReferralCode,
    showActionFeedback,
    platformControls,
    refreshPlatformControls,
    referralProgramConfig,
    refreshReferralProgramConfig,
  } = useCart();
  const referralControl = platformControls?.services?.referrals || { enabled: true, reason: '' };
  useEffect(() => {
    void refreshPlatformControls();
    void refreshReferralProgramConfig();
  }, [refreshPlatformControls, refreshReferralProgramConfig]);
  const [convertVisible, setConvertVisible] = useState(false);
  const [conversionCoinsInput, setConversionCoinsInput] = useState('');
  const [withdrawVisible, setWithdrawVisible] = useState(false);
  const [phone, setPhone] = useState(() => getPhoneInputValue(user?.phone));
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const summary = useMemo(
    () => getReferralWalletSummary(referralTransactions, user?.id),
    [referralTransactions, user?.id],
  );
  const canConvert = summary.coins >= referralProgramConfig.conversionCoins;
  const hasAvailableBalance = summary.commissionXof > 0;
  const requestedConversionCoins = Number(conversionCoinsInput);
  const conversionMaxCoins = Math.min(summary.coins, MAX_REFERRAL_CONVERSION_COINS);
  const conversionEstimatedXof = estimateTekoCoinsXof(
    requestedConversionCoins,
    referralProgramConfig.conversionCoins,
    referralProgramConfig.conversionXof,
  );
  const conversionAmountValid = conversionCoinsInput !== ''
    && Number.isSafeInteger(requestedConversionCoins)
    && requestedConversionCoins >= referralProgramConfig.conversionCoins
    && requestedConversionCoins <= conversionMaxCoins;
  const homeRoute = user?.role === 'Vendeur' ? 'Vendeur' : 'Client';

  const openConversion = () => {
    setError('');
    setConversionCoinsInput('');
    setConvertVisible(true);
  };

  const confirmConversion = async () => {
    if (!conversionAmountValid) {
      setError(`Saisis un montant entre ${referralProgramConfig.conversionCoins} et ${conversionMaxCoins} coins.`);
      return;
    }
    const result = await convertReferralCoins(requestedConversionCoins);
    if (!result.ok) {
      setError(result.error || 'La conversion n’a pas pu être effectuée.');
      return;
    }
    setError('');
    setConversionCoinsInput('');
    setConvertVisible(false);
  };

  const openWithdrawal = () => {
    if (!hasAvailableBalance) return;
    setPhone(getPhoneInputValue(user?.phone));
    setError('');
    setWithdrawVisible(true);
  };

  const submitWithdrawal = async () => {
    const result = await requestReferralWithdrawal({ amount: summary.commissionXof, phone });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setWithdrawVisible(false);
    setError('');
    setPhone(getPhoneInputValue(user?.phone));
  };

  const shareInvitation = async () => {
    if (!referralControl.enabled) {
      showActionFeedback('Parrainage suspendu', referralControl.reason || 'Le parrainage est temporairement indisponible.', 'alert-circle-outline', 'warning');
      return;
    }
    if (sharing) return;
    const code = user?.inviteCode || await ensureReferralCode();
    if (!code) {
      showActionFeedback(
        'Code indisponible',
        'Impossible de préparer votre code de parrainage.',
        'ticket-outline',
        'error',
      );
      return;
    }
    setSharing(true);
    try {
      const message = buildReferralShareMessage(code);
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'Invitation TEKO', text: message });
      } else if (Platform.OS === 'web') {
        await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
      } else {
        await Share.share({ message });
      }
    } catch (shareError) {
      if (shareError?.name !== 'AbortError') {
        showActionFeedback(
          'Partage indisponible',
          'Réessayez ou utilisez une autre application de partage.',
          'alert-circle-outline',
          'error',
        );
      }
    } finally {
      setSharing(false);
    }
  };

  if (!user) {
    return (
      <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
        <TopBar onBack={() => goBackOrNavigate(navigation, homeRoute)} />
        <View style={s.authEmpty}>
          <Ionicons name="lock-closed-outline" size={34} color={colors.forest} />
          <Text style={s.title}>Connectez-vous à votre wallet TEKO</Text>
          <Text style={s.muted}>Connectez-vous pour accéder à votre code et à votre solde de parrainage.</Text>
          <Pressable onPress={() => navigation.navigate('Login')} style={s.authButton}>
            <Text style={s.authButtonText}>Se connecter</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <TopBar onBack={() => goBackOrNavigate(navigation, homeRoute)} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.headingRow}>
          <View>
            <Text style={s.eyebrow}>PARRAINAGE</Text>
            <Text style={s.title}>Wallet TEKO</Text>
          </View>
          <View style={s.coinMark}>
            <Ionicons name="gift-outline" size={23} color={colors.forest} />
          </View>
        </View>
        {!referralControl.enabled && <View style={s.serviceNotice} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={18} color="#9A5B00" />
          <Text style={s.serviceNoticeText}>{referralControl.reason || 'Le service de parrainage est temporairement suspendu.'}</Text>
        </View>}

        <View style={s.balanceCard}>
          <Text style={s.balanceLabel}>Commission disponible</Text>
          <Text style={s.balance}>{fcfa(summary.commissionXof)}</Text>
          <View style={s.cardDivider} />
          <View style={s.coinLine}>
            <View>
              <Text style={s.coinLabel}>Teko coins</Text>
              <Text style={s.coinBalance}>{summary.coins} coins</Text>
            </View>
            <View style={s.countPill}>
              <Ionicons name="people-outline" size={14} color={colors.forest} />
              <Text style={s.countText}>{summary.invitedCount} ami{summary.invitedCount === 1 ? '' : 's'}</Text>
            </View>
          </View>
        </View>

        <View style={s.actionsRow}>
          <Pressable
            onPress={shareInvitation}
            disabled={sharing || !referralControl.enabled}
            style={[s.actionButton, s.shareButton, (sharing || !referralControl.enabled) && s.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Partager mon code de parrainage"
          >
            <Ionicons name="share-social-outline" size={20} color={colors.white} />
            <Text style={s.actionButtonText}>{sharing ? 'Partage…' : 'Partager'}</Text>
          </Pressable>
          <Pressable
            onPress={hasAvailableBalance ? openWithdrawal : openConversion}
            disabled={!referralControl.enabled}
            style={[s.actionButton, s.withdrawAction, !referralControl.enabled && s.disabled]}
            accessibilityRole="button"
            accessibilityLabel={hasAvailableBalance ? 'Retrait maintenant' : 'Retrait'}
          >
            <Image
              source={require('../../attached_assets/image_1796990289884.png')}
              style={s.withdrawIcon}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Text style={s.actionButtonText} numberOfLines={1} adjustsFontSizeToFit>
              {hasAvailableBalance ? 'Retrait maintenant' : 'Retrait'}
            </Text>
          </Pressable>
        </View>

        {user.role === 'Client' && (
          <Pressable
            onPress={() => navigation.navigate('LoyaltyWheel')}
            style={s.loyaltyBanner}
            accessibilityRole="button"
            accessibilityLabel="Ouvrir la roue Fidélité TEKO"
          >
            <View style={s.loyaltyBannerIcon}>
              <Ionicons name="sparkles-outline" size={20} color={colors.forest} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.loyaltyBannerTitle}>Roue Fidélité TEKO</Text>
              <Text style={s.loyaltyBannerSubtitle}>Tournez la roue après chaque achat confirmé pour gagner plus de Teko coins.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.forest} />
          </Pressable>
        )}

        <View style={s.stepsCard}>
          <Text style={s.stepsTitle}>Comment ça marche ?</Text>
          {[
            'Partage ton code de parrainage à ton entourage.',
            'Tes amis s’inscrivent avec ton code et passent leur première commande.',
            `Après un achat payé et une réception confirmée, tu gagnes ${referralProgramConfig.rewardCoins} Teko coins.`,
            `Convertis au moins ${referralProgramConfig.conversionCoins} coins. Le montant en FCFA suit le taux affiché, puis tu peux demander un retrait.`,
          ].map((step, index) => (
            <View style={s.stepRow} key={step}>
              <View style={s.stepNumber}>
                <Text style={s.stepNumberText}>{String(index + 1).padStart(2, '0')}</Text>
              </View>
              <Text style={s.stepText}>{step}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <Modal visible={convertVisible} transparent animationType="slide" onRequestClose={() => setConvertVisible(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
          <View style={s.modalOverlay}>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => setConvertVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Fermer la conversion"
            />
            <View style={[s.sheet, { paddingBottom: 0 }]}>
              <ScrollView
                style={s.sheetScroll}
                contentContainerStyle={[s.sheetContent, { paddingBottom: Math.max(14, insets.bottom + 12) }]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={s.handle} />
                <View style={s.sheetHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.sheetTitle}>Convertir maintenant</Text>
                    <Text style={s.mutedSmall}>Ton solde : {summary.coins} Teko coins</Text>
                  </View>
                  <Pressable
                    onPress={() => setConvertVisible(false)}
                    style={s.closeButton}
                    accessibilityRole="button"
                    accessibilityLabel="Fermer"
                  >
                    <Ionicons name="close" size={21} color={colors.black} />
                  </Pressable>
                </View>
                <Text style={s.fieldLabel}>Nombre de coins à convertir</Text>
                <TextInput
                  value={conversionCoinsInput}
                  onChangeText={(value) => {
                    setConversionCoinsInput(value.replace(/\D/g, '').slice(0, 7));
                    setError('');
                  }}
                  keyboardType="number-pad"
                  maxLength={7}
                  placeholder={`Minimum ${referralProgramConfig.conversionCoins}`}
                  placeholderTextColor="#52635B"
                  style={s.input}
                  accessibilityLabel="Nombre de Teko coins à convertir"
                  testID="referral-conversion-coins-input"
                />
                <Text style={s.helperText}>
                  {!canConvert
                    ? `Il te manque ${referralProgramConfig.conversionCoins - summary.coins} Teko coins pour convertir.`
                    : conversionCoinsInput === ''
                      ? `Choisis un montant entre ${referralProgramConfig.conversionCoins} et ${conversionMaxCoins} coins.`
                      : requestedConversionCoins < referralProgramConfig.conversionCoins
                        ? `Le minimum est ${referralProgramConfig.conversionCoins} coins.`
                        : requestedConversionCoins > conversionMaxCoins
                          ? `Tu peux convertir au maximum ${conversionMaxCoins} coins avec ton solde.`
                          : `Taux : ${referralProgramConfig.conversionCoins} coins = ${fcfa(referralProgramConfig.conversionXof)}. Le FCFA est arrondi à l’entier inférieur.`}
                </Text>
                <View style={s.conversionCard}>
                  <View style={s.conversionColumn}>
                    <Text style={s.conversionLabel}>Tu convertis</Text>
                    <Text style={s.conversionValue}>
                      {conversionCoinsInput ? `${requestedConversionCoins.toLocaleString('fr-FR')} coins` : '— coins'}
                    </Text>
                  </View>
                  <Ionicons name="arrow-forward" size={22} color={colors.forest} />
                  <View style={s.conversionColumn}>
                    <Text style={s.conversionLabel}>Tu reçois</Text>
                    <Text style={s.conversionValue}>
                      {conversionCoinsInput ? fcfa(conversionEstimatedXof) : '— FCFA'}
                    </Text>
                  </View>
                </View>
                {!referralControl.enabled && <Text style={s.error}>{referralControl.reason || 'Le service de parrainage est temporairement suspendu.'}</Text>}
                {!!error && <Text style={s.error}>{error}</Text>}
                <Pressable
                  onPress={confirmConversion}
                  disabled={!conversionAmountValid || !referralControl.enabled}
                  style={[s.modalPrimary, (!conversionAmountValid || !referralControl.enabled) && s.disabledModalPrimary]}
                  accessibilityRole="button"
                >
                  <Text style={[s.modalPrimaryText, (!conversionAmountValid || !referralControl.enabled) && s.disabledModalPrimaryText]}>Convertir</Text>
                </Pressable>
                <Pressable onPress={() => setConvertVisible(false)} style={s.modalSecondary} accessibilityRole="button">
                  <Text style={s.modalSecondaryText}>Annuler</Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={withdrawVisible} transparent animationType="slide" onRequestClose={() => setWithdrawVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setWithdrawVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer la demande de retrait"
          />
          <View style={[s.sheet, { paddingBottom: 0 }]}>
            <ScrollView
              style={s.sheetScroll}
              contentContainerStyle={[s.sheetContent, { paddingBottom: Math.max(14, insets.bottom + 12) }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={s.handle} />
              <View style={s.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={s.sheetTitle}>Retrait maintenant</Text>
                  <Text style={s.mutedSmall}>Montant à retirer : {fcfa(summary.commissionXof)}</Text>
                </View>
                <Pressable
                  onPress={() => setWithdrawVisible(false)}
                  style={s.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer"
                >
                  <Ionicons name="close" size={21} color={colors.black} />
                </Pressable>
              </View>
              <Text style={s.fieldLabel}>Numéro mobile money</Text>
              <TextInput
                value={getPhoneInputValue(phone)}
                onChangeText={(value) => { setPhone(value); setError(''); }}
                keyboardType="phone-pad"
                placeholder="Numéro de téléphone"
                placeholderTextColor="#52635B"
                style={s.input}
                accessibilityLabel="Numéro mobile money"
              />
              {!referralControl.enabled && <Text style={s.error}>{referralControl.reason || 'Le service de parrainage est temporairement suspendu.'}</Text>}
              {!!error && <Text style={s.error}>{error}</Text>}
              <Pressable onPress={submitWithdrawal} disabled={!referralControl.enabled} style={[s.modalPrimary, !referralControl.enabled && s.disabledModalPrimary]} accessibilityRole="button">
                <Text style={[s.modalPrimaryText, !referralControl.enabled && s.disabledModalPrimaryText]}>Demander le retrait</Text>
              </Pressable>
              <Pressable onPress={() => setWithdrawVisible(false)} style={s.modalSecondary} accessibilityRole="button">
                <Text style={s.modalSecondaryText}>Annuler</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function TopBar({ onBack }) {
  return (
    <View style={s.topBar}>
      <BackButton onPress={onBack} style={s.backButton} color={colors.black} />
      <Text style={s.topTitle}>Wallet TEKO</Text>
      <View style={s.backButton} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 68, paddingTop: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  backButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: colors.black, fontSize: 16, fontWeight: '800' },
  content: { padding: 17, gap: 17, paddingBottom: 36 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: colors.black, fontSize: 23, fontWeight: '900', marginTop: 3 },
  coinMark: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  serviceNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: '#FFF5DF' },
  serviceNoticeText: { flex: 1, color: '#775915', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  balanceCard: { borderRadius: 21, backgroundColor: colors.forest, padding: 20, gap: 6 },
  balanceLabel: { color: '#D9E5DF', fontSize: 13, fontWeight: '700' },
  balance: { color: colors.white, fontSize: 32, fontWeight: '900', marginTop: 2 },
  cardDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.22)', marginVertical: 8 },
  coinLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  coinLabel: { color: '#D9E5DF', fontSize: 12 },
  coinBalance: { color: colors.green, fontSize: 18, fontWeight: '900', marginTop: 2 },
  countPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.white, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7 },
  countText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  actionButton: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, paddingHorizontal: 10 },
  shareButton: { backgroundColor: colors.forest },
  withdrawAction: { backgroundColor: colors.forest },
  withdrawIcon: { width: 27, height: 27 },
  actionButtonText: { color: colors.white, fontSize: 15, fontWeight: '900' },
  loyaltyBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.line },
  loyaltyBannerIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  loyaltyBannerTitle: { color: colors.black, fontSize: 14, fontWeight: '800' },
  loyaltyBannerSubtitle: { color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  stepsCard: { backgroundColor: colors.green, borderRadius: 22, padding: 19, gap: 15 },
  stepsTitle: { color: colors.black, fontSize: 19, fontWeight: '900', marginBottom: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stepNumber: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: colors.green, fontSize: 12, fontWeight: '900' },
  stepText: { flex: 1, color: colors.black, fontSize: 14, lineHeight: 20, fontWeight: '700', paddingTop: 5 },
  mutedSmall: { color: '#43564D', fontSize: 13, lineHeight: 19, fontWeight: '500', marginTop: 3 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  authEmpty: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 12 },
  authButton: { minHeight: 48, alignSelf: 'stretch', borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  authButtonText: { color: colors.black, fontSize: 14, fontWeight: '900' },
  disabled: { opacity: 0.45 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 16, 13, 0.56)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', backgroundColor: colors.white, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 10, overflow: 'hidden' },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { gap: 10, paddingTop: 5 },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#D7DDD9', alignSelf: 'center', marginBottom: 4 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4 },
  sheetTitle: { color: colors.black, fontSize: 20, lineHeight: 27, fontWeight: '900', flex: 1, flexShrink: 1, includeFontPadding: false },
  closeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  conversionCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.softGreen },
  conversionColumn: { flex: 1, gap: 4 },
  conversionLabel: { color: '#43564D', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  conversionValue: { color: colors.forest, fontSize: 17, lineHeight: 22, fontWeight: '900' },
  helperText: { color: '#43564D', fontSize: 13, lineHeight: 20, fontWeight: '500' },
  fieldLabel: { color: colors.black, fontSize: 13, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#DDE4DF', backgroundColor: '#FAFBFA', paddingHorizontal: 13, color: colors.black, fontSize: 15 },
  error: { color: '#A61B14', fontSize: 13, lineHeight: 19, fontWeight: '800' },
  modalPrimary: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.forest },
  disabledModalPrimary: { backgroundColor: '#B1BBB6' },
  modalPrimaryText: { color: colors.white, fontSize: 15, lineHeight: 20, fontWeight: '900' },
  disabledModalPrimaryText: { color: colors.forest },
  modalSecondary: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.softGreen },
  modalSecondaryText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
});
