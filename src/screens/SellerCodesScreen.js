import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration, SelectField } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';
import { getShopProducts, getShopRecords } from '../sellerShops.mjs';

export function SellerCodes({ navigation }) {
  const { sv, addCode, updateCode, removeCode } = useCart();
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
      <SellerNotice title="Codes de réduction">
        Activez un code pour l’afficher uniquement sur les produits concernés et le proposer au paiement. Les réglages restent locaux à cette session.
      </SellerNotice>

      <SellerSectionTitle>{editingId ? 'Modifier le code' : 'Créer un code'}</SellerSectionTitle>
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
        icon="save-outline"
        tone="orange"
        onPress={save}
      />
      {editingId && <Btn light tone="red" t="Annuler la modification" icon="close-outline" onPress={reset} />}

      <SellerSectionTitle>Mes codes · {sellerCodes.length}</SellerSectionTitle>
      {sellerCodes.length === 0 ? (
        <View style={s.empty}>
          <EmptyStateIllustration variant="default" width={136} height={100} />
          <Text style={s.helper}>Aucun code de réduction préparé.</Text>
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
        return (
          <View key={coupon.id} style={s.couponCard}>
            <View style={s.tagIcon}><Ionicons name="pricetag-outline" size={20} color="#965020" /></View>
            <View style={s.couponCopy}>
              <Text style={s.couponCode}>{coupon.code}</Text>
              <Text style={s.couponMeta}>{description} · {coverage}</Text>
              <Text style={coupon.status === 'active' ? s.activeStatus : s.draft}>
                {coupon.status === 'active' ? 'Actif · proposé sur les produits concernés' : 'Inactif · visible uniquement par vous'}
              </Text>
            </View>
            <Pressable
              onPress={() => updateCode(coupon.id, { status: coupon.status === 'active' ? 'draft' : 'active' })}
              style={[s.statusButton, coupon.status === 'active' ? s.statusButtonActive : s.statusButtonDraft]}
              accessibilityRole="button"
              accessibilityLabel={coupon.status === 'active' ? `Désactiver le code ${coupon.code}` : `Activer le code ${coupon.code}`}
            >
              <Ionicons name={coupon.status === 'active' ? 'pause-outline' : 'play-outline'} size={15} color={coupon.status === 'active' ? colors.forest : colors.white} />
              <Text style={[s.statusButtonText, coupon.status === 'active' && s.statusButtonTextActive]}>
                {coupon.status === 'active' ? 'Désactiver' : 'Activer'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => edit(coupon)}
              style={[s.iconButton, s.iconButtonBlue]}
              accessibilityRole="button"
              accessibilityLabel={`Modifier le code ${coupon.code}`}
            >
              <Ionicons name="create-outline" size={20} color={colors.forest} />
            </Pressable>
            <Pressable
              onPress={() => confirmAction({
                title: 'Supprimer ce code ?',
                message: `${coupon.code} sera retiré de vos brouillons.`,
                confirmLabel: 'Supprimer',
                icon: 'pricetag-outline',
                onConfirm: () => removeCode(coupon.id),
              })}
              style={[s.iconButton, s.iconButtonRed]}
              accessibilityRole="button"
              accessibilityLabel={`Supprimer le code ${coupon.code}`}
            >
              <Ionicons name="trash-outline" size={19} color="#B33D43" />
            </Pressable>
          </View>
        );
      })}
    </SellerPage>
  );
}

const s = StyleSheet.create({
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  error: { padding: 10, borderRadius: 10, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  empty: { alignItems: 'center', gap: 7, padding: 18, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  couponCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  tagIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FBE8D9', alignItems: 'center', justifyContent: 'center' },
  couponCopy: { flex: 1, minWidth: 0, gap: 3 },
  couponCode: { color: colors.forest, fontSize: 13, fontWeight: '900', letterSpacing: 0.8 },
  couponMeta: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  draft: { color: '#8A701F', fontSize: 9, fontWeight: '700' },
  activeStatus: { color: '#16844A', fontSize: 9, fontWeight: '800' },
  statusButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, minHeight: 32, borderRadius: 10, backgroundColor: '#477A86' },
  statusButtonDraft: { backgroundColor: '#477A86' },
  statusButtonActive: { backgroundColor: colors.softGreen },
  statusButtonText: { color: colors.white, fontSize: 9, fontWeight: '800' },
  statusButtonTextActive: { color: colors.forest },
  iconButton: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  iconButtonBlue: { backgroundColor: '#E2EEF0', borderRadius: 10 },
  iconButtonRed: { backgroundColor: '#FCE8E9', borderRadius: 10 },
});
