import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { colors, controlHeight, radius } from './tokens';

type IconButtonProps = {
  label: string;
  onPress: () => void;
  expanded?: boolean;
  busy?: boolean;
  children: ReactNode;
};

export function IconButton({ label, onPress, expanded, busy = false, children }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy, expanded }}
      aria-busy={busy}
      aria-expanded={expanded}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator color={colors.text} /> : children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: controlHeight,
    height: controlHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
});
