import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChoicesProps } from './choicesProps';
import { colors, controlHeight, fonts, radius, spacing, textStyles } from './tokens';

/** One choice among a few, to tap. */
export function Choices<T extends string | null>({ label, options, value, onChange, segmented }: ChoicesProps<T>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={segmented ? styles.segments : styles.options}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value ?? ''}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            accessibilityLabel={option.spokenLabel}
            onPress={() => onChange(option.value)}
            style={[
              segmented ? styles.segment : styles.option,
              checked && (segmented ? styles.checkedSegment : styles.checked),
            ]}
          >
            {option.icon}
            <Text style={[textStyles.body, styles.text, checked && styles.checkedText]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const ring = `0 0 0 1px ${colors.accent}`;

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    maxWidth: '100%',
    minHeight: controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
  },
  checked: { backgroundColor: colors.accentSoft, borderColor: colors.accent, boxShadow: ring },
  segments: {
    flexDirection: 'row',
    padding: spacing.xs,
    marginRight: spacing.xs,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius,
  },
  segment: {
    minWidth: controlHeight,
    minHeight: controlHeight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: radius,
  },
  checkedSegment: { backgroundColor: colors.background, boxShadow: ring },
  // Long labels wrap beside the icon.
  text: { flexShrink: 1 },
  checkedText: { color: colors.accent, fontFamily: fonts.semibold },
});
