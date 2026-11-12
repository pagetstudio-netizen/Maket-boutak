import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, accent } from '../theme';
import { categories, products, fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, Img, confirmAction } from '../ui';

// ESPACE VENDEUR : KYC, certification et publicités sont des SIMULATIONS (aucun paiement ni vérification réels).
const In = ({ label, ...p }) => (
  <View style={{ gap: 6 }}>{label && <Text style={s.lab}>{label}</Text>}
    <TextInput style={[s.in, p.multiline && { height: 90, textAlignVertical: 'top', paddingTop: 12 }]} placeholderTextColor={colors.muted} {...p} /></View>
);
const Chip = ({ t, on, onPress, dot }) => (
  <Pressable onPress={onPress} style={[s.chip, on && s.on]}>{dot && <View style={[s.dot, { backgroundColor: dot }]} />}<Text style={{ fontWeight: '600', color: on ? colors.green : colors.black }}>{t}</Text></Pressable>
);
const Page = ({ children }) => <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
const Note = ({ t }) => <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>{t}</Text>;
const Wrap = ({ children }) => <View style={s.c}>{children}</View>;
const Gate = ({ icon, t, d, to, nav }) => <Wrap><Ionicons name={icon} size={64} color={colors.muted} /><Text style={s.t}>{t}</Text><Note t={d} /><Btn t="Continuer" onPress={() => nav.navigate(to)} /></Wrap>;
const Pay = ({ m, setM, n, setN }) => (
  <View style={{ gap: 10 }}><Text style={s.lab}>Paiement</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>{['T-Money', 'Flooz'].map((x) => <Chip key={x} t={x} on={m === x} onPress={() => setM(x)} />)}</View>
    <In placeholder={`Numéro ${m}`} keyboardType="phone-pad" value={n} onChangeText={setN} /></View>
);

export function SellerKyc({ navigation }) {
  const { user, sv, submitKyc } = useCart();
  const [name, setName] = useState(user?.name || ''); const [type, setType] = useState('CNI'); const [num, setNum] = useState(''); const [f, setF] = useState({});
  if (sv.kyc !== 'none') return (
    <Wrap><Ionicons name={sv.kyc === 'validated' ? 'shield-checkmark' : 'time-outline'} size={80} color={sv.kyc === 'validated' ? colors.green : accent.orange} />
      <Text style={s.t}>{sv.kyc === 'validated' ? 'Identité validée' : 'Vérification en cours…'}</Text>
      <Note t={sv.kyc === 'validated' ? 'Simulation : vous pouvez maintenant créer votre boutique.' : 'Simulation : la validation arrive dans quelques secondes.'} />
      {sv.kyc === 'validated' && <Btn t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.replace('SellerShop')} />}</Wrap>
  );
  const Up = ({ k, t }) => <Btn light={!!f[k]} icon={f[k] ? 'checkmark' : 'camera-outline'} t={f[k] ? `${t} ajouté (fictif)` : `Ajouter : ${t}`} onPress={() => setF({ ...f, [k]: true })} />;
  const ok = name.trim() && num.trim().length >= 5 && f.recto && f.verso && f.selfie;
  return (
    <Page>
      <Note t="Vérification d'identité fictive : aucune pièce n'est transmise ni contrôlée." />
      <In label="Nom complet" value={name} onChangeText={setName} />
      <Text style={s.lab}>Type de pièce</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{['CNI', 'Passeport', "Carte d'électeur"].map((x) => <Chip key={x} t={x} on={type === x} onPress={() => setType(x)} />)}</View>
      <In label="Numéro de la pièce" value={num} onChangeText={setNum} />
      <Up k="recto" t="recto" /><Up k="verso" t="verso" /><Up k="selfie" t="selfie" />
      <Btn t="Soumettre ma vérification" icon="shield-checkmark-outline" onPress={() => ok && submitKyc()} style={{ opacity: ok ? 1 : 0.4 }} />
    </Page>
  );
}

const logoIcons = ['storefront', 'shirt', 'phone-portrait', 'restaurant', 'flower', 'home'];
const logoColors = [colors.green, accent.gold, accent.coral, accent.blue, accent.violet, accent.orange];
export function SellerShop({ navigation }) {
  const { sv, saveShop } = useCart(); const sh = sv.shop;
  const [name, setName] = useState(sh?.name || ''); const [desc, setDesc] = useState(sh?.desc || ''); const [city, setCity] = useState(sh?.city || '');
  const [icon, setIcon] = useState(sh?.logo.icon || 'storefront'); const [col, setCol] = useState(sh?.logo.color || colors.green);
  const [soc, setSoc] = useState(sh?.social || { facebook: '', instagram: '', tiktok: '', whatsapp: '' });
  if (sv.kyc !== 'validated') return <Gate nav={navigation} icon="shield-outline" t="Validez votre KYC d'abord" d="La création de la boutique demande une identité validée." to="SellerKyc" />;
  return (
    <Page>
      <View style={{ alignItems: 'center', gap: 8 }}><View style={[s.logo, { backgroundColor: col }]}><Ionicons name={icon} size={44} color={colors.black} /></View><Text style={{ fontWeight: '800', fontSize: 18 }}>{name || 'Ma boutique'}</Text></View>
      <Text style={s.lab}>Logo (icône)</Text><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{logoIcons.map((i) => <Pressable key={i} onPress={() => setIcon(i)} style={[s.sw, icon === i && s.on]}><Ionicons name={i} size={22} color={icon === i ? colors.green : colors.black} /></Pressable>)}</View>
      <Text style={s.lab}>Couleur du logo</Text><View style={{ flexDirection: 'row', gap: 10 }}>{logoColors.map((c) => <Pressable key={c} onPress={() => setCol(c)} style={[s.col, { backgroundColor: c }, col === c && { borderWidth: 3, borderColor: colors.black }]} />)}</View>
      <In label="Nom de la boutique" value={name} onChangeText={setName} /><In label="Ville / quartier" value={city} onChangeText={setCity} /><In label="Description" multiline value={desc} onChangeText={setDesc} />
      <Text style={[s.lab, { marginTop: 6 }]}>Réseaux sociaux</Text>
      {[['facebook', 'Facebook (lien ou nom)'], ['instagram', 'Instagram (@compte)'], ['tiktok', 'TikTok (@compte)'], ['whatsapp', 'WhatsApp (+228…)']].map(([k, p]) => <In key={k} placeholder={p} value={soc[k]} onChangeText={(v) => setSoc({ ...soc, [k]: v })} autoCapitalize="none" />)}
      <Btn t="Enregistrer ma boutique" icon="save-outline" style={{ opacity: name.trim() && city.trim() ? 1 : 0.4 }}
        onPress={() => { if (name.trim() && city.trim()) { saveShop({ name: name.trim(), city: city.trim(), desc: desc.trim() || 'Boutique TEKO.', logo: { icon, color: col }, social: soc }); navigation.goBack(); } }} />
    </Page>
  );
}

export function SellerProducts({ navigation }) {
  const { sv, deleteProduct } = useCart(); const mine = products.filter((p) => p.seller === 'me');
  if (!sv.shop) return <Gate nav={navigation} icon="storefront-outline" t="Créez d'abord votre boutique" d="Il faut une boutique pour publier des produits." to="SellerShop" />;
  const del = (p) => confirmAction({ title: 'Supprimer ce produit ?', message: p.name, confirmLabel: 'Supprimer', onConfirm: () => deleteProduct(p.id) });
  return (
    <Page>
      <Btn icon="add-circle-outline" t="Ajouter un produit" onPress={() => navigation.navigate('SellerProductForm')} />
      {mine.length === 0 && <Note t="Aucun produit publié pour le moment." />}
      {mine.map((p) => (
        <View key={p.id} style={s.card}><Img uri={p.image} icon={p.icon} n={3} size={22} style={s.th} />
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }} numberOfLines={1}>{p.name}</Text><Text style={{ color: colors.muted }}>{fcfa(p.price)} • Stock : {p.qty}</Text>{p.sponsored && <Text style={{ color: accent.orange, fontWeight: '700', fontSize: 12 }}>Sponsorisé (TEKO Ads)</Text>}</View>
          <Pressable onPress={() => del(p)} accessibilityLabel="Supprimer"><Ionicons name="trash-outline" size={22} color="#E11D48" /></Pressable></View>
      ))}
    </Page>
  );
}

const palette = [['Noir', '#111827'], ['Blanc', '#E5E7EB'], ['Rouge', '#EF4444'], ['Bleu', '#3B82F6'], ['Vert', '#22C55E'], ['Jaune', '#FFC400'], ['Orange', '#FF8A3D'], ['Rose', '#FF5C8A']];
export function SellerProductForm({ navigation }) {
  const { sv, addProduct } = useCart();
  const [name, setName] = useState(''); const [cat, setCat] = useState('Mode'); const [price, setPrice] = useState(''); const [qty, setQty] = useState(10);
  const [cols, setCols] = useState([]); const [desc, setDesc] = useState(''); const [img, setImg] = useState('');
  if (!sv.shop) return <Gate nav={navigation} icon="storefront-outline" t="Créez d'abord votre boutique" d="Il faut une boutique pour publier des produits." to="SellerShop" />;
  const ok = name.trim() && +price > 0 && desc.trim();
  const publish = () => {
    if (!ok) return;
    addProduct({ id: `u${Date.now()}`, name: name.trim(), cat, price: Math.round(+price), seller: 'me', rating: 0, icon: categories.find((c) => c.name === cat).icon, desc: desc.trim(), image: img.trim() || null, promo: 0, oldPrice: 0, qty,
      specs: [['Stock', `${qty} disponibles`], ['Couleurs', cols.length ? cols.join(', ') : 'Unique'], ['Livraison', 'Lomé 24-48 h']], gallery: [null, null, null], reviews: [] });
    navigation.goBack();
  };
  return (
    <Page>
      <In label="Nom du produit" value={name} onChangeText={setName} />
      <Text style={s.lab}>Catégorie</Text><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{categories.map((c) => <Chip key={c.name} t={c.name} on={cat === c.name} onPress={() => setCat(c.name)} />)}</View>
      <In label="Prix (FCFA)" keyboardType="numeric" value={price} onChangeText={setPrice} />
      <Text style={s.lab}>Quantité en stock</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Pressable style={s.q} onPress={() => setQty(Math.max(1, qty - 1))}><Ionicons name="remove" size={20} /></Pressable><Text style={{ fontSize: 20, fontWeight: '800', minWidth: 40, textAlign: 'center' }}>{qty}</Text><Pressable style={s.q} onPress={() => setQty(qty + 1)}><Ionicons name="add" size={20} /></Pressable></View>
      <Text style={s.lab}>Couleurs disponibles</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{palette.map(([n, c]) => <Chip key={n} t={n} dot={c} on={cols.includes(n)} onPress={() => setCols(cols.includes(n) ? cols.filter((x) => x !== n) : [...cols, n])} />)}</View>
      <In label="Description" multiline value={desc} onChangeText={setDesc} />
      <In label="Lien de la photo (optionnel)" autoCapitalize="none" value={img} onChangeText={setImg} />
      <Btn t="Publier le produit" icon="cloud-upload-outline" onPress={publish} style={{ opacity: ok ? 1 : 0.4 }} />
    </Page>
  );
}

const plans = [['3 jours', 2000, 3], ['7 jours', 4000, 7], ['14 jours', 7000, 14]];
export function SellerAds({ navigation }) {
  const { sv, promote, stopAd } = useCart(); const mine = products.filter((p) => p.seller === 'me');
  const [pid, setPid] = useState(null); const [plan, setPlan] = useState(1); const [m, setM] = useState('T-Money'); const [n, setN] = useState('');
  if (!sv.shop) return <Gate nav={navigation} icon="megaphone-outline" t="Créez d'abord votre boutique" d="TEKO Ads promeut les produits de votre boutique." to="SellerShop" />;
  return (
    <Page>
      <View style={s.hero}><Ionicons name="megaphone" size={34} color={colors.green} /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>TEKO Ads</Text><Text style={{ color: colors.muted, textAlign: 'center' }}>Mettez vos produits en avant sur l'accueil.</Text></View>
      {mine.length === 0 ? <Note t="Publiez d'abord un produit pour le promouvoir." /> : <>
        <Text style={s.lab}>Produit à promouvoir</Text><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{mine.map((p) => <Chip key={p.id} t={p.name} on={pid === p.id} onPress={() => setPid(p.id)} />)}</View>
        <Text style={s.lab}>Durée (tarifs de démonstration)</Text><View style={{ flexDirection: 'row', gap: 8 }}>{plans.map(([t, pr], i) => <Chip key={t} t={`${t} • ${fcfa(pr)}`} on={plan === i} onPress={() => setPlan(i)} />)}</View>
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn t={`Payer ${fcfa(plans[plan][1])} (démo)`} icon="rocket-outline" style={{ opacity: pid && n.length >= 8 ? 1 : 0.4 }} onPress={() => pid && n.length >= 8 && promote(pid, plans[plan][2], plans[plan][1])} />
        <Note t="Simulation : aucun argent n'est débité." /></>}
      {sv.ads.length > 0 && <Text style={s.lab}>Campagnes actives</Text>}
      {sv.ads.map((a) => <View key={a.id} style={s.card}><Ionicons name="megaphone-outline" size={22} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{a.name}</Text><Text style={{ color: colors.muted }}>{a.days} jours • {fcfa(a.price)}</Text></View><Pressable onPress={() => confirmAction({ title: 'Arrêter cette publicité ?', message: `La campagne « ${a.name} » sera retirée des publicités actives.`, confirmLabel: 'Arrêter', onConfirm: () => stopAd(a.id) })} accessibilityRole="button" accessibilityLabel={`Arrêter la publicité ${a.name}`}><Text style={{ fontWeight: '700', color: '#E11D48' }}>Arrêter</Text></Pressable></View>)}
    </Page>
  );
}

export function SellerCodes() {
  const { sv, addCode, removeCode } = useCart(); const [code, setCode] = useState(''); const [pct, setPct] = useState(10); const [err, setErr] = useState('');
  const mine = sv.codes.filter((c) => c.seller === 'me');
  const add = () => { const c = code.trim().toUpperCase(); if (c.length < 3) return setErr('3 caractères minimum.'); if (sv.codes.some((x) => x.code === c)) return setErr('Ce code existe déjà.'); addCode({ code: c, pct, seller: 'me' }); setCode(''); setErr(''); };
  return (
    <Page>
      <In label="Nouveau code" autoCapitalize="characters" placeholder="Ex. BIENVENUE" value={code} onChangeText={setCode} />
      <Text style={s.lab}>Réduction</Text><View style={{ flexDirection: 'row', gap: 8 }}>{[5, 10, 15, 20, 30].map((p) => <Chip key={p} t={`${p}%`} on={pct === p} onPress={() => setPct(p)} />)}</View>
      {!!err && <Text style={{ color: '#E11D48' }}>{err}</Text>}<Btn t="Créer le code" icon="pricetag-outline" onPress={add} />
      <Text style={s.lab}>Mes codes</Text>{mine.length === 0 && <Note t="Aucun code créé. Les clients le saisissent au paiement." />}
      {mine.map((c) => <View key={c.code} style={s.card}><Ionicons name="pricetag" size={22} color={colors.black} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', letterSpacing: 1 }}>{c.code}</Text><Text style={{ color: colors.muted }}>-{c.pct}% sur vos produits</Text></View><Pressable onPress={() => removeCode(c.code)}><Ionicons name="trash-outline" size={22} color="#E11D48" /></Pressable></View>)}
    </Page>
  );
}

export function SellerCert() {
  const { sv, subscribeCert, cancelCert } = useCart(); const [m, setM] = useState('T-Money'); const [n, setN] = useState('');
  const soc = sv.shop && Object.values(sv.shop.social).some((v) => v.trim());
  const checks = [['Identité validée (KYC)', sv.kyc === 'validated'], ['Boutique créée', !!sv.shop], ['Au moins un réseau social renseigné', !!soc]];
  const ready = checks.every((c) => c[1]);
  return (
    <Page>
      <View style={s.hero}><Ionicons name="shield-checkmark" size={38} color={colors.green} /><Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>Vendeur certifié</Text><Text style={{ color: colors.green, fontSize: 22, fontWeight: '900' }}>5 000 FCFA / mois</Text></View>
      {sv.cert ? <>
        <View style={[s.card, { backgroundColor: '#E8FFF0' }]}><Ionicons name="checkmark-circle" size={26} color="#0BBE55" /><View style={{ flex: 1 }}><Text style={{ fontWeight: '800' }}>Certification active</Text><Text style={{ color: colors.muted }}>Prochain renouvellement : {sv.cert}</Text></View></View>
        <Btn light t="Résilier l'abonnement" icon="close-circle-outline" onPress={cancelCert} /></> : <>
        <Text style={s.lab}>Conditions requises</Text>
        {checks.map(([t, ok]) => <View key={t} style={s.card}><Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={ok ? '#0BBE55' : colors.muted} /><Text style={{ flex: 1 }}>{t}</Text></View>)}
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn t="Payer 5 000 FCFA (démo)" icon="card-outline" style={{ opacity: ready && n.length >= 8 ? 1 : 0.4 }} onPress={() => ready && n.length >= 8 && subscribeCert()} />
        <Note t="Simulation : aucun paiement réel et aucune vérification réelle." /></>}
    </Page>
  );
}

export function SellerReviews() {
  const list = products.filter((p) => p.seller === 'me').flatMap((p) => p.reviews.map((r) => ({ p, r })));
  return (
    <Page>{list.length === 0 && <Note t="Aucun avis client pour le moment. Les avis de vos acheteurs apparaîtront ici." />}
      {list.map(({ p, r }, i) => <View key={i} style={s.card}><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{r[0]} • {r[1]}/5</Text><Text style={{ color: colors.muted }}>{r[2]}</Text><Text style={{ fontSize: 12 }}>{p.name}</Text></View></View>)}</Page>
  );
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: colors.white }, t: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  lab: { fontWeight: '800', fontSize: 14 }, in: { backgroundColor: colors.surface, borderRadius: 14, height: 50, paddingHorizontal: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 19, backgroundColor: colors.surface }, on: { backgroundColor: colors.black }, dot: { width: 12, height: 12, borderRadius: 6 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12 }, th: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden' },
  logo: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' }, sw: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, col: { width: 34, height: 34, borderRadius: 17 },
  q: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }, hero: { backgroundColor: colors.black, borderRadius: 20, padding: 20, alignItems: 'center', gap: 6 },
});
