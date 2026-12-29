import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, settingsPalette } from '../theme';
import { isVerifiedPayment } from '../sellerLedger.mjs';
import { Img } from '../ui';

const formatMoney = (value) => `${(Number(value) || 0).toLocaleString('fr-FR')} FCFA`;

function safeText(value) {
  if (value == null) return '';
  return String(value)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[coordonnée masquée]')
    .replace(/(?:\+?\d[\d\s().-]{6,}\d)/g, '[coordonnée masquée]')
    .replace(/\b(?:whats?app|téléphone|telephone|tél\.?|tel\.?)\b/gi, '[contact]');
}

function displayDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return safeText(value);
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function CopyButton({ value, label, onCopy }) {
  if (!value || typeof onCopy !== 'function') return null;
  return (
    <Pressable
      onPress={() => onCopy(value, label)}
      style={styles.copyButton}
      accessibilityRole="button"
      accessibilityLabel={`Copier ${label}`}
      testID={`copy-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      hitSlop={8}
    >
      <Ionicons name="copy-outline" size={16} color={colors.forest} />
    </Pressable>
  );
}

function ReferenceRow({ label, value, onCopy, copyLabel }) {
  const displayValue = value == null ? '' : String(value);
  if (!displayValue) return null;
  return (
    <View style={styles.referenceRow}>
      <View style={styles.referenceTextWrap}>
        <Text style={styles.metaLabel}>{label}</Text>
        <Text style={styles.referenceValue} numberOfLines={2} selectable>{displayValue}</Text>
      </View>
      <CopyButton value={displayValue} label={copyLabel} onCopy={onCopy} />
    </View>
  );
}

function StatusPill({ value, kind = 'neutral' }) {
  if (!value) return null;
  const style = kind === 'good' ? styles.pillGood : kind === 'warm' ? styles.pillWarm : styles.pillNeutral;
  return <View style={[styles.statusPill, style]}><Text style={styles.statusText}>{safeText(value)}</Text></View>;
}

function CoordinateString(coordinates) {
  const latitude = Number(coordinates?.latitude);
  const longitude = Number(coordinates?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
  return `${latitude}, ${longitude}`;
}

export default function SellerOrderDetailView({
  navigation,
  order,
  onCopy,
  onOpenMap,
  onAdvance,
  advanceLabel,
  onCancel,
  paymentMessage,
  paymentStatusLabel,
  paymentStatusKind = 'warm',
  paymentMethodLabel,
  refundStatusLabel,
  onBack,
}) {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const coords = order ? CoordinateString(order.deliveryCoordinates) : '';
  const rawAddress = safeText(order?.address).trim();
  const address = rawAddress.replace(/\s+/g, ' ');
  const recipientName = [
    order?.deliveryRecipient?.firstName,
    order?.deliveryRecipient?.lastName,
  ].map((value) => String(value || '').trim()).filter(Boolean).join(' ');
  const recipientPhone = String(order?.deliveryRecipient?.phone || '').trim();
  const hasMapLocation = Boolean(coords || address);
  const items = Array.isArray(order?.sellerItems) ? order.sellerItems : [];
  const handleBack = typeof onBack === 'function' ? onBack : () => navigation?.goBack?.();

  if (!order) {
    return (
      <View style={[styles.screen, { paddingTop: topInset, paddingBottom: bottomInset }]}>
        <View style={styles.header}>
          <Pressable onPress={handleBack} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Retour">
            <Ionicons name="arrow-back" size={21} color={colors.forest} />
          </Pressable>
          <Text style={styles.headerTitle}>Commande</Text>
        </View>
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}><Ionicons name="receipt-outline" size={25} color={colors.forest} /></View>
          <Text style={styles.emptyTitle}>Commande indisponible</Text>
          <Text style={styles.emptyCopy}>Revenez à la liste pour choisir une commande.</Text>
        </View>
      </View>
    );
  }

  const reference = order.orderReference || '';
  const date = displayDate(order.createdAt || order.date);
  const paymentState = safeText(paymentStatusLabel || order.paymentStatus || '');
  const paymentMethod = safeText(paymentMethodLabel || order.pay || '');
  const refundState = safeText(refundStatusLabel || order.refundStatus || '');
  const paymentNotice = safeText(paymentMessage);
  const paymentConfirmed = isVerifiedPayment(order);
  const paymentHeadline = paymentConfirmed
    ? 'Paiement confirmé'
    : order.pay === 'cash' && order.paymentStatus === 'not_due'
      ? 'Paiement à la livraison'
      : paymentState || 'Paiement à vérifier';
  const itemSubtotal = items.reduce(
    (sum, item) => sum + (Number(item?.unitPrice) || 0) * Math.max(Number(item?.q) || 1, 1),
    0,
  );
  const deliveryFee = Number(order.deliveryFee) || 0;
  const protectionFee = Number(order.protectionFee) || 0;
  const discount = Number(order.discount) || 0;
  const orderTotal = order.total != null && Number.isFinite(Number(order.total))
    ? Number(order.total)
    : Number(order.sellerAmount) || 0;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <Pressable onPress={handleBack} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Retour">
          <Ionicons name="arrow-back" size={21} color={colors.forest} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>Détails de la commande</Text>
        <View style={styles.headerActionSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 160 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.orderStatusRow}>
          <View style={styles.dateLine}>
            <Ionicons name="time-outline" size={15} color={colors.muted} />
            <Text style={styles.orderDate}>{date || 'Date non renseignée'}</Text>
          </View>
          <StatusPill value={order.status || 'En attente'} kind="warm" />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Références &amp; Paiement</Text>
          <View style={styles.referenceList}>
            <ReferenceRow label="Réf. commande" value={reference} onCopy={onCopy} copyLabel="référence de commande" />
            <ReferenceRow label="Réf. paiement" value={order.paymentReference} onCopy={onCopy} copyLabel="référence de paiement" />
            <ReferenceRow label="Réf. transaction" value={order.transactionReference} onCopy={onCopy} copyLabel="référence de transaction" />
          </View>
          <View style={styles.paymentSummary}>
            <Text style={styles.metaLabel}>Statut du paiement</Text>
            <View style={styles.paymentStatusLine}>
              <Ionicons
                name={paymentConfirmed ? 'checkmark-circle' : 'time-outline'}
                size={17}
                color={paymentConfirmed || paymentStatusKind === 'good' ? settingsPalette.accent : '#A9781F'}
              />
              <Text style={styles.paymentStatusText}>{paymentHeadline}</Text>
            </View>
            {!!paymentMethod && <Text style={styles.paymentMethodText}>Moyen de paiement : {paymentMethod}</Text>}
            {!!refundState && <Text style={styles.refundStatusText}>{refundState}</Text>}
          </View>
          {!!paymentNotice && (
            <View style={styles.paymentNote}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.forest} />
              <Text style={styles.paymentNoteText}>{paymentNotice}</Text>
            </View>
          )}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.sectionTitle}>Articles commandés</Text>
            <View style={styles.itemCount}><Text style={styles.itemCountText}>{items.length}</Text></View>
          </View>
          {items.length ? (
            <>
              {items.map((item, index) => {
                const name = safeText(item?.p?.name || 'Produit');
                const variant = safeText(item?.p?.selectedVariant?.label);
                const quantity = Math.max(Number(item?.q) || 1, 1);
                const unitPrice = Number(item?.unitPrice) || 0;
                const lineTotal = unitPrice * quantity;
                const productImage = item?.p?.image || item?.p?.images?.[0] || item?.p?.gallery?.[0];
                const copyValue = [name, variant, `Quantité : ${quantity}`, `Prix : ${formatMoney(lineTotal)}`].filter(Boolean).join(' · ');
                return (
                  <View key={`${item?.p?.id || 'item'}-${index}`} style={[styles.itemCard, index === items.length - 1 && styles.itemCardLast]}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName} numberOfLines={2}>{name}</Text>
                      {!!variant && <Text style={styles.itemVariant}>{variant}</Text>}
                      <View style={styles.itemMeta}>
                        <Text style={styles.itemQuantity}>Quantité : {quantity}</Text>
                        <Text style={styles.itemMetaDot}>·</Text>
                        <Text style={styles.itemUnit}>{formatMoney(unitPrice)}</Text>
                      </View>
                      <Text style={styles.itemLineTotal}>Total ligne : {formatMoney(lineTotal)}</Text>
                    </View>
                    <View style={styles.itemActions}>
                      <Img uri={productImage} icon={item?.p?.icon || 'cube-outline'} size={19} style={styles.itemImage} resizeMode="cover" preview={false} />
                      <CopyButton value={copyValue} label={`article ${index + 1}`} onCopy={onCopy} />
                    </View>
                  </View>
                );
              })}
              <View style={styles.orderTotals}>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Sous-total de vos articles</Text>
                  <Text style={styles.totalValue}>{formatMoney(itemSubtotal)}</Text>
                </View>
                {order.deliveryRequired !== false && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Livraison de la commande</Text>
                    <Text style={styles.totalValue}>{deliveryFee > 0 ? formatMoney(deliveryFee) : 'Offerte'}</Text>
                  </View>
                )}
                {discount > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Réduction sur la commande</Text>
                    <Text style={styles.totalValue}>−{formatMoney(discount)}</Text>
                  </View>
                )}
                {protectionFee > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Frais de protection</Text>
                    <Text style={styles.totalValue}>{formatMoney(protectionFee)}</Text>
                  </View>
                )}
                <View style={[styles.totalRow, styles.grandTotalRow]}>
                  <Text style={styles.grandTotalLabel}>Total de la commande</Text>
                  <Text style={styles.grandTotalValue}>{formatMoney(orderTotal)}</Text>
                </View>
              </View>
            </>
          ) : (
            <View style={styles.missingInfo}><Text style={styles.missingInfoText}>Aucun article vendeur à préparer.</Text></View>
          )}
        </View>

        {order.deliveryRequired === false ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Commande numérique</Text>
            <Text style={styles.sectionCaption}>Aucune adresse de livraison n’est requise.</Text>
          </View>
        ) : (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Livraison</Text>
            {!!(recipientName || recipientPhone) && (
              <View style={styles.recipientPanel}>
                <View style={styles.recipientHeading}>
                  <Ionicons name="person-outline" size={17} color={colors.forest} />
                  <Text style={styles.recipientTitle}>Destinataire</Text>
                </View>
                {!!recipientName && <Text style={styles.recipientName} selectable>{recipientName}</Text>}
                {!!recipientPhone && (
                  <ReferenceRow
                    label="Téléphone de livraison"
                    value={recipientPhone}
                    onCopy={onCopy}
                    copyLabel="téléphone de livraison"
                  />
                )}
              </View>
            )}
            {address ? (
              <View style={styles.addressPanel}>
                <View style={styles.addressHeading}>
                  <Ionicons name="location-outline" size={19} color={colors.forest} />
                  <Text style={styles.addressText} selectable>{address}</Text>
                </View>
                <CopyButton value={address} label="adresse de livraison" onCopy={onCopy} />
              </View>
            ) : coords ? (
              <View style={styles.missingInfo}><Text style={styles.missingInfoText}>Une position GPS est disponible pour la livraison.</Text></View>
            ) : (
              <View style={styles.missingInfo}><Text style={styles.missingInfoText}>Aucune adresse de livraison disponible.</Text></View>
            )}
            {!!coords && (
              <View style={styles.coordinateRow}>
                <View style={styles.coordinateCopy}>
                  <Ionicons name="navigate-outline" size={15} color={colors.muted} />
                  <Text style={styles.coordinateValue} numberOfLines={1}>{coords}</Text>
                </View>
                <CopyButton value={coords} label="coordonnées" onCopy={onCopy} />
              </View>
            )}
            {hasMapLocation && typeof onOpenMap === 'function' && (
              <Pressable onPress={onOpenMap} style={styles.mapButton} accessibilityRole="button" accessibilityLabel="Ouvrir l’adresse de livraison dans la carte" testID="open-delivery-map">
                <View style={styles.mapIcon}><Ionicons name="location" size={17} color={colors.forest} /></View>
                <View style={styles.mapCopy}>
                  <Text style={styles.mapTitle}>Localisation de livraison</Text>
                  <Text style={styles.mapSubtitle} numberOfLines={1}>{address || coords}</Text>
                </View>
                <Ionicons name="arrow-up-right" size={18} color={colors.forest} />
              </Pressable>
            )}
          </View>
        )}

        {!!order.cancellationReason && (
          <View style={styles.cancelNote}>
            <Ionicons name="information-circle-outline" size={17} color="#9A5A34" />
            <View style={styles.cancelNoteCopy}>
              <Text style={styles.cancelNoteLabel}>Motif d’annulation</Text>
              <Text style={styles.cancelNoteText}>{safeText(order.cancellationReason)}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {(typeof onAdvance === 'function' || typeof onCancel === 'function') && (
        <View style={[styles.actionDock, { paddingBottom: bottomInset + 10 }]}>
          {typeof onAdvance === 'function' && (
            <Pressable onPress={onAdvance} style={styles.advanceButton} accessibilityRole="button" testID="advance-seller-order">
              <Text style={styles.advanceButtonText}>{advanceLabel || 'Faire avancer la commande'}</Text>
            </Pressable>
          )}
          {typeof onCancel === 'function' && (
            <Pressable onPress={onCancel} style={styles.cancelButton} accessibilityRole="button" testID="cancel-seller-order">
              <Text style={styles.cancelButtonText}>Annuler la commande</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 55,
    paddingHorizontal: 15,
    paddingBottom: 10,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, color: colors.forest, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  headerActionSpacer: { width: 38 },
  content: { paddingHorizontal: 15, paddingTop: 12 },
  orderStatusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11, paddingHorizontal: 2 },
  dateLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  orderDate: { color: colors.muted, fontSize: 11 },
  statusPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, maxWidth: '100%' },
  pillNeutral: { backgroundColor: '#E9F0EA' },
  pillGood: { backgroundColor: colors.softGreen },
  pillWarm: { backgroundColor: '#F8EBCB' },
  statusText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 11,
  },
  sectionTitle: { color: colors.forest, fontSize: 15, fontWeight: '800', marginBottom: 10 },
  sectionCaption: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  copyButton: {
    width: 30, height: 30, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.softGreen,
  },
  missingInfo: { backgroundColor: colors.canvas, borderRadius: 13, padding: 13 },
  missingInfoText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  referenceList: { borderTopWidth: 1, borderTopColor: colors.line },
  referenceRow: {
    minHeight: 47,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
  },
  referenceTextWrap: { flex: 1, paddingRight: 10 },
  metaLabel: { color: colors.muted, fontSize: 11, marginBottom: 2 },
  referenceValue: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  paymentSummary: { paddingTop: 11, paddingBottom: 3 },
  paymentStatusLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  paymentStatusText: { color: colors.forest, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  paymentMethodText: { color: colors.forest, fontSize: 12, marginTop: 7 },
  refundStatusText: { color: colors.muted, fontSize: 11, lineHeight: 15, marginTop: 6 },
  recipientPanel: { paddingHorizontal: 10, paddingTop: 9, paddingBottom: 3, marginBottom: 9, borderRadius: 11, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line },
  recipientHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  recipientTitle: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  recipientName: { color: colors.forest, fontSize: 13, fontWeight: '700', marginBottom: 3 },
  paymentNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#F1F6E9', borderRadius: 10, padding: 10, marginTop: 9,
  },
  paymentNoteText: { color: colors.forest, fontSize: 11, lineHeight: 16, flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemCount: { minWidth: 25, height: 25, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen, marginBottom: 10 },
  itemCountText: { color: colors.forest, fontWeight: '800', fontSize: 11 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  itemCardLast: { borderBottomWidth: 0 },
  itemInfo: { flex: 1, paddingRight: 10 },
  itemName: { color: colors.forest, fontSize: 13, fontWeight: '800', lineHeight: 18 },
  itemVariant: { color: colors.muted, fontSize: 11, marginTop: 3 },
  itemMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 6 },
  itemQuantity: { color: colors.muted, fontSize: 11 },
  itemMetaDot: { color: colors.muted, fontSize: 12, marginHorizontal: 5 },
  itemUnit: { color: colors.muted, fontSize: 11 },
  itemLineTotal: { color: colors.forest, fontSize: 11, fontWeight: '700', marginTop: 5 },
  itemActions: { alignItems: 'center', gap: 6 },
  itemImage: { width: 48, height: 48, borderRadius: 9, backgroundColor: colors.canvas },
  orderTotals: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, marginTop: 2 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 4 },
  totalLabel: { color: colors.muted, fontSize: 11, flex: 1 },
  totalValue: { color: colors.forest, fontSize: 11, fontWeight: '600' },
  grandTotalRow: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 5, paddingTop: 9 },
  grandTotalLabel: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  grandTotalValue: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  addressPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 11,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.line,
  },
  addressHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, flex: 1 },
  addressText: { color: colors.forest, fontSize: 12, fontWeight: '600', lineHeight: 18, flex: 1 },
  coordinateRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 8, marginTop: 8, borderTopWidth: 1, borderTopColor: colors.line,
  },
  coordinateCopy: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, paddingRight: 8 },
  coordinateValue: { color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'], flex: 1 },
  mapButton: {
    marginTop: 9,
    minHeight: 58,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  mapIcon: { width: 33, height: 33, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  mapCopy: { flex: 1, minWidth: 0 },
  mapTitle: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  mapSubtitle: { color: colors.muted, fontSize: 10, marginTop: 3 },
  cancelNote: { flexDirection: 'row', gap: 8, backgroundColor: '#FFF4EA', borderRadius: 14, padding: 12, marginTop: 12 },
  cancelNoteCopy: { flex: 1 },
  cancelNoteLabel: { color: '#8A4E2B', fontSize: 10, fontWeight: '800' },
  cancelNoteText: { color: '#6F4A36', fontSize: 12, lineHeight: 17, marginTop: 3 },
  actionDock: {
    position: 'absolute',
    left: 0, right: 0, bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 11,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: 8,
  },
  advanceButton: {
    minHeight: 46,
    width: '100%',
    borderRadius: 10,
    paddingHorizontal: 16,
    backgroundColor: settingsPalette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  advanceButtonText: { color: colors.white, fontSize: 13, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  cancelButton: { minHeight: 44, width: '100%', borderRadius: 10, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: '#D9A5A5' },
  cancelButtonText: { color: '#A13D3D', fontSize: 12, fontWeight: '800' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34 },
  emptyIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  emptyCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
});
