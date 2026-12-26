import { type ReactNode, type Ref, useState } from 'react';
import { type StyleProp, StyleSheet, Text, TextInput, type TextInputInstance, type TextInputProps, type TextStyle, View } from 'react-native';

import { colors, controlHeight, fonts, radius, spacing, textStyles } from './tokens';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  ref?: Ref<TextInputInstance>;
  inputStyle?: StyleProp<TextStyle>;
  label: string;
  error?: string;
  hint?: string;
  /** A control shown inside the field, after the text. */
  trailing?: ReactNode;
};

export function TextField({ label, error, hint, trailing, inputStyle, onFocus, onBlur, ...input }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const message = error ?? hint;

  return (
    <View style={styles.field}>
      {/* The input carries the label, so screen readers hear it once. */}
      <Text aria-hidden style={[textStyles.secondary, styles.label]}>
        {label}
      </Text>
      <View style={[styles.control, focused && styles.focused, error !== undefined && styles.invalid]}>
        <TextInput
          {...input}
          aria-label={error ? `${label}. ${error}` : label}
          cursorColor={colors.accent}
          placeholderTextColor={colors.textMuted}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[textStyles.body, styles.input, inputStyle]}
        />
        {trailing}
      </View>
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          role={error ? 'alert' : 'status'}
          style={[textStyles.secondary, error !== undefined && styles.error]}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, color: colors.text },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    backgroundColor: colors.background,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: controlHeight,
    paddingHorizontal: spacing.md,
  },
  focused: { borderColor: colors.accent, boxShadow: `0 0 0 1px ${colors.accent}` },
  invalid: { borderColor: colors.error, boxShadow: `0 0 0 1px ${colors.error}` },
  error: { color: colors.error },
});
