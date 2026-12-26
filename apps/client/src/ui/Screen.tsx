import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, contentWidth, formWidth, spacing } from './tokens';

type ScreenProps = {
  children?: ReactNode;
  /** Centers a narrow column in the space left by the keyboard. */
  centered?: boolean;
};

export function Screen({ children, centered = false }: ScreenProps) {
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={centered && styles.centered}
        >
          <View style={[styles.column, centered && styles.narrow]}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  centered: { flexGrow: 1, justifyContent: 'center' },
  column: { width: '100%', maxWidth: contentWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.md },
  narrow: { maxWidth: formWidth, padding: spacing.lg, gap: spacing.lg },
});
