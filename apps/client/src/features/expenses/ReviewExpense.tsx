import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';

import { useOffline } from '../../offline/offlineContext';
import type { PendingExpense } from '../../offline/types';
import { Button } from '../../ui/Button';
import { ExpenseRow } from '../../ui/ExpenseRow';
import { FormDialog } from '../../ui/FormDialog';
import { Notice } from '../../ui/Notice';
import { colors, textStyles } from '../../ui/tokens';
import { longDate } from './dates';
import { ExpenseForm, type ExpenseValues } from './ExpenseForm';
import { formatAmount } from './money';

const TITLE = 'Gasto sin sincronizar';

type ReviewExpenseProps = {
  id: string;
  onClose: () => void;
  /** Leaves for the list of the month that holds `day`. */
  onShowList: (day: string) => void;
};

/** Corrects or discards an expense that is still on the device (Android). */
export function ReviewExpense({ id, onClose, onShowList }: ReviewExpenseProps) {
  const offline = useOffline()!;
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
      <FormDialog title={TITLE} busy={false} onClose={onClose} initialFocus={noFocus}>
        {notice ?? <ActivityIndicator accessibilityLabel="Esperando a que termine el envío" color={colors.accent} />}
      </FormDialog>
    );
  }

  if (expense.rejection === 'conflict') {
    return (
      <FormDialog title={TITLE} busy={busy} onClose={onClose} initialFocus={noFocus}>
        <Notice tone="error">
          Una versión anterior de este gasto ya se guardó, así que esta copia no se puede enviar. Revisa la lista del
          mes antes de volver a agregarlo.
        </Notice>
        <View>
          <Text style={[textStyles.secondary, styles.label]}>Copia en este dispositivo · {longDate(expense.spentOn)}</Text>
          <ExpenseRow description={expense.description} amount={formatAmount(expense.amountCents)} />
        </View>
        {notice}
        <Button
          label="Descartar copia y ver la lista"
          busy={busy}
          onPress={() => confirmDiscard(() => onShowList(expense.spentOn))}
        />
        <Button label="Ver la lista" variant="secondary" onPress={() => onShowList(expense.spentOn)} />
      </FormDialog>
    );
  }

  return (
    <ExpenseForm title={TITLE} initial={expense} busy={busy} onClose={onClose} onSubmit={save}>
      {(submit) => (
        <>
          {expense.rejection === 'invalid' ? (
            <Notice tone="error">El servidor rechazó este gasto. Corrige los datos o descártalo.</Notice>
          ) : null}
          {notice}
          <Button label="Guardar cambios" busy={busy} onPress={submit} />
          <Button label="Descartar" variant="secondary" onPress={() => confirmDiscard(onClose)} />
        </>
      )}
    </ExpenseForm>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textMuted },
});
