import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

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

function CopyButton({ value, label, onCopy, light = false }) {
  if (!value || typeof onCopy !== 'function') return null;
  return (
    <Pressable
      onPress={() => onCopy(value, label)}
      style={[styles.copyButton, light && styles.copyButtonLight]}
      accessibilityRole="button"
      accessibilityLabel={`Copier ${label}`}
      testID={`copy-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      hitSlop={8}
    >
      <Ionicons name="copy-outline" size={16} color={light ? colors.white : colors.forest} />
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

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <Pressable onPress={handleBack} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Retour">
          <Ionicons name="arrow-back" size={21} color={colors.forest} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerEyebrow}>ESPACE VENDEUR</Text>
          <Text style={styles.headerTitle}>Préparer la commande</Text>
        </View>
        <View style={styles.headerMark}><Ionicons name="receipt-outline" size={19} color={colors.forest} /></View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 112 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.orderHero}>
          <View style={styles.heroTopline}>
            <Text style={styles.heroEyebrow}>COMMANDE</Text>
            <StatusPill value={order.status || 'Enregistrée'} />
          </View>
          <View style={styles.heroReferenceLine}>
            <Text style={styles.heroReference} numberOfLines={1}>{reference || 'Référence commande indisponible'}</Text>
            <CopyButton value={reference} label="référence de commande" onCopy={onCopy} light />
          </View>
          <View style={styles.heroFoot}>
            <Ionicons name="time-outline" size={15} color="#D3E4D8" />
            <Text style={styles.heroDate}>{date || 'Date non renseignée'}</Text>
          </View>
        </View>

        {order.deliveryRequired === false ? (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeading}>
              <View style={styles.sectionIcon}><Ionicons name="cloud-outline" size={18} color={colors.forest} /></View>
              <View style={styles.sectionHeadingCopy}>
                <Text style={styles.sectionTitle}>Commande numérique</Text>
                <Text style={styles.sectionCaption}>Aucune adresse de livraison n’est requise.</Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeading}>
              <View style={styles.sectionIcon}><Ionicons name="navigate-outline" size={18} color={colors.forest} /></View>
              <View style={styles.sectionHeadingCopy}>
                <Text style={styles.sectionTitle}>Livraison</Text>
                <Text style={styles.sectionCaption}>Adresse transmise pour cette commande</Text>
              </View>
            </View>
            {address ? (
              <View style={styles.addressPanel}>
                <View style={styles.addressCopy}>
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
                  <Ionicons name="map-outline" size={15} color={colors.muted} />
                  <Text style={styles.coordinateValue} numberOfLines={1}>{coords}</Text>
                </View>
                <CopyButton value={coords} label="coordonnées" onCopy={onCopy} />
              </View>
            )}
            {hasMapLocation && typeof onOpenMap === 'function' && (
              <Pressable onPress={onOpenMap} style={styles.mapButton} accessibilityRole="button" testID="open-delivery-map">
                <Ionicons name="map-outline" size={17} color={colors.forest} />
                <Text style={styles.mapButtonText}>Voir sur la carte</Text>
                <Ionicons name="arrow-up-right" size={15} color={colors.forest} />
              </Pressable>
            )}
          </View>
        )}

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <View style={styles.sectionIcon}><Ionicons name="receipt-outline" size={18} color={colors.forest} /></View>
            <View style={styles.sectionHeadingCopy}>
              <Text style={styles.sectionTitle}>Suivi & paiement</Text>
              <Text style={styles.sectionCaption}>Références utiles au suivi vendeur</Text>
            </View>
          </View>
          <View style={styles.referenceList}>
            <ReferenceRow label="Transaction" value={order.transactionReference} copyLabel="référence de transaction" onCopy={onCopy} />
            <ReferenceRow label="Paiement" value={order.paymentReference} copyLabel="référence de paiement" onCopy={onCopy} />
          </View>
          {(paymentState || paymentMethod || refundState) && (
            <View style={styles.paymentPills}>
              <StatusPill value={paymentState && `Paiement · ${paymentState}`} kind={paymentStatusKind} />
              <StatusPill value={paymentMethod && `Mode · ${paymentMethod}`} />
              <StatusPill value={refundState && `Remboursement · ${refundState}`} kind="warm" />
            </View>
          )}
          {!!paymentNotice && (
            <View style={styles.paymentNote}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.forest} />
              <Text style={styles.paymentNoteText}>{paymentNotice}</Text>
            </View>
          )}
        </View>

        <View style={styles.itemsHeading}>
          <View>
            <Text style={styles.sectionTitle}>À préparer</Text>
            <Text style={styles.sectionCaption}>{items.length} article{items.length === 1 ? '' : 's'} de votre boutique</Text>
          </View>
          <View style={styles.itemCount}><Text style={styles.itemCountText}>{items.length}</Text></View>
        </View>
        {items.length ? items.map((item, index) => {
          const name = safeText(item?.p?.name || 'Produit');
          const variant = safeText(item?.p?.selectedVariant?.label);
          const quantity = Math.max(Number(item?.q) || 1, 1);
          const unitPrice = Number(item?.unitPrice) || 0;
          const lineTotal = unitPrice * quantity;
          const copyValue = [name, variant, `Quantité : ${quantity}`, `Prix : ${formatMoney(lineTotal)}`].filter(Boolean).join(' · ');
          return (
            <View key={`${item?.p?.id || 'item'}-${index}`} style={styles.itemCard}>
              <View style={styles.itemIndex}><Text style={styles.itemIndexText}>{String(index + 1).padStart(2, '0')}</Text></View>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName} numberOfLines={2}>{name}</Text>
                {!!variant && <Text style={styles.itemVariant}>{variant}</Text>}
                <View style={styles.itemMeta}>
                  <Text style={styles.itemQuantity}>Qté {quantity}</Text>
                  <View style={styles.itemDot} />
                  <Text style={styles.itemUnit}>{formatMoney(unitPrice)} / unité</Text>
                </View>
              </View>
              <View style={styles.itemPriceSide}>
                <Text style={styles.itemPrice}>{formatMoney(lineTotal)}</Text>
                <CopyButton value={copyValue} label={`article ${index + 1}`} onCopy={onCopy} />
              </View>
            </View>
          );
        }) : (
          <View style={styles.missingInfo}><Text style={styles.missingInfoText}>Aucun article vendeur à préparer.</Text></View>
        )}

        <View style={styles.totalCard}>
          <View style={styles.totalLabelWrap}>
            <Text style={styles.totalEyebrow}>TOTAL DE VOS ARTICLES</Text>
            <Text style={styles.totalLabel}>Montant des articles</Text>
          </View>
          <Text style={styles.totalAmount}>{formatMoney(order.sellerAmount)}</Text>
        </View>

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
          {typeof onCancel === 'function' && (
            <Pressable onPress={onCancel} style={styles.cancelButton} accessibilityRole="button" testID="cancel-seller-order">
              <Text style={styles.cancelButtonText}>Annuler</Text>
            </Pressable>
          )}
          {typeof onAdvance === 'function' && (
            <Pressable onPress={onAdvance} style={styles.advanceButton} accessibilityRole="button" testID="advance-seller-order">
              <Text style={styles.advanceButtonText}>{advanceLabel || 'Faire avancer la commande'}</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.forest} />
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
    paddingHorizontal: 18,
    paddingBottom: 13,
    backgroundColor: colors.canvas,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  headerCopy: { flex: 1, marginLeft: 12 },
  headerEyebrow: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.45 },
  headerTitle: { color: colors.forest, fontSize: 18, fontWeight: '800', marginTop: 2 },
  headerMark: {
    width: 39, height: 39, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.softGreen,
  },
  content: { paddingHorizontal: 16, paddingTop: 4 },
  orderHero: {
    backgroundColor: colors.forest,
    borderRadius: 23,
    padding: 18,
    marginBottom: 13,
  },
  heroTopline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroEyebrow: { color: '#C5D9CC', fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  heroReferenceLine: { flexDirection: 'row', alignItems: 'center', marginTop: 9 },
  heroReference: { color: colors.white, fontSize: 25, fontWeight: '800', letterSpacing: 0.25, flex: 1 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  heroDate: { color: '#D3E4D8', fontSize: 12 },
  statusPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, maxWidth: '100%' },
  pillNeutral: { backgroundColor: '#E9F0EA' },
  pillGood: { backgroundColor: colors.softGreen },
  pillWarm: { backgroundColor: '#F8EBCB' },
  statusText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#EAECE6',
    padding: 15,
    marginBottom: 12,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  sectionIcon: {
    width: 35, height: 35, borderRadius: 12,
    backgroundColor: colors.softGreen,
    alignItems: 'center', justifyContent: 'center',
  },
  sectionHeadingCopy: { marginLeft: 10, flex: 1 },
  sectionTitle: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  sectionCaption: { color: colors.muted, fontSize: 11, marginTop: 3 },
  addressPanel: {
    backgroundColor: colors.canvas,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ECEFE8',
  },
  addressCopy: { flex: 1, paddingRight: 8 },
  addressText: { color: colors.forest, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  copyButton: {
    width: 34, height: 34, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.softGreen,
  },
  copyButtonLight: { backgroundColor: 'rgba(255,255,255,0.13)', marginLeft: 9 },
  missingInfo: { backgroundColor: colors.canvas, borderRadius: 13, padding: 13 },
  missingInfoText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  coordinateRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 10, marginTop: 10, borderTopWidth: 1, borderTopColor: colors.line,
  },
  coordinateCopy: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, paddingRight: 8 },
  coordinateValue: { color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'], flex: 1 },
  mapButton: {
    marginTop: 10,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: '#F1F6E9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mapButtonText: { color: colors.forest, fontSize: 12, fontWeight: '800', flex: 1 },
  referenceList: { borderTopWidth: 1, borderTopColor: colors.line },
  referenceRow: {
    minHeight: 59,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
  },
  referenceTextWrap: { flex: 1, paddingRight: 10 },
  metaLabel: { color: colors.muted, fontSize: 10, fontWeight: '700', marginBottom: 3 },
  referenceValue: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  paymentPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 11 },
  paymentNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#F1F6E9', borderRadius: 12, padding: 10, marginTop: 11,
  },
  paymentNoteText: { color: colors.forest, fontSize: 11, lineHeight: 16, flex: 1 },
  itemsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 8, marginBottom: 10 },
  itemCount: { minWidth: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softGreen },
  itemCountText: { color: colors.forest, fontWeight: '800', fontSize: 12 },
  itemCard: {
    backgroundColor: colors.white,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#EAECE6',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  itemIndex: { width: 29, height: 29, borderRadius: 10, backgroundColor: '#F0F4E9', alignItems: 'center', justifyContent: 'center' },
  itemIndexText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  itemInfo: { flex: 1, paddingHorizontal: 9 },
  itemName: { color: colors.forest, fontSize: 13, fontWeight: '800', lineHeight: 18 },
  itemVariant: { color: colors.muted, fontSize: 11, marginTop: 3 },
  itemMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  itemQuantity: { color: colors.forest, fontWeight: '700', fontSize: 10 },
  itemDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.muted, marginHorizontal: 6 },
  itemUnit: { color: colors.muted, fontSize: 10 },
  itemPriceSide: { alignItems: 'flex-end', gap: 7 },
  itemPrice: { color: colors.forest, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  totalCard: {
    marginTop: 3,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.softGreen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#DAE9C7',
  },
  totalLabelWrap: { flex: 1, paddingRight: 8 },
  totalEyebrow: { color: colors.muted, fontSize: 9, letterSpacing: 1.1, fontWeight: '800' },
  totalLabel: { color: colors.forest, fontSize: 12, fontWeight: '700', marginTop: 4 },
  totalAmount: { color: colors.forest, fontSize: 17, fontWeight: '900', textAlign: 'right' },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  advanceButton: {
    minHeight: 48,
    flex: 1,
    borderRadius: 15,
    paddingHorizontal: 15,
    backgroundColor: colors.green,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  advanceButtonText: { color: colors.forest, fontSize: 13, fontWeight: '900', flexShrink: 1, textAlign: 'center' },
  cancelButton: { minHeight: 48, borderRadius: 15, paddingHorizontal: 15, justifyContent: 'center', backgroundColor: '#FFF0EC', borderWidth: 1, borderColor: '#F3D7CF' },
  cancelButtonText: { color: '#A13D3D', fontSize: 12, fontWeight: '800' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34 },
  emptyIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  emptyCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
});
