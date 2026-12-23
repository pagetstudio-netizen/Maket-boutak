import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { accent, colors } from '../theme';
import { SellerField } from './SellerShared';

const detailFields = [
  ['brand', 'Marque', 'Ex. : sans marque connue'],
  ['model', 'Modèle', 'Référence, si connue'],
  ['productType', 'Type de produit', 'Ex. : sac à main'],
  ['material', 'Matière', 'Ex. : coton, cuir, acier'],
  ['color', 'Couleur', 'Ex. : bleu marine'],
  ['size', 'Taille ou capacité', 'Ex. : taille M, 500 ml'],
  ['features', 'Caractéristiques confirmées', 'Ce que vous savez avec certitude', true],
  ['other', 'Autres précisions', 'Informations utiles à ajouter', true],
];

function ActionButton({ children, onPress, secondary = false, disabled = false, testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        secondary && styles.secondaryButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressedButton,
      ]}
    >
      {children}
    </Pressable>
  );
}

export default function TekoAiProductDialog({
  visible,
  step,
  mode,
  details,
  error,
  onCancel,
  onChooseDetails,
  onChangeDetail,
  onGenerate,
}) {
  const title = mode === 'description' ? 'Générer la description' : 'Générer nom et description';

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.brandMark}>
              <Ionicons name="sparkles" size={18} color={colors.forest} />
            </View>
            <View style={styles.heading}>
              <Text style={styles.eyebrow}>ASSISTANT DE RÉDACTION</Text>
              <Text style={styles.title}>TEKO AI</Text>
            </View>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Annuler la génération"
              style={styles.closeButton}
            >
              <Ionicons name="close" size={22} color={colors.forest} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {step === 'question' && (
              <>
                <Text style={styles.stepLabel}>{title}</Text>
                <Text style={styles.question}>
                  Souhaitez-vous ajouter d'autres informations pour améliorer la génération de votre fiche produit ?
                </Text>
                {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
                <ActionButton onPress={onChooseDetails} testID="teko-ai-add-details">
                  <Text style={styles.primaryText}>Oui, ajouter des informations</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.forest} />
                </ActionButton>
                <ActionButton
                  secondary
                  onPress={() => onGenerate({})}
                  testID="teko-ai-generate-from-photo"
                >
                  <Ionicons name="image-outline" size={18} color={colors.forest} />
                  <Text style={styles.secondaryText}>Non, générer à partir de ma photo</Text>
                </ActionButton>
                <Text style={styles.note}>La génération utilise les photos déjà ajoutées à cette fiche.</Text>
              </>
            )}

            {step === 'details' && (
              <>
                <Text style={styles.stepLabel}>INFORMATIONS FACULTATIVES</Text>
                <Text style={styles.question}>Ajoutez uniquement les détails que vous connaissez.</Text>
                {detailFields.map(([key, label, placeholder, multiline]) => (
                  <SellerField
                    key={key}
                    label={label}
                    placeholder={placeholder}
                    value={details[key] || ''}
                    onChangeText={(value) => onChangeDetail(key, value)}
                    maxLength={key === 'features' || key === 'other' ? 500 : 120}
                    multiline={Boolean(multiline)}
                    style={multiline ? styles.multilineInput : undefined}
                    accessibilityLabel={label}
                  />
                ))}
                {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
                <ActionButton
                  onPress={() => onGenerate(details)}
                  testID="teko-ai-submit-details"
                >
                  <Text style={styles.primaryText}>Générer avec TEKO AI</Text>
                  <Ionicons name="sparkles" size={18} color={colors.forest} />
                </ActionButton>
                <Text style={styles.note}>Vos champs restent modifiables et rien ne sera enregistré automatiquement.</Text>
              </>
            )}

            {step === 'loading' && (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color={accent.aiGreen} />
                <Text style={styles.loadingTitle}>TEKO AI analyse votre produit…</Text>
                <Text style={styles.note}>Vos photos et vos informations restent dans cette fiche.</Text>
                <ActionButton secondary onPress={onCancel} testID="teko-ai-cancel">
                  <Text style={styles.secondaryText}>Annuler</Text>
                </ActionButton>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(15, 29, 23, 0.62)',
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    overflow: 'hidden',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E4E9E5',
    backgroundColor: colors.white,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingBottom: 14 },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: accent.aiGreen,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heading: { flex: 1, gap: 2 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: colors.forest, fontSize: 18, fontWeight: '900' },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  scrollContent: { gap: 12, paddingBottom: 4 },
  stepLabel: { color: '#168B4A', fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  question: { color: colors.forest, fontSize: 16, lineHeight: 23, fontWeight: '700', marginBottom: 2 },
  actionButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: accent.aiGreen,
    paddingHorizontal: 15,
    gap: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButton: { backgroundColor: colors.white, borderWidth: 1, borderColor: '#DCE5DF' },
  disabledButton: { opacity: 0.55 },
  pressedButton: { opacity: 0.82 },
  primaryText: { color: colors.forest, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  secondaryText: { color: colors.forest, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingTop: 2 },
  error: {
    borderRadius: 12,
    padding: 12,
    color: '#8D3026',
    backgroundColor: '#FFF1EF',
    borderWidth: 1,
    borderColor: '#F0C3BD',
    fontSize: 13,
    lineHeight: 19,
  },
  multilineInput: { minHeight: 78, paddingTop: 12 },
  loading: { alignItems: 'center', gap: 16, paddingVertical: 24 },
  loadingTitle: { color: colors.forest, fontSize: 15, lineHeight: 22, fontWeight: '800', textAlign: 'center' },
});
