import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';

import { ApiError } from '../../api/client';
import { createExpense } from '../../api/expenses';
import { useOffline } from '../../offline/offlineContext';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { useSession } from '../access/SessionProvider';
import { ExpenseForm, type ExpenseValues } from './ExpenseForm';

/** `listDay` is set when saving again cannot help, and the owner should look at the list. */
type Failure = { message: string; listDay?: string };

function describeFailure(error: unknown): string {
  const status = error instanceof ApiError ? error.status : null;
  if (status === null) {
    return 'No hay conexión con el servidor y no pudimos confirmar el guardado. Tus datos siguen aquí; vuelve a intentarlo cuando tengas conexión.';
  }
  if (status >= 500) {
    return 'El servidor no pudo guardar el gasto. Tus datos siguen aquí; inténtalo de nuevo.';
  }
  return 'El servidor rechazó el gasto. Revisa los datos e inténtalo de nuevo.';
}

type AddExpenseProps = {
  onClose: () => void;
  /** The expense was saved: by the API on web, on the device on Android. */
  onSaved: (day: string) => void;
  /** Leaves the form for the list of the month that holds `day`. */
  onShowList: (day: string) => void;
};

/** Mounted once per form, so every retry of a form sends the same expense ID. */
export function AddExpense({ onClose, onSaved, onShowList }: AddExpenseProps) {
  const { authorized } = useSession();
  const offline = useOffline();
  const [id] = useState(() => randomUUID());
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  // The day of the first attempt, which is the likeliest one to be stored after a conflict.
  const firstDay = useRef<string | null>(null);

  async function save(values: ExpenseValues) {
    if (submitting.current || failure?.listDay) return;
    submitting.current = true;
    setBusy(true);
    setFailure(null);
    firstDay.current ??= values.spentOn;
    try {
      const body = { id, ...values };
      if (offline) await offline.add(body);
      else await authorized((token) => createExpense(body, token));
      onSaved(values.spentOn);
    } catch (error) {
      setFailure(
        offline
          ? { message: 'No se pudo guardar el gasto en este dispositivo. Tus datos siguen aquí; inténtalo de nuevo.' }
          : error instanceof ApiError && error.status === 409
            ? {
                message:
                  'Un intento anterior ya guardó este gasto con otros datos. Revisa la lista antes de volver a agregarlo.',
                listDay: firstDay.current,
              }
            : error instanceof ApiError && error.status === 410
              ? { message: 'Este gasto ya se había guardado y después se eliminó.', listDay: firstDay.current }
              : { message: describeFailure(error) },
      );
      setBusy(false);
      submitting.current = false;
    }
  }

  const listDay = failure?.listDay;

  return (
    <ExpenseForm title="Agregar gasto" busy={busy} onClose={onClose} onSubmit={save}>
      {(submit) => (
        <>
          {failure ? <Notice tone="error">{failure.message}</Notice> : null}
          {listDay ? (
            <Button label="Ver la lista" onPress={() => onShowList(listDay)} />
          ) : (
            <Button label="Guardar" busy={busy} onPress={submit} />
          )}
        </>
      )}
    </ExpenseForm>
  );
}
