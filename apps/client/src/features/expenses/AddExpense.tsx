import type { Expense } from '@expenses/contracts';
import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance } from 'react-native';

import { ApiError } from '../../api/client';
import { createExpense } from '../../api/expenses';
import { Button } from '../../ui/Button';
import { FormDialog } from '../../ui/FormDialog';
import { Notice } from '../../ui/Notice';
import { TextField } from '../../ui/TextField';
import { fonts, fontSizes } from '../../ui/tokens';
import { useSession } from '../access/SessionProvider';
import { DateField } from './DateField';
import { fromDateString, toDateString } from './dates';
import { parseAmount } from './money';

const MAX_DESCRIPTION_LENGTH = 200;

type Errors = { amount?: string; description?: string; date?: string };

type Failure = { message: string; conflictDay?: string };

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
  onCreated: (expense: Expense) => void;
  /** Leaves the form for the list of the month that holds `day`. */
  onShowList: (day: string) => void;
};

/** Mounted once per form, so every retry of a form sends the same expense ID. */
export function AddExpense({ onClose, onCreated, onShowList }: AddExpenseProps) {
  const { authorized } = useSession();
  const [id] = useState(() => randomUUID());
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => toDateString(new Date()));
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  // The day of the first attempt, which is the likeliest one to be stored after a conflict.
  const firstDay = useRef<string | null>(null);
  const amountInput = useRef<TextInputInstance>(null);
  const descriptionInput = useRef<TextInputInstance>(null);

  async function submit() {
    if (submitting.current || failure?.conflictDay) return;

    const parsed = parseAmount(amount);
    const text = description.trim();
    const found: Errors = {
      amount: 'error' in parsed ? parsed.error : undefined,
      description: !text
        ? 'Escribe una descripción.'
        : [...text].length > MAX_DESCRIPTION_LENGTH
          ? `Usa como máximo ${MAX_DESCRIPTION_LENGTH} caracteres.`
          : undefined,
      date: fromDateString(date) ? undefined : 'Elige una fecha válida.',
    };
    setErrors(found);
    if (!('cents' in parsed) || found.description || found.date) return;

    submitting.current = true;
    setBusy(true);
    setFailure(null);
    firstDay.current ??= date;
    try {
      const body = { id, amountCents: parsed.cents, description: text, spentOn: date };
      onCreated(await authorized((token) => createExpense(body, token)));
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.status === 409
          ? {
              message:
                'Un intento anterior ya guardó este gasto con otros datos. Revisa la lista antes de volver a agregarlo.',
              conflictDay: firstDay.current,
            }
          : { message: describeFailure(error) },
      );
      setBusy(false);
      submitting.current = false;
    }
  }

  const conflictDay = failure?.conflictDay;

  return (
    <FormDialog title="Agregar gasto" busy={busy} onClose={onClose} initialFocus={amountInput}>
      <TextField
        ref={amountInput}
        label="Monto (S/)"
        error={errors.amount}
        value={amount}
        onChangeText={(value) => {
          setAmount(value);
          setErrors((current) => ({ ...current, amount: undefined }));
        }}
        placeholder="0.00"
        keyboardType="decimal-pad"
        inputMode="decimal"
        autoComplete="off"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => descriptionInput.current?.focus()}
        inputStyle={styles.amount}
      />
      <TextField
        ref={descriptionInput}
        label="Descripción"
        error={errors.description}
        value={description}
        onChangeText={(value) => {
          setDescription(value);
          setErrors((current) => ({ ...current, description: undefined }));
        }}
        autoComplete="off"
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={submit}
      />
      <DateField
        label="Fecha"
        error={errors.date}
        value={date}
        onChange={(value) => {
          setDate(value);
          setErrors((current) => ({ ...current, date: undefined }));
        }}
        onSubmit={submit}
      />
      {failure ? <Notice tone="error">{failure.message}</Notice> : null}
      {conflictDay ? (
        <Button label="Ver la lista" onPress={() => onShowList(conflictDay)} />
      ) : (
        <Button label="Guardar" busy={busy} onPress={submit} />
      )}
    </FormDialog>
  );
}

const styles = StyleSheet.create({
  amount: { fontFamily: fonts.heading, fontSize: fontSizes.title, minHeight: 64, fontVariant: ['tabular-nums'] },
});
