import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, spacing, textStyles } from './tokens';

type ExpenseRowProps = {
  description: string;
  /** Already formatted. */
  amount: string;
};

export function ExpenseRow({ description, amount }: ExpenseRowProps) {
  return (
    <View style={styles.row}>
      <Text style={[textStyles.body, styles.description]}>{description}</Text>
      <Text style={[textStyles.body, styles.amount]}>{amount}</Text>
    </View>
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
  // Long words must wrap instead of pushing the amount off the screen.
  description: { flex: 1, minWidth: 0 },
  amount: { fontFamily: fonts.heading, fontVariant: ['tabular-nums'], textAlign: 'right' },
});
