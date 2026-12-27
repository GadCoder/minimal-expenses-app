import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, spacing, textStyles } from './tokens';

type ExpenseRowProps = {
  description: string;
  /** Already formatted. */
  amount: string;
  /** Why the expense is not synchronized yet. The text carries the meaning, not only the color. */
  status?: { label: string; tone: 'warning' | 'error' };
  onPress?: () => void;
  /** What a screen reader says about a row that opens. */
  accessibilityLabel?: string;
};

export function ExpenseRow({ description, amount, status, onPress, accessibilityLabel }: ExpenseRowProps) {
  const content = (
    <>
      <View style={styles.description}>
        <Text style={textStyles.body}>{description}</Text>
        {status ? (
          <Text style={[textStyles.secondary, styles.status, styles[status.tone]]}>{status.label}</Text>
        ) : null}
      </View>
      <Text style={[textStyles.body, styles.amount]}>{amount}</Text>
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.row, Platform.OS === 'web' && styles.focusRoom, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  // Keeps the web focus ring off the text, without moving the text.
  focusRoom: { marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm },
  pressed: { backgroundColor: colors.surfaceMuted },
  // Long words must wrap instead of pushing the amount off the screen.
  description: { flex: 1, minWidth: 0, gap: spacing.xs },
  status: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius },
  warning: { color: colors.warning, backgroundColor: colors.warningSoft },
  error: { color: colors.error, backgroundColor: colors.errorSoft },
  amount: { fontFamily: fonts.heading, fontVariant: ['tabular-nums'], textAlign: 'right' },
});
