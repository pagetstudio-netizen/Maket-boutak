import React, { useState } from 'react';
import { Image, ScrollView, View, Text, TextInput, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration, SelectField } from '../ui';
import { SellerNotice, SellerPage } from './SellerShared';
import { getShopProducts } from '../sellerShops.mjs';
import { canPrepareShopCertification } from '../sellerCertification.mjs';
import { isSponsoredCampaignActive } from '../sponsoredShops.mjs';

export { SellerShop } from './SellerShopScreen';
export { SellerProducts, SellerProductForm } from './SellerProductScreens';
export { SellerCodes } from './SellerCodesScreen';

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

export function SellerKyc({ navigation, route }) {
  const { hasVerifiedKyc } = useCart();
  const verified = hasVerifiedKyc;
  const [showPreparation, setShowPreparation] = useState(false);
  const fromRegistration = route?.params?.entry === 'signup';
  const exit = () => {
    if (fromRegistration) {
      navigation.reset({ index: 0, routes: [{ name: 'Vendeur' }] });
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Vendeur');
    }
  };

  return (
    <SafeAreaView style={k.root} edges={['top', 'bottom']}>
      <View style={k.header}>
        <Text style={k.headerTitle}>Vérifier mon compte</Text>
        <Pressable onPress={exit} style={k.closeButton} accessibilityRole="button" accessibilityLabel="Fermer la vérification">
          <Ionicons name="close" size={24} color={colors.black} />
        </Pressable>
      </View>
      <ScrollView
        style={k.scroll}
        contentContainerStyle={k.content}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={require('../../assets/kyc-verification-mascot-transparent.png')}
          style={k.illustration}
          resizeMode="contain"
          accessibilityLabel="Mascotte TEKO qui accueille le vendeur pour la vérification d’identité"
        />
        <Text style={k.title}>{verified ? 'Identité vérifiée' : showPreparation ? 'Vérification sécurisée en préparation' : 'Vérification d’identité'}</Text>
        <Text style={k.subtitle}>
          {verified
            ? 'Votre identité a été approuvée. Vous pouvez publier votre boutique sur TEKO.'
            : 'Avant de publier votre boutique, TEKO doit vérifier votre identité. Cette vérification protège les vendeurs et les acheteurs.'}
        </Text>
        {!verified && (
          <View style={k.notice}>
            <View style={k.noticeIcon}><Ionicons name={showPreparation ? 'time-outline' : 'shield-checkmark-outline'} size={20} color={colors.forest} /></View>
            <View style={k.noticeCopy}>
              <Text style={k.noticeTitle}>{showPreparation ? 'Les dépôts sécurisés arrivent bientôt' : 'Vos documents resteront privés'}</Text>
              <Text style={k.noticeText}>
                {showPreparation
                  ? 'L’équipe TEKO prévoit une vérification par un administrateur. Aucun document ne peut être déposé dans cette version, car le panneau sécurisé n’est pas encore disponible.'
                  : 'La vérification manuelle par l’équipe TEKO sera disponible avec son panneau sécurisé. Aucun document ne sera demandé ni conservé sur cet appareil.'}
              </Text>
            </View>
          </View>
        )}
        {verified && (
          <View style={k.approvedCard}>
            <Ionicons name="checkmark-circle" size={21} color={colors.green} />
            <Text style={k.approvedText}>Vérification approuvée par l’équipe TEKO</Text>
          </View>
        )}
      </ScrollView>
      <View style={k.footer}>
        <Pressable
          style={k.primaryButton}
          onPress={verified || showPreparation ? exit : () => setShowPreparation(true)}
          accessibilityRole="button"
        >
          <Text style={k.primaryButtonText}>{verified ? 'Accéder à mon espace vendeur' : showPreparation ? 'Compris' : 'Continuer'}</Text>
          {!verified && !showPreparation && <Ionicons name="arrow-forward" size={19} color={colors.white} />}
        </Pressable>
        {!verified && (
          <Pressable onPress={exit} style={k.skipButton} accessibilityRole="button">
            <Text style={k.skipText}>Ignorer pour préparer mes brouillons</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const plans = [['3 jours', 2000, 3], ['7 jours', 4000, 7], ['14 jours', 7000, 14]];
export function SellerAds({ navigation }) {
  const { sv, promote, stopAd, hasVerifiedKyc } = useCart();
  const mine = getShopProducts(sv.products || [], sv.shop?.id, Math.max(sv.shops?.length || 0, 1))
    .filter((product) => product.status === 'published');
  const activeAds = (sv.ads || []).filter((ad) => isSponsoredCampaignActive(ad) && (
    ad.shopId
      ? String(ad.shopId) === String(sv.shop?.id)
      : mine.some((product) => String(product.id) === String(ad.productId || ad.id))
  ));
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
      {!hasVerifiedKyc || sv.shop.status !== 'published'
        ? <SellerNotice title="Vérification requise" tone="warning">Une boutique publique et un KYC approuvé sont nécessaires avant de lancer une publicité.</SellerNotice>
        : mine.length === 0
          ? <View style={{ alignItems: 'center', gap: 8 }}><EmptyStateIllustration variant="default" width={160} height={120} /><Note t="Publiez d'abord un produit pour le promouvoir." /></View>
          : <>
        <SelectField label="Produit à promouvoir" value={pid} options={mine.map((product) => ({ value: product.id, label: product.name }))} onChange={setPid} placeholder="Choisir un produit" searchable />
        <SelectField label="Durée de la campagne" value={plan} options={plans.map(([duration, price], index) => ({ value: index, label: duration, description: fcfa(price) }))} onChange={setPlan} />
        <Pay m={m} setM={setM} n={n} setN={setN} />
        <Btn tone="orange" t={`Payer ${fcfa(plans[plan][1])}`} icon="rocket-outline" style={{ opacity: pid && n.length >= 8 ? 1 : 0.4 }} onPress={() => pid && n.length >= 8 && promote(pid, plans[plan][2], plans[plan][1])} /></>}
      {activeAds.length > 0 && <Text style={s.lab}>Campagnes actives</Text>}
      {activeAds.map((a) => <View key={a.id} style={s.card}><Ionicons name="megaphone-outline" size={22} color={colors.forest} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.forest }}>{a.name}</Text><Text style={{ color: colors.muted }}>{a.days} jours • {fcfa(a.price)}</Text></View><Pressable onPress={() => confirmAction({ title: 'Arrêter cette publicité ?', message: `La campagne « ${a.name} » sera retirée des publicités actives.`, confirmLabel: 'Arrêter', icon: 'megaphone-outline', onConfirm: () => stopAd(a.productId || a.id) })} accessibilityRole="button" accessibilityLabel={`Arrêter la publicité ${a.name}`}><Text style={{ fontWeight: '700', color: '#B33D43' }}>Arrêter</Text></Pressable></View>)}
    </Page>
  );
}

export function SellerCert({ navigation }) {
  const { sv, updateShop, hasVerifiedKyc } = useCart();
  const shopProducts = getShopProducts(
    sv.products,
    sv.shop?.id,
    Math.max(sv.shops?.length || 0, 1),
  );
  const hasPreparedRequest = Boolean(sv.shop?.certificationRequest?.preparedAt);
  const requirements = [
    {
      label: 'Au moins trois produits ajoutés à votre boutique',
      complete: shopProducts.length >= 3,
      action: 'Ajouter des produits',
      route: 'SellerProducts',
      detail: `${shopProducts.length} produit${shopProducts.length === 1 ? '' : 's'} ajouté${shopProducts.length === 1 ? '' : 's'} sur 3 requis`,
    },
    {
      label: 'Identité approuvée par une vérification sécurisée',
      complete: hasVerifiedKyc,
      action: 'Voir la vérification d’identité',
      route: 'SellerKyc',
      detail: hasVerifiedKyc ? 'Approbation confirmée' : 'Approbation TEKO requise',
    },
  ];
  const canPrepare = canPrepareShopCertification({
    shop: sv.shop,
    productCount: shopProducts.length,
    hasVerifiedKyc,
    hasPreparedRequest,
  });
  const prepareRequest = () => {
    if (!sv.shop || !canPrepare || hasPreparedRequest) return;
    updateShop({
      certificationRequest: {
        status: 'prepared_locally',
        preparedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <Page navigation={navigation}>
      <View style={[s.hero, s.certHero]}>
        <MaterialIcons name="verified" size={40} color="#9CC8D0" />
        <Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>Demande de certification</Text>
        <Text style={{ color: '#DDE9E1', textAlign: 'center', lineHeight: 19 }}>
          Préparez votre boutique avant son examen par l’équipe TEKO.
        </Text>
      </View>
      {!sv.shop ? (
        <>
          <SellerNotice title="Boutique requise" tone="warning">
            Créez d’abord votre boutique pour préparer une demande de certification.
          </SellerNotice>
          <Btn tone="blue" t="Créer ma boutique" icon="storefront-outline" onPress={() => navigation.navigate('SellerShop')} />
        </>
      ) : hasPreparedRequest ? (
        <>
          <View style={[s.card, { backgroundColor: colors.softGreen, borderColor: '#D5E8C8' }]}>
            <Ionicons name="document-text-outline" size={25} color={colors.forest} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontWeight: '800', color: colors.forest }}>Demande préparée dans cette session</Text>
              <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>
                Elle n’a pas été transmise à TEKO. Aucun service de dépôt ou d’examen administrateur n’est connecté.
              </Text>
            </View>
          </View>
          {requirements.map((item) => (
            <View key={item.route} style={s.card}>
              <Ionicons name={item.complete ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={item.complete ? '#188B62' : colors.muted} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: colors.forest, fontWeight: '700' }}>{item.label}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{item.detail}</Text>
              </View>
            </View>
          ))}
        </>
      ) : (
        <>
          <Text style={s.lab}>Conditions requises</Text>
          {requirements.map((item) => (
            <View key={item.route} style={s.card}>
              <Ionicons name={item.complete ? 'checkmark-circle' : 'ellipse-outline'} size={23} color={item.complete ? '#188B62' : colors.muted} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: colors.forest, fontWeight: '700' }}>{item.label}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{item.detail}</Text>
                {!item.complete && (
                  <Pressable onPress={() => navigation.navigate(item.route)} accessibilityRole="button">
                    <Text style={s.certRequirementLink}>{item.action}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
          <SellerNotice title="Une préparation locale uniquement" tone="warning">
            Même lorsque les conditions sont remplies, la demande sera enregistrée uniquement dans cette session. Elle ne sera pas envoyée à TEKO et ne déclenchera aucun examen. Aucun document d’identité ne vous sera demandé ici.
          </SellerNotice>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>
            Le tarif et les modalités de paiement seront définis ultérieurement.
          </Text>
          <Btn
            tone="blue"
            t="Préparer la demande"
            icon="save-outline"
            disabled={!canPrepare}
            style={{ opacity: canPrepare ? 1 : 0.48 }}
            onPress={prepareRequest}
          />
        </>
      )}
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
  certRequirementLink: { color: colors.forest, fontSize: 12, fontWeight: '800', textDecorationLine: 'underline', paddingTop: 3 },
});

const k = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F0E8' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 56 },
  headerTitle: { color: colors.black, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  closeButton: { position: 'absolute', right: 17, top: 7, width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  scroll: { flex: 1 },
  content: { alignItems: 'center', paddingHorizontal: 23, paddingTop: 7, paddingBottom: 18 },
  illustration: { width: '100%', height: 300, maxWidth: 360, marginTop: 3 },
  title: { color: colors.black, fontSize: 25, lineHeight: 31, fontWeight: '900', textAlign: 'center', marginTop: 3 },
  subtitle: { color: '#62696A', fontSize: 15, lineHeight: 23, fontWeight: '600', textAlign: 'center', marginTop: 13 },
  notice: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 11, padding: 14, marginTop: 20, borderRadius: 18, borderWidth: 1, borderColor: '#E4DED5', backgroundColor: 'rgba(255,255,255,0.72)' },
  noticeIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#E8F1E9' },
  noticeCopy: { flex: 1, gap: 4 },
  noticeTitle: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  noticeText: { color: '#62696A', fontSize: 11, lineHeight: 17 },
  approvedCard: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, marginTop: 18, borderRadius: 16, backgroundColor: '#EAF4D9' },
  approvedText: { flex: 1, color: colors.forest, fontSize: 12, fontWeight: '800' },
  footer: { gap: 8, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: '#E9E1D7', backgroundColor: '#F7F0E8' },
  primaryButton: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 30, backgroundColor: colors.forest },
  primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: '900' },
  skipButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: '#58615D', fontSize: 12, fontWeight: '700' },
});
