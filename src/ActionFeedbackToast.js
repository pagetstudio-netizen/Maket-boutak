import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';

export default function ActionFeedbackToast({ toast }) {
  if (!toast) return null;
  const tint = toast.tone === 'error' ? '#B42332' : colors.forest;

  return (
    <View pointerEvents="none" style={s.position}>
      <View style={s.card} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <View style={[s.iconBox, { backgroundColor: toast.tone === 'warning' ? '#FFF1D6' : '#E9F8EF' }]}>
          <Ionicons name={toast.icon || 'checkmark-circle-outline'} size={20} color={tint} />
        </View>
        <View style={s.copy}>
          <Text style={s.title} numberOfLines={1}>{toast.title}</Text>
          {!!toast.message && <Text style={s.message} numberOfLines={2}>{toast.message}</Text>}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  position: { position: 'absolute', left: 16, right: 16, bottom: 88, alignItems: 'center', zIndex: 1000, elevation: 20 },
  card: { width: '100%', maxWidth: 460, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, shadowColor: '#101828', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  iconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  title: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  message: { color: colors.muted, fontSize: 10, lineHeight: 14 },
});
