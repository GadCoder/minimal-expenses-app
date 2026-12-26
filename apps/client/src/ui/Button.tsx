import type { Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewInstance } from 'react-native';

import { colors, controlHeight, fonts, fontSizes, radius, spacing } from './tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'destructive';
  busy?: boolean;
  /** Cannot be pressed, for example while another action runs. */
  disabled?: boolean;
  ref?: Ref<ViewInstance>;
};

export function Button({ label, onPress, variant = 'primary', busy = false, disabled = busy, ref }: ButtonProps) {
  const color = variant === 'secondary' ? colors.text : colors.onAccent;

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled }}
      aria-busy={busy}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        pressed && styles[`${variant}Pressed`],
        disabled && styles.disabled,
      ]}
    >
      {busy ? <ActivityIndicator color={color} /> : null}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius,
    borderWidth: 1,
  },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  secondary: { backgroundColor: colors.background, borderColor: colors.border },
  primaryPressed: { backgroundColor: colors.accentPressed, borderColor: colors.accentPressed },
  secondaryPressed: { backgroundColor: colors.surfaceMuted },
  destructive: { backgroundColor: colors.error, borderColor: colors.error },
  destructivePressed: { opacity: 0.85 },
  disabled: { opacity: 0.7 },
  label: { fontFamily: fonts.semibold, fontSize: fontSizes.body },
});
