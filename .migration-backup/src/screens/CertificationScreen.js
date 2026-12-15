import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Btn } from '../ui';
import { useCart } from '../cart';

// Certification FICTIVE : aucune vérification réelle, demande conservée uniquement à l'écran.
export default function CertificationScreen({ navigation }) {
  const { showActionFeedback } = useCart();
  const [shop, setShop] = useState(''); const [num, setNum] = useState(''); const [doc, setDoc] = useState(false); const [sent, setSent] = useState(false);
  if (sent) return (
    <View style={s.c}><Ionicons name="shield-checkmark" size={72} color={colors.green} /><Text style={s.t}>Demande enregistrée</Text>
      <Btn t="Retour" onPress={() => navigation.goBack()} /></View>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} style={{ backgroundColor: colors.white }}>
      <Text style={s.p}>Le badge « Vendeur certifié » aide les clients à choisir leur boutique.</Text>
      <TextInput style={s.in} placeholder="Nom de la boutique" value={shop} onChangeText={setShop} />
      <TextInput style={s.in} placeholder="Numéro d'immatriculation" value={num} onChangeText={setNum} />
      <Btn light={doc} t={doc ? 'Document ajouté' : 'Ajouter un document'} icon={doc ? 'checkmark' : 'document-attach-outline'} onPress={() => { setDoc(true); showActionFeedback('Document ajouté', 'Le document est sélectionné pour cette demande.', 'document-attach-outline'); }} />
      <Btn t="Envoyer la demande" icon="send-outline" onPress={() => {
        if (!shop || !num || !doc) {
          showActionFeedback('Informations manquantes', 'Renseignez la boutique, le numéro et le document.', 'alert-circle-outline', 'warning');
          return;
        }
        setSent(true);
        showActionFeedback('Demande enregistrée', 'Cette demande reste locale; la vérification réelle sera activée après le raccordement sécurisé.', 'shield-checkmark-outline', 'warning');
      }} style={{ opacity: shop && num && doc ? 1 : 0.4 }} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  c: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: colors.white },
  t: { fontSize: 22, fontWeight: '800' }, p: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
  in: { backgroundColor: colors.surface, borderRadius: 14, height: 50, paddingHorizontal: 14 },
});
