import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

export type PasswordFormProps = {
  style: ViewStyle;
  children: ReactNode;
};

export function PasswordForm({ style, children }: PasswordFormProps) {
  return <View style={style}>{children}</View>;
}
