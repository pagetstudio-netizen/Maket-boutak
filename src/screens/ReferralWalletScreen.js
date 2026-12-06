import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../cart';
import { colors } from '../theme';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { fcfa } from '../demo';
import {
  getReferralWalletSummary,
  REFERRAL_REDEMPTION_COINS,
  REFERRAL_REDEMPTION_XOF,
} from '../referrals.mjs';

const dateLabel = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date indisponible' : date.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
};

export default function ReferralWalletScreen({ navigation }) {
  const { user, referralTransactions = [], convertReferralCoins, requestReferralWithdrawal } = useCart();
  const [withdrawVisible, setWithdrawVisible] = useState(false);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');
  const summary = useMemo(
    () => getReferralWalletSummary(referralTransactions, user?.id),
    [referralTransactions, user?.id],
  );
  const history = [...summary.transactions].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const openWithdrawal = () => {
    setAmount(String(summary.commissionXof));
    setPhone(user?.phone || '');
    setError('');
    setWithdrawVisible(true);
  };
  const submitWithdrawal = () => {
    const result = requestReferralWithdrawal({ amount, phone });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setWithdrawVisible(false);
    setError('');
  };
  const transactionInfo = (transaction) => {
    if (transaction.type === 'reward') {
      return {
        icon: 'gift-outline',
        title: 'Parrainage confirmé',
        detail: `${transaction.referredUserName || 'Ami invité'} · commande ${transaction.orderId || ''}`,
        amount: `+${transaction.coinsDelta} Teko coins`,
        tone: 'green',
      };
    }
    if (transaction.type === 'conversion') {
      return {
        icon: 'swap-horizontal-outline',
        title: 'Conversion de coins',
        detail: `${Math.abs(transaction.coinsDelta)} coins convertis`,
        amount: `+${fcfa(transaction.xofDelta)}`,
        tone: 'green',
      };
    }
    return {
      icon: 'arrow-up-circle-outline',
      title: 'Retrait demandé',
      detail: `${transaction.phone || 'Numéro non précisé'} · ${transaction.status === 'pending' ? 'En attente' : transaction.status}`,
      amount: `−${fcfa(Math.abs(transaction.xofDelta))}`,
      tone: 'muted',
    };
  };

  if (!user) {
    return (
      <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
        <TopBar onBack={() => goBackOrNavigate(navigation, 'Client')} />
        <View style={s.authEmpty}>
          <Ionicons name="lock-closed-outline" size={34} color={colors.forest} />
          <Text style={s.title}>Connectez-vous à votre wallet TEKO</Text>
          <Text style={s.muted}>Votre solde et l’historique des commissions sont associés à votre compte.</Text>
          <Pressable onPress={() => navigation.navigate('Login')} style={s.primary}>
            <Text style={s.primaryText}>Se connecter</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <TopBar onBack={() => goBackOrNavigate(navigation, 'Client')} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.headingRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>PARRAINAGE</Text>
            <Text style={s.title}>Wallet TEKO</Text>
          </View>
          <View style={s.coinMark}><Ionicons name="gift-outline" size={22} color={colors.forest} /></View>
        </View>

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
              <Ionicons name="people-outline" size={15} color={colors.forest} />
              <Text style={s.countText}>{summary.invitedCount} ami{summary.invitedCount === 1 ? '' : 's'}</Text>
            </View>
          </View>
        </View>

        <View style={s.infoCard}>
          <Ionicons name="information-circle-outline" size={20} color={colors.forest} />
          <Text style={s.infoText}>
            Vous recevez 75 Teko coins après le premier achat d’un ami invité, lorsque le paiement est vérifié et la réception confirmée. 75 coins peuvent être convertis en 105 FCFA.
          </Text>
        </View>

        <View style={s.actions}>
          <Pressable
            onPress={convertReferralCoins}
            disabled={summary.coins < REFERRAL_REDEMPTION_COINS}
            style={[s.convertButton, summary.coins < REFERRAL_REDEMPTION_COINS && s.disabled]}
            accessibilityRole="button"
          >
            <Ionicons name="swap-horizontal-outline" size={19} color={colors.forest} />
            <Text style={s.convertText}>Convertir {REFERRAL_REDEMPTION_COINS} coins en {REFERRAL_REDEMPTION_XOF} FCFA</Text>
          </Pressable>
          <Pressable
            onPress={openWithdrawal}
            disabled={summary.commissionXof <= 0}
            style={[s.withdrawButton, summary.commissionXof <= 0 && s.disabled]}
            accessibilityRole="button"
          >
            <Ionicons name="arrow-up-circle-outline" size={19} color={colors.white} />
            <Text style={s.withdrawText}>Retirer ma commission</Text>
          </Pressable>
        </View>

        <View style={s.historyHeader}>
          <View>
            <Text style={s.sectionTitle}>Historique</Text>
            <Text style={s.mutedSmall}>Commissions, conversions et demandes de retrait</Text>
          </View>
          <View style={s.historyCount}><Text style={s.historyCountText}>{history.length}</Text></View>
        </View>

        {history.length ? history.map((transaction) => {
          const info = transactionInfo(transaction);
          return (
            <View style={s.transaction} key={transaction.id}>
              <View style={s.transactionIcon}><Ionicons name={info.icon} size={20} color={colors.forest} /></View>
              <View style={s.transactionMain}>
                <Text style={s.transactionTitle}>{info.title}</Text>
                <Text style={s.transactionDetail}>{info.detail}</Text>
                <Text style={s.transactionDate}>{dateLabel(transaction.createdAt)}</Text>
              </View>
              <Text style={[s.transactionAmount, info.tone === 'green' && s.amountGreen]}>{info.amount}</Text>
            </View>
          );
        }) : (
          <View style={s.empty}>
            <View style={s.emptyIcon}><Ionicons name="receipt-outline" size={24} color={colors.forest} /></View>
            <Text style={s.emptyTitle}>Aucune commission pour le moment</Text>
            <Text style={s.muted}>Partagez votre code. Votre historique apparaîtra ici après un achat confirmé.</Text>
          </View>
        )}

        <View style={s.notice}>
          <Ionicons name="time-outline" size={18} color={colors.muted} />
          <Text style={s.noticeText}>Pour le moment, les soldes et demandes sont conservés uniquement pendant cette session. Ils ne sont pas encore enregistrés après fermeture de l’application, et aucun transfert réel n’est connecté.</Text>
        </View>
      </ScrollView>

      <Modal visible={withdrawVisible} transparent animationType="slide" onRequestClose={() => setWithdrawVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setWithdrawVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer la demande de retrait" />
          <View style={s.sheet}>
            <View style={s.handle} />
            <View style={s.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.sheetTitle}>Demander un retrait</Text>
                <Text style={s.mutedSmall}>Disponible : {fcfa(summary.commissionXof)}</Text>
              </View>
              <Pressable onPress={() => setWithdrawVisible(false)} style={s.closeButton} accessibilityLabel="Fermer">
                <Ionicons name="close" size={21} color={colors.black} />
              </Pressable>
            </View>
            <Text style={s.fieldLabel}>Montant en FCFA</Text>
            <TextInput
              value={amount}
              onChangeText={(value) => { setAmount(value.replace(/\D/g, '')); setError(''); }}
              keyboardType="number-pad"
              placeholder="Montant à retirer"
              style={s.input}
              accessibilityLabel="Montant à retirer"
            />
            <Text style={s.fieldLabel}>Numéro de retrait</Text>
            <TextInput
              value={phone}
              onChangeText={(value) => { setPhone(value); setError(''); }}
              keyboardType="phone-pad"
              placeholder="Numéro de téléphone"
              style={s.input}
              accessibilityLabel="Numéro de retrait"
            />
            {!!error && <Text style={s.error}>{error}</Text>}
            <Text style={s.withdrawNote}>La demande apparaîtra dans votre historique comme « en attente » pendant cette session. Aucun transfert réel n’est effectué pour le moment.</Text>
            <Pressable onPress={submitWithdrawal} style={s.withdrawButton} accessibilityRole="button">
              <Text style={s.withdrawText}>Confirmer la demande</Text>
            </Pressable>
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
  content: { padding: 17, gap: 15, paddingBottom: 36 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: colors.black, fontSize: 23, fontWeight: '900', marginTop: 3 },
  coinMark: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  balanceCard: { borderRadius: 21, backgroundColor: colors.forest, padding: 20, gap: 6 },
  balanceLabel: { color: '#D9E5DF', fontSize: 13, fontWeight: '700' },
  balance: { color: colors.white, fontSize: 32, fontWeight: '900', marginTop: 2 },
  cardDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.22)', marginVertical: 8 },
  coinLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  coinLabel: { color: '#D9E5DF', fontSize: 12 },
  coinBalance: { color: colors.green, fontSize: 18, fontWeight: '900', marginTop: 2 },
  countPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.white, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7 },
  countText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: '#EAF4D9', padding: 13, borderRadius: 15 },
  infoText: { flex: 1, color: colors.forest, fontSize: 13, lineHeight: 19 },
  actions: { gap: 9 },
  convertButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: '#D7E6DC', paddingHorizontal: 12 },
  convertText: { color: colors.forest, fontWeight: '800', fontSize: 13 },
  withdrawButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: colors.forest, paddingHorizontal: 12 },
  withdrawText: { color: colors.white, fontWeight: '900', fontSize: 14 },
  disabled: { opacity: 0.45 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { color: colors.black, fontSize: 19, fontWeight: '900' },
  mutedSmall: { color: colors.muted, fontSize: 12, marginTop: 3 },
  historyCount: { minWidth: 30, height: 30, paddingHorizontal: 8, borderRadius: 15, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  historyCountText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  transaction: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: '#EAEEEA' },
  transactionIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#EAF4D9', alignItems: 'center', justifyContent: 'center' },
  transactionMain: { flex: 1, minWidth: 0 },
  transactionTitle: { color: colors.black, fontSize: 13, fontWeight: '800' },
  transactionDetail: { color: colors.muted, fontSize: 11, marginTop: 3 },
  transactionDate: { color: colors.muted, fontSize: 10, marginTop: 5 },
  transactionAmount: { color: colors.black, fontSize: 12, fontWeight: '900', maxWidth: '34%', textAlign: 'right' },
  amountGreen: { color: colors.forest },
  empty: { backgroundColor: colors.white, borderRadius: 18, padding: 22, alignItems: 'center', gap: 8 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.black, fontWeight: '900', fontSize: 15, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 4 },
  noticeText: { color: colors.muted, fontSize: 11, lineHeight: 17, flex: 1 },
  authEmpty: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 12 },
  primary: { minHeight: 48, alignSelf: 'stretch', borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryText: { color: colors.black, fontSize: 14, fontWeight: '900' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 16, 13, 0.56)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 10 },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#D7DDD9', alignSelf: 'center', marginBottom: 4 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sheetTitle: { color: colors.black, fontSize: 19, fontWeight: '900' },
  closeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  fieldLabel: { color: colors.black, fontSize: 13, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#DDE4DF', backgroundColor: '#FAFBFA', paddingHorizontal: 13, color: colors.black, fontSize: 15 },
  error: { color: '#B42318', fontSize: 12, fontWeight: '700' },
  withdrawNote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
});
