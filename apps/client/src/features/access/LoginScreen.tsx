import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../../api/client';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { PasswordField } from '../../ui/PasswordField';
import { Screen } from '../../ui/Screen';
import { spacing, textStyles } from '../../ui/tokens';
import { CatMascot, type CatMood } from './CatMascot';
import { PasswordForm } from './PasswordForm';
import { useSession } from './SessionProvider';

type Failure = { field: string; wrongPassword?: boolean } | { notice: string };

function describeFailure(error: unknown): Failure {
  if (error instanceof ApiError && error.status === 401) {
    return { field: 'Contraseña incorrecta.', wrongPassword: true };
  }
  if (error instanceof ApiError && error.status === 429) {
    const minutes = Math.ceil((error.retryAfterSeconds ?? 15 * 60) / 60);
    const wait = minutes === 1 ? '1 minuto' : `${minutes} minutos`;
    return { notice: `Demasiados intentos. Vuelve a intentarlo en ${wait}.` };
  }
  return { notice: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.' };
}

export function LoginScreen() {
  const { signIn } = useSession();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function submit() {
    if (submitting.current) return;
    if (!password) {
      setFailure({ field: 'Escribe tu contraseña.' });
      return;
    }
    submitting.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await signIn(password);
    } catch (error) {
      setFailure(describeFailure(error));
      setBusy(false);
      submitting.current = false;
    }
  }

  let mood: CatMood = 'calm';
  if (failure) mood = 'shocked';
  else if (focused && password) mood = visible ? 'peek' : 'shy';

  const wrongPassword = failure !== null && 'field' in failure && failure.wrongPassword;

  return (
    <Screen centered>
      <View style={styles.greeting}>
        <Text accessibilityRole="header" style={[textStyles.title, styles.title]}>
          {wrongPassword ? 'Mmm… sospechoso' : '¿Y ahora qué compraste?'}
        </Text>
      </View>
      <CatMascot mood={mood} />
      <PasswordForm style={styles.form}>
        <PasswordField
          label="Contraseña"
          error={failure && 'field' in failure ? failure.field : undefined}
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setFailure(null);
          }}
          onSubmitEditing={submit}
          submitBehavior="submit"
          returnKeyType="go"
          visible={visible}
          onVisibleChange={setVisible}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // On Android the keyboard would cover the screen before the owner sees it.
          autoFocus={Platform.OS === 'web'}
          autoComplete="current-password"
          textContentType="password"
          maxLength={1024}
        />
        {failure && 'notice' in failure ? <Notice tone="error">{failure.notice}</Notice> : null}
        <Button label="Entrar" busy={busy} onPress={submit} />
      </PasswordForm>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Room for two lines, so the layout holds still when the title changes.
  greeting: { minHeight: 80, justifyContent: 'flex-end' },
  title: { textAlign: 'center' },
  form: { gap: spacing.md },
});
