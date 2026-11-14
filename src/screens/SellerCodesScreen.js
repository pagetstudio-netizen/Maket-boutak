import React, { useState } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn } from '../ui';
import { SellerField, SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';

export function SellerCodes({ navigation }) {
  const { sv, addCode, updateCode, removeCode } = useCart();
  const products = sv.products || [];
  const sellerCodes = sv.sellerCodes || [];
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

  const save = () => {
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
      return setError('Ce code existe déjà dans vos brouillons.');
    }

    const coupon = {
      code: normalizedCode,
      type,
      value: amount,
      pct: type === 'percent' ? amount : 0,
      currency: type === 'fixed' ? 'XOF' : null,
      scope,
      productIds: scope === 'products' ? selectedProducts : [],
      seller: 'me',
      configurationRequired: false,
    };
    if (editingId) updateCode(editingId, coupon);
    else addCode(coupon);
    reset();
  };

  const toggleProduct = (id) => {
    setSelectedProducts((current) => current.includes(id)
      ? current.filter((productId) => productId !== id)
      : [...current, id]);
    setError('');
  };

  if (!sv.shop) {
    return (
      <SellerPage navigation={navigation} active="codes">
        <SellerNotice title="Boutique requise" tone="warning">
          Créez votre boutique avant de préparer un code de réduction.
        </SellerNotice>
        <Btn t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      </SellerPage>
    );
  }

  return (
    <SellerPage navigation={navigation} active="codes">
      <SellerNotice title="Codes en brouillon">
        Ces codes sont enregistrés localement pour préparer votre catalogue. Ils ne sont pas appliqués au panier ni au paiement client.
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

      <Text style={s.label}>Type de réduction</Text>
      <View style={s.optionRow}>
        {[
          ['percent', 'Pourcentage'],
          ['fixed', 'Montant fixe'],
        ].map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => { setType(key); setError(''); }}
            style={[s.option, type === key && s.optionSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: type === key }}
          >
            <Text style={[s.optionText, type === key && s.optionTextSelected]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <SellerField
        label={type === 'percent' ? 'Réduction (%) *' : 'Montant (FCFA) *'}
        placeholder={type === 'percent' ? 'Ex. 10' : 'Ex. 1000'}
        value={value}
        onChangeText={(input) => { setValue(input.replace(/[^\d]/g, '')); setError(''); }}
        keyboardType="number-pad"
      />

      <Text style={s.label}>Portée du code</Text>
      <View style={s.optionRow}>
        {[
          ['shop', 'Toute la boutique'],
          ['products', 'Produits choisis'],
        ].map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => { setScope(key); setError(''); }}
            style={[s.option, scope === key && s.optionSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: scope === key }}
          >
            <Text style={[s.optionText, scope === key && s.optionTextSelected]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {scope === 'products' && (
        <View style={s.productSelector}>
          <Text style={s.label}>Sélectionnez les produits *</Text>
          {products.length === 0 ? (
            <Text style={s.helper}>Ajoutez d’abord des produits brouillons pour choisir leur portée.</Text>
          ) : products.map((product) => {
            const selected = selectedProducts.includes(product.id);
            return (
              <Pressable
                key={product.id}
                onPress={() => toggleProduct(product.id)}
                style={s.productOption}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
              >
                <Ionicons
                  name={selected ? 'checkbox' : 'square-outline'}
                  size={21}
                  color={selected ? colors.forest : colors.muted}
                />
                <Text style={s.productName} numberOfLines={1}>{product.name}</Text>
                <Text style={s.productPrice}>{fcfa(product.price)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      <Btn
        t={editingId ? 'Enregistrer les modifications' : 'Enregistrer le brouillon'}
        icon="save-outline"
        onPress={save}
      />
      {editingId && <Btn light t="Annuler la modification" icon="close-outline" onPress={reset} />}

      <SellerSectionTitle>Mes codes · {sellerCodes.length}</SellerSectionTitle>
      {sellerCodes.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="pricetag-outline" size={31} color={colors.muted} />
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
            <View style={s.tagIcon}><Ionicons name="pricetag-outline" size={20} color={colors.forest} /></View>
            <View style={s.couponCopy}>
              <Text style={s.couponCode}>{coupon.code}</Text>
              <Text style={s.couponMeta}>{description} · {coverage}</Text>
              <Text style={s.draft}>Brouillon · non appliqué aux commandes</Text>
            </View>
            <Pressable
              onPress={() => edit(coupon)}
              style={s.iconButton}
              accessibilityRole="button"
              accessibilityLabel={`Modifier le code ${coupon.code}`}
            >
              <Ionicons name="create-outline" size={20} color={colors.forest} />
            </Pressable>
            <Pressable
              onPress={() => removeCode(coupon.id)}
              style={s.iconButton}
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
  label: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  optionRow: { flexDirection: 'row', gap: 8 },
  option: { flex: 1, minHeight: 43, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: colors.white },
  optionSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  optionText: { color: colors.forest, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  optionTextSelected: { color: colors.white },
  productSelector: { gap: 8, padding: 12, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  productOption: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, borderTopWidth: 1, borderColor: colors.line },
  productName: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '700' },
  productPrice: { color: colors.muted, fontSize: 10 },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  error: { padding: 10, borderRadius: 10, color: '#9B3539', backgroundColor: '#F8E9E6', fontSize: 12, lineHeight: 17 },
  empty: { alignItems: 'center', gap: 7, padding: 18, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  couponCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  tagIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EAF4D9', alignItems: 'center', justifyContent: 'center' },
  couponCopy: { flex: 1, minWidth: 0, gap: 3 },
  couponCode: { color: colors.forest, fontSize: 13, fontWeight: '900', letterSpacing: 0.8 },
  couponMeta: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  draft: { color: '#8A701F', fontSize: 9, fontWeight: '700' },
  iconButton: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
});
