import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Modal, StyleSheet, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { Btn } from '../ui';
import { createTrackingSession } from '../trackingApi';

// PARCOURS FICTIF : aucun paiement réel, aucun débit Mobile Money.
const pays = [['tmoney', 'T-Money', 'phone-portrait-outline'], ['flooz', 'Flooz', 'phone-portrait-outline'], ['cash', 'Paiement à la livraison', 'cash-outline']];

export default function CheckoutScreen({ navigation }) {
  const { items, total, placeOrder, updateOrder, sv } = useCart();
  const [addr, setAddr] = useState(''); const [pay, setPay] = useState('tmoney'); const [num, setNum] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const [deliveryCoordinates, setDeliveryCoordinates] = useState(null); const [locating, setLocating] = useState(false); const [locationMessage, setLocationMessage] = useState('');
  const [submitting, setSubmitting] = useState(false); const [trackingError, setTrackingError] = useState('');
  const [confirmVisible, setConfirmVisible] = useState(false);
  const deliveryItems = items.filter(({ p }) => p.deliveryTime || p.deliveryInstructions || p.deliveryFee != null);
  const paymentOptions = deliveryItems.length ? pays : pays.filter(([key]) => key !== 'cash');
  const fee = items.reduce((sum, item) => {
    const unitFee = Number(item.p.deliveryFee);
    return sum + (item.p.deliveryFee != null && Number.isFinite(unitFee) && unitFee >= 0 ? unitFee * item.q : 0);
  }, 0);
  const [code, setCode] = useState(null); const [inp, setInp] = useState(''); const [show, setShow] = useState(true); const [cerr, setCerr] = useState('');
  const baseOf = (c) => items.filter((i) => !c.seller || i.p.seller === c.seller).reduce((a, i) => a + i.p.price * i.q, 0);
  const discount = code ? Math.round(baseOf(code) * code.pct / 100) : 0;
  const applyCode = () => {
    const c = sv.codes.find((x) => x.code === inp.trim().toUpperCase());
    if (!c) return setCerr('Code invalide.'); if (!baseOf(c)) return setCerr("Ce code ne s'applique pas à votre panier.");
    setCode(c); setShow(false); setCerr('');
  };
  if (done) return (
      <View style={s.ok}><Ionicons name="checkmark-circle" size={84} color={colors.green} /><Text style={s.t}>Commande enregistrée</Text>
      <Text style={{ color: colors.muted, textAlign: 'center' }}>N° {done.id} • {fcfa(done.total)}</Text>
      {done.deliveryRequired && done.courierToken ? <>
        <Text style={s.shareIntro}>Transmettez ce code à votre livreur pour activer le partage de sa position.</Text>
        <Text selectable style={s.courierCode}>{done.courierToken}</Text>
        <Btn light t="Partager le code au livreur" icon="share-social-outline" onPress={() => Share.share({ message: `Pour partager votre position avec la commande ${done.id}, ouvrez l’espace livreur dans TEKO et saisissez ce code : ${done.courierToken}` })} />
      </> : done.deliveryRequired ? <Text style={s.locationMessage}>{trackingError || 'Le suivi de position pourra être activé dès que le service sera disponible.'}</Text> : null}
      {done.deliveryRequired && <Btn t="Suivre la livraison" icon="navigate-outline" onPress={() => navigation.replace('Tracking', { orderId: done.id })} />}
      <Btn light t="Retour à l'accueil" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Client' }] })} /></View>
  );
  if (!items.length) return <View style={s.ok}><Text>Votre panier est vide.</Text></View>;
  const submit = async () => {
    if (submitting) return;
    if (deliveryItems.length > 0 && !addr.trim()) return setErr('Indiquez votre adresse pour les modalités de remise précisées par la boutique.');
    if (pay !== 'cash' && num.trim().length < 8) return setErr('Indiquez un numéro Mobile Money valide.');
    setErr('');
    setConfirmVisible(true);
  };
  const confirmOrder = async () => {
    if (submitting) return;
    setConfirmVisible(false);
    setSubmitting(true);
    const order = placeOrder({
      address: addr.trim(),
      deliveryCoordinates,
      deliveryRequired: deliveryItems.length > 0,
      pay,
      fee,
      discount,
    });
    try {
      if (order.deliveryRequired && order.address) {
        const session = await createTrackingSession({ orderId: order.id, address: order.address, destination: deliveryCoordinates });
        const tokens = { trackingToken: session.customerToken, courierToken: session.courierToken };
        updateOrder(order.id, tokens);
        setDone({ ...order, ...tokens });
      } else {
        setDone(order);
      }
    } catch {
      setTrackingError('Le service de suivi est indisponible pour le moment. Votre commande est bien enregistrée.');
      setDone(order);
    } finally {
      setSubmitting(false);
    }
  };
  const useCurrentLocation = async () => {
    if (locating) return;
    setLocating(true);
    setLocationMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationMessage('Autorisez la localisation dans les réglages de votre appareil ou saisissez votre adresse manuellement.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setDeliveryCoordinates(coordinates);
      let readableAddress = '';
      try {
        const [place] = await Location.reverseGeocodeAsync(coordinates);
        readableAddress = [place?.name, place?.street, place?.district, place?.city]
          .filter(Boolean)
          .filter((part, index, parts) => parts.indexOf(part) === index)
          .join(', ');
      } catch {}
      setAddr(readableAddress || `GPS ${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`);
      setLocationMessage('Position GPS ajoutée. Vérifiez l’adresse avant de confirmer.');
    } catch {
      setLocationMessage('Position indisponible. Vérifiez que le GPS est activé ou saisissez votre adresse manuellement.');
    } finally {
      setLocating(false);
    }
  };
  const Opt = ({ on, t, r, ic, onPress }) => (
    <Pressable onPress={onPress} style={[s.o, on && { borderColor: colors.black, borderWidth: 2 }]}>
      {ic && <Ionicons name={ic} size={20} />}<Text style={{ flex: 1, fontWeight: '600' }}>{t}</Text>{r && <Text>{r}</Text>}
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} />
    </Pressable>
  );
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
      {deliveryItems.length > 0 && <>
        <Text style={s.h}>Modalités précisées par la boutique</Text>
        {deliveryItems.map((item, index) => (
          <View key={`${item.p.id || item.p.name}-${index}`} style={s.deliveryCard}>
            <Text style={s.deliveryName}>{item.p.name}</Text>
            {!!item.p.deliveryTime && <Text style={s.deliveryText}>Délai : {item.p.deliveryTime}</Text>}
            {item.p.deliveryFee != null && <Text style={s.deliveryText}>Frais : {Number(item.p.deliveryFee) === 0 ? 'offerts' : `${fcfa(Number(item.p.deliveryFee) * item.q)} pour ${item.q} article${item.q === 1 ? '' : 's'}`}</Text>}
            {!!item.p.deliveryInstructions && <Text style={s.deliveryText}>{item.p.deliveryInstructions}</Text>}
          </View>
        ))}
        <Text style={s.h}>Adresse pour la remise</Text>
        <View style={s.f}><Ionicons name="location-outline" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder="Quartier, rue, repère (ex. Bè-Kpota, Lomé)" value={addr} onChangeText={(value) => { setAddr(value); if (value !== addr) setDeliveryCoordinates(null); }} /></View>
        <Pressable style={s.locateButton} onPress={useCurrentLocation} disabled={locating} accessibilityRole="button">
          {locating ? <Text style={{ color: colors.forest, fontWeight: '700' }}>Localisation en cours…</Text> : <><Ionicons name="locate-outline" size={19} color={colors.forest} /><Text style={s.locateText}>Utiliser ma position actuelle</Text></>}
        </Pressable>
        {!!locationMessage && <Text style={s.locationMessage}>{locationMessage}</Text>}
      </>}
      <Pressable style={s.o} onPress={() => setShow(true)}><Ionicons name="pricetag-outline" size={20} /><Text style={{ flex: 1, fontWeight: '600' }}>{code ? `Code ${code.code} appliqué` : 'Ajouter un code de réduction (optionnel)'}</Text><Ionicons name="chevron-forward" size={18} /></Pressable>
      <Text style={s.h}>Paiement</Text>
      {paymentOptions.map(([k, t, ic]) => <Opt key={k} on={pay === k} t={t} ic={ic} onPress={() => setPay(k)} />)}
      {pay !== 'cash' && <View style={s.f}><Ionicons name="call-outline" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder={`Numéro ${pay === 'tmoney' ? 'T-Money' : 'Flooz'}`} keyboardType="phone-pad" value={num} onChangeText={setNum} /></View>}
      <View style={s.sum}>
        <View style={s.r}><Text>Articles</Text><Text>{fcfa(total)}</Text></View>
        {fee > 0 && <View style={s.r}><Text>Frais indiqués par la boutique</Text><Text>{fcfa(fee)}</Text></View>}
        {discount > 0 && <View style={s.r}><Text style={{ color: '#0BBE55', fontWeight: '700' }}>Réduction {code.code} (-{code.pct}%)</Text><Text style={{ color: '#0BBE55', fontWeight: '700' }}>-{fcfa(discount)}</Text></View>}
        <View style={s.r}><Text style={{ fontWeight: '800' }}>Total</Text><Text style={{ fontWeight: '900', fontSize: 18 }}>{fcfa(total - discount + fee)}</Text></View>
      </View>
      {!!err && <Text style={{ color: '#E11D48' }}>{err}</Text>}
      <Btn t={submitting ? 'Préparation du suivi…' : 'Confirmer la commande'} icon="shield-checkmark-outline" style={{ opacity: submitting ? 0.6 : 1 }} onPress={submit} />
      <Modal visible={confirmVisible} transparent animationType="fade" onRequestClose={() => setConfirmVisible(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.confirmModal}>
            <View style={s.confirmIcon}><Ionicons name="shield-checkmark" size={28} color={colors.green} /></View>
            <Text style={s.confirmTitle}>Confirmer votre achat ?</Text>
            <Text style={s.confirmIntro}>Vérifiez les articles, le montant et le moyen de paiement avant de continuer.</Text>
            <View style={s.confirmSummary}>
              {items.slice(0, 3).map((item, index) => (
                <View key={`${item.p.id || item.p.name}-${index}`} style={s.confirmRow}>
                  <Text numberOfLines={1} style={s.confirmProduct}>{item.p.name}</Text>
                  <Text style={s.confirmQty}>× {item.q}</Text>
                </View>
              ))}
              {items.length > 3 && <Text style={s.confirmExtra}>+ {items.length - 3} autre(s) article(s)</Text>}
              <View style={s.confirmDivider} />
              {fee > 0 && <View style={s.confirmRow}><Text>Frais indiqués par la boutique</Text><Text>{fcfa(fee)}</Text></View>}
              {discount > 0 && <View style={s.confirmRow}><Text>Réduction</Text><Text>-{fcfa(discount)}</Text></View>}
              <View style={s.confirmRow}><Text style={s.confirmTotalLabel}>Total</Text><Text style={s.confirmTotal}>{fcfa(total - discount + fee)}</Text></View>
              <Text style={s.confirmMethod}>Moyen choisi : {paymentOptions.find((option) => option[0] === pay)?.[1]}</Text>
            </View>
            <View style={s.protectionBox}>
              <Ionicons name="information-circle-outline" size={21} color={colors.forest} />
              <Text style={s.protectionText}>{deliveryItems.length
                ? 'Si vous ne recevez pas votre colis, ne confirmez pas sa réception. Contactez l’assistance pour demander un remboursement ; la demande sera examinée.'
                : 'Vérifiez les articles et le montant avant de confirmer. Les modalités de remise se discutent avec la boutique si elles ne sont pas indiquées.'}</Text>
            </View>
            <Text style={s.paymentNotice}>Le paiement réel n’est pas encore traité dans l’application. Cette confirmation enregistre uniquement la commande : aucun montant ne sera prélevé ici.</Text>
            <Btn t={submitting ? 'Préparation…' : 'Confirmer la commande'} icon="checkmark-circle-outline" onPress={confirmOrder} />
            <Pressable onPress={() => { setConfirmVisible(false); navigation.navigate('Support'); }} accessibilityRole="button">
              <Text style={s.supportLink}>Ouvrir l’assistance</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmVisible(false)} accessibilityRole="button">
              <Text style={s.cancelConfirm}>Modifier ma commande</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={show} transparent animationType="fade" onRequestClose={() => setShow(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.white, borderRadius: 24, padding: 20, gap: 10 }}>
            <Ionicons name="pricetag" size={36} color={colors.green} style={{ alignSelf: 'center', backgroundColor: colors.black, padding: 12, borderRadius: 30 }} />
            <Text style={{ fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Un code de réduction ?</Text>
            <Text style={{ color: colors.muted, textAlign: 'center' }}>C'est optionnel. Essayez TEKO10 pour -10%.</Text>
            <View style={s.f}><TextInput style={{ flex: 1 }} autoCapitalize="characters" placeholder="Votre code" value={inp} onChangeText={setInp} /></View>
            {!!cerr && <Text style={{ color: '#E11D48' }}>{cerr}</Text>}
            <Btn t="Appliquer" onPress={applyCode} />
            <Pressable onPress={() => setShow(false)}><Text style={{ textAlign: 'center', fontWeight: '700', paddingVertical: 6 }}>Passer</Text></Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  h: { fontSize: 17, fontWeight: '800', marginTop: 10 }, f: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, height: 52, paddingHorizontal: 14 },
  locateButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.softGreen, borderRadius: 14, paddingHorizontal: 12 },
  locateText: { color: colors.forest, fontWeight: '700', fontSize: 14 },
  locationMessage: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: -4 },
  deliveryCard: { gap: 4, padding: 11, borderRadius: 13, backgroundColor: colors.softGreen },
  deliveryName: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  deliveryText: { color: colors.forest, fontSize: 11, lineHeight: 16 },
  shareIntro: { color: colors.muted, textAlign: 'center', lineHeight: 19 },
  courierCode: { color: colors.forest, fontSize: 17, fontWeight: '900', letterSpacing: 1, backgroundColor: colors.softGreen, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 12 },
  o: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  sum: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, gap: 8, marginTop: 8 }, r: { flexDirection: 'row', justifyContent: 'space-between' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'center', padding: 18 },
  confirmModal: { backgroundColor: colors.white, borderRadius: 24, padding: 20, gap: 12, maxHeight: '92%' },
  confirmIcon: { alignSelf: 'center', backgroundColor: colors.black, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  confirmTitle: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  confirmIntro: { color: colors.muted, textAlign: 'center', lineHeight: 19 },
  confirmSummary: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 8 },
  confirmRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  confirmProduct: { flex: 1, fontWeight: '600' }, confirmQty: { color: colors.muted, fontWeight: '700' },
  confirmExtra: { color: colors.muted, fontSize: 12 },
  confirmDivider: { height: 1, backgroundColor: '#DDE1E6', marginVertical: 2 },
  confirmTotalLabel: { fontWeight: '900' }, confirmTotal: { fontSize: 17, fontWeight: '900' },
  confirmMethod: { color: colors.muted, fontSize: 12, marginTop: 2 },
  protectionBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.softGreen, borderRadius: 14, padding: 12 },
  protectionText: { flex: 1, color: colors.forest, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  paymentNotice: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  supportLink: { textAlign: 'center', color: colors.forest, fontWeight: '800', paddingVertical: 4 },
  cancelConfirm: { textAlign: 'center', fontWeight: '700', paddingVertical: 4 },
  ok: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.white }, t: { fontSize: 22, fontWeight: '800' },
});
