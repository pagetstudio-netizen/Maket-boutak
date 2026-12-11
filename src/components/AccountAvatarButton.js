import React from 'react';
import { StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';

export default function AccountAvatarButton({ user, onPress, style }) {
  return (
    <Pressable
      style={[s.button, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={user ? 'Ouvrir mon compte' : 'Se connecter'}
    >
      <Ionicons name="person-outline" size={22} color={colors.forest} />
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
});
