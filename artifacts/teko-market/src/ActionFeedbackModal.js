import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';

export default function ActionFeedbackModal({ dialog, onDismiss, onConfirm }) {
  if (!dialog) return null;

  const isConfirmation = dialog.kind === 'confirm';
  const isComingSoon = dialog.variant === 'comingSoon';
  const tone = dialog.tone || (isConfirmation ? 'warning' : 'success');
  const palette = tone === 'error'
    ? { icon: '#D6424E', background: '#FFF0F1', border: '#F5B9BE' }
    : tone === 'warning'
      ? { icon: '#B97814', background: '#FFF7E8', border: '#F3D49B' }
      : { icon: '#21B867', background: '#EFFBF4', border: '#9CE6BC' };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onDismiss} accessibilityLabel="Fermer" />
        <View style={[s.card, isComingSoon && s.comingSoonCard]} accessibilityViewIsModal accessibilityRole="alert">
          {!isComingSoon && <View style={[s.iconBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
            <Ionicons
              name={dialog.icon || (isConfirmation ? 'alert-circle-outline' : 'checkmark-circle-outline')}
              size={50}
              color={palette.icon}
            />
          </View>}
          <Text style={[s.title, isComingSoon && s.comingSoonTitle]}>{dialog.title}</Text>
          {!!dialog.message && <Text style={[s.message, isComingSoon && s.comingSoonMessage]}>{dialog.message}</Text>}
          {!isComingSoon && <View style={s.divider} />}
          {isConfirmation ? (
            <View style={s.confirmActions}>
              <Pressable onPress={onDismiss} style={s.cancelButton} accessibilityRole="button">
                <Text style={s.cancelText}>{dialog.cancelLabel || 'Annuler'}</Text>
              </Pressable>
              <Pressable
                onPress={onConfirm}
                style={[s.primaryButton, dialog.danger && s.dangerButton]}
                accessibilityRole="button"
              >
                <Text style={s.primaryText}>{dialog.confirmLabel || 'Confirmer'}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={onDismiss}
              style={[s.primaryButton, isComingSoon && s.comingSoonButton]}
              accessibilityRole="button"
            >
              <Text style={[s.primaryText, isComingSoon && s.comingSoonButtonText]}>{dialog.buttonLabel || 'Super !'}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(12, 20, 36, 0.48)' },
  card: { width: '100%', maxWidth: 430, alignItems: 'center', paddingHorizontal: 26, paddingTop: 28, paddingBottom: 23, borderRadius: 25, backgroundColor: colors.white, elevation: 16, shadowColor: '#101828', shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  comingSoonCard: { alignItems: 'stretch', paddingHorizontal: 30, paddingTop: 27, paddingBottom: 24, borderRadius: 28 },
  comingSoonTitle: { color: '#878B90', fontSize: 18, lineHeight: 24, textAlign: 'left', fontWeight: '800' },
  comingSoonMessage: { color: '#858A90', fontSize: 14, lineHeight: 21, textAlign: 'left', marginTop: 13 },
  comingSoonButton: { alignSelf: 'flex-end', minWidth: 136, minHeight: 48, marginTop: 24, borderRadius: 26, backgroundColor: '#D5E5D8' },
  comingSoonButtonText: { color: '#17613A' },
  iconBox: { width: 96, height: 96, borderWidth: 2, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  title: { color: '#172033', fontSize: 21, lineHeight: 27, fontWeight: '900', textAlign: 'center' },
  message: { color: '#6A707C', fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, maxWidth: 340 },
  divider: { width: '100%', height: 1, backgroundColor: '#EEF0F3', marginTop: 21, marginBottom: 17 },
  primaryButton: { minWidth: 145, minHeight: 50, paddingHorizontal: 25, borderRadius: 28, backgroundColor: '#304EDB', alignItems: 'center', justifyContent: 'center' },
  dangerButton: { backgroundColor: '#C73542' },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  confirmActions: { width: '100%', flexDirection: 'row', justifyContent: 'center', gap: 12 },
  cancelButton: { minWidth: 120, minHeight: 48, paddingHorizontal: 18, borderRadius: 25, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.forest, fontSize: 14, fontWeight: '700' },
});
