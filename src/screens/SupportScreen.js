import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, FlatList, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Btn } from '../ui';

// Réponses rédigées pour la version de DÉMONSTRATION : paiements et livraisons y sont simulés.
const topics = [['Tout', 'apps-outline'], ['Commandes', 'receipt-outline'], ['Paiement', 'card-outline'], ['Livraison', 'bicycle-outline'], ['Compte', 'person-outline'], ['Vendeurs', 'storefront-outline']];
const faq = [
  ['Commandes', 'Comment passer une commande ?', "1. Ouvrez la fiche d'un produit puis touchez « Ajouter » ou « Acheter ».\n2. Dans le panier, ajustez les quantités.\n3. Touchez « Passer la commande », renseignez votre adresse, le mode de livraison et le paiement.\n4. Confirmez : un numéro de commande vous est attribué."],
  ['Commandes', 'Comment modifier ou supprimer un article du panier ?', "Dans l'onglet Panier, utilisez les boutons + et - pour changer la quantité. Quand la quantité arrive à zéro, l'article est retiré. L'icône corbeille supprime directement la ligne."],
  ['Commandes', 'Où retrouver mes commandes passées ?', "Onglet Commandes (ou Profil > Mes commandes). Chaque commande affiche son numéro, sa date, son total et son statut. Touchez-la pour suivre la livraison."],
  ['Commandes', 'Puis-je annuler une commande ?', "Pour demander l'annulation, contactez le support en indiquant le numéro de commande. La demande sera examinée selon l'état de préparation."],
  ['Paiement', 'Quels moyens de paiement sont proposés ?', "T-Money, Flooz et le paiement à la livraison apparaissent au moment de la commande. Le paiement réel n'étant pas encore traité dans l'application, une commande enregistrée ne prouve pas qu'un montant a été débité."],
  ['Paiement', 'Mon paiement Mobile Money a échoué, que faire ?', "Le paiement réel n'est pas encore traité dans l'application. Si vous constatez un débit lié à une opération externe, contactez votre opérateur et l'assistance TEKO. Ne relancez pas de paiement avant vérification."],
  ['Paiement', 'Le paiement à la livraison est-il possible partout ?', "La disponibilité du paiement à la livraison peut dépendre de la zone et du vendeur."],
  ['Paiement', "Que faire si je n'ai pas reçu mon colis ?", "Ne confirmez pas la réception. Contactez l'assistance avec votre numéro de commande pour signaler le problème et demander un remboursement. La demande sera examinée avant toute décision."],
  ['Paiement', 'Quand confirmer la réception du colis ?', "Confirmez seulement après avoir reçu et vérifié votre colis. Si un article manque, est abîmé ou ne correspond pas à votre commande, ne confirmez pas et contactez l'assistance."],
  ['Paiement', "Le paiement a été débité, mais ma commande n'apparaît pas. Que faire ?", "Ne payez pas une deuxième fois avant vérification. Contactez l'assistance en indiquant la date, le montant et la référence de paiement si vous l'avez."],
  ['Compte', 'Comment protéger mon paiement Mobile Money ?', "Ne communiquez jamais votre code PIN ni un code de validation reçu par SMS, même à une personne qui dit représenter TEKO. Vérifiez le montant avant de valider le paiement."],
  ['Livraison', 'Quels sont les frais et délais de livraison ?', "La livraison standard coûte 1 500 FCFA (24 à 48 h) et la livraison express 2 500 FCFA (le jour même). Les tarifs peuvent varier selon la zone."],
  ['Livraison', 'Comment suivre ma livraison ?', "Ouvrez Profil > Suivre une livraison ou touchez une commande. La carte affiche la position GPS lorsque le livreur active le partage dans son espace."],
  ['Livraison', "Que faire si je suis absent à la livraison ?", "Le livreur essaie de vous joindre. Gardez votre téléphone allumé et indiquez un repère précis dans l'adresse (quartier, rue, bâtiment proche) pour faciliter la remise du colis."],
  ['Compte', 'Comment créer un compte ?', "Profil > Créer un compte : choisissez votre rôle (Client, Vendeur ou Livreur), puis saisissez votre nom, votre numéro de téléphone et un mot de passe de 6 caractères minimum."],
  ['Compte', "J'ai oublié mon mot de passe", "Sur l'écran de connexion, touchez « Mot de passe oublié ? », entrez votre numéro puis choisissez un nouveau mot de passe."],
  ['Vendeurs', 'Que signifie « Vendeur certifié » ?', "Le badge « Vendeur certifié » distingue les boutiques dont les documents ont été vérifiés par TEKO."],
  ['Vendeurs', 'Comment devenir vendeur ?', "Créez un compte avec le rôle Vendeur : vous accédez à votre espace boutique (revenus, commandes, produits). Vous pouvez aussi demander la certification depuis Profil > Certification vendeur."],
  ['Vendeurs', 'Comment contacter un vendeur ?', "Ouvrez la fiche produit puis le profil de la boutique pour voir sa ville et sa description. Pour toute question sur une commande, passez par le support TEKO."],
];

export default function SupportScreen({ navigation }) {
  const [topic, setTopic] = useState('Tout'); const [q, setQ] = useState(''); const [open, setOpen] = useState(null);
  const list = faq.filter(([c, qu, a]) => (topic === 'Tout' || c === topic) && (qu + a).toLowerCase().includes(q.toLowerCase()));
  return (
    <ScrollView style={{ backgroundColor: colors.white }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <View style={s.hero}><Ionicons name="help-buoy-outline" size={36} color={colors.green} /><Text style={s.ht}>Comment pouvons-nous vous aider ?</Text></View>
      <View style={s.search}><Ionicons name="search" size={20} color={colors.muted} /><TextInput style={{ flex: 1 }} placeholder="Rechercher dans l'aide" value={q} onChangeText={setQ} /></View>
      <FlatList horizontal showsHorizontalScrollIndicator={false} data={topics} keyExtractor={(x) => x[0]} style={{ marginVertical: 12 }}
        renderItem={({ item: [t, ic] }) => (
          <Pressable onPress={() => setTopic(t)} style={[s.chip, topic === t && { backgroundColor: colors.black }]}>
            <Ionicons name={ic} size={16} color={topic === t ? colors.green : colors.black} /><Text style={{ fontWeight: '600', color: topic === t ? colors.green : colors.black }}>{t}</Text>
          </Pressable>)} />
      {list.length === 0 && <Text style={{ textAlign: 'center', color: colors.muted, marginVertical: 24 }}>Aucune réponse trouvée. Contactez-nous ci-dessous.</Text>}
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
        <Text style={{ color: colors.muted }}>Écrivez-nous sur WhatsApp ou par email.</Text>
        <Btn light icon="logo-whatsapp" t="Contacter le support" onPress={() => navigation.navigate('Contact')} /></View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: colors.black, borderRadius: 20, padding: 20, alignItems: 'center', gap: 8, marginBottom: 12 }, ht: { color: colors.white, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 12, height: 48 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 19, backgroundColor: colors.surface, marginRight: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 10 }, r: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cat: { color: colors.muted, fontSize: 11, fontWeight: '700', marginBottom: 2 }, a: { color: '#374151', lineHeight: 21, marginTop: 10 },
  help: { backgroundColor: colors.black, borderRadius: 20, padding: 18, gap: 10, marginTop: 10 },
});
