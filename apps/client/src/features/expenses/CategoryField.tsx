import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, controlHeight, fonts, radius, spacing, textStyles } from '../../ui/tokens';
import type { CategoryFieldProps } from './categoryFieldProps';
import { useCategoryChoices } from './useCategoryChoices';

/** The optional category, as choices to tap. "Sin categoría" clears it. */
export function CategoryField({ initial, value, onChange }: CategoryFieldProps) {
  const { options, note } = useCategoryChoices(initial, value);

  return (
    <View style={styles.field}>
      <Text aria-hidden style={[textStyles.secondary, styles.label]}>
        Categoría
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Categoría" style={styles.options}>
        {options.map(({ id, label }) => {
          const checked = id === value;
          return (
            <Pressable
              key={id ?? ''}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              onPress={() => onChange(id)}
              style={[styles.option, checked && styles.checked]}
            >
              <Text style={[textStyles.body, checked && styles.checkedText]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {note ? <Text style={textStyles.secondary}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, color: colors.text },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    maxWidth: '100%',
    minHeight: controlHeight,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
  },
  checked: { backgroundColor: colors.accentSoft, borderColor: colors.accent, boxShadow: `0 0 0 1px ${colors.accent}` },
  checkedText: { color: colors.accent, fontFamily: fonts.semibold },
});
