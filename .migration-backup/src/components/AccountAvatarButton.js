import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';

export default function AccountAvatarButton({ user, onPress, style, showEmojiAvatar = false }) {
  return (
    <Pressable
      style={[s.button, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={user ? 'Ouvrir mon compte' : 'Se connecter'}
    >
      {showEmojiAvatar
        ? <Text style={s.avatarEmoji}>🧑🏽</Text>
        : <Ionicons name="person-outline" size={22} color={colors.forest} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.softGreen,
  },
  avatarEmoji: { fontSize: 26, lineHeight: 32 },
});
