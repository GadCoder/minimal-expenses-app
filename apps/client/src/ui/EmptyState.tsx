import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing, textStyles } from './tokens';

type EmptyStateProps = {
  illustration: ReactNode;
  title: string;
  message: string;
  /** What the owner can do about it. */
  children: ReactNode;
};

export function EmptyState({ illustration, title, message, children }: EmptyStateProps) {
  return (
    <View style={styles.state}>
      {illustration}
      <Text accessibilityRole="header" style={[textStyles.heading, styles.centered]}>
        {title}
      </Text>
      <Text style={[textStyles.secondary, styles.centered]}>{message}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  centered: { textAlign: 'center' },
});
