import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, controlHeight, fonts, spacing, textStyles } from './tokens';

type FormHeaderProps = {
  title: string;
  titleId?: string;
  onCancel: () => void;
};

export function FormHeader({ title, titleId, onCancel }: FormHeaderProps) {
  return (
    <View style={styles.header}>
      <Text nativeID={titleId} accessibilityRole="header" style={[textStyles.heading, styles.title]}>
        {title}
      </Text>
      <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}>
        <Text style={[textStyles.body, styles.cancelText]}>Cancelar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { flex: 1 },
  cancel: { minHeight: controlHeight, justifyContent: 'center', paddingHorizontal: spacing.sm },
  cancelText: { color: colors.accent, fontFamily: fonts.semibold },
});
