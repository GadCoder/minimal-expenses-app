import { View } from 'react-native';

import type { PasswordFormProps } from './PasswordForm';

// Password managers need a form, and a username to file the password under.
export function PasswordForm({ style, children }: PasswordFormProps) {
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <input type="text" name="username" autoComplete="username" value="owner" readOnly hidden />
      <View style={style}>{children}</View>
    </form>
  );
}
