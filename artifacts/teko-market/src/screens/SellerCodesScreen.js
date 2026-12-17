import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { accent, colors, tints } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, SelectField } from '../ui';
import { SellerField, SellerNotice, SellerPage } from './SellerShared';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';

export function SellerCodes({ navigation }) {
  const { sv, addCode, updateCode, removeCode, refreshSellerCodes } = useCart();
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const products = getShopProducts(sv.products, sv.shop?.id, shopCount);
  const sellerCodes = getShopRecords(sv.sellerCodes, sv.shop?.id, shopCount);
  const [code, setCode] = useState('');
  const [type, setType] = useState('percent');
  const [value, setValue] = useState('10');
  const [scope, setScope] = useState('shop');
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setStatsLoading(true);
    setStatsError(false);
    refreshSellerCodes()
      .catch(() => { if (active) setStatsError(true); })
      .finally(() => { if (active) setStatsLoading(false); });
    return () => { active = false; };
  }, [refreshSellerCodes]));

  const reset = () => {
    setCode('');
    setType('percent');
    setValue('10');
    setScope('shop');
    setSelectedProducts([]);
    setEditingId(null);
    setError('');
  };

  const edit = (coupon) => {
    setEditingId(coupon.id);
    setCode(coupon.code);
    setType(coupon.type || 'percent');
    setValue(String(coupon.value ?? coupon.pct ?? ''));
    setScope(coupon.scope || 'shop');
    setSelectedProducts(coupon.productIds || []);
    setError('');
  };

  const save = async () => {
    const normalizedCode = code.trim().toUpperCase();
    const amount = Number(value);
    if (!sv.shop) return setError('Créez d’abord votre boutique.');
    if (!/^[A-Z0-9_-]{3,24}$/.test(normalizedCode)) {
      return setError('Utilisez 3 à 24 lettres, chiffres, tirets ou tirets bas.');
    }
    if (!Number.isInteger(amount) || amount <= 0) return setError('Saisissez une réduction entière supérieure à 0.');
    if (type === 'percent' && amount > 100) return setError('La réduction en pourcentage ne peut pas dépasser 100 %.');
    if (type === 'fixed' && amount > 100000000) return setError('Le montant saisi est trop élevé.');
    if (scope === 'products' && !selectedProducts.length) return setError('Choisissez au moins un produit.');
    const existingCodes = [...sellerCodes, ...(sv.codes || [])];
    if (existingCodes.some((item) => item.id !== editingId && item.code === normalizedCode)) {
      return setError('Ce code existe déjà.');
    }

    const coupon = {
      code: normalizedCode,
      type,
      value: amount,
      pct: type === 'percent' ? amount : 0,
      currency: type === 'fixed' ? 'XOF' : null,
      scope,
      productIds: scope === 'products' ? selectedProducts : [],
      shopId: sv.shop.id,
      seller: 'me',
      configurationRequired: false,
    };
    const saved = editingId
      ? await updateCode(editingId, coupon)
      : await addCode(coupon);
    if (!saved) return;
    reset();
  };

  const toggleCodeStatus = async (coupon) => {
    if (statusBusyId || coupon.status === 'pending_review') return;
    setStatusBusyId(coupon.id);
    try {
      await updateCode(coupon.id, { status: coupon.status === 'active' ? 'draft' : 'active' });
    } finally {
      setStatusBusyId(null);
    }
  };

  const stats = sellerCodes.reduce((totals, coupon) => {
    totals.active += coupon.status === 'active' ? 1 : 0;
    totals.pending += coupon.status === 'pending_review' ? 1 : 0;
    totals.uses += Number(coupon.stats?.uses) || 0;
    totals.discount += Number(coupon.stats?.discountTotalXof) || 0;
    return totals;
  }, { active: 0, pending: 0, uses: 0, discount: 0 });
  const statsReady = sellerCodes.every((coupon) => (
    coupon.stats
    && Number.isFinite(Number(coupon.stats.uses))
    && Number.isFinite(Number(coupon.stats.paidUses))
    && Number.isFinite(Number(coupon.stats.discountTotalXof))
  ));

  if (!sv.shop) {
    return (
      <SellerPage navigation={navigation} active="more">
        <SellerNotice title="Boutique requise" tone="warning">
          Créez votre boutique avant de préparer un code de réduction.
        </SellerNotice>
        <Btn tone="blue" t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      </SellerPage>
    );
  }

  return (
    <SellerPage navigation={navigation} active="more">
      <View style={s.hero}>
        <View style={s.heroTop}>
          <View style={s.heroIcon}><Ionicons name="pricetags-outline" size={21} color={colors.green} /></View>
          <View style={s.heroLabelWrap}>
            <Text style={s.heroEyebrow}>OUTIL DE FIDÉLISATION</Text>
            <Text style={s.heroShop}>{sv.shop.name}</Text>
          </View>
          <View style={s.heroCount}><Text style={s.heroCountText}>{sellerCodes.length}</Text></View>
        </View>
        <Text style={s.heroTitle}>Des offres qui font revenir vos clients.</Text>
        <Text style={s.heroCopy}>Suivez les résultats de vos codes et gérez leur activation depuis un seul espace.</Text>
      </View>

      <View style={s.sectionHeader}>
        <View style={s.sectionTitleCopy}>
          <Text style={s.sectionEyebrow}>VUE D’ENSEMBLE</Text>
          <Text style={s.sectionTitle}>Performance des codes</Text>
        </View>
        <Pressable
          onPress={() => {
            setStatsLoading(true);
            setStatsError(false);
            refreshSellerCodes()
              .catch(() => setStatsError(true))
              .finally(() => setStatsLoading(false));
          }}
          disabled={statsLoading}
          style={s.refreshButton}
          accessibilityRole="button"
          accessibilityLabel="Actualiser les statistiques des codes"
          testID="button-refresh-seller-codes"
        >
          {statsLoading
            ? <ActivityIndicator size="small" color={colors.forest} />
            : <Ionicons name="refresh-outline" size={18} color={colors.forest} />}
        </Pressable>
      </View>
      {(statsError || !statsReady) && sellerCodes.length > 0 && <SellerNotice title="Statistiques indisponibles" tone="warning">
        Les chiffres d’utilisation ne sont pas encore disponibles. Réessayez plus tard.
      </SellerNotice>}

      <View style={s.statsGrid}>
        <View style={s.statCard}>
          <View style={[s.statIcon, { backgroundColor: colors.softGreen }]}><Ionicons name="checkmark-circle-outline" size={17} color={colors.forest} /></View>
          <Text style={s.statLabel}>Codes actifs</Text>
          <Text style={s.statValue}>{stats.active}</Text>
          <Text style={s.statFoot}>Disponibles aux acheteurs</Text>
        </View>
        <View style={s.statCard}>
          <View style={[s.statIcon, { backgroundColor: tints[1] }]}><Ionicons name="time-outline" size={17} color={accent.gold} /></View>
          <Text style={s.statLabel}>À valider</Text>
          <Text style={s.statValue}>{stats.pending}</Text>
          <Text style={s.statFoot}>Examen de TEKO en cours</Text>
        </View>
        <View style={s.statCard}>
          <View style={[s.statIcon, { backgroundColor: tints[3] }]}><Ionicons name="bag-check-outline" size={17} color={accent.blue} /></View>
          <Text style={s.statLabel}>Commandes</Text>
          <Text style={s.statValue}>{statsReady ? stats.uses : '—'}</Text>
          <Text style={s.statFoot}>Avec un code appliqué</Text>
        </View>
        <View style={s.statCard}>
          <View style={[s.statIcon, { backgroundColor: tints[2] }]}><Ionicons name="trending-down-outline" size={17} color={accent.coral} /></View>
          <Text style={s.statLabel}>Remises confirmées</Text>
          <Text style={[s.statValue, s.statValueMoney]}>{statsReady ? fcfa(stats.discount) : '—'}</Text>
          <Text style={s.statFoot}>Commandes payées non annulées</Text>
        </View>
      </View>
      <Text style={s.statsDisclosure}>
        Les remises confirmées concernent les commandes payées, non annulées et non remboursées. Les anciennes utilisations d’un code identique dans plusieurs boutiques ne sont pas attribuées au hasard.
      </Text>

      <View style={s.sectionHeader}>
        <View style={s.sectionTitleCopy}>
          <Text style={s.sectionEyebrow}>CRÉATION</Text>
          <Text style={s.sectionTitle}>{editingId ? 'Modifier le code' : 'Créer un code'}</Text>
        </View>
        {editingId && <Pressable
          onPress={reset}
          style={s.refreshButton}
          accessibilityRole="button"
          accessibilityLabel="Annuler la modification"
          testID="button-cancel-code-edit"
        ><Ionicons name="close-outline" size={19} color={colors.forest} /></Pressable>}
      </View>
      <View style={s.formCard}>
        <View style={s.formIntro}>
          <Ionicons name="ticket-outline" size={18} color={colors.forest} />
          <Text style={s.formIntroText}>Une offre claire aide les clients à passer commande.</Text>
        </View>
        <SellerField
          label="Code de réduction *"
          placeholder="Ex. BIENVENUE"
          value={code}
          onChangeText={(input) => { setCode(input.toUpperCase()); setError(''); }}
          autoCapitalize="characters"
          maxLength={24}
        />

        <SelectField
          label="Type de réduction"
          value={type}
          options={[{ value: 'percent', label: 'Pourcentage' }, { value: 'fixed', label: 'Montant fixe' }]}
          onChange={(selected) => { setType(selected); setError(''); }}
        />
        <SellerField
          label={type === 'percent' ? 'Réduction (%) *' : 'Montant (FCFA) *'}
          placeholder={type === 'percent' ? 'Ex. 10' : 'Ex. 1000'}
          value={value}
          onChangeText={(input) => { setValue(input.replace(/[^\d]/g, '')); setError(''); }}
          keyboardType="number-pad"
        />

        <SelectField
          label="Portée du code"
          value={scope}
          options={[{ value: 'shop', label: 'Toute la boutique' }, { value: 'products', label: 'Produits choisis' }]}
          onChange={(selected) => { setScope(selected); setError(''); }}
        />
        {scope === 'products' && (
          products.length === 0
            ? <Text style={s.helper}>Ajoutez d’abord des produits à votre catalogue pour choisir leur portée.</Text>
            : <SelectField
              label="Produits concernés *"
              value={selectedProducts}
              options={products.map((product) => ({ value: product.id, label: product.name, description: fcfa(product.price) }))}
              onChange={(selected) => { setSelectedProducts(selected); setError(''); }}
              multiple
              searchable
              placeholder="Choisir un ou plusieurs produits"
            />
        )}

        {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
        <Btn
          t={editingId ? 'Enregistrer les modifications' : 'Enregistrer le code'}
          icon={editingId ? 'checkmark-outline' : 'add-outline'}
          tone="orange"
          onPress={save}
        />
      </View>

      <View style={s.sectionHeader}>
        <View style={s.sectionTitleCopy}>
          <Text style={s.sectionEyebrow}>VOS OFFRES</Text>
          <Text style={s.sectionTitle}>Codes de réduction</Text>
        </View>
        <View style={s.countBadge}><Text style={s.countBadgeText}>{sellerCodes.length}</Text></View>
      </View>
      {sellerCodes.length === 0 ? (
        <View style={s.empty}>
          <View style={s.emptyIcon}><Ionicons name="pricetag-outline" size={24} color={colors.forest} /></View>
          <Text style={s.emptyTitle}>Aucun code pour le moment</Text>
          <Text style={s.helper}>Créez une première offre. Vous pourrez ensuite suivre ses utilisations ici.</Text>
        </View>
      ) : sellerCodes.map((coupon) => {
        const description = coupon.type === 'fixed'
          ? `-${fcfa(coupon.value)}`
          : `-${coupon.value ?? coupon.pct}%`;
        const selectedNames = (coupon.productIds || [])
          .map((id) => products.find((product) => product.id === id)?.name)
          .filter(Boolean);
        const coverage = coupon.scope === 'products'
          ? (selectedNames.length ? selectedNames.join(', ') : 'Sélection à corriger')
          : 'Toute la boutique';
        const status = coupon.status === 'active'
          ? { label: 'Actif', tone: s.statusActive, description: 'Les acheteurs peuvent l’utiliser.' }
          : coupon.status === 'pending_review'
            ? { label: 'En validation', tone: s.statusPending, description: 'L’équipe TEKO examine votre demande.' }
            : coupon.status === 'rejected'
              ? { label: 'À corriger', tone: s.statusRejected, description: 'Modifiez le code avant de demander son activation.' }
              : { label: 'Brouillon', tone: s.statusDraft, description: 'Visible uniquement dans votre espace.' };
        const couponStatsReady = Boolean(coupon.stats)
          && Number.isFinite(Number(coupon.stats?.uses))
          && Number.isFinite(Number(coupon.stats?.paidUses))
          && Number.isFinite(Number(coupon.stats?.discountTotalXof));
        const couponUses = couponStatsReady ? Number(coupon.stats.uses) : '—';
        const paidUses = couponStatsReady ? Number(coupon.stats.paidUses) : '—';
        const discountXof = couponStatsReady ? Number(coupon.stats.discountTotalXof) : null;
        const lastUsedAt = coupon.stats?.lastUsedAt
          ? new Date(coupon.stats.lastUsedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
          : null;
        return (
          <View key={coupon.id} style={s.couponCard} testID={`seller-code-${coupon.id}`}>
            <View style={s.couponTop}>
              <View style={s.tagIcon}><Ionicons name="pricetag-outline" size={19} color={colors.forest} /></View>
              <View style={s.couponCopy}>
                <Text style={s.couponCode} numberOfLines={1}>{coupon.code}</Text>
                <Text style={s.couponMeta}>{description} · {coverage}</Text>
              </View>
              <View style={[s.statusBadge, status.tone]}><Text style={s.statusBadgeText}>{status.label}</Text></View>
            </View>
            <Text style={s.statusDescription}>{status.description}</Text>

            <View style={s.couponStats}>
              <View style={s.couponStat}><Text style={s.couponStatValue}>{couponUses}</Text><Text style={s.couponStatLabel}>Utilisations</Text></View>
              <View style={s.couponStatDivider} />
              <View style={s.couponStat}><Text style={s.couponStatValue}>{paidUses}</Text><Text style={s.couponStatLabel}>Commandes payées</Text></View>
              <View style={s.couponStatDivider} />
              <View style={[s.couponStat, s.couponStatDiscount]}><Text style={s.couponStatValue}>{discountXof == null ? '—' : fcfa(discountXof)}</Text><Text style={s.couponStatLabel}>Remises confirmées</Text></View>
            </View>
            <Text style={s.coverageText} numberOfLines={2}><Ionicons name="layers-outline" size={12} color={colors.muted} /> {coverage}</Text>
            {lastUsedAt && <Text style={s.lastUsed}>Dernière utilisation : {lastUsedAt}</Text>}

            <View style={s.couponActions}>
              <Pressable
                onPress={() => toggleCodeStatus(coupon)}
                disabled={coupon.status === 'pending_review' || statusBusyId === coupon.id}
                style={[
                  s.statusButton,
                  coupon.status === 'active' ? s.statusButtonActive : s.statusButtonDraft,
                  (coupon.status === 'pending_review' || statusBusyId === coupon.id) && s.buttonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={coupon.status === 'active' ? `Désactiver le code ${coupon.code}` : coupon.status === 'pending_review' ? `Le code ${coupon.code} est en validation` : `Demander l’activation du code ${coupon.code}`}
                testID={`button-toggle-code-${coupon.id}`}
              >
                {statusBusyId === coupon.id
                  ? <ActivityIndicator size="small" color={coupon.status === 'active' ? colors.forest : colors.white} />
                  : <Ionicons name={coupon.status === 'active' ? 'pause-outline' : coupon.status === 'pending_review' ? 'time-outline' : 'paper-plane-outline'} size={16} color={coupon.status === 'active' ? colors.forest : colors.white} />}
                <Text style={[s.statusButtonText, coupon.status === 'active' && s.statusButtonTextActive]}>
                  {coupon.status === 'active' ? 'Désactiver' : coupon.status === 'pending_review' ? 'En validation' : 'Demander l’activation'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => edit(coupon)}
                style={s.iconButton}
                accessibilityRole="button"
                accessibilityLabel={`Modifier le code ${coupon.code}`}
                testID={`button-edit-code-${coupon.id}`}
              >
                <Ionicons name="create-outline" size={19} color={colors.forest} />
              </Pressable>
              {coupon.status !== 'active' && <Pressable
                onPress={() => confirmAction({
                  title: 'Supprimer ce code ?',
                  message: `${coupon.code} sera retiré de vos brouillons.`,
                  confirmLabel: 'Supprimer',
                  icon: 'pricetag-outline',
                  onConfirm: () => removeCode(coupon.id),
                })}
                style={[s.iconButton, s.deleteButton]}
                accessibilityRole="button"
                accessibilityLabel={`Supprimer le code ${coupon.code}`}
                testID={`button-delete-code-${coupon.id}`}
              >
                <Ionicons name="trash-outline" size={18} color={accent.coral} />
              </Pressable>}
            </View>
          </View>
        );
      })}
    </SellerPage>
  );
}

const s = StyleSheet.create({
  helper: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  error: { padding: 12, borderRadius: 12, color: colors.forest, backgroundColor: tints[2], fontSize: 12, lineHeight: 18 },
  hero: { padding: 19, marginBottom: 8, borderRadius: 22, backgroundColor: colors.forest, gap: 10 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: `${colors.white}18`, alignItems: 'center', justifyContent: 'center' },
  heroLabelWrap: { flex: 1, minWidth: 0, gap: 2 },
  heroEyebrow: { color: colors.green, fontSize: 9, fontWeight: '900', letterSpacing: 1.3 },
  heroShop: { color: colors.white, fontSize: 12, fontWeight: '700' },
  heroCount: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  heroCountText: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  heroTitle: { maxWidth: 310, color: colors.white, fontSize: 22, fontWeight: '900', lineHeight: 28, letterSpacing: -0.4 },
  heroCopy: { color: `${colors.white}B8`, fontSize: 12, lineHeight: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 18, marginBottom: 10 },
  sectionTitleCopy: { flex: 1, gap: 3 },
  sectionEyebrow: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  sectionTitle: { color: colors.forest, fontSize: 17, fontWeight: '900', letterSpacing: -0.2 },
  refreshButton: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statCard: { flexGrow: 1, flexBasis: '47%', minWidth: 145, minHeight: 128, padding: 13, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 4 },
  statIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  statLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  statValue: { color: colors.forest, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  statValueMoney: { fontSize: 17, letterSpacing: -0.2 },
  statFoot: { color: colors.muted, fontSize: 9, lineHeight: 13 },
  statsDisclosure: { marginTop: 8, color: colors.muted, fontSize: 9, lineHeight: 14 },
  formCard: { padding: 15, borderRadius: 19, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 3 },
  formIntro: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, marginBottom: 7, borderRadius: 13, backgroundColor: colors.softGreen },
  formIntroText: { flex: 1, color: colors.forest, fontSize: 11, fontWeight: '700', lineHeight: 16 },
  countBadge: { minWidth: 30, height: 30, paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  countBadgeText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  empty: { alignItems: 'center', gap: 9, padding: 24, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  emptyIcon: { width: 50, height: 50, borderRadius: 16, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  couponCard: { padding: 14, marginBottom: 10, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 10 },
  couponTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tagIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.softGreen, alignItems: 'center', justifyContent: 'center' },
  couponCopy: { flex: 1, minWidth: 0, gap: 4 },
  couponCode: { color: colors.forest, fontSize: 15, fontWeight: '900', letterSpacing: 0.7 },
  couponMeta: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9 },
  statusBadgeText: { fontSize: 9, fontWeight: '900' },
  statusActive: { backgroundColor: colors.softGreen },
  statusPending: { backgroundColor: tints[1] },
  statusRejected: { backgroundColor: tints[2] },
  statusDraft: { backgroundColor: tints[3] },
  statusDescription: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  couponStats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, gap: 8 },
  couponStat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 3 },
  couponStatDiscount: { flex: 1.2 },
  couponStatValue: { color: colors.forest, fontSize: 13, fontWeight: '900', textAlign: 'center' },
  couponStatLabel: { color: colors.muted, fontSize: 8, lineHeight: 11, textAlign: 'center' },
  couponStatDivider: { width: 1, height: 28, backgroundColor: colors.line },
  coverageText: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  lastUsed: { color: colors.muted, fontSize: 9, fontWeight: '600' },
  couponActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, minHeight: 42, borderRadius: 13, backgroundColor: colors.forest },
  statusButtonDraft: { backgroundColor: colors.forest },
  statusButtonActive: { backgroundColor: colors.softGreen },
  statusButtonText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  statusButtonTextActive: { color: colors.forest },
  buttonDisabled: { opacity: 0.55 },
  iconButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.surface },
  deleteButton: { backgroundColor: tints[2] },
});
