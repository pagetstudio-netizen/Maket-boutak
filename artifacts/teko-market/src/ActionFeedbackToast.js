import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './TekoPressable';
import { accent, colors, settingsPalette } from './theme';

const statusStyles = {
  success: { label: 'Succès', icon: 'checkmark-circle-outline', color: colors.offlineAction },
  error: { label: 'Erreur', icon: 'alert-circle-outline', color: settingsPalette.danger },
  warning: { label: 'Attention', icon: 'warning-outline', color: accent.gold },
  info: { label: 'Information', icon: 'information-circle-outline', color: accent.blue },
};

export default function ActionFeedbackToast({ toast, onDismiss, nativeModal = true }) {
  if (!toast) return null;

  const status = statusStyles[toast.tone] || statusStyles.success;
  const content = (
    <View style={s.overlay} accessibilityViewIsModal>
      <View style={s.card} accessibilityRole="alert">
        <View style={[s.iconBox, { borderColor: status.color }]}>
          <Ionicons name={toast.icon || status.icon} size={47} color={status.color} />
        </View>
        <Text style={s.title}>{toast.title || status.label}</Text>
        {!!toast.message && <Text style={s.message}>{toast.message}</Text>}
        <Pressable
          onPress={onDismiss}
          style={s.primaryButton}
          accessibilityRole="button"
          accessibilityLabel={toast.buttonLabel || (toast.tone === 'success' ? 'OK' : 'Compris')}
        >
          <Text style={s.primaryText}>{toast.buttonLabel || (toast.tone === 'success' ? 'OK' : 'Compris')}</Text>
        </Pressable>
      </View>
    </View>
  );

  if (!nativeModal) {
    return <View style={StyleSheet.absoluteFillObject}>{content}</View>;
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      {content}
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(12, 20, 36, 0.48)' },
  card: { width: '100%', maxWidth: 430, alignItems: 'center', paddingHorizontal: 26, paddingTop: 30, paddingBottom: 25, borderRadius: 18, backgroundColor: colors.white, elevation: 16, shadowColor: '#101828', shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  iconBox: { width: 58, height: 58, borderWidth: 2, borderRadius: 29, alignItems: 'center', justifyContent: 'center', marginBottom: 19 },
  title: { color: colors.forest, fontSize: 19, lineHeight: 25, fontWeight: '800', textAlign: 'center' },
  message: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 9, maxWidth: 340 },
  primaryButton: { minWidth: 64, minHeight: 48, paddingHorizontal: 24, marginTop: 24, borderRadius: 10, backgroundColor: colors.offlineAction, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '800', textAlign: 'center' },
});
