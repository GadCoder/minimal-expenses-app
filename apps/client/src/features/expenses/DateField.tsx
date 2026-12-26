import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, controlHeight, fonts, radius, spacing, textStyles } from '../../ui/tokens';
import { fromDateString, longDate, toDateString } from './dates';
import type { DateFieldProps } from './dateFieldProps';

export function DateField({ label, value, error, onChange }: DateFieldProps) {
  function openPicker() {
    Keyboard.dismiss();
    DateTimePickerAndroid.open({
      mode: 'date',
      value: fromDateString(value) ?? new Date(),
      onValueChange: (_event, date) => onChange(toDateString(date)),
    });
  }

  return (
    <View style={styles.field}>
      <Text aria-hidden style={[textStyles.secondary, styles.label]}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${longDate(value)}${error ? `. ${error}` : ''}`}
        onPress={openPicker}
        style={[styles.control, error !== undefined && styles.invalid]}
      >
        <Text style={textStyles.body}>{longDate(value)}</Text>
      </Pressable>
      {error ? (
        <Text role="alert" style={[textStyles.secondary, styles.error]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, color: colors.text },
  control: {
    minHeight: controlHeight,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
  },
  invalid: { borderColor: colors.error },
  error: { color: colors.error },
});
