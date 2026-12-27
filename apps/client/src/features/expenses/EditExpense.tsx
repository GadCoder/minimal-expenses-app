import { useRef, useState } from 'react';

import { ApiError } from '../../api/client';
import { deleteExpense, updateExpense } from '../../api/expenses';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Notice } from '../../ui/Notice';
import { useSession } from '../access/SessionProvider';
import { longDate } from './dates';
import { ExpenseForm, type ExpenseValues } from './ExpenseForm';
import { describeDeleteFailure, describeSaveFailure, isUnchanged } from './failures';
import { formatAmount } from './money';

/**
 * How a form for a saved expense was left, which tells what the list may have missed:
 * nothing was sent, a request may or may not have arrived, or the saved data did change.
 */
export type Outcome = 'unchanged' | 'unknown' | 'changed';

type EditExpenseProps = {
  /** As the list showed it. */
  expense: ExpenseValues & { id: string };
  onClose: (outcome: Outcome) => void;
  /** The expense was saved or deleted. `day` is in the month to show. */
  onDone: (day: string) => void;
};

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : null);

/** Changes or deletes a synchronized expense. Both need a connection. */
export function EditExpense({ expense, onClose, onDone }: EditExpenseProps) {
  const { authorized } = useSession();
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const submitting = useRef(false);
  const attempted = useRef(false);

  async function run(action: 'save' | 'delete', request: () => Promise<unknown>, day: string) {
    if (submitting.current) return;
    submitting.current = true;
    attempted.current = true;
    setBusy(action);
    setFailure(null);
    try {
      await request();
      onDone(day);
    } catch (error) {
      const status = statusOf(error);
      // Only an update can find nothing. Deleting a deleted expense succeeds.
      if (action === 'save' && status === 404) setGone(true);
      else setFailure(action === 'save' ? describeSaveFailure(status) : describeDeleteFailure(status));
      setBusy(null);
      submitting.current = false;
    }
  }

  function save(values: ExpenseValues) {
    if (gone) return;
    // After a failed request the server may hold other data, so then the values are always sent.
    if (!attempted.current && isUnchanged(expense, values)) return onClose('unchanged');
    void run('save', () => authorized((token) => updateExpense(expense.id, values, token)), values.spentOn);
  }

  const remove = () =>
    void run('delete', () => authorized((token) => deleteExpense(expense.id, token)), expense.spentOn);

  const close = () => onClose(gone ? 'changed' : attempted.current ? 'unknown' : 'unchanged');

  return (
    <ExpenseForm title="Editar gasto" initial={expense} busy={busy !== null} onClose={close} onSubmit={save}>
      {(submit) =>
        gone ? (
          <>
            <Notice tone="error">Este gasto ya se eliminó en otro lugar, así que no se puede editar.</Notice>
            <Button label="Volver a la lista" onPress={() => onDone(expense.spentOn)} />
          </>
        ) : (
          <>
            {failure ? <Notice tone="error">{failure}</Notice> : null}
            <Button label="Guardar cambios" busy={busy === 'save'} disabled={busy !== null} onPress={submit} />
            <Button
              label="Eliminar"
              variant="secondary"
              busy={busy === 'delete'}
              disabled={busy !== null}
              onPress={() => setConfirming(true)}
            />
            {confirming ? (
              <ConfirmDialog
                title="¿Eliminar este gasto?"
                message={`«${expense.description}» por ${formatAmount(expense.amountCents, expense.currency)}, del ${longDate(expense.spentOn)}. No se puede deshacer.`}
                confirmLabel="Eliminar"
                onConfirm={() => {
                  setConfirming(false);
                  remove();
                }}
                onCancel={() => setConfirming(false)}
              />
            ) : null}
          </>
        )
      }
    </ExpenseForm>
  );
}
