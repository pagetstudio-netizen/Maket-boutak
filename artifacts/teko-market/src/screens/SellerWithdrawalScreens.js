import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { fcfa } from '../demo';
import { colors } from '../theme';
import { getSellerWalletSummary } from '../sellerLedger.mjs';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';
import { calculateSellerWithdrawalAmounts } from '../sellerWithdrawal.mjs';
import { SellerPage, SellerPageTitle, SellerSectionTitle } from './SellerShared';
import { getSellerOrders } from './SellerFinanceScreens';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createSubmissionId } from '../submissionId.mjs';

const knownOperatorLogos = {
  mixx: require('../../assets/payments/mixx-tg.png'),
  moov: require('../../assets/payments/moov-money-flooz.png'),
};

function getWithdrawalOperators(paymentConfig) {
  return (paymentConfig?.countries || []).flatMap((country) => (
    country.status === 'active'
      ? (country.operators || [])
        .filter((operator) => operator.status === 'active' && operator.acceptsWithdrawal)
        .map((operator) => ({
          ...operator,
          countryCode: country.code,
          countryName: country.name,
          detail: [operator.detail, country.name].filter(Boolean).join(' · '),
          logo: knownOperatorLogos[operator.id] || null,
        }))
      : []
  ));
}

function getWithdrawalMaintenanceLabels(paymentConfig) {
  return (paymentConfig?.countries || []).flatMap((country) => (
    country.status === 'maintenance'
      ? [`${country.name} · pays en maintenance`]
      : country.status === 'active'
        ? (country.operators || [])
          .filter((operator) => operator.status === 'maintenance' && operator.acceptsWithdrawal)
          .map((operator) => `${operator.name} · ${country.name}`)
        : []
  ));
}

function withdrawalStatusLabel(status) {
  const value = String(status || '').toLowerCase();
  if (value === 'completed' || value === 'paid') return 'Effectué';
  if (value === 'rejected') return 'Refusé';
  if (value === 'pending_review') return 'À vérifier';
  if (value === 'processing') return 'En traitement';
  return 'En attente';
}

function OperatorLogo({ operatorId, style = s.operatorLogo }) {
  const operator = Object.prototype.hasOwnProperty.call(knownOperatorLogos, operatorId)
    ? { logo: knownOperatorLogos[operatorId] }
    : null;
  if (!operator) return <View style={[style, s.operatorLogoFallback]}><Ionicons name="phone-portrait-outline" size={22} color={colors.forest} /></View>;
  return <Image source={operator.logo} resizeMode="contain" style={style} accessibilityLabel="Logo de l’opérateur" />;
}

function WithdrawalKycNotice({ navigation }) {
  return (
    <View style={s.kycNotice}>
      <View style={s.kycIcon}><Ionicons name="shield-checkmark-outline" size={21} color="#80611B" /></View>
      <View style={s.kycCopy}>
        <Text style={s.kycTitle}>Vérification KYC obligatoire</Text>
        <Text style={s.kycText}>Votre identité doit être approuvée avant de pouvoir demander un retrait.</Text>
      </View>
      <Pressable style={s.kycButton} onPress={() => navigation.navigate('SellerKyc')} accessibilityRole="button">
        <Text style={s.kycButtonText}>Vérifier</Text>
      </Pressable>
    </View>
  );
}

export function SellerWithdrawal({ navigation, route }) {
  const { orders, sv, hasVerifiedKyc, addWithdrawal, showActionFeedback, paymentConfig, refreshPaymentConfig } = useCart();
  const operators = getWithdrawalOperators(paymentConfig);
  const maintenanceLabels = getWithdrawalMaintenanceLabels(paymentConfig);
  const withdrawalFeePercent = Number(paymentConfig?.sellerWithdrawalFeePercent) || 0;
  const withdrawalFeeRate = withdrawalFeePercent / 100;
  const insets = useSafeAreaInsets();
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const productIds = useMemo(() => new Set(shopProducts.map((product) => String(product.id))), [shopProducts]);
  const sellerOrders = useMemo(() => getSellerOrders(orders, productIds), [orders, productIds]);
  const withdrawals = getShopRecords(sv.withdrawals, sv.shop?.id, shopCount);
  const wallet = useMemo(() => getSellerWalletSummary(sellerOrders, withdrawals), [sellerOrders, withdrawals]);
  const accounts = getShopRecords(sv.withdrawalAccounts, sv.shop?.id, shopCount);
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const requestIdRef = useRef({ fingerprint: '', clientRequestId: '' });
  const [linkAccountPromptVisible, setLinkAccountPromptVisible] = useState(false);
  useEffect(() => {
    if (!accounts.some((account) => account.id === selectedAccountId)) {
      setSelectedAccountId(accounts[0]?.id || null);
    }
  }, [accounts, selectedAccountId]);
  useEffect(() => {
    if (!route?.params?.promptMissingAccount) return;
    if (accounts.length === 0) setLinkAccountPromptVisible(true);
    navigation.setParams({ promptMissingAccount: false });
  }, [accounts.length, navigation, route?.params?.promptMissingAccount]);
  const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
  const withdrawalAmounts = calculateSellerWithdrawalAmounts(Number(amount), withdrawalFeeRate);
  const selectedWithdrawalOperator = operators.find((operator) => (
    operator.id === selectedAccount?.operatorId && operator.countryCode === (selectedAccount?.countryCode || 'TG')
  ));
  useFocusEffect(useCallback(() => {
    void refreshPaymentConfig();
  }, [refreshPaymentConfig]));
  const requestWithdrawal = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    const fingerprint = JSON.stringify([String(sv.shop?.id || ''), String(selectedAccountId || ''), String(amount || '')]);
    if (requestIdRef.current.fingerprint !== fingerprint) {
      requestIdRef.current = { fingerprint, clientRequestId: createSubmissionId() };
    }
    try {
      const result = await addWithdrawal({
        amount,
        accountId: selectedAccountId,
        clientRequestId: requestIdRef.current.clientRequestId,
      });
      if (result.ok) {
        requestIdRef.current = { fingerprint: '', clientRequestId: '' };
        setAmount('');
        setError('');
      } else {
        setError(result.error || 'La demande n’a pas pu être enregistrée.');
        if (result.code === 'PAYMENT_AMOUNT_BELOW_MINIMUM' || result.code === 'PAYMENT_AMOUNT_ABOVE_MAXIMUM') {
          showActionFeedback(
            result.code === 'PAYMENT_AMOUNT_BELOW_MINIMUM' ? 'Montant inférieur au minimum' : 'Montant supérieur au maximum',
            result.error,
            'alert-circle-outline',
            'error',
          );
        }
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SellerPage navigation={navigation} active="wallet" safeAreaEdges={['top', 'bottom']}>
      <View style={s.pageHeading}>
        <Text style={s.eyebrow}>ESPACE VENDEUR</Text>
        <SellerPageTitle><Text style={s.pageTitle}>Retirer de l’argent</Text></SellerPageTitle>
        <Text style={s.pageSubtitle}>Choisissez le compte mobile money qui recevra votre retrait.</Text>
      </View>

      <View style={s.availableCard}>
        <View style={s.availableIcon}><Ionicons name="wallet-outline" size={22} color={colors.green} /></View>
        <View style={s.availableCopy}>
          <Text style={s.availableLabel}>Solde disponible</Text>
          <Text style={s.availableAmount}>{fcfa(wallet.available)}</Text>
        </View>
      </View>

      {!hasVerifiedKyc && <WithdrawalKycNotice navigation={navigation} />}

      {maintenanceLabels.length > 0 && <Text style={s.maintenanceNotice}>Retraits temporairement en maintenance : {maintenanceLabels.join(' · ')}</Text>}

      <View style={s.sectionHeading}>
        <SellerSectionTitle>Compte de retrait</SellerSectionTitle>
        <Pressable
          onPress={() => navigation.navigate('SellerWithdrawalAccount', { isNew: accounts.length < operators.length })}
          disabled={operators.length === 0}
          accessibilityRole="button"
          accessibilityLabel="Configurer les comptes de retrait"
        >
          <Text style={s.manageLink}>{accounts.length ? 'Gérer' : 'Configurer'}</Text>
        </Pressable>
      </View>
      {accounts.length ? (
        <View style={s.accountList}>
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
                style={[s.accountOption, selected && s.accountOptionSelected]}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <OperatorLogo operatorId={account.operatorId} />
                <View style={s.accountOptionCopy}>
                  <Text style={s.accountOptionName}>{operator?.name || 'Opérateur indisponible'}</Text>
                  <Text style={s.accountOptionDetail}>{account.ownerName} · {account.phone}</Text>
                </View>
                <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={21} color={selected ? colors.forest : colors.muted} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={s.emptyAccount}>
          <Ionicons name="phone-portrait-outline" size={24} color={colors.forest} />
          <View style={s.emptyAccountCopy}>
            <Text style={s.emptyAccountTitle}>Aucun compte enregistré</Text>
            <Text style={s.emptyAccountText}>{operators.length ? 'Ajoutez un numéro auprès d’un opérateur actif.' : 'Aucun opérateur de retrait n’est disponible pour le moment.'}</Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('SellerWithdrawalAccount', { isNew: true })}
            style={s.addIconButton}
            accessibilityRole="button"
            accessibilityLabel="Ajouter un compte de retrait"
            disabled={operators.length === 0}
          >
            <Ionicons name="add" size={23} color={colors.white} />
          </Pressable>
        </View>
      )}

      <View style={s.amountSection}>
        <Text style={s.fieldLabel}>Montant à retirer</Text>
        <View style={s.amountInputWrap}>
          <TextInput
            value={amount}
            onChangeText={(value) => {
              requestIdRef.current = { fingerprint: '', clientRequestId: '' };
              setAmount(value.replace(/\D/g, ''));
              setError('');
            }}
            keyboardType="number-pad"
            placeholder="Ex. 5 000"
            placeholderTextColor="#9AA69F"
            style={s.amountInput}
            accessibilityLabel="Montant à retirer en francs CFA"
          />
          <Text style={s.currency}>FCFA</Text>
        </View>
        <Text style={s.amountHint}>
          Maximum disponible : {fcfa(wallet.available)}
          {selectedWithdrawalOperator?.minWithdrawalXof != null ? ` · Minimum : ${fcfa(selectedWithdrawalOperator.minWithdrawalXof)}` : ''}
          {selectedWithdrawalOperator?.maxWithdrawalXof != null ? ` · Maximum opérateur : ${fcfa(selectedWithdrawalOperator.maxWithdrawalXof)}` : ''}
        </Text>
        {!!amount && Number(amount) > 0 && (
          <View style={s.feeSummary} accessibilityLiveRegion="polite">
            <View style={s.feeRow}>
              <Text style={s.feeLabel}>Frais de retrait ({withdrawalFeePercent} %)</Text>
              <Text style={s.feeAmount}>{fcfa(withdrawalAmounts.feeAmount)}</Text>
            </View>
            <View style={s.feeRow}>
              <Text style={s.netLabel}>Montant net à recevoir</Text>
              <Text style={s.netAmount}>{fcfa(withdrawalAmounts.payoutAmount)}</Text>
            </View>
          </View>
        )}
      </View>

      {!!error && <Text style={s.errorText}>{error}</Text>}
      <Pressable
        onPress={requestWithdrawal}
        disabled={submitting || !hasVerifiedKyc || !selectedAccount || !selectedWithdrawalOperator || wallet.available <= 0}
        style={[s.submitButton, (submitting || !hasVerifiedKyc || !selectedAccount || !selectedWithdrawalOperator || wallet.available <= 0) && s.submitButtonDisabled]}
        accessibilityRole="button"
        accessibilityState={{ disabled: submitting || !hasVerifiedKyc || !selectedAccount || !selectedWithdrawalOperator || wallet.available <= 0, busy: submitting }}
      >
        <Text style={s.submitButtonText}>{submitting ? 'Demande en cours…' : 'Demander le retrait'}</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.white} />
      </Pressable>
      <Text style={s.manualNote}>Selon le routage de l’opérateur, le retrait est traité automatiquement ou manuellement. En cas d’incertitude, le montant reste réservé jusqu’à sa vérification.</Text>

      <SellerSectionTitle>Demandes récentes</SellerSectionTitle>
      {withdrawals.slice(0, 4).map((withdrawal) => {
        const operator = operators.find((item) => item.id === withdrawal.operatorId && item.countryCode === (withdrawal.countryCode || 'TG'));
        const feePercent = Number(withdrawal.feePercent ?? withdrawalFeePercent);
        return (
          <View key={withdrawal.id} style={s.historyRow}>
            <OperatorLogo operatorId={withdrawal.operatorId} style={s.historyLogo} />
            <View style={s.historyCopy}>
              <Text style={s.historyAmount}>
                {withdrawal.payoutAmount != null ? `Net à recevoir : ${fcfa(withdrawal.payoutAmount)}` : fcfa(withdrawal.amount)}
              </Text>
              {withdrawal.feeAmount != null && (
                <Text style={s.historyMeta}>
                  Demandé : {fcfa(withdrawal.amount)} · Frais ({feePercent} %) : {fcfa(withdrawal.feeAmount)}
                </Text>
              )}
              <Text style={s.historyMeta}>{operator?.name || 'Mobile Money'} · {withdrawal.phone}</Text>
              {String(withdrawal.status || '').toLowerCase() === 'pending_review' && (
                <Text style={s.historyMeta}>Vérification TEKO requise · montant toujours réservé</Text>
              )}
            </View>
            <Text style={s.historyStatus}>{withdrawalStatusLabel(withdrawal.status)}</Text>
          </View>
        );
      })}
      <Modal
        visible={linkAccountPromptVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setLinkAccountPromptVisible(false)}
      >
        <View style={s.linkAccountOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => setLinkAccountPromptVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer le rappel du compte de retrait"
          />
          <View style={[s.linkAccountSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={s.linkAccountHeading}>
              <Image
                source={require('../../attached_assets/image_1797004431703.png')}
                style={s.linkAccountHeadingIcon}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
              <Text style={s.linkAccountHeadingText}>Petit rappel chaleureux</Text>
            </View>
            <Image
              source={require('../../attached_assets/image_1797004403575.png')}
              style={s.linkAccountIllustration}
              resizeMode="contain"
              accessibilityLabel="Illustration d’un compte de retrait non lié"
              accessibilityIgnoresInvertColors
            />
            <Text style={s.linkAccountMessage}>
              Vous n’avez pas encore lié votre compte de retrait. Veuillez d’abord lier votre compte de retrait.
            </Text>
            <View style={s.linkAccountActions}>
              <Pressable
                onPress={() => setLinkAccountPromptVisible(false)}
                style={s.linkAccountCancel}
                accessibilityRole="button"
              >
                <Text style={s.linkAccountCancelText}>Annuler</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setLinkAccountPromptVisible(false);
                  navigation.navigate('SellerWithdrawalAccount', { isNew: true });
                }}
                style={s.linkAccountPrimary}
                accessibilityRole="button"
              >
                <Text style={s.linkAccountPrimaryText}>Lier le compte de retrait</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SellerPage>
  );
}

export function SellerWithdrawalAccount({ navigation, route }) {
  const { sv, saveWithdrawalAccount, paymentConfig, refreshPaymentConfig } = useCart();
  const operators = getWithdrawalOperators(paymentConfig);
  const maintenanceLabels = getWithdrawalMaintenanceLabels(paymentConfig);
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const accounts = getShopRecords(sv.withdrawalAccounts, sv.shop?.id, shopCount);
  const initialAccount = accounts.find((account) => account.id === route?.params?.accountId);
  const firstAvailable = operators.find((operator) => !accounts.some((account) => account.operatorId === operator.id && (account.countryCode || 'TG') === operator.countryCode));
  const [editing, setEditing] = useState(Boolean(initialAccount || route?.params?.isNew || accounts.length === 0));
  const [operatorId, setOperatorId] = useState(initialAccount?.operatorId || route?.params?.operatorId || firstAvailable?.id || operators[0]?.id || '');
  const [countryCode, setCountryCode] = useState(initialAccount?.countryCode || firstAvailable?.countryCode || operators[0]?.countryCode || 'TG');
  const [ownerName, setOwnerName] = useState(initialAccount?.ownerName || '');
  const [phone, setPhone] = useState(initialAccount?.phone || '');
  const [pickerVisible, setPickerVisible] = useState(false);
  const [error, setError] = useState('');
  const selectedOperator = operators.find((operator) => operator.id === operatorId && operator.countryCode === countryCode) || null;
  useFocusEffect(useCallback(() => {
    void refreshPaymentConfig();
  }, [refreshPaymentConfig]));
  useEffect(() => {
    if (!operatorId && operators[0]) {
      setOperatorId(operators[0].id);
      setCountryCode(operators[0].countryCode);
    }
  }, [selectedOperator, operators]);

  const selectAccountForEdit = (account) => {
    setOperatorId(account.operatorId);
    setCountryCode(account.countryCode || 'TG');
    setOwnerName(account.ownerName);
    setPhone(account.phone);
    setEditing(true);
    setError('');
  };
  const addAccount = () => {
    const nextOperator = operators.find((operator) => !accounts.some((account) => account.operatorId === operator.id && (account.countryCode || 'TG') === operator.countryCode));
    if (!nextOperator) return;
    setOperatorId(nextOperator.id);
    setCountryCode(nextOperator.countryCode);
    setOwnerName('');
    setPhone('');
    setEditing(true);
    setError('');
  };
  const submitAccount = async () => {
    const result = await saveWithdrawalAccount({ operatorId, countryCode, ownerName, phone });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    navigation.goBack();
  };

  return (
    <SellerPage navigation={navigation} active="wallet" safeAreaEdges={['top', 'bottom']} showSellerAccountMenu={false}>
      <View style={s.pageHeading}>
        <SellerPageTitle contentStyle={s.accountTitleRow}>
          <BackButton onPress={() => goBackOrNavigate(navigation, 'Vendeur')} color={colors.forest} />
          <Text style={s.pageTitle}>Compte de retrait</Text>
        </SellerPageTitle>
      </View>

      <View style={s.formNotice}>
        <Ionicons name="information-circle-outline" size={23} color={colors.forest} />
        <Text style={s.formNoticeText}>Vérifiez soigneusement le nom et le numéro du compte. Seuls les opérateurs actifs configurés par TEKO peuvent être utilisés.</Text>
      </View>
      {maintenanceLabels.length > 0 && <Text style={s.maintenanceNotice}>Retraits temporairement en maintenance : {maintenanceLabels.join(' · ')}</Text>}

      {accounts.length > 0 && (
        <View style={s.savedAccounts}>
          <SellerSectionTitle>Comptes enregistrés · {accounts.length}{operators.length ? `/${operators.length}` : ''}</SellerSectionTitle>
          {accounts.map((account) => {
            const operator = operators.find((item) => item.id === account.operatorId && item.countryCode === (account.countryCode || 'TG'));
            return (
              <View key={account.id} style={s.savedAccountRow}>
                <OperatorLogo operatorId={account.operatorId} />
                <View style={s.savedAccountCopy}>
              <Text style={s.savedAccountName}>{operator?.name || 'Opérateur indisponible'}</Text>
                  <Text style={s.savedAccountDetail}>{account.ownerName} · {account.phone}</Text>
                </View>
                <Pressable
                  onPress={() => selectAccountForEdit(account)}
                  style={s.editButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Modifier le compte ${operator?.name}`}
                >
                  <Ionicons name="create-outline" size={18} color={colors.forest} />
                  <Text style={s.editButtonText}>Modifier</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {!editing && accounts.length < operators.length && (
        <Pressable onPress={addAccount} style={s.addAnotherButton} accessibilityRole="button">
          <Ionicons name="add-circle-outline" size={20} color={colors.forest} />
          <Text style={s.addAnotherText}>Ajouter un opérateur actif</Text>
        </Pressable>
      )}

      {editing && (
        <View style={s.formCard}>
          <Text style={s.fieldLabel}>Nom du titulaire du compte</Text>
          <TextInput
            value={ownerName}
            onChangeText={(value) => { setOwnerName(value); setError(''); }}
            placeholder="Entrez votre nom complet"
            placeholderTextColor="#9AA69F"
            autoCapitalize="words"
            style={s.formInput}
            accessibilityLabel="Nom du titulaire du compte"
          />

          <Text style={[s.fieldLabel, s.spacedLabel]}>Opérateur mobile money</Text>
          <Pressable
            onPress={() => setPickerVisible(true)}
            disabled={!operators.length}
            style={s.operatorSelector}
            accessibilityRole="button"
            accessibilityLabel={`Opérateur sélectionné : ${selectedOperator?.name || 'aucun'}. Ouvrir la liste.`}
          >
            {selectedOperator && <OperatorLogo operatorId={selectedOperator.id} />}
            <View style={s.operatorSelectorCopy}>
                <Text style={s.operatorSelectorLabel}>{selectedOperator?.name || 'Aucun opérateur disponible'}</Text>
              <Text style={s.operatorSelectorDetail}>{selectedOperator?.detail || 'Ajoutez ou activez un opérateur depuis l’administration.'}</Text>
            </View>
            <Ionicons name="chevron-down" size={20} color={colors.muted} />
          </Pressable>

          <Text style={[s.fieldLabel, s.spacedLabel]}>Numéro de retrait</Text>
          <View style={s.phoneInputWrap}>
            <Ionicons name="call-outline" size={19} color={colors.muted} />
            <TextInput
              value={phone}
              onChangeText={(value) => { setPhone(value); setError(''); }}
              placeholder="Ex. +228 90 00 00 00"
              placeholderTextColor="#9AA69F"
              keyboardType="phone-pad"
              style={s.phoneInput}
              accessibilityLabel="Numéro du compte mobile money"
            />
          </View>

          {!!error && <Text style={s.errorText}>{error}</Text>}
          <Pressable onPress={submitAccount} disabled={!selectedOperator} style={[s.submitButton, !selectedOperator && s.submitButtonDisabled]} accessibilityRole="button">
            <Text style={s.submitButtonText}>Enregistrer le compte</Text>
            <Ionicons name="checkmark" size={19} color={colors.white} />
          </Pressable>
        </View>
      )}

      <Modal visible={pickerVisible} transparent animationType="fade" onRequestClose={() => setPickerVisible(false)}>
        <View style={s.modalLayer}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setPickerVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer la sélection de l’opérateur" />
          <View style={s.operatorModal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Choisir un opérateur</Text>
              <Pressable onPress={() => setPickerVisible(false)} accessibilityRole="button" accessibilityLabel="Fermer">
                <Ionicons name="close" size={23} color={colors.forest} />
              </Pressable>
            </View>
            {operators.map((operator) => (
              <Pressable
                key={operator.id}
                style={[s.operatorOption, operator.id === operatorId && s.operatorOptionSelected]}
                onPress={() => { setOperatorId(operator.id); setCountryCode(operator.countryCode); setPickerVisible(false); setError(''); }}
                accessibilityRole="radio"
                accessibilityState={{ checked: operator.id === operatorId && operator.countryCode === countryCode }}
              >
                <OperatorLogo operatorId={operator.id} />
                <View style={s.operatorSelectorCopy}>
                  <Text style={s.operatorSelectorLabel}>{operator.name}</Text>
                  <Text style={s.operatorSelectorDetail}>{operator.detail}</Text>
                </View>
                {operator.id === operatorId && operator.countryCode === countryCode && <Ionicons name="checkmark-circle" size={21} color={colors.forest} />}
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  pageHeading: { gap: 5, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E6ECE8' },
  accountTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { color: '#74827B', fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  pageTitle: { flex: 1, color: colors.forest, fontSize: 23, lineHeight: 29, fontWeight: '900', textAlign: 'center' },
  pageSubtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  availableCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderRadius: 18, backgroundColor: colors.forest },
  availableIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)' },
  availableCopy: { gap: 3 },
  availableLabel: { color: '#DCE8DF', fontSize: 11, fontWeight: '700' },
  availableAmount: { color: colors.white, fontSize: 20, fontWeight: '900' },
  kycNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, borderWidth: 1, borderColor: '#F1D779', borderRadius: 16, backgroundColor: '#FFF4C9' },
  kycIcon: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.white },
  kycCopy: { flex: 1, gap: 3 },
  kycTitle: { color: '#594719', fontSize: 12, fontWeight: '900' },
  kycText: { color: '#67582D', fontSize: 10, lineHeight: 15 },
  maintenanceNotice: { padding: 10, borderRadius: 9, color: '#775915', backgroundColor: '#FFF7E8', fontSize: 11, lineHeight: 16, fontWeight: '700' },
  kycButton: { minHeight: 35, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 18, backgroundColor: colors.white },
  kycButtonText: { color: colors.forest, fontSize: 10, fontWeight: '900' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  manageLink: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  accountList: { gap: 8 },
  accountOption: { minHeight: 67, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, borderColor: '#E8ECE9', backgroundColor: colors.white },
  accountOptionSelected: { borderColor: colors.forest, backgroundColor: '#F2F7F3' },
  accountOptionCopy: { flex: 1, gap: 3 },
  accountOptionName: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  accountOptionDetail: { color: colors.muted, fontSize: 10 },
  emptyAccount: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#E7ECE8', backgroundColor: '#F7FAF8' },
  emptyAccountCopy: { flex: 1, gap: 3 },
  emptyAccountTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  emptyAccountText: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  addIconButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.forest },
  amountSection: { gap: 8 },
  fieldLabel: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  amountInputWrap: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: '#DDE4DF', borderRadius: 14, backgroundColor: colors.white },
  amountInput: { flex: 1, color: colors.forest, fontSize: 15, fontWeight: '800' },
  currency: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  amountHint: { color: colors.muted, fontSize: 10 },
  feeSummary: { gap: 7, padding: 11, borderRadius: 12, backgroundColor: '#F2F6F3', borderWidth: 1, borderColor: '#E1E9E3' },
  feeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  feeLabel: { color: colors.muted, fontSize: 10 },
  feeAmount: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  netLabel: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  netAmount: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  errorText: { color: '#B33D43', fontSize: 11, lineHeight: 16, fontWeight: '700' },
  submitButton: { minHeight: 51, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, backgroundColor: colors.forest },
  submitButtonDisabled: { opacity: 0.48 },
  submitButtonText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  manualNote: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center', paddingHorizontal: 8 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E9ECEA' },
  historyCopy: { flex: 1, gap: 3 },
  historyAmount: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  historyMeta: { color: colors.muted, fontSize: 10 },
  historyStatus: { color: '#866B24', fontSize: 9, fontWeight: '800' },
  linkAccountOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,28,24,0.36)' },
  linkAccountSheet: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 18, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#FFFFFF', elevation: 18, shadowColor: '#101814', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: -5 } },
  linkAccountHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkAccountHeadingIcon: { width: 22, height: 22 },
  linkAccountHeadingText: { color: '#6A9C68', fontSize: 16, lineHeight: 22, fontWeight: '900' },
  linkAccountIllustration: { width: 112, height: 112, alignSelf: 'center', marginTop: 2 },
  linkAccountMessage: { color: '#50565D', fontSize: 15, lineHeight: 20, marginTop: 2 },
  linkAccountActions: { flexDirection: 'row', gap: 10, marginTop: 27 },
  linkAccountCancel: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: '#D2D2D2' },
  linkAccountCancelText: { color: colors.white, fontSize: 14, fontWeight: '900' },
  linkAccountPrimary: { flex: 1.15, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 26, backgroundColor: colors.forest },
  linkAccountPrimaryText: { color: colors.white, fontSize: 12, fontWeight: '900', textAlign: 'center' },
  formNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 13, borderRadius: 16, backgroundColor: '#EEF4EF', borderWidth: 1, borderColor: '#DCE7DF' },
  formNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 17, fontWeight: '600' },
  savedAccounts: { gap: 9 },
  savedAccountRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 11, borderRadius: 14, borderWidth: 1, borderColor: '#E7ECE8', backgroundColor: colors.white },
  savedAccountCopy: { flex: 1, gap: 3 },
  savedAccountName: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  savedAccountDetail: { color: colors.muted, fontSize: 10 },
  editButton: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 7 },
  editButtonText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  addAnotherButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 13, backgroundColor: '#EAF4D9' },
  addAnotherText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  formCard: { gap: 8, padding: 14, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E5EAE6' },
  spacedLabel: { marginTop: 6 },
  formInput: { minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#DFE5E1', color: colors.forest, fontSize: 13, backgroundColor: '#FFFFFF' },
  operatorSelector: { minHeight: 59, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: '#DFE5E1', backgroundColor: '#FFFFFF' },
  operatorSelectorCopy: { flex: 1, gap: 2 },
  operatorSelectorLabel: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  operatorSelectorDetail: { color: colors.muted, fontSize: 10 },
  phoneInputWrap: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#DFE5E1', backgroundColor: '#FFFFFF' },
  phoneInput: { flex: 1, color: colors.forest, fontSize: 13 },
  operatorLogo: { width: 39, height: 39, borderRadius: 10, backgroundColor: '#FFFFFF' },
  historyLogo: { width: 33, height: 33, borderRadius: 8, backgroundColor: '#FFFFFF' },
  operatorLogoFallback: { alignItems: 'center', justifyContent: 'center' },
  modalLayer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22, backgroundColor: 'rgba(25,53,43,0.44)' },
  operatorModal: { width: '100%', maxWidth: 430, gap: 8, padding: 16, borderRadius: 20, backgroundColor: '#FFFFFF', elevation: 10 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 7 },
  modalTitle: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  operatorOption: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 9, borderRadius: 13, backgroundColor: '#F7F9F7' },
  operatorOptionSelected: { backgroundColor: '#EDF5EF' },
});
