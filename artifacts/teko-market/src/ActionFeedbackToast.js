import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './TekoPressable';
import { ACTION_TOAST_DURATION_MS } from './actionFeedback';

const statusStyles = {
  success: { label: 'Succès', icon: 'checkmark-circle', color: '#20B65A' },
  error: { label: 'Erreur', icon: 'close-circle', color: '#D8494F' },
  warning: { label: 'Avertissement', icon: 'warning', color: '#D4AE16' },
  info: { label: 'Info', icon: 'information-circle', color: '#2796C8' },
};

export default function ActionFeedbackToast({ toast, onDismiss, style }) {
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!toast) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(1);
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: ACTION_TOAST_DURATION_MS,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [toast?.id, progress]);

  if (!toast) return null;
  const status = statusStyles[toast.tone] || statusStyles.success;
  const progressWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View pointerEvents="box-none" style={[s.position, style]}>
      <View style={s.card} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <View style={s.content}>
          <Ionicons name={status.icon} size={21} color={status.color} />
          <Text style={s.message}>
            <Text style={s.statusLabel}>{status.label}: </Text>
            <Text style={s.messageText}>
              {toast.title}{toast.message ? ` — ${toast.message}` : ''}
            </Text>
          </Text>
          <Pressable
            onPress={onDismiss}
            style={s.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Fermer la notification"
          >
            <Ionicons name="close" size={17} color="#737B83" />
          </Pressable>
        </View>
        <View style={s.progressTrack}>
          <Animated.View style={[s.progressBar, { width: progressWidth, backgroundColor: status.color }]} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  position: { position: 'absolute', top: 88, left: 14, right: 14, alignItems: 'flex-end', zIndex: 1000, elevation: 20 },
  card: { width: '100%', maxWidth: 360, borderRadius: 4, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EA', overflow: 'hidden', shadowColor: '#182230', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  content: { minHeight: 46, flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingLeft: 11, paddingRight: 4, paddingVertical: 9 },
  message: { flex: 1, minWidth: 0, flexShrink: 1, color: '#39434D', fontSize: 12, lineHeight: 18 },
  statusLabel: { color: '#303943', fontWeight: '800' },
  messageText: { color: '#39434D', fontWeight: '400' },
  closeButton: { width: 28, height: 30, alignItems: 'center', justifyContent: 'center', marginTop: -5 },
  progressTrack: { height: 3, backgroundColor: '#E7E9EC' },
  progressBar: { height: '100%' },
});
