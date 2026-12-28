import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Pressable } from '../TekoPressable';
import { accent, colors, settingsPalette } from '../theme';
import { fcfa } from '../demo';
import { Btn } from '../ui';
import { isVerifiedPayment } from '../sellerLedger.mjs';
import { getOrderReference, getPaymentReference, getTransactionReference } from '../orderReferences.mjs';
import { buildCheckoutReceiptHtml } from '../checkoutReceipt.mjs';

export function displayShopName(items = [], shops = []) {
  const names = new Set();
  for (const item of items) {
    const product = item?.p || {};
    const shop = product.shop
      || shops.find((entry) => String(entry.id) === String(product.shopId))
      || null;
    const name = product.shopName || product.sellerName || shop?.name;
    if (name) names.add(String(name).trim());
  }
  if (!names.size) return 'Boutique TEKO';
  return names.size === 1 ? [...names][0] : `${names.size} boutiques`;
}

function formatOrderDate(value) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lome',
  });
}

function ResultMetaRow({ label, value }) {
  if (!value) return null;
  return (
    <View style={s.metaRow}>
      <Text style={s.metaLabel}>{label}</Text>
      <Text style={s.metaValue} numberOfLines={2} selectable>{value}</Text>
    </View>
  );
}

export default function CheckoutResultScreen({
  navigation,
  done,
  shops = [],
  paymentName,
  trackingError = '',
  showActionFeedback,
}) {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const [receiptBusy, setReceiptBusy] = useState(false);
  const providerId = String(done.providerId || done.paymentProviderId || '').toLowerCase();
  const automaticPayment = ['gomboplus', 'feexpay'].includes(providerId);
  const providerName = providerId === 'feexpay' ? 'FeexPay' : 'Gumbo+';
  const paymentStatus = String(done.paymentStatus || 'pending').toLowerCase();
  const providerStatus = String(done.providerStatus || '').toLowerCase();
  const paymentFailed = automaticPayment && paymentStatus === 'failed';
  const paymentRefunded = paymentStatus === 'refunded';
  const paymentPending = automaticPayment && !['paid', 'failed', 'refunded'].includes(paymentStatus);
  const paymentConfirmed = isVerifiedPayment(done);
  const transactionOnly = Boolean(
    done.transactionOnly || (automaticPayment && !done.orderReference && done.paymentReference),
  );
  const stockReview = done.fulfillmentStatus === 'stock_unavailable' || done.refundStatus === 'manual_pending';
  const itemCount = (done.items || []).reduce((count, item) => count + (Number(item.q) || 1), 0);
  const subtotal = (done.items || []).reduce(
    (sum, item) => sum + (Number(item.p?.price) || 0) * (Number(item.q) || 1),
    0,
  );
  const deliveryFee = Number(done.deliveryFee ?? done.fee) || 0;
  const discount = Number(done.discount) || 0;
  const protectionFee = Number(done.protectionFee) || 0;
  const shopName = displayShopName(done.items || [], shops);
  const orderDate = formatOrderDate(done.date || done.createdAt);
  const digitalItems = (done.items || []).filter((item) => item.p?.productType === 'digital');
  const receiptStatus = paymentConfirmed
    ? 'Paiement confirmé'
    : 'Commande enregistrée · paiement à vérifier';
  const paymentNoticeTitle = automaticPayment
    ? stockReview
      ? 'Paiement confirmé · traitement nécessaire'
      : paymentStatus === 'paid'
        ? `Paiement confirmé par ${providerName}`
        : paymentStatus === 'failed'
          ? 'Paiement non confirmé'
          : paymentRefunded
            ? 'Paiement remboursé'
            : `Vérification ${providerName} en cours`
    : 'Paiement en attente de vérification';
  const paymentNoticeText = automaticPayment
    ? stockReview
      ? 'Le paiement a été confirmé, mais la quantité disponible a changé pendant la validation. Aucune commande n’a été créée; TEKO vérifie la suite de la transaction.'
      : paymentStatus === 'paid'
        ? `${providerName} a confirmé le paiement. Référence prestataire : ${done.providerReference || done.paymentReference || '—'}.`
        : paymentStatus === 'failed'
          ? `${providerName} a signalé un échec. Gardez la référence ${done.providerReference || done.paymentReference || done.id} et ne relancez pas le paiement sans vérification.`
          : paymentRefunded
            ? 'Cette transaction a été remboursée. Consultez son état dans l’historique des transactions.'
            : providerStatus === 'unknown' || providerStatus === 'submitting'
              ? `La réponse du prestataire est incertaine. Ne payez pas une seconde fois ; TEKO peut vérifier cette transaction avec la référence ${done.providerReference || done.paymentReference || done.id}.`
              : `La demande a été envoyée à ${providerName}. Attendez la confirmation et ne payez pas une seconde fois. Référence : ${done.providerReference || done.paymentReference || '—'}.`
    : 'TEKO vérifie les règlements manuellement. Le vendeur ne recevra la commande qu’après confirmation du paiement.';
  const paymentNoticeIcon = paymentFailed
    ? 'close-circle-outline'
    : stockReview
      ? 'alert-circle-outline'
      : paymentRefunded
        ? 'refresh-circle-outline'
        : paymentConfirmed ? 'checkmark-circle-outline' : 'time-outline';
  const paymentNoticeColor = paymentFailed
    ? settingsPalette.danger
    : stockReview || paymentRefunded
      ? accent.gold
      : paymentConfirmed ? settingsPalette.accent : accent.gold;

  const shareCourierCode = async () => {
    try {
      const result = await Share.share({
        message: `Pour partager votre position avec la commande ${done.orderReference || done.id}, ouvrez l’espace livreur dans TEKO et saisissez ce code : ${done.courierToken}`,
      });
      if (result.action === Share.sharedAction) {
        showActionFeedback?.('Code partagé', 'Le code de suivi de la commande a été partagé.', 'share-social-outline');
      }
    } catch {
      showActionFeedback?.('Partage indisponible', 'Vous pouvez réessayer de partager le code plus tard.', 'alert-circle-outline', 'error');
    }
  };

  const downloadReceipt = async () => {
    if (receiptBusy) return;
    setReceiptBusy(true);
    const html = buildCheckoutReceiptHtml({
      order: done,
      orderReference: getOrderReference(done),
      paymentReference: getPaymentReference(done),
      transactionReference: getTransactionReference(done),
      paymentName,
      shopName,
      dateText: orderDate,
      paymentStatusLabel: receiptStatus,
    });
    try {
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
        return;
      }
      const file = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Enregistrer ou partager le reçu TEKO',
          UTI: 'com.adobe.pdf',
        });
      } else {
        await Print.printAsync({ html });
      }
    } catch {
      showActionFeedback?.('Reçu indisponible', 'Impossible de générer le reçu PDF pour le moment. Réessayez.', 'alert-circle-outline', 'error');
    } finally {
      setReceiptBusy(false);
    }
  };

  if (transactionOnly) {
    const pendingTitle = stockReview
      ? 'Paiement à traiter'
      : paymentFailed
        ? 'Paiement non confirmé'
        : paymentRefunded
          ? 'Paiement remboursé'
          : 'Paiement en cours…';
    const pendingDescription = stockReview
      ? 'Le fournisseur a confirmé le paiement, mais la quantité disponible a changé. Aucune commande n’a été créée; TEKO vérifie la transaction.'
      : paymentFailed
        ? 'Le fournisseur n’a pas confirmé le paiement. Aucune commande n’a été créée; cette tentative reste dans votre historique.'
        : paymentRefunded
          ? 'La transaction a été remboursée. Consultez son état dans l’historique des transactions.'
          : 'Si l’opérateur affiche une demande sur votre téléphone, confirmez-la selon ses instructions. Ne communiquez jamais votre code secret à TEKO.';
    const statusLine = stockReview
      ? 'Stock à vérifier par TEKO'
      : paymentFailed
        ? 'Le paiement a échoué'
        : paymentRefunded
          ? 'Transaction remboursée'
          : 'En attente de confirmation de l’opérateur…';

    return (
      <ScrollView
        style={s.resultPage}
        contentContainerStyle={[s.processingContent, { paddingTop: topInset + 28, paddingBottom: bottomInset + 22 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.processingHero}>
          <View style={[
            s.processingOrb,
            paymentFailed && s.processingOrbError,
            (stockReview || paymentRefunded) && s.processingOrbWarm,
          ]}>
            {paymentPending
              ? <ActivityIndicator size="large" color={settingsPalette.accent} />
              : <Ionicons
                name={paymentFailed ? 'close' : stockReview ? 'alert-outline' : paymentRefunded ? 'refresh' : 'time-outline'}
                size={34}
                color={paymentFailed ? settingsPalette.danger : stockReview || paymentRefunded ? '#947222' : settingsPalette.accent}
              />}
          </View>
          <Text style={s.processingTitle}>{pendingTitle}</Text>
          <Text style={s.processingDescription}>{pendingDescription}</Text>
          {paymentPending && <Text style={s.processingKeepOpen}>Ne fermez pas cette page.</Text>}
        </View>

        <View style={s.processingCard}>
          <View style={s.processingCardHeading}>
            <Ionicons name="card-outline" size={18} color={colors.forest} />
            <Text style={s.processingCardTitle}>Détails du paiement</Text>
          </View>
          <View style={s.processingRow}>
            <Text style={s.processingLabel}>Montant</Text>
            <Text style={s.processingValue}>{fcfa(done.total || done.amount)}</Text>
          </View>
          <View style={s.processingRow}>
            <Text style={s.processingLabel}>Opérateur</Text>
            <Text style={s.processingValue}>{paymentName || providerName}</Text>
          </View>
          <ResultMetaRow label="Réf. paiement" value={getPaymentReference(done)} />
          {done.providerReference && <ResultMetaRow label={`Réf. ${providerName}`} value={done.providerReference} />}
          {paymentPending && (
            <>
              <View style={s.progressTrack}><View style={s.progressFill} /><View style={s.progressDot} /></View>
              <Text style={s.progressCaption}>{statusLine}</Text>
            </>
          )}
          {!paymentPending && (
            <View style={[s.processingState, paymentFailed && s.processingStateError, (stockReview || paymentRefunded) && s.processingStateWarm]}>
              <Ionicons name={paymentNoticeIcon} size={16} color={paymentNoticeColor} />
              <Text style={s.processingStateText}>{statusLine}</Text>
            </View>
          )}
          <Text style={s.processingNotice}>{paymentNoticeText}</Text>
        </View>

        <View style={s.secureBadge}>
          <Ionicons name="shield-checkmark" size={15} color={settingsPalette.accent} />
          <Text style={s.secureBadgeText}>Transaction sécurisée par TEKO Market</Text>
        </View>
        <Btn
          light
          t="Voir l’historique des transactions"
          icon="card-outline"
          onPress={() => navigation.navigate('ClientTransactions')}
        />
        <Pressable
          style={s.continueLink}
          onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Client' }] })}
          accessibilityRole="button"
        >
          <Text style={s.continueLinkText}>Continuer mes achats</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const successTitle = paymentConfirmed ? 'Paiement réussi !' : 'Commande enregistrée';
  const successSubtitle = paymentConfirmed
    ? 'Votre commande a bien été transmise au vendeur.'
    : 'Votre commande est enregistrée. Le paiement reste soumis à vérification.';
  const referenceOrder = getOrderReference(done) || done.id;
  const referencePayment = getPaymentReference(done);
  const referenceTransaction = getTransactionReference(done);
  const receiptAvailable = !paymentFailed;

  return (
    <ScrollView
      style={s.resultPage}
      contentContainerStyle={[s.successContent, { paddingTop: topInset + 20, paddingBottom: bottomInset + 20 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.successHero}>
        <View style={s.successMarkOuter}>
          <Ionicons
            name={paymentConfirmed ? 'checkmark' : paymentFailed ? 'close' : 'receipt-outline'}
            size={38}
            color={paymentFailed ? settingsPalette.danger : settingsPalette.accent}
          />
        </View>
        <Text style={s.successTitle}>{successTitle}</Text>
        <Text style={s.successSubtitle}>{successSubtitle}</Text>
      </View>

      <View style={s.receiptCard}>
        <View style={s.receiptAmount}>
          <Text style={s.receiptAmountLabel}>{paymentConfirmed ? 'Montant payé' : 'Montant de la commande'}</Text>
          <Text style={s.receiptAmountValue}>{fcfa(done.total)}</Text>
        </View>
        <View style={s.receiptPerforation} />
        <View style={s.receiptMeta}>
          <ResultMetaRow label="Réf. commande" value={referenceOrder} />
          <ResultMetaRow label="Réf. paiement" value={referencePayment} />
          {referenceTransaction && <ResultMetaRow label="Réf. transaction" value={referenceTransaction} />}
          <ResultMetaRow label="Moyen de paiement" value={paymentName || 'Non précisé'} />
          <ResultMetaRow label="Boutique" value={shopName} />
          <ResultMetaRow label="Date" value={orderDate} />
        </View>
        <View style={s.secureBadge}>
          <Ionicons name="shield-checkmark" size={15} color={settingsPalette.accent} />
          <Text style={s.secureBadgeText}>Transaction sécurisée par TEKO Market</Text>
        </View>
      </View>

      {(done.items || []).length > 0 && (
        <View style={s.successItemsCard}>
          <Text style={s.successItemsTitle}>Articles commandés</Text>
          {(done.items || []).slice(0, 3).map((item, index) => (
            <View key={`${item.p?.id || item.p?.name || 'article'}-${index}`} style={s.successItemRow}>
              <Text numberOfLines={1} style={s.successItemName}>{item.p?.name || 'Article'}</Text>
              <Text style={s.successItemQty}>× {Number(item.q) || 1}</Text>
              <Text style={s.successItemPrice}>{fcfa((Number(item.p?.price) || 0) * (Number(item.q) || 1))}</Text>
            </View>
          ))}
          {(done.items || []).length > 3 && <Text style={s.successMore}>+ {(done.items || []).length - 3} autre(s) article(s)</Text>}
          <View style={s.receiptTotals}>
            <ResultMetaRow label={`Articles (${itemCount})`} value={fcfa(subtotal)} />
            {deliveryFee > 0 && <ResultMetaRow label="Livraison" value={fcfa(deliveryFee)} />}
            {discount > 0 && <ResultMetaRow label="Réduction" value={`−${fcfa(discount)}`} />}
            {protectionFee > 0 && <ResultMetaRow label="Protection du paiement" value={fcfa(protectionFee)} />}
          </View>
        </View>
      )}

      {!paymentConfirmed && (
        <View style={[s.paymentNotice, paymentFailed && s.paymentNoticeError]}>
          <Ionicons name={paymentNoticeIcon} size={18} color={paymentNoticeColor} />
          <View style={s.paymentNoticeCopy}>
            <Text style={s.paymentNoticeTitle}>{paymentNoticeTitle}</Text>
            <Text style={s.paymentNoticeText}>{paymentNoticeText}</Text>
          </View>
        </View>
      )}

      {digitalItems.length > 0 && (
        <View style={s.digitalNotice}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.forest} />
          <Text style={s.digitalNoticeText}>Le fichier numérique reste indisponible : le paiement réel et le stockage sécurisé ne sont pas encore connectés à TEKO.</Text>
        </View>
      )}

      {!transactionOnly && done.deliveryRequired && done.courierToken && (
        <View style={s.trackingCard}>
          <View style={s.trackingHeading}>
            <Ionicons name="navigate-circle-outline" size={21} color={colors.forest} />
            <Text style={s.trackingTitle}>Suivi de la commande</Text>
          </View>
          <Text style={s.trackingText}>Partagez ce code pour activer le suivi de la position.</Text>
          <Text selectable style={s.courierCode}>{done.courierToken}</Text>
          <Btn light t="Partager le code" icon="share-social-outline" onPress={shareCourierCode} />
        </View>
      )}
      {!transactionOnly && done.deliveryRequired && !done.courierToken && (
        <Text style={s.locationMessage}>{trackingError || 'Le suivi de position pourra être activé dès que le service sera disponible.'}</Text>
      )}

      {!transactionOnly && (
        <Btn
          t="Suivre ma commande"
          style={s.primaryAction}
          textStyle={{ color: colors.white }}
          onPress={() => done.deliveryRequired && done.courierToken
            ? navigation.replace('Tracking', { orderId: done.id })
            : navigation.navigate('Client', { screen: 'Commandes' })}
        />
      )}
      {receiptAvailable && (
        <Btn
          light
          t={receiptBusy ? 'Préparation du reçu…' : 'Télécharger le reçu (PDF)'}
          icon="download-outline"
          onPress={downloadReceipt}
          disabled={receiptBusy}
        />
      )}
      <Btn
        light
        t="Voir mes commandes"
        icon="receipt-outline"
        onPress={() => navigation.navigate('Client', { screen: 'Commandes' })}
      />
      <Pressable
        style={s.continueLink}
        onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Client' }] })}
        accessibilityRole="button"
      >
        <Text style={s.continueLinkText}>Continuer mes achats</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  resultPage: { flex: 1, backgroundColor: colors.canvas },
  primaryAction: { backgroundColor: settingsPalette.accent },
  processingContent: { flexGrow: 1, gap: 16, paddingHorizontal: 17, paddingBottom: 24, justifyContent: 'center' },
  processingHero: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  processingOrb: { width: 82, height: 82, borderRadius: 41, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E4F4E9', borderWidth: 8, borderColor: '#F1F8F3' },
  processingOrbError: { backgroundColor: '#FBE9E7', borderColor: '#FFF3F1' },
  processingOrbWarm: { backgroundColor: '#F9F1DA', borderColor: '#FCF8EB' },
  processingTitle: { color: colors.forest, fontSize: 22, lineHeight: 28, fontWeight: '900', textAlign: 'center' },
  processingDescription: { maxWidth: 320, color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  processingKeepOpen: { color: colors.forest, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  processingCard: { gap: 12, padding: 15, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  processingCardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 1 },
  processingCardTitle: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  processingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  processingLabel: { color: colors.muted, fontSize: 12 },
  processingValue: { color: colors.forest, fontSize: 12, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  metaLabel: { color: colors.muted, fontSize: 11, flex: 1 },
  metaValue: { color: colors.forest, fontSize: 11, fontWeight: '700', textAlign: 'right', flex: 1 },
  progressTrack: { height: 9, borderRadius: 99, backgroundColor: '#E9ECEF', overflow: 'hidden', marginTop: 1 },
  progressFill: { width: '68%', height: '100%', borderRadius: 99, backgroundColor: settingsPalette.accent },
  progressDot: { position: 'absolute', left: '65%', top: 1, width: 7, height: 7, borderRadius: 5, backgroundColor: colors.white, borderWidth: 1, borderColor: settingsPalette.accent },
  progressCaption: { color: colors.muted, fontSize: 11, marginTop: -5 },
  processingState: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10, borderRadius: 10, backgroundColor: colors.softGreen },
  processingStateError: { backgroundColor: '#FBE9E7' },
  processingStateWarm: { backgroundColor: '#F9F1DA' },
  processingStateText: { color: colors.forest, fontSize: 11, fontWeight: '700', flex: 1 },
  processingNotice: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  secureBadge: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: '#E8F5EC' },
  secureBadgeText: { color: settingsPalette.accent, fontSize: 10, fontWeight: '700' },
  continueLink: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  continueLinkText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  successContent: { flexGrow: 1, gap: 14, paddingHorizontal: 17, paddingBottom: 24 },
  successHero: { alignItems: 'center', gap: 9, paddingHorizontal: 20, paddingBottom: 4 },
  successMarkOuter: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E4F4E9' },
  successTitle: { color: colors.forest, fontSize: 22, lineHeight: 28, fontWeight: '900', textAlign: 'center' },
  successSubtitle: { maxWidth: 320, color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  receiptCard: { padding: 15, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 12 },
  receiptAmount: { alignItems: 'center', paddingVertical: 2 },
  receiptAmountLabel: { color: colors.muted, fontSize: 12 },
  receiptAmountValue: { color: colors.forest, fontSize: 27, lineHeight: 34, fontWeight: '900', marginTop: 4 },
  receiptPerforation: { height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.line },
  receiptMeta: { gap: 9 },
  successItemsCard: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  successItemsTitle: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  successItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  successItemName: { color: colors.forest, fontSize: 11, fontWeight: '700', flex: 1 },
  successItemQty: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  successItemPrice: { minWidth: 76, color: colors.forest, fontSize: 11, fontWeight: '800', textAlign: 'right' },
  successMore: { color: colors.muted, fontSize: 10 },
  receiptTotals: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderColor: colors.line },
  paymentNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#FFF5DA', borderWidth: 1, borderColor: '#F1D99B' },
  paymentNoticeError: { backgroundColor: '#FFF0EE', borderColor: '#F5D0CB' },
  paymentNoticeCopy: { flex: 1, gap: 3 },
  paymentNoticeTitle: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  paymentNoticeText: { color: colors.forest, fontSize: 10, lineHeight: 15 },
  digitalNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 13, borderRadius: 14, backgroundColor: '#FFF4DD', borderWidth: 1, borderColor: '#F1D99B' },
  digitalNoticeText: { flex: 1, color: colors.forest, fontSize: 11, lineHeight: 16, fontWeight: '700' },
  trackingCard: { gap: 9, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  trackingHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  trackingTitle: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  trackingText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  courierCode: { color: colors.forest, fontSize: 17, fontWeight: '900', letterSpacing: 1, backgroundColor: colors.softGreen, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11 },
  locationMessage: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
});
