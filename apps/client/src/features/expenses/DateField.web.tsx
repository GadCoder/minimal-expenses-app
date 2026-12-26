import { useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, controlHeight, fonts, fontSizes, radius, spacing, textStyles } from '../../ui/tokens';
import type { DateFieldProps } from './dateFieldProps';

export function DateField({ label, value, error, onChange, onSubmit }: DateFieldProps) {
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  const ring = error ? colors.error : focused ? colors.accent : null;

  return (
    <View style={styles.field}>
      <Text aria-hidden style={[textStyles.secondary, styles.label]}>
        {label}
      </Text>
      <input
        type="date"
        aria-label={label}
        aria-invalid={error !== undefined}
        aria-describedby={error ? errorId : undefined}
        min="0001-01-01"
        max="9999-12-31"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onSubmit();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          boxSizing: 'border-box',
          width: '100%',
          height: controlHeight,
          padding: `0 ${spacing.md}px`,
          border: `1px solid ${ring ?? colors.border}`,
          borderRadius: radius,
          boxShadow: ring ? `0 0 0 1px ${ring}` : undefined,
          backgroundColor: colors.background,
          color: colors.text,
          fontFamily: fonts.regular,
          fontSize: fontSizes.body,
        }}
      />
      {error ? (
        <Text nativeID={errorId} role="alert" style={[textStyles.secondary, styles.error]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, color: colors.text },
  error: { color: colors.error },
});
