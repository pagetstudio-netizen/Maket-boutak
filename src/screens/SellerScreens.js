import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { colors, accent } from '../theme';
import { products, fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction } from '../ui';
import { SellerNotice, SellerPage } from './SellerShared';

export { SellerShop } from './SellerShopScreen';
export { SellerProducts, SellerProductForm } from './SellerProductScreens';
export { SellerCodes } from './SellerCodesScreen';

// Les éléments de certification et de publicité existants ne sont pas modifiés dans cette étape.
const In = ({ label, ...p }) => (
  <View style={{ gap: 6 }}>{label && <Text style={s.lab}>{label}</Text>}
    <TextInput style={[s.in, p.multiline && { height: 90, textAlignVertical: 'top', paddingTop: 12 }]} placeholderTextColor={colors.muted} {...p} /></View>
);
const Chip = ({ t, on, onPress, dot }) => (
  <Pressable onPress={onPress} style={[s.chip, on && s.on]}>{dot && <View style={[s.dot, { backgroundColor: dot }]} />}<Text style={{ fontWeight: '600', color: on ? colors.green : colors.black }}>{t}</Text></Pressable>
);
const Page = ({ children, navigation }) => <SellerPage navigation={navigation} active="more">{children}</SellerPage>;
const Note = ({ t }) => <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>{t}</Text>;
const Wrap = ({ children }) => <View style={s.c}>{children}</View>;
const Pay = ({ m, setM, n, setN }) => (
  <View style={{ gap: 10 }}><Text style={s.lab}>Paiement</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>{['T-Money', 'Flooz'].map((x) => <Chip key={x} t={x} on={m === x} onPress={() => setM(x)} />)}</View>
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
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>La vérification d’identité reste disponible séparément. Vous pouvez créer une boutique de test sans envoyer de document ici.</Text>
    </View>}
    {verified && <Btn t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.replace('SellerShop')} />}
    {!verified && <>
      <Btn t="Créer une boutique de test sans KYC" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
      <Btn light t="Retour à mon espace vendeur" icon="arrow-back" onPress={() => navigation.navigate('Vendeur')} />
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
      <Btn t="Configurer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
    </Page>
  );
  return (
    <Page navigation={navigation}>
      <View style={s.hero}><Ionicons name="megaphone" size={34} color={colors.green} /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>TEKO Ads</Text><Text style={{ color: colors.muted, textAlign: 'center' }}>Mettez vos produits en avant sur l'accueil.</Text></View>
      {mine.length === 0 ? <Note t="Publiez d'abord un produit pour le promouvoir." /> : <>
        <Text style={s.lab}>Produit à promouvoir</Text><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{mine.map((p) => <Chip key={p.id} t={p.name} on={pid === p.id} onPress={() => setPid(p.id)} />)}</View>
        <Text style={s.lab}>Durée</Text><View style={{ flexDirection: 'row', gap: 8 }}>{plans.map(([t, pr], i) => <Chip key={t} t={`${t} • ${fcfa(pr)}`} on={plan === i} onPress={() => setPlan(i)} />)}</View>
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn t={`Payer ${fcfa(plans[plan][1])}`} icon="rocket-outline" style={{ opacity: pid && n.length >= 8 ? 1 : 0.4 }} onPress={() => pid && n.length >= 8 && promote(pid, plans[plan][2], plans[plan][1])} /></>}
      {sv.ads.length > 0 && <Text style={s.lab}>Campagnes actives</Text>}
      {sv.ads.map((a) => <View key={a.id} style={s.card}><Ionicons name="megaphone-outline" size={22} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{a.name}</Text><Text style={{ color: colors.muted }}>{a.days} jours • {fcfa(a.price)}</Text></View><Pressable onPress={() => confirmAction({ title: 'Arrêter cette publicité ?', message: `La campagne « ${a.name} » sera retirée des publicités actives.`, confirmLabel: 'Arrêter', onConfirm: () => stopAd(a.id) })} accessibilityRole="button" accessibilityLabel={`Arrêter la publicité ${a.name}`}><Text style={{ fontWeight: '700', color: '#E11D48' }}>Arrêter</Text></Pressable></View>)}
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
      <View style={s.hero}><MaterialIcons name="verified" size={44} color="#60A5FA" /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>Vendeur certifié</Text><Text style={{ color: colors.green, fontSize: 22, fontWeight: '900' }}>5 000 FCFA / mois</Text></View>
      {sv.cert ? <>
        <View style={[s.card, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}><MaterialIcons name="verified" size={28} color="#2563EB" /><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: '#1D4ED8' }}>Certification active</Text><Text style={{ color: colors.muted }}>Prochain renouvellement : {sv.cert}</Text></View></View>
        <Btn light t="Résilier l'abonnement" icon="close-circle-outline" onPress={cancelCert} /></> : <>
        <Text style={s.lab}>Conditions requises</Text>
        {checks.map(([t, ok]) => <View key={t} style={s.card}><Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={ok ? '#0BBE55' : colors.muted} /><Text style={{ flex: 1 }}>{t}</Text></View>)}
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn t="Payer 5 000 FCFA" icon="card-outline" style={{ opacity: ready && n.length >= 8 ? 1 : 0.4 }} onPress={() => ready && n.length >= 8 && subscribeCert()} /></>}
    </Page>
  );
}

export function SellerReviews({ navigation }) {
  const list = products.filter((p) => p.seller === 'me').flatMap((p) => p.reviews.map((r) => ({ p, r })));
  return (
    <Page navigation={navigation}>{list.length === 0 && <Note t="Aucun avis client pour le moment. Les avis de vos acheteurs apparaîtront ici." />}
      {list.map(({ p, r }, i) => <View key={i} style={s.card}><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{r[0]} • {r[1]}/5</Text><Text style={{ color: colors.muted }}>{r[2]}</Text><Text style={{ fontSize: 12 }}>{p.name}</Text></View></View>)}</Page>
  );
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: colors.canvas }, t: { fontSize: 23, fontWeight: '800', textAlign: 'center', color: colors.forest },
  lab: { fontWeight: '800', fontSize: 14, color: colors.forest }, in: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 15, height: 52, paddingHorizontal: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 39, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line }, on: { backgroundColor: colors.forest, borderColor: colors.forest }, dot: { width: 12, height: 12, borderRadius: 6 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 13 },
  hero: { backgroundColor: colors.forest, borderRadius: 22, padding: 22, alignItems: 'center', gap: 7 },
});
