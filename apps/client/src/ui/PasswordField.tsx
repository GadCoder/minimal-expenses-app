import { useState } from 'react';
import { Platform, Pressable, StyleSheet, type TextInputProps } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { TextField } from './TextField';
import { colors, controlHeight } from './tokens';

type PasswordFieldProps = Omit<TextInputProps, 'secureTextEntry' | 'onKeyPress'> & {
  label: string;
  error?: string;
  visible: boolean;
  onVisibleChange: (visible: boolean) => void;
};

// Keeps the caret in the field when the toggle is clicked in a browser.
const keepFocus =
  Platform.OS === 'web' ? { onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() } : {};

export function PasswordField({ visible, onVisibleChange, error, ...input }: PasswordFieldProps) {
  const [capsLock, setCapsLock] = useState(false);

  return (
    <TextField
      {...input}
      error={error}
      hint={capsLock ? 'Bloq Mayús está activado.' : undefined}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      onKeyPress={(event) => {
        // Only browsers report modifier keys.
        const key = event.nativeEvent as unknown as Partial<KeyboardEvent>;
        setCapsLock(key.getModifierState?.('CapsLock') ?? false);
      }}
      trailing={
        <Pressable
          {...keepFocus}
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onPress={() => onVisibleChange(!visible)}
          style={styles.toggle}
        >
          <EyeIcon crossed={visible} />
        </Pressable>
      }
    />
  );
}

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <Svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.textMuted}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
      <Circle cx={12} cy={12} r={3} />
      {crossed ? <Path d="M4 4l16 16" /> : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  toggle: { width: controlHeight, height: controlHeight, alignItems: 'center', justifyContent: 'center' },
});
