import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Polygon, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { colors } from '../theme';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { fcfa } from '../demo';
import { getReferralWalletSummary } from '../referrals.mjs';
import {
  computeTargetWheelRotation,
  DEFAULT_LOYALTY_WHEEL_SEGMENTS,
  estimateTekoCoinsXof,
  MAX_REFERRAL_CONVERSION_COINS,
} from '../loyaltyWheel.mjs';

const WHEEL_SIZE = 248;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 112;
const tekoMarketLogo = require('../../assets/teko-logo.png');

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSegmentPath(index, count) {
  const slice = 360 / count;
  // Center segment 0 at -90 deg (12 o'clock)
  const startAngle = -90 - slice / 2 + index * slice;
  const endAngle = startAngle + slice;
  const start = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS, startAngle);
  const end = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS, endAngle);
  const largeArc = slice > 180 ? 1 : 0;
  return `M ${WHEEL_CENTER} ${WHEEL_CENTER} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

function formatOrderLabel(reference) {
  const clean = String(reference || '').trim();
  if (!clean) return 'Commande TEKO';
  return clean.startsWith('#') ? `Commande ${clean}` : `Commande #${clean}`;
}

export default function LoyaltyWheelScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const {
    user,
    referralTransactions = [],
    convertReferralCoins,
    requestReferralWithdrawal,
    platformControls,
    refreshPlatformControls,
    referralProgramConfig,
    refreshReferralProgramConfig,
    loyaltyWheel,
    refreshLoyaltyWheel,
    spinLoyaltyWheel,
    showActionFeedback,
  } = useCart();

  const referralControl = platformControls?.services?.referrals || { enabled: true, reason: '' };
  const [refreshing, setRefreshing] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [lastWin, setLastWin] = useState(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [infoVisible, setInfoVisible] = useState(false);
  const [convertVisible, setConvertVisible] = useState(false);
  const [conversionCoinsInput, setConversionCoinsInput] = useState('');
  const [withdrawVisible, setWithdrawVisible] = useState(false);
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');

  const rotationAnim = useRef(new Animated.Value(0)).current;
  const currentRotationRef = useRef(0);

  useEffect(() => {
    void refreshPlatformControls();
    void refreshReferralProgramConfig();
    if (user?.id) void refreshLoyaltyWheel();
  }, [user?.id, refreshPlatformControls, refreshReferralProgramConfig, refreshLoyaltyWheel]);

  const summary = useMemo(
    () => getReferralWalletSummary(referralTransactions, user?.id),
    [referralTransactions, user?.id],
  );
  const estimatedXof = useMemo(
    () => estimateTekoCoinsXof(summary.coins, referralProgramConfig.conversionCoins, referralProgramConfig.conversionXof),
    [summary.coins, referralProgramConfig.conversionCoins, referralProgramConfig.conversionXof],
  );

  const segments = loyaltyWheel?.config?.segments?.length >= 2
    ? loyaltyWheel.config.segments
    : DEFAULT_LOYALTY_WHEEL_SEGMENTS;
  const wheelEnabled = loyaltyWheel?.config?.enabled !== false;
  const availableSpinsCount = Number(loyaltyWheel?.availableSpinsCount) || 0;
  const history = Array.isArray(loyaltyWheel?.history) ? loyaltyWheel.history : [];
  const visibleHistory = showAllHistory ? history : history.slice(0, 3);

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
  const canSpin = wheelEnabled && availableSpinsCount > 0 && !spinning;
  const safeAreaEdges = ['top', 'bottom'];
  const handleBack = () => goBackOrNavigate(navigation, 'Client');

  const spinInterpolation = rotationAnim.interpolate({
    inputRange: [0, 360000],
    outputRange: ['0deg', '360000deg'],
  });

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshPlatformControls(),
        refreshReferralProgramConfig(),
        user?.id ? refreshLoyaltyWheel() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSpin = async () => {
    if (!canSpin) return;
    setSpinning(true);
    setLastWin(null);
    try {
      const result = await spinLoyaltyWheel();
      if (!result.ok) {
        setSpinning(false);
        showActionFeedback(
          'Tirage indisponible',
          result.error || 'Impossible de lancer la roue pour le moment.',
          'alert-circle-outline',
          'warning',
        );
        return;
      }
      const targetIndex = Number.isInteger(result.segmentIndex) ? result.segmentIndex : 0;
      const targetDegrees = computeTargetWheelRotation(currentRotationRef.current, targetIndex, segments.length, 5);
      currentRotationRef.current = targetDegrees;

      Animated.timing(rotationAnim, {
        toValue: targetDegrees,
        duration: 3800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        setSpinning(false);
        setLastWin({
          coinsWon: result.coinsWon,
          orderReference: result.spin?.orderReference || '',
        });
        showActionFeedback(
          'Bravo !',
          `+${result.coinsWon} Teko coins ajoutés à votre portefeuille.`,
          'sparkles-outline',
        );
      });
    } catch {
      setSpinning(false);
      showActionFeedback('Tirage indisponible', 'Vérifiez votre connexion et réessayez.', 'alert-circle-outline', 'error');
    }
  };

  const openConversion = () => {
    setError('');
    setConversionCoinsInput('');
    setConvertVisible(true);
  };

  const confirmConversion = async () => {
    if (!conversionAmountValid) {
      setError(`Saisissez un montant entre ${referralProgramConfig.conversionCoins} et ${conversionMaxCoins} coins.`);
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
    setPhone(user?.phone || '');
    setError('');
    if (!hasAvailableBalance) {
      setConversionCoinsInput('');
      setConvertVisible(true);
      return;
    }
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
    setPhone(user?.phone || '');
  };

  if (!user) {
    return (
      <SafeAreaView style={s.screen} edges={safeAreaEdges}>
        <TopBar onBack={handleBack} onInfo={() => setInfoVisible(true)} />
        <View style={s.authEmpty}>
          <View style={s.authIconWrap}>
            <Ionicons name="gift-outline" size={32} color={colors.forest} />
          </View>
          <Text style={s.authTitle}>Connectez-vous à Fidélité TEKO</Text>
          <Text style={s.authSubtitle}>
            Connectez-vous pour débloquer un tour de roue après chaque commande payée et confirmée reçue.
          </Text>
          <Pressable onPress={() => navigation.navigate('Login')} style={s.authButton} accessibilityRole="button">
            <Text style={s.authButtonText}>Se connecter</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen} edges={safeAreaEdges}>
      <TopBar onBack={handleBack} onInfo={() => setInfoVisible(true)} />
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.forest]} tintColor={colors.forest} />}
      >
        <View style={s.summaryCard}>
          <View style={s.summaryArcWrap} pointerEvents="none">
            <Svg width="150" height="110" viewBox="0 0 150 110">
              <Circle cx="122" cy="18" r="64" stroke="rgba(255,255,255,0.09)" strokeWidth="1.5" fill="none" />
              <Circle cx="136" cy="58" r="46" stroke="rgba(185,243,106,0.14)" strokeWidth="1.2" fill="none" />
            </Svg>
          </View>
          <View style={s.coinRow}>
            <View style={s.coinBadge}>
              <Ionicons name="ellipse" size={18} color="#F2BD53" />
              <Text style={s.coinBadgeLetter}>T</Text>
            </View>
            <Text style={s.coinsValue}>{summary.coins.toLocaleString('fr-FR')} Teko coins</Text>
          </View>
          <Text style={s.xofEstimate}>
            = {fcfa(estimatedXof)}
            {hasAvailableBalance ? `  ·  Disponible : ${fcfa(summary.commissionXof)}` : ''}
          </Text>
          <View style={s.summaryActions}>
            <Pressable
              onPress={openConversion}
              disabled={!referralControl.enabled}
              style={[s.convertBtn, !referralControl.enabled && s.disabled]}
              accessibilityRole="button"
              accessibilityLabel="Convertir mes Teko coins"
            >
              <Text style={s.convertBtnText}>Convertir</Text>
            </Pressable>
            <Pressable
              onPress={openWithdrawal}
              disabled={!referralControl.enabled}
              style={[s.withdrawBtn, !referralControl.enabled && s.disabled]}
              accessibilityRole="button"
              accessibilityLabel="Retirer mes gains en F CFA"
            >
              <Text style={s.withdrawBtnText}>Retirer</Text>
            </Pressable>
          </View>
        </View>

        {!wheelEnabled && (
          <View style={s.disabledBanner} accessibilityRole="alert">
            <Ionicons name="pause-circle-outline" size={18} color="#8A5600" />
            <Text style={s.disabledBannerText}>La roue de fidélité est temporairement en pause. Vos tours restent conservés.</Text>
          </View>
        )}

        <View style={s.wheelSection}>
          <View style={s.spinsPill}>
            <Ionicons name="ticket-outline" size={15} color={colors.forest} />
            <Text style={s.spinsPillText}>
              {availableSpinsCount} {availableSpinsCount > 1 ? 'tours disponibles' : 'tour disponible'}
            </Text>
          </View>

          <View style={s.wheelContainer}>
            <View style={s.pointerWrap} pointerEvents="none">
              <Svg width="30" height="32" viewBox="0 0 30 32">
                <Polygon points="15,30 3,4 27,4" fill={colors.forest} stroke="#FFFFFF" strokeWidth="2.5" strokeLinejoin="round" />
              </Svg>
            </View>

            <View style={s.wheelOuterRing}>
              <Animated.View style={{ transform: [{ rotate: spinInterpolation }] }}>
                <Svg width={WHEEL_SIZE} height={WHEEL_SIZE} viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}>
                  <Circle cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={WHEEL_RADIUS + 6} fill="#FFFFFF" />
                  {segments.map((segment, index) => {
                    const slice = 360 / segments.length;
                    const centerAngle = -90 + index * slice;
                    const labelPos = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS * 0.64, centerAngle);
                    return (
                      <G key={segment.id || `${segment.label}-${index}`}>
                        <Path
                          d={buildSegmentPath(index, segments.length)}
                          fill={segment.color}
                          stroke="#FFFFFF"
                          strokeWidth="2.2"
                        />
                        <SvgText
                          x={labelPos.x}
                          y={labelPos.y + 6}
                          fill={segment.textColor || colors.forest}
                          fontSize="17"
                          fontWeight="800"
                          textAnchor="middle"
                        >
                          {segment.label}
                        </SvgText>
                      </G>
                    );
                  })}
                  <Circle cx={WHEEL_CENTER} cy={WHEEL_CENTER} r="24" fill="#FFFFFF" stroke="#F2BD53" strokeWidth="3.5" />
                  <Circle cx={WHEEL_CENTER} cy={WHEEL_CENTER} r="21" fill="#FFFFFF" />
                </Svg>
              </Animated.View>
              <Image
                source={tekoMarketLogo}
                style={s.wheelCenterLogo}
                resizeMode="contain"
                accessible
                accessibilityLabel="Logo TEKO Market"
              />
            </View>
          </View>

          {lastWin && (
            <View style={s.winBanner} accessibilityRole="status">
              <Ionicons name="sparkles" size={18} color={colors.forest} />
              <Text style={s.winBannerText}>
                +{lastWin.coinsWon} Teko coins crédités dans votre portefeuille !
              </Text>
            </View>
          )}

          <Pressable
            onPress={handleSpin}
            disabled={!canSpin}
            style={[s.spinButton, !canSpin && s.spinButtonDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Tourner la roue"
          >
            <Text style={s.spinButtonText}>
              {spinning ? 'La roue tourne…' : 'Tourner la roue'}
            </Text>
          </Pressable>

          {availableSpinsCount === 0 && !spinning && (
            <Text style={s.spinHint}>
              Confirmez la réception d’une commande payée et livrée pour débloquer 1 tour de roue.
            </Text>
          )}
        </View>

        <View style={s.historyCard}>
          <View style={s.historyHeader}>
            <Text style={s.historyTitle}>Historique des gains</Text>
            {history.length > 3 && (
              <Pressable onPress={() => setShowAllHistory((value) => !value)} accessibilityRole="button">
                <Text style={s.historyToggle}>{showAllHistory ? 'Réduire' : 'Voir tout'}</Text>
              </Pressable>
            )}
          </View>

          {visibleHistory.length === 0 ? (
            <View style={s.emptyHistory}>
              <Ionicons name="bag-check-outline" size={22} color={colors.muted} />
              <Text style={s.emptyHistoryText}>
                Aucun gain enregistré pour le moment. Vos tours de roue apparaîtront ici.
              </Text>
            </View>
          ) : (
            visibleHistory.map((item, idx) => (
              <View key={item.id} style={[s.historyRow, idx > 0 && s.historyRowBorder]}>
                <View style={s.historyIcon}>
                  <Ionicons name="bag-handle-outline" size={17} color={colors.forest} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.historyOrder} numberOfLines={1}>{formatOrderLabel(item.orderReference || item.orderId)}</Text>
                  {!!item.spunAt && (
                    <Text style={s.historyDate}>
                      {new Date(item.spunAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </Text>
                  )}
                </View>
                <Text style={s.historyCoins}>+{item.coinsWon} Teko coins</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <Modal visible={infoVisible} transparent animationType="slide" onRequestClose={() => setInfoVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setInfoVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer les règles" />
          <View style={s.sheet}>
            <View style={s.handle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Comment fonctionne Fidélité TEKO ?</Text>
              <Pressable onPress={() => setInfoVisible(false)} style={s.closeButton} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={20} color={colors.black} />
              </Pressable>
            </View>
            <Text style={s.ruleText}>1. Passez une commande payée sur TEKO et confirmez sa réception une fois livrée.</Text>
            <Text style={s.ruleText}>2. Chaque commande confirmée débloque automatiquement 1 tour de roue.</Text>
            <Text style={s.ruleText}>3. Les Teko coins gagnés s’ajoutent directement à votre portefeuille Teko coins.</Text>
            <Text style={s.ruleText}>
              4. Convertissez au minimum {referralProgramConfig.conversionCoins} Teko coins. Le montant en FCFA suit le taux affiché; vous pouvez ensuite demander un retrait mobile money.
            </Text>
            <Pressable onPress={() => setInfoVisible(false)} style={s.modalPrimary} accessibilityRole="button">
              <Text style={s.modalPrimaryText}>Compris</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={convertVisible} transparent animationType="slide" onRequestClose={() => setConvertVisible(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
          <View style={s.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setConvertVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer la conversion" />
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
                    <Text style={s.sheetTitle}>Convertir mes Teko coins</Text>
                    <Text style={s.mutedSmall}>Votre solde : {summary.coins} Teko coins</Text>
                  </View>
                  <Pressable onPress={() => setConvertVisible(false)} style={s.closeButton} accessibilityRole="button" accessibilityLabel="Fermer">
                    <Ionicons name="close" size={20} color={colors.black} />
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
                  testID="loyalty-conversion-coins-input"
                />
                <Text style={s.helperText}>
                  {!canConvert
                    ? `Il vous manque ${referralProgramConfig.conversionCoins - summary.coins} Teko coins pour convertir.`
                    : conversionCoinsInput === ''
                      ? `Choisissez un montant entre ${referralProgramConfig.conversionCoins} et ${conversionMaxCoins} coins.`
                      : requestedConversionCoins < referralProgramConfig.conversionCoins
                        ? `Le minimum est ${referralProgramConfig.conversionCoins} coins.`
                        : requestedConversionCoins > conversionMaxCoins
                          ? `Vous pouvez convertir au maximum ${conversionMaxCoins} coins avec votre solde.`
                          : `Taux : ${referralProgramConfig.conversionCoins} coins = ${fcfa(referralProgramConfig.conversionXof)}. Le FCFA est arrondi à l’entier inférieur.`}
                </Text>
                <View style={s.conversionCard}>
                  <View style={s.conversionColumn}>
                    <Text style={s.conversionLabel}>Vous convertissez</Text>
                    <Text style={s.conversionValue}>
                      {conversionCoinsInput ? `${requestedConversionCoins.toLocaleString('fr-FR')} coins` : '— coins'}
                    </Text>
                  </View>
                  <Ionicons name="arrow-forward" size={20} color={colors.forest} />
                  <View style={s.conversionColumn}>
                    <Text style={s.conversionLabel}>Vous recevez</Text>
                    <Text style={s.conversionValue}>
                      {conversionCoinsInput ? fcfa(conversionEstimatedXof) : '— FCFA'}
                    </Text>
                  </View>
                </View>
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
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setWithdrawVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer le retrait" />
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
                  <Text style={s.sheetTitle}>Retirer mes gains</Text>
                  <Text style={s.mutedSmall}>Montant disponible : {fcfa(summary.commissionXof)}</Text>
                </View>
                <Pressable onPress={() => setWithdrawVisible(false)} style={s.closeButton} accessibilityRole="button" accessibilityLabel="Fermer">
                  <Ionicons name="close" size={20} color={colors.black} />
                </Pressable>
              </View>
              <Text style={s.fieldLabel}>Numéro mobile money</Text>
              <TextInput
                value={phone}
                onChangeText={(value) => { setPhone(value); setError(''); }}
                keyboardType="phone-pad"
                placeholder="Numéro de téléphone"
                placeholderTextColor="#52635B"
                style={s.input}
                accessibilityLabel="Numéro mobile money"
              />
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

function TopBar({ onBack, onInfo }) {
  return (
    <View style={s.topBar}>
      <BackButton onPress={onBack} style={s.topBarBtn} color={colors.black} />
      <Text style={s.topTitle}>Fidélité TEKO</Text>
      <Pressable onPress={onInfo} style={s.topBarBtn} accessibilityRole="button" accessibilityLabel="Règles de fidélité">
        <Ionicons name="information-circle-outline" size={23} color={colors.black} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  topBar: {
    minHeight: 62,
    paddingTop: 6,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.canvas,
  },
  topBarBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: colors.black, fontSize: 17, fontWeight: '800' },
  content: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 34, gap: 18 },
  summaryCard: {
    borderRadius: 22,
    backgroundColor: colors.forest,
    padding: 18,
    overflow: 'hidden',
    gap: 6,
  },
  summaryArcWrap: { position: 'absolute', top: 0, right: 0 },
  coinRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coinBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(242,189,83,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinBadgeLetter: { position: 'absolute', color: colors.forest, fontSize: 11, fontWeight: '900' },
  coinsValue: { color: colors.white, fontSize: 23, fontWeight: '900', letterSpacing: -0.3 },
  xofEstimate: { color: '#C6D8CE', fontSize: 13, fontWeight: '600', marginLeft: 2 },
  summaryActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  convertBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 21,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convertBtnText: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  withdrawBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 21,
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  withdrawBtnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  disabledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFF5DF',
  },
  disabledBannerText: { flex: 1, color: '#775915', fontSize: 12, fontWeight: '700', lineHeight: 17 },
  wheelSection: { alignItems: 'center', gap: 14, paddingTop: 2 },
  spinsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  spinsPillText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  wheelContainer: { alignItems: 'center', justifyContent: 'center', paddingTop: 12 },
  pointerWrap: { position: 'absolute', top: 0, zIndex: 5 },
  wheelOuterRing: {
    width: WHEEL_SIZE + 8,
    height: WHEEL_SIZE + 8,
    borderRadius: (WHEEL_SIZE + 8) / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#19352B',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  wheelCenterLogo: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 38,
    height: 19,
    transform: [{ translateX: -19 }, { translateY: -9.5 }],
    zIndex: 2,
  },
  winBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.softGreen,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'stretch',
  },
  winBannerText: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '800' },
  spinButton: {
    alignSelf: 'stretch',
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  spinButtonDisabled: { opacity: 0.5 },
  spinButtonText: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  spinHint: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 10 },
  historyCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
  },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  historyTitle: { color: colors.black, fontSize: 16, fontWeight: '800' },
  historyToggle: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  emptyHistory: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  emptyHistoryText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 18 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 },
  historyRowBorder: { borderTopWidth: 1, borderTopColor: '#EFF2EE' },
  historyIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyOrder: { color: colors.black, fontSize: 13, fontWeight: '700' },
  historyDate: { color: colors.muted, fontSize: 11, marginTop: 1 },
  historyCoins: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  authEmpty: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 12 },
  authIconWrap: { width: 64, height: 64, borderRadius: 22, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  authTitle: { color: colors.black, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  authSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  authButton: { minHeight: 48, alignSelf: 'stretch', borderRadius: 24, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  authButtonText: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  disabled: { opacity: 0.45 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 16, 13, 0.56)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', backgroundColor: colors.white, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 10, overflow: 'hidden' },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { gap: 10, paddingTop: 5 },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#D7DDD9', alignSelf: 'center', marginBottom: 4 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4 },
  sheetTitle: { color: colors.black, fontSize: 20, lineHeight: 27, fontWeight: '900', flex: 1, flexShrink: 1, includeFontPadding: false },
  closeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  ruleText: { color: colors.black, fontSize: 13, lineHeight: 20, fontWeight: '600' },
  mutedSmall: { color: '#43564D', fontSize: 13, lineHeight: 19, fontWeight: '500', marginTop: 3 },
  conversionCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.softGreen },
  conversionColumn: { flex: 1, gap: 4 },
  conversionLabel: { color: '#43564D', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  conversionValue: { color: colors.forest, fontSize: 17, lineHeight: 22, fontWeight: '900' },
  helperText: { color: '#43564D', fontSize: 13, lineHeight: 20, fontWeight: '500' },
  fieldLabel: { color: colors.black, fontSize: 13, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#DDE4DF', backgroundColor: '#FAFBFA', paddingHorizontal: 13, color: colors.black, fontSize: 15 },
  error: { color: '#A61B14', fontSize: 13, lineHeight: 19, fontWeight: '800' },
  modalPrimary: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.forest, marginTop: 4 },
  disabledModalPrimary: { backgroundColor: '#B1BBB6' },
  modalPrimaryText: { color: colors.white, fontSize: 15, lineHeight: 20, fontWeight: '900' },
  disabledModalPrimaryText: { color: colors.forest },
  modalSecondary: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.softGreen },
  modalSecondaryText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
});
