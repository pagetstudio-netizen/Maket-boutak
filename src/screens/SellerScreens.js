import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { colors, accent } from '../theme';
import { products, fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration, SelectField } from '../ui';
import { SellerNotice, SellerPage } from './SellerShared';
import { getShopProducts } from '../sellerShops.mjs';

export { SellerShop } from './SellerShopScreen';
export { SellerProducts, SellerProductForm } from './SellerProductScreens';
export { SellerCodes } from './SellerCodesScreen';

// Les éléments de certification et de publicité existants ne sont pas modifiés dans cette étape.
const In = ({ label, ...p }) => (
  <View style={{ gap: 6 }}>{label && <Text style={s.lab}>{label}</Text>}
    <TextInput style={[s.in, p.multiline && { height: 90, textAlignVertical: 'top', paddingTop: 12 }]} placeholderTextColor={colors.muted} {...p} /></View>
);
const Page = ({ children, navigation }) => <SellerPage navigation={navigation} active="more">{children}</SellerPage>;
const Note = ({ t }) => <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>{t}</Text>;
const Wrap = ({ children }) => <View style={s.c}>{children}</View>;
const Pay = ({ m, setM, n, setN }) => (
  <View style={{ gap: 10 }}>
    <SelectField label="Opérateur de paiement" value={m} options={['T-Money', 'Flooz']} onChange={setM} />
    <In placeholder={`Numéro ${m}`} keyboardType="phone-pad" value={n} onChangeText={setN} /></View>
);

export function SellerKyc({ navigation }) {
  const { hasVerifiedKyc } = useCart();
  const verified = hasVerifiedKyc;
  return <Wrap>
    <Ionicons name={verified ? 'shield-checkmark' : 'shield-outline'} size={72} color={verified ? colors.green : accent.orange} />
    <Text style={s.t}>{verified ? 'Identité vérifiée' : 'Vérification d’identité'}</Text>
    <Note t={verified
       ? 'Votre identité a déjà été vérifiée.'
       : 'La soumission et la vérification sécurisées des documents ne sont pas encore disponibles.'} />
    {!verified && <View style={{ backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 }}>
      <Text style={{ color: colors.forest, fontWeight: '800', marginBottom: 5 }}>Vos documents restent privés</Text>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Vous pouvez créer votre boutique sans envoyer de document ici. La vérification d’identité reste accessible séparément.</Text>
    </View>}
    {verified && <Btn tone="blue" t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.replace('SellerShop')} />}
    {!verified && <>
      <Btn tone="blue" t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      <Btn light tone="red" t="Retour à mon espace vendeur" icon="arrow-back" onPress={() => navigation.navigate('Vendeur')} />
    </>}
  </Wrap>;
}

const plans = [['3 jours', 2000, 3], ['7 jours', 4000, 7], ['14 jours', 7000, 14]];
export function SellerAds({ navigation }) {
  const { sv, promote, stopAd } = useCart(); const mine = products.filter((p) => p.seller === 'me');
  const [pid, setPid] = useState(null); const [plan, setPlan] = useState(1); const [m, setM] = useState('T-Money'); const [n, setN] = useState('');
  if (!sv.shop) return (
    <Page navigation={navigation}>
      <SellerNotice title="Boutique requise" tone="warning">Créez votre boutique avant de préparer une campagne.</SellerNotice>
      <Btn tone="blue" t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
    </Page>
  );
  return (
    <Page navigation={navigation}>
      <View style={[s.hero, s.adsHero]}><Ionicons name="megaphone" size={34} color="#F0B36D" /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>TEKO Ads</Text><Text style={{ color: '#DDE9E1', textAlign: 'center' }}>Mettez vos produits en avant sur l'accueil.</Text></View>
      {mine.length === 0 ? <View style={{ alignItems: 'center', gap: 8 }}><EmptyStateIllustration variant="default" width={160} height={120} /><Note t="Publiez d'abord un produit pour le promouvoir." /></View> : <>
        <SelectField label="Produit à promouvoir" value={pid} options={mine.map((product) => ({ value: product.id, label: product.name }))} onChange={setPid} placeholder="Choisir un produit" searchable />
        <SelectField label="Durée de la campagne" value={plan} options={plans.map(([duration, price], index) => ({ value: index, label: duration, description: fcfa(price) }))} onChange={setPlan} />
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn tone="orange" t={`Payer ${fcfa(plans[plan][1])}`} icon="rocket-outline" style={{ opacity: pid && n.length >= 8 ? 1 : 0.4 }} onPress={() => pid && n.length >= 8 && promote(pid, plans[plan][2], plans[plan][1])} /></>}
      {sv.ads.length > 0 && <Text style={s.lab}>Campagnes actives</Text>}
      {sv.ads.map((a) => <View key={a.id} style={s.card}><Ionicons name="megaphone-outline" size={22} color={colors.forest} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.forest }}>{a.name}</Text><Text style={{ color: colors.muted }}>{a.days} jours • {fcfa(a.price)}</Text></View><Pressable onPress={() => confirmAction({ title: 'Arrêter cette publicité ?', message: `La campagne « ${a.name} » sera retirée des publicités actives.`, confirmLabel: 'Arrêter', icon: 'megaphone-outline', onConfirm: () => stopAd(a.id) })} accessibilityRole="button" accessibilityLabel={`Arrêter la publicité ${a.name}`}><Text style={{ fontWeight: '700', color: '#B33D43' }}>Arrêter</Text></Pressable></View>)}
    </Page>
  );
}

export function SellerCert({ navigation }) {
  const { sv, subscribeCert, cancelCert, hasVerifiedKyc } = useCart(); const [m, setM] = useState('T-Money'); const [n, setN] = useState('');
  const soc = sv.shop && Object.values(sv.shop.social || {}).some((v) => String(v).trim());
  const checks = [['Identité vérifiée par un service sécurisé', hasVerifiedKyc], ['Boutique créée', !!sv.shop], ['Au moins un réseau social renseigné', !!soc]];
  const ready = checks.every((c) => c[1]);
  return (
    <Page navigation={navigation}>
      <View style={[s.hero, s.certHero]}><MaterialIcons name="verified" size={44} color="#9CC8D0" /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>Vendeur certifié</Text><Text style={{ color: '#F0B36D', fontSize: 22, fontWeight: '900' }}>5 000 FCFA / mois</Text></View>
      {sv.cert ? <>
        <View style={[s.card, { backgroundColor: colors.softGreen, borderColor: '#D5E8C8' }]}><MaterialIcons name="verified" size={28} color={colors.forest} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: colors.forest }}>Certification active</Text><Text style={{ color: colors.muted }}>Prochain renouvellement : {sv.cert}</Text></View></View>
        <Btn light tone="red" t="Résilier l'abonnement" icon="close-circle-outline" onPress={cancelCert} /></> : <>
        <Text style={s.lab}>Conditions requises</Text>
        {checks.map(([t, ok]) => <View key={t} style={s.card}><Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={ok ? '#188B62' : colors.muted} /><Text style={{ flex: 1, color: colors.forest }}>{t}</Text></View>)}
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn tone="blue" t="Payer 5 000 FCFA" icon="card-outline" style={{ opacity: ready && n.length >= 8 ? 1 : 0.4 }} onPress={() => ready && n.length >= 8 && subscribeCert()} /></>}
    </Page>
  );
}

export function SellerReviews({ navigation }) {
  const { sv, productReviews } = useCart();
  const shopProducts = getShopProducts(sv.products, sv.shop?.id, Math.max(sv.shops?.length || 0, 1));
  const sellerProducts = new Map(shopProducts.map((product) => [String(product.id), product]));
  const list = productReviews
    .filter((review) => sellerProducts.has(String(review.productId)))
    .map((review) => ({ p: sellerProducts.get(String(review.productId)), review }));
  return (
    <Page navigation={navigation}>{list.length === 0 && <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}><EmptyStateIllustration variant="default" width={170} height={125} /><Note t="Aucun avis client pour le moment. Les avis de vos acheteurs apparaîtront ici." /></View>}
      {list.map(({ p, review }) => <View key={review.id} style={s.card}><View style={{ flex: 1, gap: 4 }}><Text style={{ fontWeight: '700', color: colors.forest }}>{review.buyerName} • {review.rating}/5</Text><Text style={{ color: colors.muted }}>{review.comment || 'Note laissée sans commentaire.'}</Text><Text style={{ fontSize: 12, color: colors.forest }}>{p.name} · Achat vérifié · {review.orderId}</Text></View></View>)}</Page>
  );
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: colors.canvas }, t: { fontSize: 23, fontWeight: '800', textAlign: 'center', color: colors.forest },
  lab: { fontWeight: '800', fontSize: 14, color: colors.forest }, in: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 15, height: 52, paddingHorizontal: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 13 },
  hero: { backgroundColor: colors.forest, borderRadius: 22, padding: 22, alignItems: 'center', gap: 7 },
  adsHero: { borderBottomWidth: 4, borderBottomColor: '#B9622C' },
  certHero: { borderBottomWidth: 4, borderBottomColor: '#477A86' },
});
