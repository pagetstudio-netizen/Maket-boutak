import React from 'react';
import { Pressable } from '../TekoPressable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

export function BackButton({
  onPress,
  color = '#525B56',
  size = 23,
  style,
  accessibilityLabel = 'Retour',
  inset = true,
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.button, style, inset && styles.insetLayout]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
    >
      <Ionicons name="chevron-back" size={size} color={color || colors.forest} />
    </Pressable>
  );
}

const styles = {
  button: {
    width: 38,
    height: 42,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  insetLayout: {
    width: 32,
    marginLeft: 10,
  },
};
