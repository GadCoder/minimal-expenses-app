import { useState } from 'react';
import { Text } from 'react-native';

import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { Screen } from '../../ui/Screen';
import { textStyles } from '../../ui/tokens';
import { useSession } from '../access/SessionProvider';

export function ExpensesScreen() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    setFailed(false);
    try {
      await signOut();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text accessibilityRole="header" style={textStyles.heading}>
        Gastos
      </Text>
      <Text style={textStyles.secondary}>Aquí aparecerán tus gastos.</Text>
      {failed ? <Notice tone="error">No se pudo cerrar la sesión. Inténtalo de nuevo.</Notice> : null}
      <Button label="Cerrar sesión" variant="secondary" busy={busy} onPress={handleSignOut} />
    </Screen>
  );
}
