import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, controlHeight, fonts, spacing, textStyles } from './tokens';

type RowActionProps = {
  label: string;
  /** What it acts on, for screen readers. */
  name: string;
  disabled: boolean;
  destructive?: boolean;
  onPress: () => void;
};

/** A text button in a row of a list. */
export function RowAction({ label, name, disabled, destructive, onPress }: RowActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Text style={[textStyles.secondary, styles.text, destructive && styles.destructive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: controlHeight, justifyContent: 'center', paddingHorizontal: spacing.sm },
  pressed: { backgroundColor: colors.surfaceMuted },
  text: { color: colors.accent, fontFamily: fonts.semibold },
  destructive: { color: colors.error },
});
