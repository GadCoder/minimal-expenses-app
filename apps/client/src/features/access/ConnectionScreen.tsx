import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { Screen } from '../../ui/Screen';
import { useSession } from './SessionProvider';

export function ConnectionScreen() {
  const { retry } = useSession();

  return (
    <Screen>
      <Notice tone="error">No se pudo conectar con el servidor. Revisa tu conexión.</Notice>
      <Button label="Reintentar" onPress={retry} />
    </Screen>
  );
}
