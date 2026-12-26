import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, controlHeight, fonts, fontSizes, radius, spacing } from './tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  busy?: boolean;
};

export function Button({ label, onPress, variant = 'primary', busy = false }: ButtonProps) {
  const color = variant === 'primary' ? colors.onAccent : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      aria-busy={busy}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        pressed && styles[`${variant}Pressed`],
        busy && styles.busy,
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
  busy: { opacity: 0.7 },
  label: { fontFamily: fonts.semibold, fontSize: fontSizes.body },
});
