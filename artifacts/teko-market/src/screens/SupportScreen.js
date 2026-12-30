import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Btn, EmptyStateIllustration } from '../ui';
import { useCart } from '../cart';

const topics = [['Tout', 'apps-outline'], ['Commandes', 'receipt-outline'], ['Paiement', 'card-outline'], ['Parrainage', 'gift-outline'], ['Livraison', 'bicycle-outline'], ['Compte', 'person-outline'], ['Vendeurs', 'storefront-outline']];
const faq = [
  ['Commandes', 'Comment passer une commande ?', "1. Ouvrez la fiche d'un produit puis touchez « Ajouter » ou « Acheter ».\n2. Dans le panier, ajustez les quantités.\n3. Vérifiez les informations du produit et les modalités indiquées par la boutique.\n4. Confirmez : un numéro de commande vous est attribué."],
  ['Commandes', 'Comment modifier ou supprimer un article du panier ?', "Dans l'onglet Panier, utilisez les boutons + et - pour changer la quantité. Quand la quantité arrive à zéro, l'article est retiré. L'icône corbeille supprime directement la ligne."],
  ['Commandes', 'Où retrouver mes commandes passées ?', "Ouvrez l’onglet Commandes. Chaque commande affiche sa référence, sa date, son total et son état. Les informations de remise ne s’affichent que lorsqu’elles sont indiquées par la boutique."],
  ['Commandes', 'Puis-je annuler une commande ?', "Pour demander l'annulation, contactez le support en indiquant le numéro de commande. La demande sera examinée selon l'état de préparation."],
  ['Paiement', 'Quels moyens de paiement sont proposés ?', "T-Money, Flooz et le paiement à la livraison apparaissent au moment de la commande. Le paiement réel n'étant pas encore traité dans l'application, une commande enregistrée ne prouve pas qu'un montant a été débité."],
  ['Paiement', 'Mon paiement Mobile Money a échoué, que faire ?', "Le paiement réel n'est pas encore traité dans l'application. Si vous constatez un débit lié à une opération externe, contactez votre opérateur et l'assistance TEKO. Ne relancez pas de paiement avant vérification."],
  ['Paiement', 'Le paiement à la livraison est-il possible partout ?', "La disponibilité du paiement à la livraison peut dépendre de la zone et du vendeur."],
  ['Paiement', "Que faire si je n'ai pas reçu mon colis ?", "Ne confirmez pas la réception. Contactez l'assistance avec votre numéro de commande pour signaler le problème et demander un remboursement. La demande sera examinée avant toute décision."],
  ['Paiement', 'Quand confirmer la réception du colis ?', "Confirmez seulement après avoir reçu et vérifié votre colis. Si un article manque, est abîmé ou ne correspond pas à votre commande, ne confirmez pas et contactez l'assistance."],
  ['Paiement', "Le paiement a été débité, mais ma commande n'apparaît pas. Que faire ?", "Ne payez pas une deuxième fois avant vérification. Contactez l'assistance en indiquant la date, le montant et la référence de paiement si vous l'avez."],
  ['Compte', 'Comment protéger mon paiement Mobile Money ?', "Ne communiquez jamais votre code PIN ni un code de validation reçu par SMS, même à une personne qui dit représenter TEKO. Vérifiez le montant avant de valider le paiement."],
  ['Livraison', 'Quels sont les frais et délais de remise ?', "Les frais, délais et consignes sont affichés uniquement lorsqu’ils sont précisés par la boutique sur le produit. Sinon, convenez directement des modalités avec le vendeur avant la remise."],
  ['Livraison', 'Comment suivre une livraison ?', "Un suivi est proposé uniquement pour une commande dont la boutique a indiqué des modalités de livraison et si le suivi est disponible pour cette commande."],
  ['Livraison', "Que faire si je ne peux pas recevoir ma commande ?", "Contactez la boutique pour convenir d’un autre moment ou d’un autre lieu de remise. Vérifiez les coordonnées affichées sur sa page."],
  ['Compte', 'Comment créer un compte ?', "Ouvrez Profil > Créer un compte, choisissez Client ou Vendeur, puis saisissez votre nom, votre numéro de téléphone et un mot de passe d’au moins 6 caractères."],
  ['Compte', "J'ai oublié mon mot de passe", "Sur l'écran de connexion, touchez « Mot de passe oublié ? », entrez votre numéro puis choisissez un nouveau mot de passe."],
  ['Parrainage', 'Comment fonctionne le parrainage TEKO ?', "Ouvrez directement le Wallet TEKO depuis le menu « Inviter des amis », puis appuyez sur « Partager » pour envoyer votre invitation. Votre ami doit saisir le code reçu lors de son inscription. Vous recevez {{rewardCoins}} Teko coins après son premier achat payé, lorsque le paiement est vérifié et qu’il confirme avoir reçu sa commande."],
  ['Parrainage', 'Quand les {{rewardCoins}} Teko coins sont-ils crédités ?', "La récompense est attribuée une seule fois par ami invité, après son premier achat avec paiement vérifié et confirmation de réception. Une inscription ou une commande non confirmée ne suffit pas."],
  ['Parrainage', 'Comment partager mon code ?', "Dans le Wallet TEKO, appuyez sur « Partager ». Votre code de parrainage est ajouté automatiquement au message d’invitation."],
  ['Parrainage', 'Comment convertir mes Teko coins ?', "Dans le Wallet TEKO, choisissez le nombre de coins à convertir. Le minimum est {{conversionCoins}} Teko coins; le montant en FCFA est calculé au taux de référence ({{conversionCoins}} coins = {{conversionXof}} FCFA) et arrondi au FCFA inférieur. Vous pouvez ensuite demander un retrait."],
  ['Parrainage', 'Puis-je retirer ma commission ?', "Le wallet affiche votre solde et l’état de la demande. TEKO prend les demandes en compte et les traite manuellement; aucun transfert automatique d’argent n’est connecté."],
  ['Parrainage', 'Où consulter mes gains et mes invitations ?', "Ouvrez directement le Wallet TEKO depuis le menu « Inviter des amis ». Vous y trouverez votre solde de coins, la commission disponible et le nombre d’amis ayant généré une récompense."],
  ['Vendeurs', 'Que signifie « Vendeur certifié » ?', "Le badge indique que le statut de certification de la boutique est actif sur TEKO. Il aide à repérer les boutiques certifiées, sans garantir chaque produit ou transaction."],
  ['Vendeurs', 'Comment devenir vendeur ?', "Créez un compte avec le rôle Vendeur pour accéder à votre espace. Vous pourrez créer votre boutique, ajouter des produits et compléter les informations de localisation après sa création."],
  ['Vendeurs', 'Comment contacter un vendeur ?', "Ouvrez la fiche produit puis le profil de la boutique pour voir sa ville et sa description. Pour toute question sur une commande, passez par le support TEKO."],
];

export default function SupportScreen({ navigation, route }) {
  const { referralProgramConfig } = useCart();
  const [topic, setTopic] = useState('Tout'); const [q, setQ] = useState(''); const [open, setOpen] = useState(null);
  const [sellerHelp, setSellerHelp] = useState(false);
  useEffect(() => {
    const requestedTopic = route?.params?.topic;
    const selectedTopic = topics.some(([value]) => value === requestedTopic) ? requestedTopic : 'Tout';
    setSellerHelp(selectedTopic === 'Vendeurs');
    setTopic(selectedTopic);
  }, [route?.params?.topic]);
  const dynamicFaq = faq.map(([category, question, answer]) => {
    const personalize = (text) => text
      .replace(/\{\{rewardCoins\}\}/g, String(referralProgramConfig.rewardCoins))
      .replace(/\{\{conversionCoins\}\}/g, String(referralProgramConfig.conversionCoins))
      .replace(/\{\{conversionXof\}\}/g, new Intl.NumberFormat('fr-FR').format(referralProgramConfig.conversionXof));
    return [category, personalize(question), personalize(answer)];
  });
  const list = dynamicFaq.filter(([c, qu, a]) => (topic === 'Tout' || c === topic) && (qu + a).toLowerCase().includes(q.toLowerCase()));
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <View style={s.hero}><Ionicons name="headset-outline" size={36} color={colors.green} /><Text style={s.ht}>{sellerHelp ? 'Centre d’aide vendeur' : 'Comment pouvons-nous vous aider ?'}</Text></View>
      <View style={s.search}><Ionicons name="search" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder="Rechercher dans l'aide" value={q} onChangeText={setQ} /></View>
      <View style={s.topicSection}>
        <View style={s.topicHeading}>
          <Text style={s.topicLabel}>Rubriques d’aide</Text>
          <Text style={s.topicHint}>Faites défiler</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.topics}
          accessibilityLabel="Rubriques d’aide, faites défiler horizontalement"
        >
          {topics.map(([value, icon]) => (
            <Pressable
              key={value}
              onPress={() => setTopic(value)}
              style={[s.topicChip, topic === value && s.topicChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: topic === value }}
            >
              <Ionicons name={icon} size={16} color={topic === value ? colors.green : colors.forest} />
              <Text style={[s.topicText, topic === value && s.topicTextActive]}>{value}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {list.length === 0 && <View style={s.emptyResults}><EmptyStateIllustration variant="lost" width={180} height={132} /><Text style={{ textAlign: 'center', color: colors.muted }}>Aucune réponse trouvée. Contactez-nous ci-dessous.</Text></View>}
      {list.map(([c, qu, a]) => {
        const on = open === qu;
        return (
          <Pressable key={qu} onPress={() => setOpen(on ? null : qu)} style={s.card}>
            <View style={s.r}><View style={{ flex: 1 }}><Text style={s.cat}>{c}</Text><Text style={{ fontWeight: '700', fontSize: 15 }}>{qu}</Text></View><Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} /></View>
            {on && <Text style={s.a}>{a}</Text>}
          </Pressable>
        );
      })}
      <View style={s.help}><Text style={{ color: colors.white, fontWeight: '800', fontSize: 16 }}>Besoin d'une réponse personnalisée ?</Text>
        <Text style={{ color: colors.muted }}>Consultez les coordonnées et les moyens de contact disponibles.</Text>
        <Btn light icon="headset-outline" t="Voir les coordonnées" onPress={() => navigation.navigate('Contact')} /></View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  emptyResults: { alignItems: 'center', gap: 8, paddingVertical: 18 },
  hero: { backgroundColor: colors.black, borderRadius: 20, padding: 20, alignItems: 'center', gap: 8, marginBottom: 12 }, ht: { color: colors.white, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 12, height: 48 },
  topicSection: { marginTop: 14, marginBottom: 12 },
  topicHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 2 },
  topicLabel: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  topicHint: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  topics: { gap: 8, paddingRight: 18 },
  topicChip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 13 },
  topicChipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  topicText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  topicTextActive: { color: colors.white },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 10 }, r: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cat: { color: colors.muted, fontSize: 11, fontWeight: '700', marginBottom: 2 }, a: { color: '#374151', lineHeight: 21, marginTop: 10 },
  help: { backgroundColor: colors.black, borderRadius: 20, padding: 18, gap: 10, marginTop: 10 },
});
