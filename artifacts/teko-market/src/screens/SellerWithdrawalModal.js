import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { colors } from '../theme';
import { calculateSellerWithdrawalAmounts } from '../sellerWithdrawal.mjs';
import { getShopRecords } from '../sellerShops.mjs';
import { SellerSectionTitle } from './SellerShared';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ActionFeedbackToast from '../ActionFeedbackToast';
import { ACTION_TOAST_DURATION_MS } from '../actionFeedback';
import { createSubmissionId } from '../submissionId.mjs';

const operatorLogos = {
  mixx: require('../../assets/payments/mixx-tg.png'),
  moov: require('../../assets/payments/moov-money-flooz.png'),
};

function OperatorLogo({ operatorId, style = styles.operatorLogo }) {
  const operator = operatorLogos[operatorId];
  if (!operator) return <View style={[style, styles.operatorFallback]}><Ionicons name="phone-portrait-outline" size={22} color={colors.forest} /></View>;
  return <Image source={operator} resizeMode="contain" style={style} accessibilityLabel="Logo de l’opérateur" />;
}

export function SellerWithdrawalModal({ navigation, visible, onClose }) {
  const { sv, addWithdrawal, showActionFeedback, paymentConfig, refreshPaymentConfig, platformControls, refreshPlatformControls } = useCart();
  const withdrawalControl = platformControls?.services?.sellerWithdrawals || { enabled: true, reason: '' };
  const insets = useSafeAreaInsets();
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const accounts = getShopRecords(sv.withdrawalAccounts, sv.shop?.id, shopCount);
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || null);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const requestIdRef = useRef({ fingerprint: '', clientRequestId: '' });
  const [modalToast, setModalToast] = useState(null);
  const toastId = useRef(0);
  const operators = useMemo(() => (paymentConfig?.countries || []).flatMap((country) => (
    country.status === 'active'
      ? (country.operators || [])
        .filter((operator) => operator.status === 'active' && operator.acceptsWithdrawal)
        .map((operator) => ({ ...operator, countryCode: country.code, countryName: country.name }))
      : []
  )), [paymentConfig]);
  const maintenanceLabels = useMemo(() => (paymentConfig?.countries || []).flatMap((country) => (
    country.status === 'maintenance'
      ? [`${country.name} · pays en maintenance`]
      : country.status === 'active'
        ? (country.operators || [])
          .filter((operator) => operator.status === 'maintenance' && operator.acceptsWithdrawal)
          .map((operator) => `${operator.name} · ${country.name}`)
        : []
  )), [paymentConfig]);
  const withdrawalFeePercent = Number(paymentConfig?.sellerWithdrawalFeePercent) || 0;
  const withdrawalAmounts = calculateSellerWithdrawalAmounts(Number(amount), withdrawalFeePercent / 100);
  const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
  const selectedOperator = operators.find((operator) => (
    operator.id === selectedAccount?.operatorId && operator.countryCode === (selectedAccount?.countryCode || 'TG')
  ));
  const minimumAmount = selectedOperator?.minWithdrawalXof;
  const maximumAmount = selectedOperator?.maxWithdrawalXof;

  useEffect(() => {
    if (!accounts.some((account) => account.id === selectedAccountId)) {
      setSelectedAccountId(accounts[0]?.id || null);
    }
  }, [accounts, selectedAccountId]);

  useEffect(() => {
    if (visible) {
      setAmount('');
      setModalToast(null);
      requestIdRef.current = { fingerprint: '', clientRequestId: '' };
      void refreshPaymentConfig();
      void refreshPlatformControls();
    }
  }, [visible, refreshPaymentConfig, refreshPlatformControls]);

  useEffect(() => {
    if (!modalToast) return undefined;
    const timeout = setTimeout(() => setModalToast(null), ACTION_TOAST_DURATION_MS);
    return () => clearTimeout(timeout);
  }, [modalToast?.id]);

  const close = () => {
    if (submitLockRef.current) return;
    setModalToast(null);
    onClose?.();
  };
  const manageAccounts = () => {
    close();
    navigation.navigate('SellerWithdrawalAccount', { isNew: accounts.length < operators.length });
  };
  const requestWithdrawal = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    const fingerprint = JSON.stringify([
      String(sv.shop?.id || ''),
      String(selectedAccountId || ''),
      String(amount || ''),
    ]);
    if (requestIdRef.current.fingerprint !== fingerprint) {
      requestIdRef.current = { fingerprint, clientRequestId: createSubmissionId() };
    }
    try {
      const result = await addWithdrawal({
        amount,
        accountId: selectedAccountId,
        clientRequestId: requestIdRef.current.clientRequestId,
      }, { suppressFeedback: true });
      if (result.ok) {
        requestIdRef.current = { fingerprint: '', clientRequestId: '' };
        setAmount('');
        onClose?.();
        setTimeout(() => {
          showActionFeedback('Demande enregistrée', 'La demande est enregistrée. Le virement reste manuel.', 'wallet-outline', 'warning');
        }, 250);
        return;
      }
      toastId.current += 1;
      setModalToast({
        id: toastId.current,
        title: 'Demande de retrait impossible',
        message: result.error || 'Vérifiez le montant et le compte sélectionné.',
        tone: 'error',
        icon: 'alert-circle-outline',
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        visible={visible && accounts.length === 0 && withdrawalControl.enabled}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.reminderOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={close} accessibilityRole="button" accessibilityLabel="Fermer le rappel du compte de retrait" />
          <View style={[styles.reminderSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.reminderHeading}>
              <Image source={require('../../attached_assets/image_1797004431703.png')} style={styles.reminderHeadingIcon} resizeMode="contain" accessibilityIgnoresInvertColors />
              <Text style={styles.reminderHeadingText}>Petit rappel chaleureux</Text>
            </View>
            <Image
              source={require('../../attached_assets/image_1797004403575.png')}
              style={styles.reminderIllustration}
              resizeMode="contain"
              accessibilityLabel="Illustration d’un compte de retrait non lié"
              accessibilityIgnoresInvertColors
            />
            <Text style={styles.reminderMessage}>Vous n’avez pas encore lié votre compte de retrait. Veuillez d’abord lier votre compte de retrait.</Text>
            <View style={styles.reminderActions}>
              <Pressable onPress={close} style={styles.cancelButton} accessibilityRole="button">
                <Text style={styles.cancelButtonText}>Annuler</Text>
              </Pressable>
              <Pressable onPress={manageAccounts} style={styles.linkButton} accessibilityRole="button">
                <Text style={styles.linkButtonText}>Lier le compte de retrait</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={visible && (accounts.length > 0 || !withdrawalControl.enabled)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.dialogOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={close} accessibilityRole="button" accessibilityLabel="Fermer la demande de retrait" />
          <View style={[styles.dialog, { maxHeight: '90%' }]}>
            <View style={styles.dialogHeader}>
              <View style={styles.dialogLogo}>
                {selectedAccount
                  ? <OperatorLogo operatorId={selectedAccount.operatorId} style={styles.headerLogo} />
                  : <View style={styles.headerLogoFallback}><Ionicons name="wallet-outline" size={30} color={colors.forest} /></View>}
              </View>
              <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.dialogContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.sectionHeading}>
                <SellerSectionTitle>Compte de retrait</SellerSectionTitle>
                <Pressable onPress={manageAccounts} accessibilityRole="button" accessibilityLabel="Gérer ou remplacer un compte">
                  <Text style={styles.manageLink}>Changer</Text>
                </Pressable>
              </View>

              {!withdrawalControl.enabled && <Text style={styles.controlNotice} accessibilityRole="alert">
                {withdrawalControl.reason || 'Les retraits vendeurs sont temporairement suspendus.'}
              </Text>}

              <View style={styles.accountList}>
                {accounts.map((account) => {
                  const selected = account.id === selectedAccountId;
                  const operator = operators.find((item) => item.id === account.operatorId && item.countryCode === (account.countryCode || 'TG'));
                  return (
                    <Pressable
                      key={account.id}
                      onPress={() => {
                        requestIdRef.current = { fingerprint: '', clientRequestId: '' };
                        setSelectedAccountId(account.id);
                      }}
                      style={[styles.accountOption, selected && styles.accountOptionSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                    >
                      <OperatorLogo operatorId={account.operatorId} />
                      <View style={styles.accountCopy}>
                        <Text style={styles.accountName}>{operator?.name || 'Opérateur indisponible'}</Text>
                        <Text style={styles.accountDetail}>{account.ownerName} · {account.phone}</Text>
                      </View>
                      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={21} color={selected ? colors.forest : colors.muted} />
                    </Pressable>
                  );
                })}
              </View>
              {maintenanceLabels.length > 0 && <Text style={styles.maintenanceMessage}>Retraits temporairement en maintenance : {maintenanceLabels.join(' · ')}</Text>}

              {withdrawalControl.enabled && <View style={styles.amountSection}>
                <View style={styles.amountRow}>
                  <Text style={styles.fieldLabel}>
                    Montant{"\n"}({minimumAmount == null ? 'sans minimum' : `Min ${minimumAmount.toLocaleString('fr-FR')} FCFA`} / {maximumAmount == null ? 'sans maximum' : `Max ${maximumAmount.toLocaleString('fr-FR')} FCFA`})
                  </Text>
                  <View style={styles.amountInputWrap}>
                    <TextInput
                      value={amount}
                      onChangeText={(value) => {
                        requestIdRef.current = { fingerprint: '', clientRequestId: '' };
                        setAmount(value.replace(/\D/g, ''));
                      }}
                      keyboardType="number-pad"
                      placeholder={minimumAmount == null ? 'Montant' : String(minimumAmount)}
                      placeholderTextColor="#9AA69F"
                      style={styles.amountInput}
                      accessibilityLabel="Montant du retrait en francs CFA"
                    />
                    <Text style={styles.currency}>FCFA</Text>
                  </View>
                </View>
                {!!amount && Number(amount) > 0 && <View style={styles.feeSummary}>
                  <Text style={styles.feeText}>Frais de retrait ({withdrawalFeePercent} %) : {new Intl.NumberFormat('fr-FR').format(withdrawalAmounts.feeAmount)} FCFA</Text>
                  <Text style={styles.netText}>Net à recevoir : {new Intl.NumberFormat('fr-FR').format(withdrawalAmounts.payoutAmount)} FCFA</Text>
                </View>}
              </View>}

              <Pressable
                onPress={requestWithdrawal}
                disabled={submitting || !withdrawalControl.enabled || !selectedAccount || !selectedOperator}
                style={[styles.submitButton, (submitting || !withdrawalControl.enabled || !selectedAccount || !selectedOperator) && styles.submitButtonDisabled]}
                accessibilityRole="button"
                accessibilityState={{ disabled: submitting || !withdrawalControl.enabled || !selectedAccount || !selectedOperator, busy: submitting }}
              >
                <Text style={styles.submitButtonText}>{submitting ? 'EN COURS…' : 'CONFIRMER'}</Text>
              </Pressable>
            </ScrollView>
          </View>
          <ActionFeedbackToast
            toast={modalToast}
            onDismiss={() => setModalToast(null)}
            style={{ top: Math.max(insets.top + 12, 24), left: 14, right: 14, zIndex: 1000, elevation: 30 }}
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  reminderOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,28,24,0.36)' },
  reminderSheet: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 18, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#FFFFFF', elevation: 18, shadowColor: '#101814', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: -5 } },
  reminderHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reminderHeadingIcon: { width: 22, height: 22 },
  reminderHeadingText: { color: '#6A9C68', fontSize: 16, lineHeight: 22, fontWeight: '900' },
  reminderIllustration: { width: 112, height: 112, alignSelf: 'center', marginTop: 2 },
  reminderMessage: { color: '#50565D', fontSize: 15, lineHeight: 20, marginTop: 2 },
  reminderActions: { flexDirection: 'row', gap: 10, marginTop: 27 },
  cancelButton: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: '#D2D2D2' },
  cancelButtonText: { color: colors.white, fontSize: 14, fontWeight: '900' },
  linkButton: { flex: 1.15, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 26, backgroundColor: colors.forest },
  linkButtonText: { color: colors.white, fontSize: 12, fontWeight: '900', textAlign: 'center' },
  dialogOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18, backgroundColor: 'rgba(20,28,24,0.48)' },
  dialog: { width: '100%', maxWidth: 440, overflow: 'hidden', borderRadius: 18, backgroundColor: colors.white, elevation: 18, shadowColor: '#101814', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 5 } },
  dialogHeader: { height: 86, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#E6ECE8' },
  dialogLogo: { minWidth: 86, height: 58, alignItems: 'center', justifyContent: 'center' },
  headerLogo: { width: 84, height: 56, borderRadius: 6 },
  headerLogoFallback: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#F2F6F3' },
  closeButton: { position: 'absolute', top: 10, right: 12, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  dialogContent: { gap: 13, paddingHorizontal: 14, paddingVertical: 14, paddingBottom: 18 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  manageLink: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  accountList: { gap: 8 },
  accountOption: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 11, borderRadius: 13, borderWidth: 1, borderColor: '#E8ECE9', backgroundColor: colors.white },
  accountOptionSelected: { borderColor: colors.forest, backgroundColor: '#F2F7F3' },
  operatorLogo: { width: 40, height: 40, borderRadius: 9, backgroundColor: '#F7FAF8' },
  operatorFallback: { alignItems: 'center', justifyContent: 'center' },
  accountCopy: { flex: 1, gap: 3 },
  accountName: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  accountDetail: { color: colors.muted, fontSize: 10 },
  maintenanceMessage: { padding: 9, borderRadius: 8, color: '#775915', backgroundColor: '#FFF7E8', fontSize: 10, lineHeight: 15, fontWeight: '700' },
  controlNotice: { padding: 10, borderRadius: 9, color: '#775915', backgroundColor: '#FFF7E8', fontSize: 11, lineHeight: 16, fontWeight: '700' },
  amountSection: { gap: 8 },
  feeSummary: { gap: 5, padding: 10, borderRadius: 9, backgroundColor: '#F3F7F4' },
  feeText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  netText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fieldLabel: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '800' },
  amountInputWrap: { width: '48%', minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: '#DDE4DF', borderRadius: 8, backgroundColor: colors.white },
  amountInput: { flex: 1, minWidth: 0, color: colors.forest, fontSize: 15, fontWeight: '800', textAlign: 'right' },
  currency: { color: colors.muted, fontSize: 10, fontWeight: '800', marginLeft: 5 },
  submitButton: { minHeight: 47, alignItems: 'center', justifyContent: 'center', borderRadius: 2, backgroundColor: colors.forest },
  submitButtonDisabled: { opacity: 0.48 },
  submitButtonText: { color: colors.white, fontSize: 13, fontWeight: '800' },
});
