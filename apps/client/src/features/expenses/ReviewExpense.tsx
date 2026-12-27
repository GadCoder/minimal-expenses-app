import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';

import { ApiError } from '../../api/client';
import { updateExpense } from '../../api/expenses';
import { useOffline } from '../../offline/offlineContext';
import type { PendingExpense } from '../../offline/types';
import { Button } from '../../ui/Button';
import { FormDialog } from '../../ui/FormDialog';
import { Notice } from '../../ui/Notice';
import { colors } from '../../ui/tokens';
import { useSession } from '../access/SessionProvider';
import type { Outcome } from './EditExpense';
import { ExpenseForm, type ExpenseValues } from './ExpenseForm';
import { describeSaveFailure } from './failures';

const TITLE = 'Gasto sin sincronizar';

type ReviewExpenseProps = {
  id: string;
  onClose: (outcome?: Outcome) => void;
  /** The saved version was replaced. `day` is in the month to show. */
  onDone: (day: string) => void;
  /** Leaves for the list of the month that holds `day`. */
  onShowList: (day: string) => void;
};

/**
 * Corrects or discards an expense that is still on the device (Android). After a conflict, the
 * correction can replace the saved version.
 */
export function ReviewExpense({ id, onClose, onDone, onShowList }: ReviewExpenseProps) {
  const offline = useOffline()!;
  const { authorized } = useSession();
  const [gone, setGone] = useState(false);
  // A request to replace the saved version was sent.
  const attempted = useRef(false);
  const [expense, setExpense] = useState<PendingExpense | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const noFocus = useRef(null);
  const latest = useRef({ offline, onClose });
  latest.current = { offline, onClose };

  // While the form is open the expense is not sent. It opens after any request in flight ends.
  useEffect(() => {
    let open = true;
    const hold = latest.current.offline.hold(id);
    setWaiting(hold.waiting);
    void hold.ready
      .then(() => latest.current.offline.get(id))
      .then((found) => {
        if (!open) return;
        // Already synchronized: there is nothing left to review.
        if (found) setExpense(found);
        else latest.current.onClose();
      })
      .catch(() => {
        if (open) setFailure('No se pudo leer el gasto guardado en este dispositivo.');
      });
    return () => {
      open = false;
      hold.release();
    };
  }, [id]);

  async function run(change: () => Promise<unknown>, done: () => void, message: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await change();
      done();
    } catch {
      setFailure(message);
      setBusy(false);
      submitting.current = false;
    }
  }

  const save = (values: ExpenseValues) =>
    run(
      () => offline.correct({ id, ...values }),
      () => onShowList(values.spentOn),
      'No se pudieron guardar los cambios en este dispositivo. Inténtalo de nuevo.',
    );

  async function replace(values: ExpenseValues) {
    if (submitting.current || gone) return;
    submitting.current = true;
    setBusy(true);
    setFailure(null);
    const copy = { id, ...values };
    const fail = (message: string | null) => {
      setFailure(message);
      setBusy(false);
      submitting.current = false;
    };
    try {
      // Kept on the device first, so the correction survives a failure or a closed app.
      await offline.revise(copy);
    } catch {
      return fail('No se pudieron guardar los cambios en este dispositivo. Inténtalo de nuevo.');
    }
    attempted.current = true;
    try {
      await authorized((token) => updateExpense(id, values, token));
    } catch (error) {
      const status = error instanceof ApiError ? error.status : null;
      if (status !== 404) return fail(describeSaveFailure(status));
      setGone(true);
      return fail(null);
    }
    // If this fails, the copy now matches the saved expense, and the list removes it.
    await offline.remove(copy).catch(() => {});
    onDone(values.spentOn);
  }

  function confirmDiscard(done: () => void) {
    Alert.alert('¿Descartar este gasto?', 'Se borrará de este dispositivo y no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () =>
          void run(() => offline.discard(id), done, 'No se pudo descartar el gasto. Inténtalo de nuevo.'),
      },
    ]);
  }

  const notice = failure ? <Notice tone="error">{failure}</Notice> : null;

  if (!expense) {
    // Reading takes an instant, so a dialog only appears while there is something to wait for.
    if (!waiting && !failure) return null;
    return (
      <FormDialog title={TITLE} busy={false} onClose={() => onClose()} initialFocus={noFocus}>
        {notice ?? <ActivityIndicator accessibilityLabel="Esperando a que termine el envío" color={colors.accent} />}
      </FormDialog>
    );
  }

  if (expense.rejection === 'conflict') {
    const discard = (
      <Button
        label="Descartar copia y ver la lista"
        variant={gone ? 'primary' : 'secondary'}
        disabled={busy}
        onPress={() => confirmDiscard(() => onShowList(expense.spentOn))}
      />
    );
    return (
      <ExpenseForm
        title={TITLE}
        initial={expense}
        busy={busy}
        onClose={() => onClose(gone ? 'changed' : attempted.current ? 'unknown' : 'unchanged')}
        onSubmit={(values) => void replace(values)}
      >
        {(submit) =>
          gone ? (
            <>
              <Notice tone="error">
                La versión guardada de este gasto se eliminó en otro lugar, así que no se puede reemplazar.
              </Notice>
              {notice}
              {discard}
            </>
          ) : (
            <>
              <Notice tone="info">
                Una versión anterior de este gasto ya se guardó. Puedes reemplazarla con tu corrección, lo que necesita
                conexión, o descartar esta copia.
              </Notice>
              {notice}
              <Button label="Guardar mi corrección" busy={busy} onPress={submit} />
              {discard}
            </>
          )
        }
      </ExpenseForm>
    );
  }

  return (
    <ExpenseForm title={TITLE} initial={expense} busy={busy} onClose={() => onClose()} onSubmit={save}>
      {(submit) => (
        <>
          {expense.rejection === 'invalid' ? (
            <Notice tone="error">El servidor rechazó este gasto. Corrige los datos o descártalo.</Notice>
          ) : null}
          {notice}
          <Button label="Guardar cambios" busy={busy} onPress={submit} />
          <Button label="Descartar" variant="secondary" onPress={() => confirmDiscard(() => onClose())} />
        </>
      )}
    </ExpenseForm>
  );
}
